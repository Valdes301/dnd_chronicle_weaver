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
import { suggestStoryMaps as suggestStoryMapsFlow, type SuggestStoryMapsInput } from '@/ai/flows/suggest-story-maps';
import { routeAndCatalogContent } from '@/ai/flows/extractors/catalog-router';
import { generateShop as generateShopFlow } from '@/ai/flows/generate-shop';
import { generateLocation as generateLocationFlow } from '@/ai/flows/generate-location';
import { generateNpc as generateNpcFlow } from '@/ai/flows/generate-npc';
import { generateCombat as generateCombatFlow } from '@/ai/flows/generate-combat';
import { generateTreasure as generateTreasureFlow } from '@/ai/flows/generate-treasure';
import { quickImprov as quickImprovFlow } from '@/ai/flows/quick-improv';
import { generateQuickQuest as generateQuickQuestFlow } from '@/ai/flows/generate-quick-quest';
import type { QuickQuestInput } from '@/lib/quest-types';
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

export async function getAllWorldLocationsAction() {
    try {
        const data = db.prepare("SELECT * FROM WorldLocation ORDER BY updatedAt DESC").all();
        return actionResponse(data);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function saveWorldLocation(data: any) {
    try {
        const id = data.id || randomUUID();
        const now = new Date().toISOString();
        const campaignId = ensureValidCampaignId(data.campaignId);
        const locCols = getTableCols('WorldLocation');

        let normalizedDetails: string;
        if (typeof data.details === 'string') {
            try {
                const parsed = JSON.parse(data.details);
                if (parsed && typeof parsed === 'object') {
                    normalizedDetails = JSON.stringify({
                        title: parsed.title || data.name || 'Luogo',
                        sight: parsed.sight || '',
                        sound: parsed.sound || '',
                        smell: parsed.smell || '',
                        pointsOfInterest: Array.isArray(parsed.pointsOfInterest) ? parsed.pointsOfInterest : [],
                        secret: parsed.secret || '',
                        ...(parsed.mapSvg ? { mapSvg: parsed.mapSvg } : {}),
                    });
                } else {
                    throw new Error('Not an object');
                }
            } catch {
                normalizedDetails = JSON.stringify({
                    title: data.name || 'Luogo',
                    sight: data.details || data.atmosphere || '',
                    sound: '',
                    smell: '',
                    pointsOfInterest: [],
                    secret: ''
                });
            }
        } else if (data.details && typeof data.details === 'object') {
            normalizedDetails = JSON.stringify({
                title: data.details.title || data.name || 'Luogo',
                sight: data.details.sight || '',
                sound: data.details.sound || '',
                smell: data.details.smell || '',
                pointsOfInterest: Array.isArray(data.details.pointsOfInterest) ? data.details.pointsOfInterest : [],
                secret: data.details.secret || '',
                ...(data.details.mapSvg ? { mapSvg: data.details.mapSvg } : {}),
            });
        } else {
            normalizedDetails = JSON.stringify({
                title: data.name || 'Luogo',
                sight: data.atmosphere || '',
                sound: '',
                smell: '',
                pointsOfInterest: [],
                secret: ''
            });
        }

        const d: Record<string, any> = {
            id,
            campaignId,
            name: (data.name || 'Nuovo Luogo').trim(),
            scale: data.scale || 'Locale',
            style: data.style || 'Fantasy',
            atmosphere: data.atmosphere || 'Misteriosa',
            details: normalizedDetails,
            createdAt: data.createdAt || now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => locCols.includes(c.toLowerCase()));
        const placeholders = insertCols.map(() => '?').join(',');
        const updateSet = insertCols.filter(c => !['id', 'name', 'campaignid', 'createdat'].includes(c.toLowerCase())).map(c => `${c}=excluded.${c}`).join(', ');
        db.prepare(`INSERT INTO WorldLocation (${insertCols.join(',')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`).run(...insertCols.map(c => d[c]));
        return actionResponse({ id });
    } catch (e: any) { return actionResponse(null, e?.message || "Errore salvataggio luogo"); }
}

export async function deleteWorldLocation(id: string) {
    try {
        db.prepare("DELETE FROM WorldLocation WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function getWorldLocationsAction(campaignId: string) {
    'use server';
    try {
        const locations = db.prepare("SELECT * FROM WorldLocation WHERE campaignId = ? ORDER BY name ASC").all(campaignId);
        return actionResponse(locations);
    } catch (e: any) {
        console.error("Errore in getWorldLocationsAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function generateLocationAction(input: GenerateLocationInput) {
    try {
        const override = await getSystemOverride('world-gen');
        const data = await runAiWithRetry(() => generateLocationFlow({ ...input, systemOverride: override }), 'WORLD');
        return actionResponse(data);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function generateMapAction(input: GenerateMapInput) {
    try {
        const result = await generateMapFlow(input);
        return actionResponse(result);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function suggestStoryMapsAction(input: SuggestStoryMapsInput) {
    try {
        const res = await suggestStoryMapsFlow(input);
        return actionResponse(res);
    } catch (e: any) { return actionResponse(null, e?.message || 'Errore analisi storia per mappe'); }
}

export async function getCampaignMapsAction(campaignId?: string, sessionId?: string) {
    try {
        if (sessionId) {
            const maps = campaignId
                ? db.prepare("SELECT * FROM CampaignMap WHERE sessionId = ? AND (campaignId = ? OR campaignId = 'system') ORDER BY updatedAt DESC").all(sessionId, campaignId)
                : db.prepare("SELECT * FROM CampaignMap WHERE sessionId = ? ORDER BY updatedAt DESC").all(sessionId);
            return actionResponse(maps);
        }
        const maps = campaignId
            ? db.prepare("SELECT * FROM CampaignMap WHERE campaignId = ? OR campaignId = 'system' ORDER BY updatedAt DESC").all(campaignId)
            : db.prepare("SELECT * FROM CampaignMap ORDER BY updatedAt DESC").all();
        return actionResponse(maps);
    } catch (e: any) { return actionResponse(null, e?.message || 'Errore lettura mappe'); }
}

export async function saveCampaignMapAction(data: {
    id?: string;
    campaignId?: string;
    sessionId?: string | null;
    title?: string;
    category?: string;
    width?: number;
    height?: number;
    projectData: string;
    thumbnailDataUrl?: string | null;
    createdAt?: string;
}) {
    try {
        const id = data.id || randomUUID();
        const now = new Date().toISOString();
        const campaignId = ensureValidCampaignId(data.campaignId);
        const existing = data.id
            ? (db.prepare("SELECT sessionId FROM CampaignMap WHERE id = ?").get(data.id) as { sessionId?: string | null } | undefined)
            : undefined;
        const sessionId = data.sessionId !== undefined ? (data.sessionId || null) : (existing?.sessionId ?? null);
        const title = (data.title || 'Mappa Senza Titolo').trim();
        const category = (data.category || 'Dungeon').trim();
        const width = Number.isFinite(Number(data.width)) ? Math.max(400, Number(data.width)) : 1600;
        const height = Number.isFinite(Number(data.height)) ? Math.max(300, Number(data.height)) : 1120;
        const projectData = typeof data.projectData === 'string' ? data.projectData : JSON.stringify(data.projectData || {});
        const thumbnailDataUrl = data.thumbnailDataUrl || null;
        const createdAt = data.createdAt || now;

        db.prepare(`
            INSERT INTO CampaignMap (id, campaignId, sessionId, title, category, width, height, projectData, thumbnailDataUrl, createdAt, updatedAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                sessionId = excluded.sessionId,
                title = excluded.title,
                category = excluded.category,
                width = excluded.width,
                height = excluded.height,
                projectData = excluded.projectData,
                thumbnailDataUrl = excluded.thumbnailDataUrl,
                updatedAt = excluded.updatedAt
        `).run(id, campaignId, sessionId, title, category, width, height, projectData, thumbnailDataUrl, createdAt, now);

        const saved = db.prepare("SELECT * FROM CampaignMap WHERE id = ?").get(id);
        return actionResponse(saved);
    } catch (e: any) { return actionResponse(null, e?.message || 'Errore salvataggio mappa'); }
}

export async function linkCampaignMapToSessionAction(mapId: string, sessionId: string | null) {
    try {
        const now = new Date().toISOString();
        db.prepare("UPDATE CampaignMap SET sessionId = ?, updatedAt = ? WHERE id = ?").run(sessionId || null, now, mapId);
        const updated = db.prepare("SELECT * FROM CampaignMap WHERE id = ?").get(mapId);
        return actionResponse(updated || { success: true });
    } catch (e: any) { return actionResponse(null, e?.message || 'Errore collegamento mappa a storia'); }
}

export async function deleteCampaignMapAction(id: string) {
    try {
        db.prepare("DELETE FROM CampaignMap WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e?.message || 'Errore eliminazione mappa'); }
}

export async function generateNpcAction(input: GenerateNpcInput) {
    try {
        const override = await getSystemOverride('npc-gen');
        const data = await runAiWithRetry(() => generateNpcFlow({ ...input, systemOverride: override }), 'WORLD');
        return actionResponse(data);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function getNpcSummary(campaignId: string) {
    try {
        const npcs = db.prepare("SELECT * FROM Npc WHERE campaignId = ? ORDER BY name ASC").all(campaignId) as Npc[];
        const enriched = npcs.map(n => {
            const details = JSON.parse(n.details) as NpcDetails;
            const last = db.prepare(`SELECT e.*, s.session_number as num, s.title FROM CharacterEvent e JOIN Session s ON e.sessionId = s.id WHERE e.characterId = ? AND e.characterType = 'npc' ORDER BY s.session_number DESC, e.order_index DESC LIMIT 1`).get(n.id) as any;
            return { ...n, details, lastEvent: last ? { sessionNumber: last.num, sessionTitle: last.title, eventDescription: last.eventDescription } : null };
        });
        return actionResponse(enriched);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function updateNpcIdentityAction(npcId: string, campaignId: string) {
    try {
        const npc = db.prepare("SELECT * FROM Npc WHERE id = ?").get(npcId) as Npc;
        if (!npc) throw new Error("PNG non trovato.");
        const campaign = db.prepare("SELECT summary FROM Campaign WHERE id = ?").get(campaignId) as { summary: string | null };
        const history = db.prepare(`SELECT e.eventDescription, s.session_number FROM CharacterEvent e JOIN Session s ON e.sessionId = s.id WHERE e.characterId = ? AND e.characterType = 'npc' ORDER BY s.session_number ASC, e.order_index ASC`).all(npcId) as any[];
        const historyText = history.length > 0 ? history.map(h => `Sess ${h.session_number}: ${h.eventDescription}`).join('\n') : "Nessuna azione registrata nelle sessioni finora.";
        const override = await getSystemOverride('npc-gen');
        const data = await runAiWithRetry(() => updateNpcIdentityFlow({ npcName: npc.name, npcRace: npc.race, history: historyText, campaignSummary: campaign.summary || undefined, systemOverride: override }), 'WORLD');
        
        const oldDetails = JSON.parse(npc.details) as any;
        if (oldDetails.imageUrl && oldDetails.imageUrl !== (data as any).imageUrl) {
            deleteAssetFile(oldDetails.imageUrl);
        }

        const npcCols = getTableCols('Npc');
        const hasUpdatedAt = npcCols.includes('updatedat');

        if (hasUpdatedAt) {
            db.prepare(`UPDATE Npc SET name = ?, race = ?, gender = ?, age = ?, status = ?, alignment = ?, details = ?, updatedAt = ? WHERE id = ?`).run(data.name, data.race, data.gender, data.age, data.status, data.alignment, JSON.stringify(data), new Date().toISOString(), npcId);
        } else {
            db.prepare(`UPDATE Npc SET name = ?, race = ?, gender = ?, age = ?, status = ?, alignment = ?, details = ? WHERE id = ?`).run(data.name, data.race, data.gender, data.age, data.status, data.alignment, JSON.stringify(data), npcId);
        }
        return actionResponse(data);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function deepNpcElaborationAction(npcId: string, campaignId: string) {
    try {
        const npc = db.prepare("SELECT * FROM Npc WHERE id = ?").get(npcId) as Npc;
        if (!npc) throw new Error("PNG non trovato.");
        const campaign = db.prepare("SELECT setting FROM Campaign WHERE id = ?").get(campaignId) as { setting: string };
        const sessions = db.prepare("SELECT session_number, title, notes FROM Session WHERE campaignId = ? ORDER BY session_number ASC").all(campaignId) as any[];
        const allText = sessions.map(s => `Sessione ${s.session_number}: ${s.title}\n${s.notes}`).join('\n\n---\n\n');
        const override = await getSystemOverride('npc-gen');
        const result = await runAiWithRetry(() => deepNpcElaborationFlow({ npcName: npc.name, npcRace: npc.race, campaignSetting: campaign.setting, allSessionsText: allText, systemOverride: override }), 'WORLD');
        
        const npcCols = getTableCols('Npc');
        const hasUpdatedAt = npcCols.includes('updatedat');
        const charEventCols = getTableCols('CharacterEvent');
        const hasCharEventDate = charEventCols.includes('createdat');
        const hasCharEventOrder = charEventCols.includes('order_index');

        db.transaction(() => {
            const now = new Date().toISOString();
            
            const oldDetails = JSON.parse(npc.details) as any;
            if (oldDetails.imageUrl && oldDetails.imageUrl !== (result.identity as any).imageUrl) {
                deleteAssetFile(oldDetails.imageUrl);
            }

            db.prepare("DELETE FROM CharacterEvent WHERE characterId = ? AND characterType = 'npc'").run(npcId);
            result.events.forEach((ev, idx) => {
                const sess = db.prepare("SELECT id FROM Session WHERE session_number = ? AND campaignId = ?").get(ev.sessionNumber, campaignId) as { id: string };
                if (sess) {
                    const cols = ["id", "characterId", "characterType", "sessionId", "campaignId", "eventDescription"];
                    const vals: any[] = [randomUUID(), npcId, 'npc', sess.id, campaignId, ev.eventDescription];
                    if (hasCharEventOrder) { cols.push("order_index"); vals.push(idx); }
                    if (hasCharEventDate) { cols.push("createdAt"); vals.push(now); }
                    const placeholders = cols.map(() => '?').join(',');
                    db.prepare(`INSERT INTO CharacterEvent (${cols.join(',')}) VALUES (${placeholders})`).run(...vals);
                }
            });
            
            if (hasUpdatedAt) {
                db.prepare(`UPDATE Npc SET name = ?, race = ?, gender = ?, age = ?, status = ?, alignment = ?, details = ?, updatedAt = ? WHERE id = ?`).run(result.identity.name, result.identity.race, result.identity.gender, result.identity.age, result.identity.status, result.identity.alignment, JSON.stringify(result.identity), now, npcId);
            } else {
                db.prepare(`UPDATE Npc SET name = ?, race = ?, gender = ?, age = ?, status = ?, alignment = ?, details = ? WHERE id = ?`).run(result.identity.name, result.identity.race, result.identity.gender, result.identity.age, result.identity.status, result.identity.alignment, JSON.stringify(result.identity), npcId);
            }
        })();
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function saveNpc(data: any) {
    try {
        const id = data.id || randomUUID();
        const now = new Date().toISOString();
        const campaignId = ensureValidCampaignId(data.campaignId);

        let normalizedDetails: string;
        if (typeof data.details === 'string') {
            try {
                const parsed = JSON.parse(data.details);
                normalizedDetails = parsed && typeof parsed === 'object' ? JSON.stringify(parsed) : JSON.stringify({
                    name: data.name || 'PNG',
                    race: data.race || 'Umano',
                    personality: data.details,
                    appearance: '',
                    occupation: '',
                    mannerism: '',
                    secret: '',
                    encounterHook: ''
                });
            } catch {
                normalizedDetails = JSON.stringify({
                    name: data.name || 'PNG',
                    race: data.race || 'Umano',
                    personality: data.details || '',
                    appearance: '',
                    occupation: '',
                    mannerism: '',
                    secret: '',
                    encounterHook: ''
                });
            }
        } else if (data.details && typeof data.details === 'object') {
            normalizedDetails = JSON.stringify(data.details);
        } else {
            normalizedDetails = JSON.stringify({
                name: data.name || 'PNG',
                race: data.race || 'Umano',
                occupation: '',
                appearance: '',
                personality: '',
                mannerism: '',
                secret: '',
                encounterHook: ''
            });
        }

        if (data.id) {
            const npc = db.prepare("SELECT details FROM Npc WHERE id = ?").get(data.id) as { details: string } | undefined;
            if (npc?.details) {
                try {
                    const oldDetails = JSON.parse(npc.details);
                    const newDetails = JSON.parse(normalizedDetails);
                    if (oldDetails?.imageUrl && oldDetails.imageUrl !== newDetails?.imageUrl) {
                        deleteAssetFile(oldDetails.imageUrl);
                    }
                } catch {
                    // Ignora dettagli non JSON esistenti
                }
            }
        }

        const npcCols = getTableCols('Npc');
        const d: Record<string, any> = {
            id,
            campaignId,
            name: (data.name || 'Nuovo PNG').trim(),
            race: data.race || 'Umano',
            gender: data.gender || 'Maschio',
            age: data.age != null ? String(data.age) : 'Adulto',
            status: data.status || 'Normale',
            alignment: data.alignment || 'Neutrale',
            details: normalizedDetails,
            createdAt: data.createdAt || now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => npcCols.includes(c.toLowerCase()));
        const placeholders = insertCols.map(() => '?').join(',');
        const updateSet = insertCols.filter(c => !['id', 'name', 'campaignid', 'createdat'].includes(c.toLowerCase())).map(c => `${c}=excluded.${c}`).join(', ');
        db.prepare(`INSERT INTO Npc (${insertCols.join(',')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`).run(...insertCols.map(c => d[c]));
        return actionResponse({ id });
    } catch (e: any) { return actionResponse(null, e?.message || "Errore salvataggio PNG"); }
}

export async function deleteNpc(id: string) {
    try {
        const npc = db.prepare("SELECT details FROM Npc WHERE id = ?").get(id) as { details: string };
        if (npc) {
            const d = JSON.parse(npc.details);
            deleteAssetFile(d.imageUrl);
        }
        db.prepare("DELETE FROM Npc WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function getCampaignNpcsAction(campaignId: string) {
    'use server';
    try {
        const npcs = db.prepare("SELECT * FROM Npc WHERE campaignId = ? ORDER BY name ASC").all(campaignId);
        return actionResponse(npcs);
    } catch (e: any) {
        console.error("Errore in getCampaignNpcsAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function generateShopAction(input: GenerateShopInput) {
    try {
        const override = await getSystemOverride('shop-gen');
        const data = await runAiWithRetry(() => generateShopFlow({ ...input, systemOverride: override }), 'SHOPS');
        return actionResponse(data);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function saveShop(data: any) {
    try {
        const id = data.id || randomUUID();
        const now = new Date().toISOString();
        const shopCols = getTableCols('Shop');
        const d: Record<string, any> = { id, campaignId: data.campaignId, name: data.name, owner: data.owner, description: data.description, inventory: data.inventory, createdAt: data.createdAt || now, updatedAt: now };
        const insertCols = Object.keys(d).filter(c => shopCols.includes(c.toLowerCase()));
        const placeholders = insertCols.map(() => '?').join(',');
        const updateSet = insertCols.filter(c => !['id', 'name', 'campaignid', 'createdat'].includes(c.toLowerCase())).map(c => `${c}=excluded.${c}`).join(', ');
        db.prepare(`INSERT INTO Shop (${insertCols.join(',')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`).run(...insertCols.map(c => d[c]));
        return actionResponse({ id });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function deleteShop(id: string) {
    try {
        db.prepare("DELETE FROM Shop WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function generateCombatAction(input: GenerateCombatInput) {
    try {
        const override = await getSystemOverride('combat-gen');
        const data = await runAiWithRetry(() => generateCombatFlow({ ...input, systemOverride: override }), 'WORLD');
        return actionResponse(data);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function saveCombat(data: any) {
    try {
        const id = data.id || randomUUID();
        const now = new Date().toISOString();
        const combatCols = getTableCols('Combat');
        const d: Record<string, any> = { id, campaignId: data.campaignId, name: data.name, difficulty: data.difficulty, details: data.details, createdAt: data.createdAt || now, updatedAt: now };
        const insertCols = Object.keys(d).filter(c => combatCols.includes(c.toLowerCase()));
        const placeholders = insertCols.map(() => '?').join(',');
        const updateSet = insertCols.filter(c => !['id', 'name', 'campaignid', 'createdat'].includes(c.toLowerCase())).map(c => `${c}=excluded.${c}`).join(', ');
        db.prepare(`INSERT INTO Combat (${insertCols.join(',')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`).run(...insertCols.map(c => d[c]));
        return actionResponse({ id });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function deleteCombat(id: string) {
    try {
        db.prepare("DELETE FROM Combat WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function generateTreasureAction(input: GenerateTreasureInput) {
    try {
        const override = await getSystemOverride('treasure-gen');
        const data = await generateTreasureFlow({ ...input, systemOverride: override });
        return actionResponse(data);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function quickImprovAction(input: { campaignId: string; question: string; numPlot: number; numWorld: number; numFalse: number; category?: string }) {
    try {
        const homebrewRulesStr = await getActiveHomebrewRulesString(input.campaignId);
        const res = await runAiWithRetry(async (modelName) => {
            return await quickImprovFlow({ ...input, homebrewRulesStr, model: modelName } as any);
        }, undefined, 'world');
        return actionResponse(true, res);
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore Improvvisazione Rapida");
    }
}

export async function generateQuickQuestAction(input: QuickQuestInput) {
    try {
        let campaignName = input.campaignName;
        let campaignSetting = input.campaignSetting;
        let homebrewRulesStr = input.homebrewRulesStr;

        if (input.campaignId) {
            try {
                const camp = db.prepare("SELECT name, setting FROM Campaign WHERE id = ?").get(input.campaignId) as { name?: string; setting?: string } | undefined;
                if (camp) {
                    if (!campaignName && camp.name) campaignName = camp.name;
                    if (!campaignSetting && camp.setting) campaignSetting = camp.setting;
                }
            } catch {}
            if (!homebrewRulesStr) {
                homebrewRulesStr = await getActiveHomebrewRulesString(input.campaignId);
            }
        }

        const res = await runAiWithRetry(async (modelName) => {
            return await generateQuickQuestFlow({
                ...input,
                campaignName,
                campaignSetting,
                homebrewRulesStr,
                selectedModel: modelName,
            });
        }, undefined, 'STORY');

        await logApiUsage('STORY', 'success');
        return actionResponse(true, res);
    } catch (e: any) {
        await logApiUsage('STORY', 'error');
        return actionResponse(false, null, e?.message || "Errore generazione Quest Rapida");
    }
}

export async function saveLetterPreset(name: string, settings: string) {
    try {
        db.prepare("INSERT INTO LetterPreset (id, name, settings) VALUES (?, ?, ?)").run(randomUUID(), name, settings);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function deleteLetterPreset(id: string) {
    try {
        db.prepare("DELETE FROM LetterPreset WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function recordLoreVersion(entryId: string, changeSummary: string = 'Modifica') {
    try {
        const entry = db.prepare("SELECT * FROM LoreEntry WHERE id = ?").get(entryId) as any;
        if (!entry) return null;

        const maxVerRow = db.prepare("SELECT MAX(versionNumber) as maxVer FROM LoreVersion WHERE entryId = ?").get(entryId) as any;
        const nextVer = (maxVerRow?.maxVer || 0) + 1;
        const verId = randomUUID();
        const now = new Date().toISOString();

        db.prepare(`
            INSERT INTO LoreVersion (
                id, entryId, campaignId, versionNumber, title, subtitle, category, content, tags, era, year_dr, changeSummary, createdAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            verId,
            entry.id,
            entry.campaignId,
            nextVer,
            entry.title,
            entry.subtitle || null,
            entry.category,
            entry.content,
            entry.tags || null,
            entry.era || null,
            entry.year_dr || null,
            changeSummary,
            now
        );
        return verId;
    } catch (e) {
        console.error('[recordLoreVersion] Error recording version:', e);
        return null;
    }
}

export async function getLoreVersionsAction(entryId: string) {
    try {
        const rows = db.prepare("SELECT * FROM LoreVersion WHERE entryId = ? ORDER BY versionNumber DESC").all(entryId) as LoreVersion[];
        return actionResponse(rows);
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function rollbackLoreVersionAction(versionId: string) {
    try {
        const version = db.prepare("SELECT * FROM LoreVersion WHERE id = ?").get(versionId) as LoreVersion | undefined;
        if (!version) return actionResponse(null, "Versione storica non trovata.");

        const currentEntry = db.prepare("SELECT * FROM LoreEntry WHERE id = ?").get(version.entryId) as any;
        if (!currentEntry) return actionResponse(null, "Dossier correlato non trovato.");

        // Salva backup dello stato corrente prima del rollback
        await recordLoreVersion(version.entryId, `Backup prima del ripristino alla v${version.versionNumber}`);

        const now = new Date().toISOString();
        db.prepare(`
            UPDATE LoreEntry 
            SET title = ?, subtitle = ?, category = ?, content = ?, tags = ?, era = ?, year_dr = ?, updatedAt = ?
            WHERE id = ?
        `).run(
            version.title,
            version.subtitle || null,
            version.category,
            version.content,
            version.tags || null,
            version.era || null,
            version.year_dr || null,
            now,
            version.entryId
        );

        return actionResponse({ success: true, entryId: version.entryId, restoredVersionNumber: version.versionNumber });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function consolidateLoreEntryAction(entryId: string, instruction?: string) {
    try {
        const entry = db.prepare("SELECT * FROM LoreEntry WHERE id = ?").get(entryId) as any;
        if (!entry) return actionResponse(null, "Dossier non trovato.");

        // Salva snapshot della versione prima del consolidamento
        await recordLoreVersion(entryId, "Snapshot prima del consolidamento e deduplicazione IA");

        const override = await getSystemOverride('lore-gen');
        const res = await runAiWithRetry(() => consolidateAndDeduplicateLore({
            title: entry.title,
            category: entry.category,
            subtitle: entry.subtitle || '',
            content: entry.content,
            tags: entry.tags || '',
            instruction,
            systemOverride: override
        }), 'WORLD');
        await logApiUsage('WORLD', 'success');

        const now = new Date().toISOString();
        db.prepare(`
            UPDATE LoreEntry 
            SET title = ?, category = ?, subtitle = ?, content = ?, tags = ?, era = ?, year_dr = ?, chronology_order = ?, updatedAt = ?
            WHERE id = ?
        `).run(
            res.title,
            res.category,
            res.subtitle || null,
            res.content,
            res.tags || null,
            res.era || null,
            res.year_dr || null,
            res.chronology_order ?? 0,
            now,
            entryId
        );

        // Registra nuova versione post-consolidamento
        await recordLoreVersion(entryId, "Consolidamento, Deduplicazione e Riordino Cronologico IA");

        return actionResponse(res);
    } catch (e: any) {
        await logApiUsage('WORLD', 'error');
        return actionResponse(null, e.message);
    }
}

export async function createLoreNoteAction(campaignId: string, content: string, title?: string) {
    try {
        if (!content.trim()) return actionResponse(null, "Il testo della nota non può essere vuoto.");
        const id = randomUUID();
        const now = new Date().toISOString();
        const safeTitle = formatTitleOrTag(title) || `Nota #${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
        const formattedContent = formatNarrativeText(content);

        db.prepare(`
            INSERT INTO LoreEntry (id, campaignId, title, category, content, status, createdAt, updatedAt)
            VALUES (?, ?, ?, 'generale', ?, 'inbox', ?, ?)
        `).run(id, campaignId, safeTitle, formattedContent, now, now);

        return actionResponse({ id, title: safeTitle, content: formattedContent });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function deleteLoreNoteAction(id: string) {
    try {
        db.prepare("DELETE FROM LoreEntry WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function synthesizeInboxAction(campaignId: string) {
    try {
        const inboxNotes = db.prepare("SELECT * FROM LoreEntry WHERE campaignId = ? AND status = 'inbox'").all(campaignId) as any[];
        if (inboxNotes.length === 0) {
            return actionResponse(null, "Nessuna nota grezza nell'Inbox da sintetizzare.");
        }

        const canonicalEntries = db.prepare("SELECT id, title, category, content FROM LoreEntry WHERE campaignId = ? AND (status = 'canonical' OR status IS NULL)").all(campaignId) as any[];

        const plan = await runAiWithRetry(() => synthesizeInboxNotes(
            inboxNotes.map(n => ({ id: n.id, content: `${n.title ? n.title + ': ' : ''}${n.content}` })),
            canonicalEntries
        ), 'WORLD');
        await logApiUsage('WORLD', 'success');

        const now = new Date().toISOString();
        let newCount = 0;
        let updateCount = 0;

        for (const act of plan.actions) {
            if (act.actionType === 'update' && act.targetEntryId) {
                // Record snapshot before update
                await recordLoreVersion(act.targetEntryId, `Fusione note inbox: ${act.changeSummary}`);
                db.prepare(`
                    UPDATE LoreEntry 
                    SET title = ?, category = ?, subtitle = ?, content = ?, tags = ?, era = ?, year_dr = ?, chronology_order = ?, updatedAt = ?
                    WHERE id = ?
                `).run(
                    act.title,
                    act.category,
                    act.subtitle || null,
                    act.content,
                    act.tags || null,
                    act.era || null,
                    act.year_dr || null,
                    act.chronology_order ?? 0,
                    now,
                    act.targetEntryId
                );
                updateCount++;
            } else {
                const newId = randomUUID();
                db.prepare(`
                    INSERT INTO LoreEntry (id, campaignId, title, category, subtitle, content, tags, era, year_dr, chronology_order, status, createdAt, updatedAt)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'canonical', ?, ?)
                `).run(
                    newId,
                    campaignId,
                    act.title,
                    act.category,
                    act.subtitle || null,
                    act.content,
                    act.tags || null,
                    act.era || null,
                    act.year_dr || null,
                    act.chronology_order ?? 0,
                    now,
                    now
                );
                await recordLoreVersion(newId, `Creazione da sintesi note: ${act.changeSummary}`);
                newCount++;
            }
        }

        // Clean up processed inbox notes
        db.prepare("DELETE FROM LoreEntry WHERE campaignId = ? AND status = 'inbox'").run(campaignId);

        return actionResponse({
            success: true,
            planSummary: plan.planSummary,
            newCount,
            updateCount,
            processedNotesCount: inboxNotes.length
        });
    } catch (e: any) {
        await logApiUsage('WORLD', 'error');
        return actionResponse(null, e.message);
    }
}

export async function extractLoreAction(input: { rawText?: string; youtubeUrl?: string; promptInstruction?: string; campaignId?: string }) {
    try {
        const res = await runAiWithRetry(async (modelName) => {
            return await extractLore({ ...input, model: modelName } as any);
        }, undefined, 'world');
        return actionResponse(true, res);
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore estrazione lore");
    }
}

export async function expandLoreAction(entryId: string, instruction: string) {
    try {
        const entry = db.prepare("SELECT * FROM LoreEntry WHERE id = ?").get(entryId) as any;
        if (!entry) return actionResponse(null, "Dossier non trovato.");
        
        // Salva versione storica prima di espandere
        await recordLoreVersion(entryId, `Espansione IA: "${instruction.slice(0, 40)}..."`);

        const override = await getSystemOverride('lore-gen');
        const res = await runAiWithRetry(() => expandLore({
            title: entry.title,
            category: entry.category,
            currentContent: entry.content,
            instruction,
            sourceUrl: entry.sourceUrl,
            systemOverride: override
        }), 'WORLD');
        await logApiUsage('WORLD', 'success');

        const now = new Date().toISOString();
        db.prepare("UPDATE LoreEntry SET content = ?, updatedAt = ? WHERE id = ?").run(res.content, now, entryId);
        return actionResponse({ success: true, content: res.content });
    } catch (e: any) {
        await logApiUsage('WORLD', 'error');
        return actionResponse(null, e.message);
    }
}

export async function refineLoreDraftAction(input: { title: string; subtitle?: string; category: 'citta' | 'storia' | 'personaggio' | 'fazione' | 'generale'; content: string; tags?: string; instruction: string; sourceUrl?: string; campaignId?: string; }) {
    try {
        const res = await runAiWithRetry(async (modelName) => {
            return await refineLoreDraft({ ...input, model: modelName } as any);
        }, undefined, 'world');
        return actionResponse(true, res);
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore raffinamento bozza lore");
    }
}

export async function saveLoreEntry(data: any) {
    try {
        const id = data.id || randomUUID();
        const now = new Date().toISOString();

        // Se l'entry esiste già ed è in modifica, registra una versione storica
        if (data.id) {
            await recordLoreVersion(data.id, data.changeSummary || "Modifica manuale del DM");
        }

        const cols = getTableCols('LoreEntry');
        const d: Record<string, any> = {
            id,
            campaignId: data.campaignId,
            title: formatTitleOrTag(data.title),
            category: data.category || 'generale',
            subtitle: formatTitleOrTag(data.subtitle) || '',
            content: formatNarrativeText(data.content) || '',
            tags: formatTitleOrTag(data.tags) || '',
            sourceUrl: data.sourceUrl || '',
            era: data.era || null,
            year_dr: data.year_dr || null,
            chronology_order: data.chronology_order ?? 0,
            status: data.status || 'canonical',
            createdAt: data.createdAt || now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => cols.includes(c.toLowerCase()));
        const placeholders = insertCols.map(() => '?').join(',');
        const updateSet = insertCols.filter(c => !['id', 'campaignid', 'createdat'].includes(c.toLowerCase())).map(c => `${c}=excluded.${c}`).join(', ');
        db.prepare(`INSERT INTO LoreEntry (${insertCols.join(',')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`).run(...insertCols.map(c => d[c]));

        // Se è nuova entry, registra la versione v1 iniziale
        if (!data.id) {
            await recordLoreVersion(id, "Creazione iniziale del dossier");
        }

        return actionResponse({ id });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function deleteLoreEntry(id: string) {
    try {
        db.prepare("DELETE FROM LoreEntry WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function toggleItemPossession(campaignId: string, itemName: string) {
    try {
        const existing = db.prepare("SELECT * FROM PossessedItems WHERE campaignId = ? AND itemName = ?").get(campaignId, itemName);
        if (existing) db.prepare("DELETE FROM PossessedItems WHERE campaignId = ? AND itemName = ?").run(campaignId, itemName);
        else db.prepare("INSERT INTO PossessedItems (campaignId, itemName) VALUES (?, ?)").run(campaignId, itemName);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}