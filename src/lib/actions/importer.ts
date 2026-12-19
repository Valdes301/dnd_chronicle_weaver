'use server';

import db, { dbPath, getAppSetting, setAppSetting, logApiUsage, ensureSystemCampaignRow } from '@/lib/db';
import { testGeminiModel, getGenAI, safeGenerateContent, getActiveFlashModel } from '@/ai/genai-client';
import { updateGenkitActiveModel } from '@/ai/genkit';
import { initializeCampaign as initializeCampaignFlow } from '@/ai/flows/initialize-campaign';
import { extractEntities as extractEntitiesFlow } from '@/ai/flows/extract-entities';
import { generateNextSession as generateNextSessionFlow } from '@/ai/flows/generate-next-session';
import { summarizeCampaign as summarizeCampaignFlow } from '@/ai/flows/summarize-campaign';
import { summarizeArc as summarizeArcFlow } from '@/ai/flows/summarize-arc-flow';
import { generateMap as generateMapFlow, type GenerateMapInput } from '@/ai/flows/generate-map';
import { routeAndCatalogContent, type CatalogRouterInput } from '@/ai/flows/extractors/catalog-router';
import { generateShop as generateShopFlow } from '@/ai/flows/generate-shop';
import { generateLocation as generateLocationFlow } from '@/ai/flows/generate-location';
import { generateNpc as generateNpcFlow } from '@/ai/flows/generate-npc';
import { generateCombat as generateCombatFlow } from '@/ai/flows/generate-combat';
import { generateTreasure as generateTreasureFlow } from '@/ai/flows/generate-treasure';
import { quickImprov as quickImprovFlow } from '@/ai/flows/quick-improv';
import { updateNpcIdentity as updateNpcIdentityFlow } from '@/ai/flows/update-npc-identity';
import { deepNpcElaboration as deepNpcElaborationFlow } from '@/ai/flows/deep-npc-elaboration';
import { extractLore } from '@/ai/flows/extract-lore';
import { expandLore, refineLoreDraft } from '@/ai/flows/expand-lore';
import { consolidateAndDeduplicateLore, synthesizeInboxNotes } from '@/ai/flows/consolidate-lore';
import { formatNarrativeText, formatTitleOrTag, sanitizeMonsterType, cleanAiHallucinatoryLoops } from '@/lib/formatter';
import { extractBaseName, normalizeCompendiumName, actionResponse } from '@/lib/utils';
import { logAiError } from '@/lib/ai-logger';
import type { Session, CampaignWithRelations, Campaign, MagicItem, Monster, PlayerCharacter, Spell, Skill, LetterPreset, Shop, WorldLocation, Npc, NpcDetails, Combat, CombatDetails, GenerateCombatInput, GenerateNpcInput, GenerateShopInput, GenerateLocationInput, Reward, GenerateTreasureInput, CharacterEvent, StoryArc, HomebrewRule, ApiStats, LoreEntry, LoreVersion, GranularQuestConfig, PcXpAward, ExistenceConflictResult, BulkImportPayload } from '@/lib/types';
import { getLevelFromXp } from '@/lib/dnd5e-xp';
import { randomUUID } from 'crypto';
import { getBaseMonsters, getBaseItems, getBaseSpells, getBaseSkills } from '@/lib/compendium-data';
import fs from 'fs';
import path from 'path';
import {
  getAssetDir,
  deleteAssetFile,
  saveBase64ImageDirectly,
  isModelExhausted,
  markModelExhausted,
  runAiWithRetry,
  getActiveHomebrewRulesString,
  getSystemOverride,
  getStoredModelsList,
  getTableCols,
  ensureValidCampaignId,
  getSystemJsonPath,
  readSystemJsonFile,
  writeSystemJsonFile,
  SERVICE_ENV_MAP,
  DEFAULT_PRESET_MODELS,
  type PresetModelItem
} from './utils';

export async function catalogHandbookNewAction(input: CatalogRouterInput) {
    'use server';
    try {
        const selectedModel = input.selectedModel || 'gemini-3.8-flash';
        const modelToUse = !isModelExhausted(selectedModel) ? selectedModel : 'gemini-3.8-flash';

        const data = await routeAndCatalogContent({
            ...input,
            selectedModel: modelToUse
        });

        return actionResponse({
            ...data,
            modelUsed: data.modelUsed || modelToUse
        });
    } catch (e: any) {
        console.error("Errore catalogHandbookNewAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function parsePdfAction(base64Data: string, mimeType: string = 'application/pdf') {
    'use server';
    const isImage = mimeType.startsWith('image/');
    
    // Se è un'immagine, usiamo direttamente l'OCR avanzato di Gemini con retry automatico
    if (isImage) {
        try {
            const textResult = await runAiWithRetry(async () => {
                const genAi = getGenAI('EXTRACTION');
                const model = getActiveFlashModel('EXTRACTION');
                const response = await safeGenerateContent(genAi, {
                    model,
                    contents: [
                        {
                            inlineData: {
                                mimeType,
                                data: base64Data
                            }
                        },
                        "Sei un assistente esperto di D&D. Trascrivi fedelmente e in modo dettagliato tutto il testo contenuto in questa immagine, con particolare attenzione alle statistiche dei mostri, descrizioni degli oggetti magici, formule o descrizioni di magie, talenti o regole di gioco."
                    ]
                });
                return response.text;
            }, 'EXTRACTION');
            return actionResponse(textResult || "Nessun testo estratto dall'immagine.");
        } catch (geminiError: any) {
            return actionResponse(null, `Errore estrazione immagine con Gemini: ${geminiError.message}`);
        }
    }

    // Se è un PDF, proviamo prima con il parser locale veloce pdf-parse
    try {
        const pdfModule = await import('pdf-parse');
        const pdfParse = (pdfModule as any).default || pdfModule;
        const buffer = Buffer.from(base64Data, 'base64');
        const data = await pdfParse(buffer);
        if (data && data.text && data.text.trim().length > 50) {
            return actionResponse(data.text);
        }
        throw new Error("Il PDF estratto locale è vuoto o scansionato (senza testo selezionabile).");
    } catch (e: any) {
        console.warn(`[PDF Parser] Fallito parser locale (${e.message}). Provo fallback OCR con Gemini...`);
        if (base64Data.length > 12 * 1024 * 1024) {
            return actionResponse(null, "Il PDF è troppo grande (>10MB) per l'invio in blocco unico a Gemini. Utilizza l'estrazione client per selezionare un intervallo di pagine (es. 1-50) nell'Importatore Intelligente.");
        }
        try {
            const pdfTextResult = await runAiWithRetry(async () => {
                const genAi = getGenAI('EXTRACTION');
                const model = getActiveFlashModel('EXTRACTION');
                const response = await safeGenerateContent(genAi, {
                    model,
                    contents: [
                        {
                            inlineData: {
                                mimeType: 'application/pdf',
                                data: base64Data
                            }
                        },
                        "Sei un archivista di D&D. Leggi questo documento PDF ed estrai accuratamente tutto il suo contenuto testuale (regole, statistiche, descrizioni). Mantieni intatta la formattazione logica per permettere la catalogazione automatica."
                    ]
                });
                return response.text;
            }, 'EXTRACTION');
            return actionResponse(pdfTextResult || "Nessun testo estratto dal PDF.");
        } catch (geminiError: any) {
            return actionResponse(null, `Errore durante l'estrazione PDF (locale e fallback Gemini falliti): ${geminiError.message}`);
        }
    }
}

export async function uploadGenericImage(imageData: string, entityName?: string) {
    try {
        const b64 = imageData.replace(/^data:image\/\w+;base64,/, "");
        const buf = Buffer.from(b64, 'base64');
        const sanitizedName = entityName ? entityName.trim().replace(/\s+/g, '_').replace(/[^\w\d_]/g, '') : 'img';
        const name = `${sanitizedName}_${Date.now()}.jpg`;
        const dir = getAssetDir();
        fs.writeFileSync(path.join(dir, name), buf);
        return actionResponse({ url: `/api/assets/${name}` });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function relinkImagesAction() {
    try {
        const dir = getAssetDir();
        if (!fs.existsSync(dir)) throw new Error("Directory asset non trovata.");
        const files = fs.readdirSync(dir);
        const lowerFileMap = new Map<string, string>();
        for (const f of files) {
            lowerFileMap.set(f.toLowerCase(), f);
        }

        const resolveMatchedAsset = (rawUrl?: string | null, fallbackName?: string | null): string | null => {
            if (rawUrl && typeof rawUrl === 'string') {
                const cleanUrl = rawUrl.trim();
                if (cleanUrl && !cleanUrl.startsWith('data:') && !cleanUrl.startsWith('blob:')) {
                    const cleanPath = cleanUrl.split('?')[0].split('#')[0];
                    const rawLeaf = cleanPath.split(/[/\\]/).pop() || '';
                    let leaf = rawLeaf;
                    try { leaf = decodeURIComponent(rawLeaf); } catch {}
                    if (leaf) {
                        const exactOrLower = lowerFileMap.get(leaf.toLowerCase());
                        if (exactOrLower) {
                            const canonical = `/api/assets/${exactOrLower}`;
                            if (cleanUrl !== canonical) return canonical;
                            return null; // already canonical and present on disk
                        }
                    }
                }
            }

            if ((!rawUrl || !rawUrl.trim()) && fallbackName) {
                const slug = fallbackName.toLowerCase().replace(/\s+/g, '_').replace(/[^\w\d_-]/g, '');
                if (slug) {
                    const match = files.find((f) => f.toLowerCase().startsWith(slug));
                    if (match) return `/api/assets/${match}`;
                }
            }
            return null;
        };

        let relinkedCount = 0;
        db.transaction(() => {
            const pcs = db.prepare("SELECT id, name, imageUrl, thumbnailUrl, sheetData FROM PlayerCharacter").all() as any[];
            for (const pc of pcs) {
                let nextImageUrl = pc.imageUrl || '';
                let updated = false;
                const matchedMain = resolveMatchedAsset(pc.imageUrl, pc.name);
                if (matchedMain) {
                    nextImageUrl = matchedMain;
                    updated = true;
                }

                let nextThumb = pc.thumbnailUrl || '';
                const matchedThumb = resolveMatchedAsset(pc.thumbnailUrl, pc.name);
                if (matchedThumb) {
                    nextThumb = matchedThumb;
                    updated = true;
                } else if (!nextThumb && nextImageUrl) {
                    nextThumb = nextImageUrl;
                }

                let nextSheetData = pc.sheetData;
                if (pc.sheetData && typeof pc.sheetData === 'string') {
                    try {
                        const parsed = JSON.parse(pc.sheetData);
                        if (parsed && typeof parsed === 'object') {
                            const currentPortrait = parsed?.appearance?.portraitUrl;
                            const matchedPortrait = resolveMatchedAsset(currentPortrait, pc.name);
                            if (matchedPortrait) {
                                if (!parsed.appearance || typeof parsed.appearance !== 'object') parsed.appearance = {};
                                parsed.appearance.portraitUrl = matchedPortrait;
                                if (!nextImageUrl) nextImageUrl = matchedPortrait;
                                nextSheetData = JSON.stringify(parsed);
                                updated = true;
                            } else if (!currentPortrait && nextImageUrl) {
                                if (!parsed.appearance || typeof parsed.appearance !== 'object') parsed.appearance = {};
                                parsed.appearance.portraitUrl = nextImageUrl;
                                nextSheetData = JSON.stringify(parsed);
                                updated = true;
                            }
                        }
                    } catch {}
                }

                if (updated) {
                    db.prepare("UPDATE PlayerCharacter SET imageUrl = ?, thumbnailUrl = ?, sheetData = ? WHERE id = ?")
                        .run(nextImageUrl || null, nextThumb || null, nextSheetData || null, pc.id);
                    relinkedCount++;
                }
            }

            const npcs = db.prepare("SELECT id, name, details FROM Npc").all() as any[];
            for (const npc of npcs) {
                try {
                    const details = JSON.parse(npc.details) as NpcDetails;
                    const matched = resolveMatchedAsset(details?.imageUrl, npc.name);
                    if (matched) {
                        details.imageUrl = matched;
                        db.prepare("UPDATE Npc SET details = ? WHERE id = ?").run(JSON.stringify(details), npc.id);
                        relinkedCount++;
                    }
                } catch {}
            }

            const monsters = db.prepare("SELECT id, name, imageUrl, thumbnailUrl FROM Monster").all() as any[];
            for (const m of monsters) {
                const matchedImg = resolveMatchedAsset(m.imageUrl, m.name);
                const matchedThumb = resolveMatchedAsset(m.thumbnailUrl, m.name);
                if (matchedImg || matchedThumb) {
                    db.prepare("UPDATE Monster SET imageUrl = ?, thumbnailUrl = ? WHERE id = ?")
                        .run(matchedImg || m.imageUrl || null, matchedThumb || m.thumbnailUrl || null, m.id);
                    relinkedCount++;
                }
            }

            const items = db.prepare("SELECT id, name, imageUrl FROM MagicItem").all() as any[];
            for (const it of items) {
                const matched = resolveMatchedAsset(it.imageUrl, it.name);
                if (matched) {
                    db.prepare("UPDATE MagicItem SET imageUrl = ? WHERE id = ?").run(matched, it.id);
                    relinkedCount++;
                }
            }
            ensureSystemCampaignRow();
        })();
        ensureSystemCampaignRow();
        return actionResponse({ relinkedCount });
    } catch (e: any) { return actionResponse(null, e.message); }
    finally {
        db.exec("PRAGMA foreign_keys = ON");
    }
}

export async function uploadCardBackground(imageData: string, target: string) {
    try {
        const b64 = imageData.replace(/^data:image\/\w+;base64,/, "");
        const buf = Buffer.from(b64, 'base64');
        const dir = getAssetDir();
        fs.writeFileSync(path.join(dir, target), buf);
        const url = `/api/assets/${encodeURIComponent(target)}`;
        return actionResponse({ success: true, url, filename: target });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function uploadBatchImages(
    images: Array<{ name?: string; filename?: string; Name?: string; content?: string; dataUrl?: string; data?: string; Content?: string }>
) {
    try {
        const list = Array.isArray(images) ? images : [];
        const assetDir = getAssetDir();
        const savedPaths: string[] = [];

        for (const img of list) {
            if (!img || typeof img !== 'object') continue;
            const rawContent = img.content ?? img.dataUrl ?? img.data ?? img.Content;
            if (typeof rawContent !== 'string' || !rawContent.trim()) continue;

            let base64Payload = rawContent.trim();
            let detectedExt = 'jpg';
            const dataUrlMatch = base64Payload.match(/^data:([^;]+);base64,(.+)$/i);
            if (dataUrlMatch && dataUrlMatch.length === 3) {
                const extMatch = dataUrlMatch[1].match(/\/(png|jpg|jpeg|webp|svg\+xml|svg|gif)/i);
                if (extMatch) {
                    const rawExt = extMatch[1].toLowerCase();
                    detectedExt = rawExt === 'svg+xml' ? 'svg' : rawExt;
                }
                base64Payload = dataUrlMatch[2];
            }

            const buffer = Buffer.from(base64Payload, 'base64');
            if (buffer.length === 0) continue;

            const rawName = String(img.name ?? img.filename ?? img.Name ?? '').trim();
            const base = path.basename(rawName).replace(/[^\w.\-() ]+/g, '_');
            let filename = !base || base === '.' || base === '..'
                ? `asset_${Date.now()}_${Math.floor(Math.random() * 1000)}.${detectedExt}`
                : base;
            if (!path.extname(filename)) {
                filename = `${filename}.${detectedExt}`;
            }

            fs.writeFileSync(path.join(assetDir, filename), buffer);
            savedPaths.push(`/api/assets/${filename}`);
        }

        if (list.length > 0 && savedPaths.length === 0) {
            return actionResponse(false, null, "Nessuna immagine valida trovata nel pacchetto.");
        }
        return actionResponse(true, { count: savedPaths.length, paths: savedPaths });
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore caricamento immagini batch");
    }
}

export async function deleteAssetAction(filename: string) {
    try {
        const assetDir = getAssetDir();
        const filePath = path.join(assetDir, filename);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
            return actionResponse({ success: true });
        }
        return actionResponse(null, "File non trovato.");
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function listAssetsAction() {
    try {
        const dir = getAssetDir();
        if (!fs.existsSync(dir)) return actionResponse([]);

        // Garantisce che i preset precaricati siano sempre sincronizzati nella cartella persistente
        const presetFiles = [
            'hero-dnd-bg.jpg',
            'handout-background.jpg',
            'ancient-grimoire-bg.jpg',
            'tavern-board-bg.jpg',
            'card-background.jpg',
            'card-back-magie.jpg',
            'card-back-oggetti.jpg'
        ];
        const candidateSourceDirs = [
            path.join(process.cwd(), 'public'),
            path.resolve('/app', 'public'),
            path.resolve('./public'),
            path.resolve(__dirname, '..', '..', 'public'),
        ];
        presetFiles.forEach(pf => {
            const dest = path.join(dir, pf);
            if (!fs.existsSync(dest)) {
                for (const sd of candidateSourceDirs) {
                    const src = path.join(sd, pf);
                    if (fs.existsSync(src)) {
                        try {
                            fs.copyFileSync(src, dest);
                            break;
                        } catch {}
                    }
                }
            }
        });

        const files = fs.readdirSync(dir);
        const stats = files.map(f => {
            const filePath = path.join(dir, f);
            const s = fs.statSync(filePath);
            return {
                name: f,
                size: s.size,
                createdAt: s.mtime.toISOString(),
                url: `/api/assets/${f}`
            };
        });
        stats.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return actionResponse(stats);
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function catalogHandbookAction(content: string, photoDataUri?: string, selectedModel?: string) {
    try {
        const res = await runAiWithRetry(async (modelName) => {
            return await routeAndCatalogContent({ content, photoDataUri, selectedModel: modelName });
        }, selectedModel, 'import');
        return actionResponse(true, res);
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore catalogazione manuale");
    }
}

export async function analyzeManualQuestAction(campaignId: string, questText: string, selectedModel?: string) {
    'use server';
    try {
        const existingEntities = db.prepare("SELECT name FROM Npc WHERE campaignId = ? UNION SELECT name FROM Monster WHERE campaignId = ? UNION SELECT name FROM MagicItem WHERE campaignId = ?").all(campaignId, campaignId, campaignId) as { name: string }[];
        const characterNames = existingEntities.map(e => e.name);
        const pcRows = db.prepare("SELECT name, sheetData FROM PlayerCharacter WHERE campaignId = ?").all(campaignId) as Array<{ name?: string; sheetData?: string | null }>;
        const pcNameSet = new Set<string>();
        for (const pc of pcRows) {
            if (pc?.name && pc.name.trim()) pcNameSet.add(pc.name.trim().toLowerCase());
            if (pc?.sheetData) {
                try {
                    const parsed = JSON.parse(pc.sheetData);
                    const sheetName = parsed?.header?.characterName;
                    if (typeof sheetName === 'string' && sheetName.trim()) {
                        pcNameSet.add(sheetName.trim().toLowerCase());
                    }
                } catch {}
            }
        }

        const result = await runAiWithRetry(async (modelName) => {
            const extraction = await extractEntitiesFlow({
                storyText: questText,
                existingCharacters: [], // Passiamo vuoto per forzare l'estrazione totale di tutto quello che trova
                selectedModel: modelName
            } as any);
            
            // Se extraction non è un oggetto (es. se Genkit fallisce e ritorna la stringa grezza), proviamo a gestirlo
            if (typeof extraction !== 'object' || extraction === null) {
                console.error("[analyzeManualQuest] Errore: l'estrazione non ha restituito un oggetto valido.", extraction);
                return { sessionOutline: questText, entities: [], xpAward: 100, modelUsed: modelName };
            }

            const entities: any[] = [];
            
            // 1. Estrai Mostri
            extraction?.newMonsters?.forEach((m: any) => {
                entities.push({ name: m.name, type: 'Monster', description: m.description, stats: m });
            });
            
            // 2. Estrai Oggetti Magici
            extraction?.newMagicItems?.forEach((i: any) => {
                entities.push({ name: i.name, type: 'MagicItem', description: i.description, stats: i });
            });
            
            // 3. Estrai Ricompense/Tesori
            extraction?.rewards?.forEach((r: any) => {
                const alreadyFound = entities.some(e => e.name.toLowerCase() === r.name.toLowerCase());
                if (!alreadyFound) {
                    entities.push({ 
                        name: r.name, 
                        type: 'MagicItem', 
                        description: r.description, 
                        stats: { itemType: 'Oggetto/Premio', rarity: 'Comune', properties: r.description } 
                    });
                }
            });
            
            // 4. Estrai PNG (escludendo sempre i PG della campagna)
            const filteredNpcEvents = (extraction?.characterEvents || []).filter((ev: any) => {
                const evName = (ev?.name || '').trim().toLowerCase();
                return evName.length > 0 && !pcNameSet.has(evName);
            });
            filteredNpcEvents.forEach((ev: any) => {
                const alreadyFound = entities.some(e => e.name.toLowerCase() === ev.name.toLowerCase());
                if (!alreadyFound) {
                    entities.push({ 
                        name: ev.name, 
                        type: 'NPC', 
                        description: ev.event || "Personaggio rilevato nel testo.",
                        stats: { name: ev.name, role: 'Nuovo PNG Rilevato', personality: ev.event, race: 'Umanoide' }
                    });
                }
            });

            const estimatedXp = ((extraction?.newMonsters?.length || 0) * 200) + 
                               (filteredNpcEvents.length * 50) + 
                               ((extraction?.rewards?.length || 0) * 25) +
                               Math.min(500, Math.floor(questText.length / 10));

            return {
                sessionOutline: questText,
                entities,
                xpAward: estimatedXp,
                modelUsed: modelName
            };
        }, selectedModel, 'extraction');

        return actionResponse(true, result);
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore analisi manuale quest");
    }
}