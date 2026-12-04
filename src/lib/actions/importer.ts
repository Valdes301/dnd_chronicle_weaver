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
                const genAi = getGenAI();
                const model = getActiveFlashModel();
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
                const genAi = getGenAI();
                const model = getActiveFlashModel();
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
        let relinkedCount = 0;
        db.transaction(() => {
            const pcs = db.prepare("SELECT id, name, imageUrl FROM PlayerCharacter").all() as any[];
            for (const pc of pcs) {
                let currentUrl = pc.imageUrl;
                if (!currentUrl) {
                    const match = files.find(f => f.toLowerCase().startsWith(pc.name.toLowerCase().replace(/\s+/g, '_')));
                    if (match) {
                        db.prepare("UPDATE PlayerCharacter SET imageUrl = ? WHERE id = ?").run(`/api/assets/${match}`, pc.id);
                        relinkedCount++;
                    }
                } else if (!currentUrl.startsWith('/api/assets/')) {
                    const parts = currentUrl.split(/[/\\]/);
                    const fileName = parts[parts.length - 1];
                    if (files.includes(fileName)) {
                        db.prepare("UPDATE PlayerCharacter SET imageUrl = ? WHERE id = ?").run(`/api/assets/${fileName}`, pc.id);
                        relinkedCount++;
                    }
                }
            }
            const npcs = db.prepare("SELECT id, name, details FROM Npc").all() as any[];
            for (const npc of npcs) {
                const details = JSON.parse(npc.details) as NpcDetails;
                let currentUrl = details.imageUrl;
                let updated = false;
                if (!currentUrl) {
                    const match = files.find(f => f.toLowerCase().startsWith(npc.name.toLowerCase().replace(/\s+/g, '_')));
                    if (match) {
                        details.imageUrl = `/api/assets/${match}`;
                        updated = true;
                    }
                } else if (currentUrl && !currentUrl.startsWith('/api/assets/')) {
                    const parts = currentUrl.split(/[/\\]/);
                    const fileName = parts[parts.length - 1];
                    if (files.includes(fileName)) {
                        details.imageUrl = `/api/assets/${fileName}`;
                        updated = true;
                    }
                }
                if (updated) {
                    db.prepare("UPDATE Npc SET details = ? WHERE id = ?").run(JSON.stringify(details), npc.id);
                    relinkedCount++;
                }
            }
            const items = db.prepare("SELECT id, name, imageUrl FROM MagicItem").all() as any[];
            for (const it of items) {
                if (it.imageUrl && !it.imageUrl.startsWith('/api/assets/')) {
                    const parts = it.imageUrl.split(/[/\\]/);
                    const fileName = parts[parts.length - 1];
                    if (files.includes(fileName)) {
                        db.prepare("UPDATE MagicItem SET imageUrl = ? WHERE id = ?").run(`/api/assets/${fileName}`, it.id);
                    }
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

export async function uploadBatchImages(images: { name: string; content: string }[]) {
    try {
        const savedPaths: string[] = [];
        for (const img of images) {
            const path = saveBase64ImageDirectly(img.content, img.name);
            if (path) savedPaths.push(path);
        }
        return actionResponse(true, { paths: savedPaths });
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
            
            // 4. Estrai PNG
            extraction?.characterEvents?.forEach((ev: any) => {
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
                               ((extraction?.characterEvents?.length || 0) * 50) + 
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