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
import { routeAndCatalogContent } from '@/ai/flows/extractors/catalog-router';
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
import type { Session, CampaignWithRelations, Campaign, MagicItem, Monster, PlayerCharacter, Spell, Skill, LetterPreset, Shop, WorldLocation, Npc, NpcDetails, Combat, CombatDetails, GenerateCombatInput, GenerateNpcInput, GenerateShopInput, GenerateLocationInput, Reward, GenerateTreasureInput, CharacterEvent, StoryArc, HomebrewRule, ApiStats, LoreEntry, LoreVersion, GranularQuestConfig, PcXpAward, ExistenceConflictResult, BulkImportPayload } from '@/lib/types';
import type { GenerateNextSessionInput } from '@/lib/quest-types';
import { getLevelFromXp, resolvePcLevelAndXp } from '@/lib/dnd5e-xp';
import { calcProficiencyBonus } from '@/lib/character-sheet-types';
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

export async function createCampaign(data: { name: string; setting: string; description?: string | null; }) {
    try {
        const id = randomUUID();
        const arcId = randomUUID();
        const now = new Date().toISOString();
        db.transaction(() => {
            db.prepare("INSERT INTO Campaign (id, name, setting, description, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)").run(id, data.name, data.setting, data.description || '', now, now);
            db.prepare("INSERT INTO StoryArc (id, campaignId, title, summary, status, order_index, createdAt, updatedAt) VALUES (?, ?, ?, NULL, 'active', 0, ?, ?)").run(arcId, id, 'Atto I', now, now);
        })();
        return actionResponse(true, { id, ...data });
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore durante la creazione della campagna");
    }
}

export async function updateCampaignInfo(campaignId: string, name: string, setting: string) {
    try {
        const campaignCols = getTableCols('Campaign');
        const hasUpdatedAt = campaignCols.includes('updatedat');
        if (hasUpdatedAt) {
            db.prepare("UPDATE Campaign SET name = ?, setting = ?, updatedAt = ? WHERE id = ?").run(name, setting, new Date().toISOString(), campaignId);
        } else {
            db.prepare("UPDATE Campaign SET name = ?, setting = ? WHERE id = ?").run(name, setting, campaignId);
        }
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function deleteCampaign(campaignId: string) {
    try {
        const pcs = db.prepare("SELECT imageUrl FROM PlayerCharacter WHERE campaignId = ?").all(campaignId) as { imageUrl: string }[];
        pcs.forEach(pc => deleteAssetFile(pc.imageUrl));
        
        const npcs = db.prepare("SELECT details FROM Npc WHERE campaignId = ?").all(campaignId) as { details: string }[];
        npcs.forEach(npc => {
            const d = JSON.parse(npc.details);
            deleteAssetFile(d.imageUrl);
        });

        const items = db.prepare("SELECT imageUrl FROM MagicItem WHERE campaignId = ?").all(campaignId) as { imageUrl: string }[];
        items.forEach(i => deleteAssetFile(i.imageUrl));

        const monsters = db.prepare("SELECT imageUrl FROM Monster WHERE campaignId = ?").all(campaignId) as { imageUrl: string }[];
        monsters.forEach(m => deleteAssetFile(m.imageUrl));

        db.prepare("DELETE FROM Campaign WHERE id = ?").run(campaignId);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function getStoryArcs(campaignId: string) {
    try {
        const arcs = db.prepare("SELECT * FROM StoryArc WHERE campaignId = ? ORDER BY order_index ASC, createdAt ASC").all(campaignId) as StoryArc[];
        return actionResponse(arcs);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function updateStoryArc(arcId: string, title: string, summary: string, worldImpact: string) {
    try {
        db.prepare("UPDATE StoryArc SET title = ?, summary = ?, world_impact = ?, updatedAt = ? WHERE id = ?").run(title, summary, worldImpact, new Date().toISOString(), arcId);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function deleteStoryArc(arcId: string) {
    try {
        const arc = db.prepare("SELECT * FROM StoryArc WHERE id = ?").get(arcId) as StoryArc;
        if (!arc) throw new Error("Arco non trovato.");
        const campaignId = arc.campaignId;
        const now = new Date().toISOString();
        const campaignCols = getTableCols('Campaign');
        const hasCampaignUpdatedAt = campaignCols.includes('updatedat');

        db.transaction(() => {
            if (arc.status === 'active') {
                db.prepare("UPDATE StoryArc SET summary = NULL, world_impact = NULL, updatedAt = ? WHERE id = ?").run(now, arcId);
                db.prepare("UPDATE Session SET is_summarized = 0, updatedAt = ? WHERE arcId = ?").run(now, arcId);
                if (hasCampaignUpdatedAt) {
                    db.prepare("UPDATE Campaign SET summary = NULL, updatedAt = ? WHERE id = ?").run(now, campaignId);
                } else {
                    db.prepare("UPDATE Campaign SET summary = NULL WHERE id = ?").run(campaignId);
                }
            } else {
                const activeArc = db.prepare("SELECT id FROM StoryArc WHERE campaignId = ? AND status = 'active'").get(campaignId) as { id: string };
                if (activeArc) db.prepare("UPDATE Session SET arcId = ?, is_archived = 0, is_summarized = 0, updatedAt = ? WHERE arcId = ?").run(activeArc.id, now, arcId);
                db.prepare("DELETE FROM StoryArc WHERE id = ?").run(arcId);
            }
            const allRemaining = db.prepare("SELECT title, summary, world_impact FROM StoryArc WHERE campaignId = ? AND status = 'archived' AND summary IS NOT NULL ORDER BY order_index ASC").all(campaignId) as any[];
            const newCompendium = allRemaining.length > 0 ? allRemaining.map(a => `### ${a.title}\n${a.summary}\n\n**Impatto:**\n${a.world_impact || 'Nessuna nota.'}`).join('\n\n---\n\n') : null;
            if (hasCampaignUpdatedAt) {
                db.prepare("UPDATE Campaign SET global_compendium = ?, updatedAt = ? WHERE id = ?").run(newCompendium, now, campaignId);
            } else {
                db.prepare("UPDATE Campaign SET global_compendium = ? WHERE id = ?").run(newCompendium, campaignId);
            }
        })();
        return actionResponse({ success: true });
    } catch (error: any) { return actionResponse(null, error.message); }
}

export async function updateActiveArcInfo(campaignId: string, arcId: string, title: string, label: string) {
    try {
        db.transaction(() => {
            db.prepare("UPDATE StoryArc SET title = ? WHERE id = ?").run(title, arcId);
            db.prepare("UPDATE Campaign SET active_arc_label = ? WHERE id = ?").run(label, campaignId);
        })();
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function archiveActiveArc(campaignId: string, arcId: string) {
    try {
        const now = new Date().toISOString();
        const newArcId = randomUUID();
        const campaign = db.prepare("SELECT summary FROM Campaign WHERE id = ?").get(campaignId) as { summary: string | null };
        
        const arcCols = getTableCols('StoryArc');
        const sessCols = getTableCols('Session');
        const campaignCols = getTableCols('Campaign');

        db.transaction(() => {
            // Update StoryArc
            let arcQuery = "UPDATE StoryArc SET status = 'archived', summary = ?";
            const arcParams = [campaign.summary];
            if (arcCols.includes('updatedat')) { arcQuery += ", updatedAt = ?"; arcParams.push(now); }
            arcQuery += " WHERE id = ?"; arcParams.push(arcId);
            db.prepare(arcQuery).run(...arcParams);

            // Update Session
            let sessQuery = "UPDATE Session SET is_archived = 1";
            const sessParams = [];
            if (sessCols.includes('updatedat')) { sessQuery += ", updatedAt = ?"; sessParams.push(now); }
            sessQuery += " WHERE arcId = ?"; sessParams.push(arcId);
            db.prepare(sessQuery).run(...sessParams);

            // Update Campaign
            let campQuery = "UPDATE Campaign SET summary = NULL";
            const campParams: any[] = [];
            if (campaignCols.includes('updatedat')) { campQuery += ", updatedAt = ?"; campParams.push(now); }
            campQuery += " WHERE id = ?"; campParams.push(campaignId);
            db.prepare(campQuery).run(...campParams);

            // Insert New Arc (Adaptive)
            const newArcD: Record<string, any> = { id: newArcId, campaignId, title: 'Nuovo Capitolo', status: 'active', order_index: 1, createdat: now, updatedat: now };
            const insArcCols = Object.keys(newArcD).filter(c => arcCols.includes(c.toLowerCase()));
            db.prepare(`INSERT INTO StoryArc (${insArcCols.join(',')}) VALUES (${insArcCols.map(() => '?').join(',')})`).run(...insArcCols.map(c => newArcD[c]));

            const allArchived = db.prepare("SELECT title, summary, world_impact FROM StoryArc WHERE campaignId = ? AND status = 'archived' AND summary IS NOT NULL ORDER BY order_index ASC").all(campaignId) as any[];
            const newCompendium = allArchived.length > 0 ? allArchived.map(a => `### ${a.title}\n${a.summary}\n\n**Impatto:**\n${a.world_impact || 'Nessuna nota.'}`).join('\n\n---\n\n') : null;
            db.prepare("UPDATE Campaign SET global_compendium = ? WHERE id = ?").run(newCompendium, campaignId);
        })();
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function getArchiveSessions(arcId: string) {
    try {
        const sessions = db.prepare("SELECT * FROM Session WHERE arcId = ? ORDER BY session_number ASC, createdAt ASC").all(arcId) as Session[];
        return actionResponse(sessions);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function confirmSession(sessionData: any, campaignId: string) {
    try {
        const activeArc = db.prepare("SELECT id FROM StoryArc WHERE campaignId = ? AND status = 'active'").get(campaignId) as { id: string };
        const id = randomUUID();
        const now = new Date().toISOString();
        
        const cols = getTableCols('Session');
        const data: Record<string, any> = {
            id,
            session_number: sessionData.session_number,
            title: formatTitleOrTag(sessionData.title) || `Sessione ${sessionData.session_number}`,
            notes: formatNarrativeText(sessionData.notes),
            xp_award: sessionData.xp_award || 0,
            source: sessionData.source,
            campaignId,
            arcId: activeArc?.id || null,
            createdAt: now,
            updatedAt: now,
            is_read: 0,
            loot_scanned: 0,
            is_archived: 0,
            is_summarized: 0
        };

        const insertCols = Object.keys(data).filter(c => cols.includes(c.toLowerCase()));
        const placeholders = insertCols.map(() => '?').join(',');
        const values = insertCols.map(c => data[c]);

        db.prepare(`INSERT INTO Session (${insertCols.join(',')}) VALUES (${placeholders})`).run(...values);
        
        // Auto-Linking: colleghiamo subito PNG, Oggetti e Mostri citati nelle note
        if (data.notes) {
            await linkExistingQuestsToEntitiesAction(campaignId, id);
        }

        return actionResponse(data as Session);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function createSession(sessionData: any) {
    try {
        const campaignId = sessionData.campaignId;
        if (!campaignId) throw new Error("campaignId mancante.");
        return await confirmSession(sessionData, campaignId);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function importSession(notes: string, title: string, campaignId: string, session_number: number) {
    try {
        const activeArc = db.prepare("SELECT id FROM StoryArc WHERE campaignId = ? AND status = 'active'").get(campaignId) as { id: string };
        const id = randomUUID();
        const now = new Date().toISOString();
        
        const cols = getTableCols('Session');
        const data: Record<string, any> = {
            id,
            session_number,
            title: formatTitleOrTag(title) || `Sessione ${session_number}`,
            notes: formatNarrativeText(notes),
            source: 'imported',
            campaignId,
            arcId: activeArc?.id || null,
            createdAt: now,
            updatedAt: now,
            is_read: 0,
            loot_scanned: 0,
            is_archived: 0,
            is_summarized: 0
        };

        const insertCols = Object.keys(data).filter(c => cols.includes(c.toLowerCase()));
        const placeholders = insertCols.map(() => '?').join(',');
        const values = insertCols.map(c => data[c]);

        db.prepare(`INSERT INTO Session (${insertCols.join(',')}) VALUES (${placeholders})`).run(...values);
        
        // Auto-Linking: colleghiamo subito PNG, Oggetti e Mostri citati nelle note
        if (data.notes) {
            await linkExistingQuestsToEntitiesAction(campaignId, id);
        }

        return actionResponse({ success: true, ...data } as any);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function generateNextSession(campaign: CampaignWithRelations, recentSessions: Session[], prompt: string, modification?: { storyToModify: string; request: string }) {
    try {
        const homebrewRulesStr = await getActiveHomebrewRulesString(campaign.id);
        const pcsFormatted = (campaign.playerCharacters || []).map(pc => `- **${pc.name}**: Livello ${pc.level || 1} ${pc.race || ''} ${pc.class || ''}${pc.archetype ? ` (${pc.archetype})` : ''}`).join('\n') || 'Gruppo di avventurieri (Livello 3)';
        const sessionsFormatted = (recentSessions || []).slice(-3).map(s => `Sessione ${s.session_number}: ${s.title}\n${(s.notes || '').slice(0, 300)}`).join('\n\n');

        const input: GenerateNextSessionInput = {
            campaignName: campaign.name,
            campaignSetting: campaign.setting,
            campaignSummary: campaign.summary || undefined,
            recentSessionsSummary: sessionsFormatted || undefined,
            playerCharacters: pcsFormatted,
            customPrompt: prompt,
            storyToModify: modification?.storyToModify,
            modificationRequest: modification?.request,
            homebrewRules: homebrewRulesStr || undefined,
        };

        const res = await runAiWithRetry(async (modelName) => {
            return await generateNextSessionFlow({ ...input, selectedModel: modelName });
        }, undefined, 'story');
        return actionResponse(true, res);
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore generazione sessione");
    }
}

export async function updateSessionMetadata(sessionId: string, title: string, num: number) {
    try {
        const cols = getTableCols('Session');
        const now = new Date().toISOString();
        let query = "UPDATE Session SET title = ?, session_number = ?";
        const params = [title, num];
        if (cols.includes('updatedat')) {
            query += ", updatedAt = ?";
            params.push(now);
        }
        query += " WHERE id = ?";
        params.push(sessionId);
        db.prepare(query).run(...params);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function updateSessionTitle(sessionId: string, title: string) {
    try {
        const cols = getTableCols('Session');
        let query = "UPDATE Session SET title = ?";
        const params = [title];
        if (cols.includes('updatedat')) {
            query += ", updatedAt = ?";
            params.push(new Date().toISOString());
        }
        query += " WHERE id = ?";
        params.push(sessionId);
        db.prepare(query).run(...params);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function updateSessionNumber(sessionId: string, num: number) {
    try {
        const cols = getTableCols('Session');
        let query = "UPDATE Session SET session_number = ?";
        const params: any[] = [num];
        if (cols.includes('updatedat')) {
            query += ", updatedAt = ?";
            params.push(new Date().toISOString());
        }
        query += " WHERE id = ?";
        params.push(sessionId);
        db.prepare(query).run(...params);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function updateSessionNotes(sessionId: string, newNotes: string) {
    try {
        const formattedNotes = formatNarrativeText(newNotes);
        const cols = getTableCols('Session');
        let query = "UPDATE Session SET notes = ?";
        const params = [formattedNotes];
        if (cols.includes('updatedat')) {
            query += ", updatedAt = ?";
            params.push(new Date().toISOString());
        }
        query += " WHERE id = ?";
        params.push(sessionId);
        db.prepare(query).run(...params);

        // Auto-Linking: aggiorniamo i link dato che le note sono cambiate
        const sess = db.prepare("SELECT campaignId FROM Session WHERE id = ?").get(sessionId) as { campaignId: string };
        if (sess) {
            await linkExistingQuestsToEntitiesAction(sess.campaignId, sessionId);
        }

        return actionResponse({ success: true, notes: formattedNotes });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function updateSessionXp(sessionId: string, xp: number) {
    try {
        const cols = getTableCols('Session');
        let query = "UPDATE Session SET xp_award = ?";
        const params: any[] = [xp];
        if (cols.includes('updatedat')) {
            query += ", updatedAt = ?";
            params.push(new Date().toISOString());
        }
        query += " WHERE id = ?";
        params.push(sessionId);
        db.prepare(query).run(...params);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function toggleSessionReadStatus(sessionId: string) {
    try {
        const cols = getTableCols('Session');
        let query = "UPDATE Session SET is_read = NOT is_read";
        const params = [];
        if (cols.includes('updatedat')) {
            query += ", updatedAt = ?";
            params.push(new Date().toISOString());
        }
        query += " WHERE id = ?";
        params.push(sessionId);
        db.prepare(query).run(...params);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function deleteSession(sessionId: string) {
    try {
        db.prepare("DELETE FROM Session WHERE id = ?").run(sessionId);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function reorderSessions(orderedIds: string[]) {
    try {
        const placeholders = orderedIds.map(() => '?').join(',');
        const sessions = db.prepare(`SELECT id, session_number FROM Session WHERE id IN (${placeholders})`).all(...orderedIds) as { id: string, session_number: number }[];
        const sortedNumbers = sessions.map(s => s.session_number).sort((a, b) => a - b);
        db.transaction(() => {
            const now = new Date().toISOString();
            const cols = getTableCols('Session');
            const hasUpdatedAt = cols.includes('updatedat');
            let query = "UPDATE Session SET session_number = ?";
            if (hasUpdatedAt) query += ", updatedAt = ?";
            query += " WHERE id = ?";
            const updateStmt = db.prepare(query);
            orderedIds.forEach((id, idx) => {
                const params: any[] = [sortedNumbers[idx]];
                if (hasUpdatedAt) params.push(now);
                params.push(id);
                updateStmt.run(...params);
            });
        })();
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function resyncSessionNumbers(campaignId: string) {
    try {
        const sessions = db.prepare("SELECT id FROM Session WHERE campaignId = ? ORDER BY session_number ASC, createdAt ASC").all(campaignId) as { id: string }[];
        db.transaction(() => {
            const updateStmt = db.prepare("UPDATE Session SET session_number = ? WHERE id = ?");
            sessions.forEach((s, idx) => updateStmt.run(idx + 1, s.id));
        })();
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function archiveSingleSession(sessionId: string) {
    try {
        const now = new Date().toISOString();
        const cols = getTableCols('Session');
        let query = "UPDATE Session SET is_archived = 1";
        const params = [];
        if (cols.includes('updatedat')) {
            query += ", updatedAt = ?";
            params.push(now);
        }
        query += " WHERE id = ?";
        params.push(sessionId);
        db.prepare(query).run(...params);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

function getCampaignPcNameSet(campaignId: string): Set<string> {
    const names = new Set<string>();
    const pcs = db.prepare("SELECT name, sheetData FROM PlayerCharacter WHERE campaignId = ?").all(campaignId) as Array<{ name?: string; sheetData?: string | null }>;
    for (const pc of pcs) {
        if (pc?.name && pc.name.trim()) {
            names.add(pc.name.trim().toLowerCase());
        }
        if (pc?.sheetData) {
            try {
                const parsed = JSON.parse(pc.sheetData);
                const sheetName = parsed?.header?.characterName;
                if (typeof sheetName === 'string' && sheetName.trim()) {
                    names.add(sheetName.trim().toLowerCase());
                }
            } catch {}
        }
    }
    return names;
}

export async function generateGranularQuestAction(config: GranularQuestConfig, modification?: { storyToModify: string; request: string }) {
    try {
        const campaign = db.prepare("SELECT * FROM Campaign WHERE id = ?").get(config.campaignId) as Campaign | undefined;
        const homebrewRulesStr = config.includeHomebrewRules ? await getActiveHomebrewRulesString(config.campaignId) : undefined;

        // 1. Formattazione Personaggi Giocanti (PG) selezionati
        let pcsFormatted = "Party di avventurieri (Livello medio 3-5)";
        if (config.selectedPcs && config.selectedPcs.length > 0) {
            const pcIds = config.selectedPcs.map(p => p.pcId);
            const placeholders = pcIds.map(() => '?').join(',');
            const dbPcs = db.prepare(`SELECT * FROM PlayerCharacter WHERE id IN (${placeholders})`).all(...pcIds) as PlayerCharacter[];
            
            pcsFormatted = config.selectedPcs.map(spc => {
                const dbPc = dbPcs.find(p => p.id === spc.pcId);
                const name = spc.name || dbPc?.name || 'Avventuriero';
                const parts: string[] = [
                    `- **${name}**: ${dbPc ? `Livello ${dbPc.level || 1} ${dbPc.race || ''} ${dbPc.class || ''}${dbPc.archetype ? ` (${dbPc.archetype})` : ''}` : 'Personaggio Giocante'}`
                ];
                if (spc.includeStats && dbPc) {
                    parts.push(`  * Statistiche: CA ${dbPc.armorClass || 10}, PF ${dbPc.hitPoints || 10}, FOR ${dbPc.strength || 10}, DES ${dbPc.dexterity || 10}, COS ${dbPc.constitution || 10}, INT ${dbPc.intelligence || 10}, SAG ${dbPc.wisdom || 10}, CAR ${dbPc.charisma || 10}`);
                }
                if (spc.includeIdeals && dbPc?.ideals) parts.push(`  * Ideali: ${dbPc.ideals}`);
                if (spc.includeBonds && dbPc?.bonds) parts.push(`  * Legami: ${dbPc.bonds}`);
                if (spc.includeFlaws && dbPc?.flaws) parts.push(`  * Difetti: ${dbPc.flaws}`);
                if (spc.includeSpellsAndSkills && dbPc) {
                    if (dbPc.spells) parts.push(`  * Magie: ${dbPc.spells}`);
                    if (dbPc.skills) parts.push(`  * Abilità: ${dbPc.skills}`);
                }
                if (spc.customFocus) parts.push(`  * Focus del Master su questo PG: ${spc.customFocus}`);
                return parts.join('\n');
            }).join('\n\n');
        }

        // 2. Direttive granulari
        const directives: string[] = [];
        if (config.questTitleProposal) directives.push(`- **Proposta Titolo del Master:** "${config.questTitleProposal}"`);
        if (config.narrativeTone) directives.push(`- **Tono Narrativo:** ${config.narrativeTone}`);
        if (config.primaryEncounterType) directives.push(`- **Tipologia di Incontro Primaria:** ${config.primaryEncounterType}`);
        if (config.targetDifficulty) directives.push(`- **Difficoltà Obiettivo:** ${config.targetDifficulty}`);
        if (config.pacingSpeed) directives.push(`- **Ritmo di Gioco:** ${config.pacingSpeed}`);
        if (config.plotTwistLikelihood) directives.push(`- **Intensità Colpo di Scena:** ${config.plotTwistLikelihood}`);
        if (config.specificThreatsOrMonsters) directives.push(`- **Minacce/Mostri Specifici Richiesti:** ${config.specificThreatsOrMonsters}`);

        if (config.selectedNpcs && config.selectedNpcs.length > 0) {
            directives.push(`- **PNG Richiesti nella Quest:**\n` + config.selectedNpcs.map(n => `  * **${n.name}**: Ruolo = ${n.role}${n.customGoal ? ` (Obiettivo personale: ${n.customGoal})` : ''}`).join('\n'));
        }
        if (config.selectedItems && config.selectedItems.length > 0) {
            directives.push(`- **Oggetti Rilevanti nella Quest:**\n` + config.selectedItems.map(i => `  * **${i.name}**: Ruolo = ${i.role}${i.notes ? ` (Note: ${i.notes})` : ''}`).join('\n'));
        }
        if (config.selectedLocations && config.selectedLocations.length > 0) {
            directives.push(`- **Luoghi Selezionati:**\n` + config.selectedLocations.map(l => `  * **${l.name}**: Ruolo = ${l.role}${l.atmosphere ? ` (Atmosfera: ${l.atmosphere})` : ''}`).join('\n'));
        }
        if (config.previousQuestLinks && config.previousQuestLinks.length > 0) {
            directives.push(`- **Agganci a Sessioni Precedenti:**\n` + config.previousQuestLinks.map(q => `  * Sessione ${q.sessionNumber} ("${q.title}"): Collegamento = ${q.linkType}${q.customHookNote ? ` (Nota: ${q.customHookNote})` : ''}`).join('\n'));
        }
        if (config.selectedSpells && config.selectedSpells.length > 0) {
            directives.push(`- **Incantesimi Chiave per Sfide/Enigmi:** ` + config.selectedSpells.map(s => `${s.name} (${s.context})`).join(', '));
        }
        if (config.selectedSkills && config.selectedSkills.length > 0) {
            directives.push(`- **Abilità di Gioco Coinvolte:** ` + config.selectedSkills.map(s => `${s.name} (${s.context})`).join(', '));
        }

        // 3. Dossier di Lore
        let loreContext: string | undefined = undefined;
        if (config.includeGlobalLore) {
            const loreEntries = db.prepare("SELECT title, category, content FROM LoreEntry WHERE campaignId = ? LIMIT 6").all(config.campaignId) as any[];
            if (loreEntries.length > 0) {
                loreContext = loreEntries.map(l => `### ${l.title} (${l.category})\n${(l.content || '').slice(0, 300)}...`).join('\n\n');
            }
        }

        // 4. Sessioni Recenti
        let recentSessionsSummary: string | undefined = undefined;
        if (config.includeRecentSessionsSummary) {
            const recentSessions = db.prepare("SELECT session_number, title, notes FROM Session WHERE campaignId = ? AND is_archived = 0 ORDER BY session_number DESC LIMIT 3").all(config.campaignId) as any[];
            if (recentSessions.length > 0) {
                recentSessionsSummary = recentSessions.reverse().map(s => `Sessione ${s.session_number} (${s.title}): ${(s.notes || '').slice(0, 300)}...`).join('\n\n');
            }
        }

        const activeStoryModel = getAppSetting('model_service_STORY') || getAppSetting('active_ai_model') || 'gemini-4-hydrogen';
        const targetModel = config.selectedModel && config.selectedModel.trim() && config.selectedModel.trim() !== 'gemini-3.8-flash'
            ? config.selectedModel.trim()
            : activeStoryModel;

        const inputPayload: GenerateNextSessionInput = {
            campaignName: campaign?.name || 'Campagna D&D',
            campaignSetting: campaign?.setting || 'Ambientazione Fantasy',
            campaignSummary: (config.includeCampaignSummary && campaign?.summary) ? campaign.summary : undefined,
            recentSessionsSummary,
            loreContext,
            homebrewRules: homebrewRulesStr,
            playerCharacters: pcsFormatted,
            customPrompt: (config.customPrompt || '').trim(),
            storyToModify: modification?.storyToModify,
            modificationRequest: modification?.request,
            granularDirectives: directives.join('\n\n'),
            selectedModel: targetModel,
            config,
        };

        const res = await runAiWithRetry(async (modelName) => {
            return await generateNextSessionFlow({
                ...inputPayload,
                selectedModel: targetModel || modelName
            });
        }, targetModel, 'story');

        const pcNameSet = getCampaignPcNameSet(config.campaignId);
        for (const spc of config.selectedPcs || []) {
            if (spc?.name && spc.name.trim()) pcNameSet.add(spc.name.trim().toLowerCase());
        }
        if (res && Array.isArray(res.entities)) {
            res.entities = res.entities.filter((ent: any) => {
                const rawType = String(ent?.type || '').trim().toUpperCase();
                const entName = String(ent?.name || '').trim().toLowerCase();
                if ((rawType.includes('NPC') || rawType === 'PNG') && entName && pcNameSet.has(entName)) {
                    return false;
                }
                return true;
            });
        }

        return actionResponse(true, res);
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore generazione quest");
    }
}

export async function assignQuestXpToCharacters(campaignId: string, awards: PcXpAward[]) {
    try {
        const pcCols = getTableCols('PlayerCharacter');
        const hasUpdatedAt = pcCols.includes('updatedat');
        const hasXp = pcCols.includes('experiencepoints');
        const hasLevel = pcCols.includes('level');
        const hasSheetData = pcCols.includes('sheetdata');
        const now = new Date().toISOString();

        db.transaction(() => {
            for (const award of awards) {
                if (!award.pcId) continue;

                const pc = db.prepare("SELECT * FROM PlayerCharacter WHERE id = ?").get(award.pcId) as PlayerCharacter | undefined;
                if (!pc) continue;

                const resolvedBefore = resolvePcLevelAndXp(pc);
                const oldLevel = resolvedBefore.level;
                const finalNewXp = Math.max(0, Number(award.totalNewXp) || 0);
                const finalNewLevel = Math.max(
                    oldLevel,
                    Number(award.newLevel) || getLevelFromXp(finalNewXp),
                    getLevelFromXp(finalNewXp)
                );
                const didLevelUp = finalNewLevel > oldLevel;

                let parsed: Record<string, any> = {};
                if (pc.sheetData) {
                    try {
                        parsed = JSON.parse(pc.sheetData) || {};
                    } catch {
                        parsed = {};
                    }
                }
                if (!parsed.header || typeof parsed.header !== 'object') {
                    parsed.header = {
                        characterName: pc.name || '',
                        species: pc.race || '',
                        className: (pc.class || 'RANGER').toUpperCase(),
                        specialization: pc.archetype || '',
                        background: pc.background || '',
                    };
                }
                parsed.header.xp = String(finalNewXp);
                parsed.header.level = finalNewLevel;
                parsed.proficiencyBonus = calcProficiencyBonus(finalNewLevel);
                if (parsed.hitDice && typeof parsed.hitDice === 'object') {
                    parsed.hitDice.total = finalNewLevel;
                }

                if (didLevelUp) {
                    const prevPendingFrom =
                        parsed.pendingLevelUp && typeof parsed.pendingLevelUp.fromLevel === 'number'
                            ? Math.min(parsed.pendingLevelUp.fromLevel, oldLevel)
                            : oldLevel;
                    parsed.pendingLevelUp = {
                        fromLevel: prevPendingFrom,
                        toLevel: finalNewLevel,
                        updatedAt: now,
                    };
                }

                const newSheetData = JSON.stringify(parsed);

                const setClauses: string[] = [];
                const params: any[] = [];

                if (hasXp) {
                    setClauses.push("experiencePoints = ?");
                    params.push(finalNewXp);
                }
                if (hasLevel) {
                    setClauses.push("level = ?");
                    params.push(finalNewLevel);
                }
                if (hasSheetData) {
                    setClauses.push("sheetData = ?");
                    params.push(newSheetData);
                }
                if (hasUpdatedAt) {
                    setClauses.push("updatedAt = ?");
                    params.push(now);
                }

                if (setClauses.length > 0) {
                    const query = `UPDATE PlayerCharacter SET ${setClauses.join(", ")} WHERE id = ?`;
                    params.push(award.pcId);
                    db.prepare(query).run(...params);
                }
            }
        })();

        const updatedPcs = db.prepare("SELECT * FROM PlayerCharacter WHERE campaignId = ? ORDER BY name ASC").all(campaignId) as PlayerCharacter[];
        return actionResponse(updatedPcs);
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function initializeAiSummary(campaignId: string) {
    try {
        const campaign = db.prepare("SELECT * FROM Campaign WHERE id = ?").get(campaignId) as Campaign;
        if (!campaign) throw new Error("Campagna non trovata.");
        const aiResult = await runAiWithRetry(() => initializeCampaignFlow({ campaignName: campaign.name, setting: campaign.setting, description: campaign.description || undefined }), 'STORY');
        const campaignCols = getTableCols('Campaign');
        const hasUpdatedAt = campaignCols.includes('updatedat');
        if (hasUpdatedAt) {
            db.prepare("UPDATE Campaign SET summary = ?, updatedAt = ? WHERE id = ?").run(aiResult.initial_summary, new Date().toISOString(), campaignId);
        } else {
            db.prepare("UPDATE Campaign SET summary = ? WHERE id = ?").run(aiResult.initial_summary, campaignId);
        }
        return actionResponse({ summary: aiResult.initial_summary });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function summarizeCampaign(campaignId: string) {
    try {
        const sessions = db.prepare("SELECT session_number, title, notes FROM Session WHERE campaignId = ? AND is_archived = 0 ORDER BY session_number ASC").all(campaignId) as any[];
        if (sessions.length === 0) return actionResponse({ success: true });
        const history = sessions.map(s => `Sessione ${s.session_number}: ${s.title}\n${s.notes}`).join('\n---\n');
        const override = await getSystemOverride('summary-campaign');
        const result = await runAiWithRetry(() => summarizeCampaignFlow({ campaignHistory: history, systemOverride: override }), 'SUMMARY');
        const campaignCols = getTableCols('Campaign');
        const hasUpdatedAt = campaignCols.includes('updatedat');
        if (hasUpdatedAt) {
            db.prepare("UPDATE Campaign SET summary = ?, updatedAt = ? WHERE id = ?").run(result.summary, new Date().toISOString(), campaignId);
        } else {
            db.prepare("UPDATE Campaign SET summary = ? WHERE id = ?").run(result.summary, campaignId);
        }
        return actionResponse({ success: true });
    } catch (error: any) { return actionResponse(null, error.message); }
}

export async function generateArcSummaryAction(arcId: string, sessionIds: string[]) {
    try {
        const arc = db.prepare("SELECT * FROM StoryArc WHERE id = ?").get(arcId) as StoryArc;
        if (!arc) throw new Error("Arco non trovato.");
        const placeholders = sessionIds.map(() => '?').join(',');
        const sessionsToSummarize = db.prepare(`SELECT session_number, title, notes FROM Session WHERE id IN (${placeholders}) ORDER BY session_number ASC`).all(...sessionIds) as any[];
        const override = await getSystemOverride('summary-arc');
        const result = await runAiWithRetry(() => summarizeArcFlow({ arcTitle: arc.title, existingSummary: arc.summary || undefined, sessions: sessionsToSummarize.map(s => ({ sessionNumber: s.session_number, title: s.title, notes: s.notes || '' })), campaignContext: (db.prepare("SELECT global_compendium FROM Campaign WHERE id = ?").get(arc.campaignId) as any)?.global_compendium || undefined, systemOverride: override }), 'SUMMARY');
        
        const campaignCols = getTableCols('Campaign');
        const hasCampaignUpdatedAt = campaignCols.includes('updatedat');

        db.transaction(() => {
            const now = new Date().toISOString();
            db.prepare("UPDATE StoryArc SET title = ?, summary = ?, world_impact = ?, updatedAt = ? WHERE id = ?").run(result.newTitle, result.summary, result.worldImpact, now, arcId);
            const updateSession = db.prepare("UPDATE Session SET is_summarized = 1, updatedAt = ? WHERE id = ?");
            sessionIds.forEach(id => updateSession.run(now, id));
            
            if (arc.status === 'active') {
                if (hasCampaignUpdatedAt) {
                    db.prepare("UPDATE Campaign SET summary = ?, updatedAt = ? WHERE id = ?").run(result.summary, now, arc.campaignId);
                } else {
                    db.prepare("UPDATE Campaign SET summary = ? WHERE id = ?").run(result.summary, arc.campaignId);
                }
            }
            
            const allArchived = db.prepare("SELECT title, summary, world_impact FROM StoryArc WHERE campaignId = ? AND status = 'archived' AND summary IS NOT NULL ORDER BY order_index ASC").all(arc.campaignId) as any[];
            const newCompendium = allArchived.length > 0 ? allArchived.map(a => `### ${a.title}\n${a.summary}\n\n**Impatto:**\n${a.world_impact || 'Nessuna nota.'}`).join('\n\n---\n\n') : null;
            db.prepare("UPDATE Campaign SET global_compendium = ? WHERE id = ?").run(newCompendium, arc.campaignId);
        })();
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function scanSessionForLoot(sessionId: string) {
    try {
        const session = db.prepare("SELECT * FROM Session WHERE id = ?").get(sessionId) as Session;
        if (!session || !session.notes) throw new Error("Sessione non trovata.");
        const knownCharacters = [...(db.prepare("SELECT name FROM PlayerCharacter WHERE campaignId = ?").all(session.campaignId) as any[]).map(c => c.name), ...(db.prepare("SELECT name FROM Npc WHERE campaignId = ?").all(session.campaignId) as any[]).map(n => n.name)];
        const override = await getSystemOverride('extract-gen');
        const entities = await runAiWithRetry(() => extractEntitiesFlow({ storyText: session.notes!, existingCharacters: knownCharacters, systemOverride: override }), 'EXTRACTION');
        
        db.transaction(() => {
            const now = new Date().toISOString();
            
            // MAGIC ITEMS (ADAPTIVE)
            const magicItemCols = getTableCols('MagicItem');
            const newMagicItems = entities?.newMagicItems || [];
            for (const item of newMagicItems) {
                const d: Record<string, any> = { id: randomUUID(), name: item.name, type: item.type, rarity: item.rarity, attunement: item.attunement || 'No', description: item.description, cost: item.cost || 'N/D', damage: item.damage || '', techType: 'damage', imageUrl: null, campaignId: session.campaignId, createdAt: now, updatedAt: now };
                const insertCols = Object.keys(d).filter(c => magicItemCols.includes(c.toLowerCase()));
                const placeholders = insertCols.map(() => '?').join(',');
                const updateSet = insertCols.filter(c => !['id', 'name', 'campaignid', 'createdat'].includes(c.toLowerCase())).map(c => `${c}=excluded.${c}`).join(', ');
                db.prepare(`INSERT INTO MagicItem (${insertCols.join(',')}) VALUES (${placeholders}) ON CONFLICT(name, campaignId) DO UPDATE SET ${updateSet}`).run(...insertCols.map(c => d[c]));
                const actual = db.prepare("SELECT id FROM MagicItem WHERE name = ? AND campaignId = ?").get(item.name, session.campaignId) as { id: string };
                if (actual) db.prepare(`INSERT OR IGNORE INTO SessionLoot (sessionId, entityId, entityType) VALUES (?, ?, 'item')`).run(sessionId, actual.id);
            }

            // MONSTERS (ADAPTIVE)
            const monsterCols = getTableCols('Monster');
            const newMonsters = entities?.newMonsters || [];
            for (const m of newMonsters) {
                const d: Record<string, any> = { id: randomUUID(), name: m.name, type: m.type, armorClass: m.armorClass, hitPoints: m.hitPoints, challenge: m.challenge, description: m.description, imageUrl: null, campaignId: session.campaignId, createdAt: now, updatedAt: now };
                const insertCols = Object.keys(d).filter(c => monsterCols.includes(c.toLowerCase()));
                const placeholders = insertCols.map(() => '?').join(',');
                const updateSet = insertCols.filter(c => !['id', 'name', 'campaignid', 'createdat'].includes(c.toLowerCase())).map(c => `${c}=excluded.${c}`).join(', ');
                db.prepare(`INSERT INTO Monster (${insertCols.join(',')}) VALUES (${placeholders}) ON CONFLICT(name, campaignId) DO UPDATE SET ${updateSet}`).run(...insertCols.map(c => d[c]));
                const actual = db.prepare("SELECT id FROM Monster WHERE name = ? AND campaignId = ?").get(m.name, session.campaignId) as { id: string };
                if (actual) db.prepare(`INSERT OR IGNORE INTO SessionLoot (sessionId, entityId, entityType) VALUES (?, ?, 'monster')`).run(sessionId, actual.id);
            }

            // REWARDS (ADAPTIVE)
            const rewardCols = getTableCols('Reward');
            const rewards = entities?.rewards || [];
            for (const r of rewards) {
                const d: Record<string, any> = { id: randomUUID(), campaignId: session.campaignId, sessionId, name: r.name, description: r.description, createdAt: now, updatedAt: now };
                const insertCols = Object.keys(d).filter(c => rewardCols.includes(c.toLowerCase()));
                const placeholders = insertCols.map(() => '?').join(',');
                db.prepare(`INSERT INTO Reward (${insertCols.join(',')}) VALUES (${placeholders})`).run(...insertCols.map(c => d[c]));
            }
            
            // CHARACTER EVENTS (ADAPTIVE - EXCLUDING PCS)
            const charEventCols = getTableCols('CharacterEvent');
            const characterEvents = entities?.characterEvents || [];
            const pcNameSet = getCampaignPcNameSet(session.campaignId);
            characterEvents.forEach((event, idx) => {
                const normalizedName = (event?.name || '').trim().toLowerCase();
                const pc = db.prepare("SELECT id FROM PlayerCharacter WHERE LOWER(name) = LOWER(?) AND campaignId = ?").get(event.name, session.campaignId) as { id: string };
                if (pc || (normalizedName && pcNameSet.has(normalizedName))) return; // Skip player characters so they are not counted as NPCs/PNGs!
                
                let charId: string | undefined;
                let charType: 'npc' = 'npc';
                const npc = db.prepare("SELECT id FROM Npc WHERE LOWER(name) = LOWER(?) AND campaignId = ?").get(event.name, session.campaignId) as { id: string };
                charId = npc?.id;
                if (!charId && event.isNew) {
                    charId = randomUUID();
                    const npcD: Record<string, any> = { id: charId, campaignId: session.campaignId, name: event.name, race: 'Sconosciuta', gender: 'Maschio', age: 'Adulto', status: 'Normale', alignment: 'Neutrale', details: JSON.stringify({ name: event.name, race: 'Sconosciuta', occupation: 'Rilevato', appearance: 'Dati sensoriali in attesa di catalogo.', personality: 'Personalità da definire.', mannerism: '-', secret: 'Segreto ignoto.', encounterHook: event.event }), createdAt: now, updatedAt: now };
                    const npcCols = getTableCols('Npc');
                    const nCols = Object.keys(npcD).filter(c => npcCols.includes(c.toLowerCase()));
                    db.prepare(`INSERT INTO Npc (${nCols.join(',')}) VALUES (${nCols.map(() => '?').join(',')})`).run(...nCols.map(c => npcD[c]));
                }
                if (charId) {
                    const evD: Record<string, any> = { id: randomUUID(), characterId: charId, characterType: charType, sessionId, campaignId: session.campaignId, eventDescription: event.event, order_index: idx, createdAt: now };
                    const evCols = Object.keys(evD).filter(c => charEventCols.includes(c.toLowerCase()));
                    db.prepare(`INSERT INTO CharacterEvent (${evCols.join(',')}) VALUES (${evCols.map(() => '?').join(',')})`).run(...evCols.map(c => evD[c]));
                }
            });
            db.prepare("UPDATE Session SET loot_scanned = 1, updatedAt = ? WHERE id = ?").run(now, sessionId);
        })();
        return actionResponse({ success: true });
    } catch (error: any) { return actionResponse(null, error.message); }
}

export async function getSessionLoot(sessionId: string) {
    try {
        const items = db.prepare(`SELECT m.* FROM MagicItem m JOIN SessionLoot l ON m.id = l.entityId WHERE l.sessionId = ? AND l.entityType IN ('item', 'MagicItem')`).all(sessionId) as MagicItem[];
        const monsters = db.prepare(`SELECT m.* FROM Monster m JOIN SessionLoot l ON m.id = l.entityId WHERE l.sessionId = ? AND l.entityType IN ('monster', 'Monster')`).all(sessionId) as Monster[];
        const rewards = db.prepare("SELECT * FROM Reward WHERE sessionId = ?").all(sessionId) as Reward[];
        const sessionRow = db.prepare("SELECT campaignId FROM Session WHERE id = ?").get(sessionId) as { campaignId: string } | undefined;
        const pcNameSet = sessionRow?.campaignId ? getCampaignPcNameSet(sessionRow.campaignId) : new Set<string>();
        const rawCharacterEvents = db.prepare(`SELECT e.*, n.name as characterName, e.characterType FROM CharacterEvent e JOIN Npc n ON e.characterId = n.id WHERE e.sessionId = ? AND e.characterType != 'pc' ORDER BY e.order_index ASC`).all(sessionId) as any[];
        const characterEvents = rawCharacterEvents.filter(ev => !pcNameSet.has(String(ev.characterName || '').trim().toLowerCase()));
        return actionResponse({ items, monsters, rewards, characterEvents });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function clearSessionLoot(sessionId: string) {
    try {
        db.transaction(() => {
            db.prepare("DELETE FROM SessionLoot WHERE sessionId = ?").run(sessionId);
            db.prepare("DELETE FROM Reward WHERE sessionId = ?").run(sessionId);
            db.prepare("DELETE FROM CharacterEvent WHERE sessionId = ?").run(sessionId);
            db.prepare("UPDATE Session SET loot_scanned = 0 WHERE id = ?").run(sessionId);
        })();
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function quickSaveRewardAction(campaignId: string, name: string, description: string, sessionId?: string) {
    try {
        const now = new Date().toISOString();
        const rewardCols = getTableCols('Reward');
        const d: Record<string, any> = { id: randomUUID(), campaignId, sessionId: sessionId || 'manual', name, description, createdAt: now, updatedAt: now };
        const insertCols = Object.keys(d).filter(c => rewardCols.includes(c.toLowerCase()));
        db.prepare(`INSERT INTO Reward (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`).run(...insertCols.map(c => d[c]));
        return actionResponse({ success: true, ...d });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function updateReward(reward: any) {
    try {
        const rewardCols = getTableCols('Reward');
        const hasUpdatedAt = rewardCols.includes('updatedat');
        if (hasUpdatedAt) {
            db.prepare("UPDATE Reward SET name = ?, description = ?, updatedAt = ? WHERE id = ?").run(reward.name, reward.description, new Date().toISOString(), reward.id);
        } else {
            db.prepare("UPDATE Reward SET name = ?, description = ? WHERE id = ?").run(reward.name, reward.description, reward.id);
        }
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function deleteReward(id: string) {
    try {
        db.prepare("DELETE FROM Reward WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function linkExistingQuestsToEntitiesAction(campaignId: string, sessionId?: string) {
    try {
        const sessions = sessionId 
            ? db.prepare("SELECT id, notes FROM Session WHERE id = ?").all(sessionId) as Session[]
            : db.prepare("SELECT id, notes FROM Session WHERE campaignId = ?").all(campaignId) as Session[];
            
        const pcNameSet = getCampaignPcNameSet(campaignId);
        const npcs = (db.prepare("SELECT id, name FROM Npc WHERE campaignId = ?").all(campaignId) as Npc[])
            .filter(n => !pcNameSet.has((n.name || '').trim().toLowerCase()));
        const monsters = db.prepare("SELECT id, name FROM Monster WHERE campaignId = ?").all(campaignId) as Monster[];
        const items = db.prepare("SELECT id, name FROM MagicItem WHERE campaignId = ?").all(campaignId) as MagicItem[];

        let linkedCount = 0;
        db.transaction(() => {
            for (const session of sessions) {
                if (!session.notes) continue;
                
                // Opzionale: puliamo i link esistenti se stiamo facendo una riconnessione manuale o un update
                // Questo evita duplicati e rimuove link a entità che sono state cancellate dal testo
                db.prepare("DELETE FROM SessionLoot WHERE sessionId = ?").run(session.id);

                const entitiesToLink = [
                    ...npcs.map(n => ({ id: n.id, name: n.name, type: 'Npc' })),
                    ...monsters.map(m => ({ id: m.id, name: m.name, type: 'Monster' })),
                    ...items.map(i => ({ id: i.id, name: i.name, type: 'MagicItem' }))
                ];

                for (const entity of entitiesToLink) {
                    // Cerca il nome dell'entità nel testo (case-insensitive)
                    const regex = new RegExp(`\\b${entity.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
                    if (regex.test(session.notes)) {
                        db.prepare("INSERT OR IGNORE INTO SessionLoot (sessionId, entityId, entityType) VALUES (?, ?, ?)").run(session.id, entity.id, entity.type);
                        linkedCount++;
                    }
                }
                
                // Segna la sessione come scansionata se ha trovato qualcosa o se vogliamo abilitare la dashboard
                db.prepare("UPDATE Session SET loot_scanned = 1 WHERE id = ?").run(session.id);
            }
        })();
        
        return actionResponse({ success: true, message: `Scansione completata. Collegati ${linkedCount} riferimenti alle entità.` });
    } catch (e: any) {
        return actionResponse(null, `Errore durante il collegamento: ${e.message}`);
    }
}