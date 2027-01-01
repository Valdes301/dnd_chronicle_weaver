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
import { propagateItemEditToBackpackRow, propagateItemEditToSheetData } from '@/lib/equipment-sync';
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

function propagateEquipmentEditToDb(
    editedItem: any,
    previousName?: string,
    scopeCampaignId?: string
) {
    try {
        const now = new Date().toISOString();
        const isGlobalScope = !scopeCampaignId || scopeCampaignId === 'system';

        db.transaction(() => {
            const bpRows = (
                isGlobalScope
                    ? db.prepare("SELECT * FROM CharacterBackpackItem").all()
                    : db.prepare("SELECT * FROM CharacterBackpackItem WHERE campaignId = ?").all(scopeCampaignId)
            ) as any[];

            const updateBpStmt = db.prepare(`
                UPDATE CharacterBackpackItem
                SET name = ?, category = ?, rarity = ?, cost = ?, damage = ?, properties = ?, weight = ?, mastery = ?, description = ?, imageUrl = ?
                WHERE id = ?
            `);

            for (const row of bpRows) {
                const updatedBp = propagateItemEditToBackpackRow(row, editedItem, previousName);
                if (updatedBp) {
                    updateBpStmt.run(
                        updatedBp.name,
                        updatedBp.category,
                        updatedBp.rarity ?? null,
                        updatedBp.cost ?? null,
                        updatedBp.damage ?? null,
                        updatedBp.properties ?? null,
                        updatedBp.weight ?? null,
                        updatedBp.mastery ?? null,
                        updatedBp.description ?? null,
                        updatedBp.imageUrl ?? null,
                        row.id
                    );
                }
            }

            const pcRows = (
                isGlobalScope
                    ? db.prepare("SELECT id, armorClass, sheetData FROM PlayerCharacter WHERE sheetData IS NOT NULL").all()
                    : db.prepare("SELECT id, armorClass, sheetData FROM PlayerCharacter WHERE campaignId = ? AND sheetData IS NOT NULL").all(scopeCampaignId)
            ) as Array<{ id: string; armorClass?: string | null; sheetData?: string | null }>;

            const updatePcStmt = db.prepare("UPDATE PlayerCharacter SET sheetData = ?, armorClass = ?, updatedAt = ? WHERE id = ?");

            for (const pc of pcRows) {
                if (!pc.sheetData) continue;
                try {
                    const parsed = JSON.parse(pc.sheetData);
                    if (!parsed || typeof parsed !== 'object') continue;
                    const updatedSheet = propagateItemEditToSheetData(parsed, editedItem, previousName);
                    if (!updatedSheet) continue;
                    const nextAc =
                        typeof updatedSheet.armorClass === 'number' && Number.isFinite(updatedSheet.armorClass)
                            ? String(updatedSheet.armorClass)
                            : (pc.armorClass ?? null);
                    updatePcStmt.run(JSON.stringify(updatedSheet), nextAc, now, pc.id);
                } catch {}
            }
        })();
    } catch (err) {
        console.warn('[saveMagicItem/propagate] Avviso propagazione equipaggiamento:', err);
    }
}

export async function saveMagicItem(item: any) {
    try {
        const now = new Date().toISOString();
        const itemCols = getTableCols('MagicItem');
        const campaignId = item.target === 'system'
            ? (ensureSystemCampaignRow(), 'system')
            : ensureValidCampaignId(item.campaignId);
        const formattedName = formatTitleOrTag(item.name) || 'Oggetto Magico';
        const existingById = item.id
            ? (db.prepare("SELECT id, campaignId, name FROM MagicItem WHERE id = ?").get(item.id) as { id: string; campaignId: string; name?: string } | undefined)
            : undefined;
        const existingByName = db.prepare("SELECT id, campaignId, name FROM MagicItem WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?").get(formattedName, campaignId) as { id: string; campaignId: string; name?: string } | undefined;

        const previousName =
            (item.previousName && String(item.previousName).trim()) ||
            existingById?.name ||
            existingByName?.name ||
            undefined;

        let id: string;
        if (existingById && existingById.campaignId === campaignId) {
            id = existingByName && existingByName.id !== existingById.id ? existingByName.id : existingById.id;
        } else if (existingByName) {
            id = existingByName.id;
        } else if (existingById) {
            id = randomUUID();
        } else {
            id = item.id || randomUUID();
        }

        let savedImageUrl = item.imageUrl || null;
        if (!savedImageUrl && item.imageData) {
            savedImageUrl = saveBase64ImageDirectly(item.imageData, formattedName);
        } else if (savedImageUrl && savedImageUrl.startsWith('data:image/')) {
            savedImageUrl = saveBase64ImageDirectly(savedImageUrl, formattedName);
        }

        let thumbnailUrl = item.thumbnailUrl || null;
        if (!thumbnailUrl && savedImageUrl) {
            thumbnailUrl = savedImageUrl;
        }

        const attunementVal = typeof item.attunement === 'boolean'
            ? (item.attunement ? 'Sì' : 'No')
            : (item.attunement ? String(item.attunement).trim() : 'No');

        const d: Record<string, any> = {
            id,
            campaignId,
            name: formattedName,
            type: item.type || 'Oggetto Magico',
            rarity: item.rarity || 'Comune',
            attunement: attunementVal,
            description: item.description || '',
            cost: item.cost || 'N/D',
            damage: item.damage || '',
            weight: item.weight || '',
            mastery: item.mastery || '',
            techType: item.techType || 'none',
            imageUrl: savedImageUrl,
            thumbnailUrl: thumbnailUrl || null,
            source: item.source || 'created',
            createdAt: item.createdAt || now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => itemCols.includes(c.toLowerCase()));
        const updateSet = insertCols
            .filter(c => !['id', 'campaignId', 'createdAt'].includes(c))
            .map(c => `${c}=excluded.${c}`)
            .join(', ');
        db.prepare(`INSERT INTO MagicItem (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`)
            .run(...insertCols.map(c => d[c]));
        if (item.sessionId) {
            db.prepare(`INSERT OR IGNORE INTO SessionLoot (sessionId, entityId, entityType) VALUES (?, ?, 'item')`).run(item.sessionId, id);
        }
        propagateEquipmentEditToDb(
            {
                ...d,
                ...(item.properties !== undefined ? { properties: item.properties } : {}),
                ...(item.armorClass !== undefined ? { armorClass: item.armorClass } : {}),
                ...(item.strength !== undefined ? { strength: item.strength } : {}),
                ...(item.stealth !== undefined ? { stealth: item.stealth } : {}),
            },
            previousName,
            campaignId
        );
        return actionResponse({ id });
    } catch (e: any) { return actionResponse(null, e?.message || "Errore salvataggio oggetto magico"); }
}

export async function deleteMagicItem(id: string) {
    try {
        const item = db.prepare("SELECT imageUrl FROM MagicItem WHERE id = ?").get(id) as { imageUrl: string };
        if (item) deleteAssetFile(item.imageUrl);
        db.prepare("DELETE FROM MagicItem WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function saveMonster(monster: any) {
    try {
        const now = new Date().toISOString();
        const monsterCols = getTableCols('Monster');
        const campaignId = monster.target === 'system'
            ? (ensureSystemCampaignRow(), 'system')
            : ensureValidCampaignId(monster.campaignId);
        const formattedName = formatTitleOrTag(monster.name) || 'Creatura';
        const existing = monster.id
            ? (db.prepare("SELECT id FROM Monster WHERE id = ?").get(monster.id) as { id: string } | undefined)
            : (db.prepare("SELECT id FROM Monster WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?").get(formattedName, campaignId) as { id: string } | undefined);
        const id = existing?.id || monster.id || randomUUID();

        let savedImageUrl = monster.imageUrl || null;
        if (!savedImageUrl && monster.imageData) {
            savedImageUrl = saveBase64ImageDirectly(monster.imageData, formattedName);
        } else if (savedImageUrl && savedImageUrl.startsWith('data:image/')) {
            savedImageUrl = saveBase64ImageDirectly(savedImageUrl, formattedName);
        }

        let thumbnailUrl = monster.thumbnailUrl || null;
        if (!thumbnailUrl && savedImageUrl) {
            thumbnailUrl = savedImageUrl;
        }

        const challengeVal = String(monster.challenge ?? monster.challengeRating ?? '1');
        const d: Record<string, any> = {
            id,
            campaignId,
            name: formattedName,
            size: monster.size || 'Media',
            type: monster.type || 'Umanoide',
            alignment: monster.alignment || 'Neutrale',
            armorClass: String(monster.armorClass || '10'),
            hitPoints: String(monster.hitPoints || '10'),
            speed: monster.speed || '9m',
            stats: typeof monster.stats === 'object' ? JSON.stringify(monster.stats) : monster.stats,
            challenge: challengeVal,
            challengeRating: challengeVal,
            description: monster.description || '',
            actions: typeof monster.actions === 'object' ? JSON.stringify(monster.actions) : monster.actions,
            traits: typeof monster.traits === 'object' ? JSON.stringify(monster.traits) : monster.traits,
            source: monster.source || 'created',
            imageUrl: savedImageUrl,
            thumbnailUrl: thumbnailUrl || null,
            createdAt: monster.createdAt || now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => monsterCols.includes(c.toLowerCase()));
        const updateSet = insertCols
            .filter(c => !['id', 'campaignId', 'createdAt'].includes(c))
            .map(c => `${c}=excluded.${c}`)
            .join(', ');
        db.prepare(`INSERT INTO Monster (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`)
            .run(...insertCols.map(c => d[c]));
        return actionResponse({ id });
    } catch (e: any) { return actionResponse(null, e?.message || "Errore salvataggio mostro"); }
}

export async function checkIfMonsterExists(name: string, campaignId: string) {
    try {
        const formattedName = formatTitleOrTag(name);
        const normTarget = normalizeCompendiumName(formattedName);

        const allCandidates = db.prepare("SELECT id, name, campaignId FROM Monster WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[];
        let existing = allCandidates.find(m => normalizeCompendiumName(m.name) === normTarget);
        
        if (!existing) {
            const baseMonsters = getBaseMonsters();
            const srdFound = baseMonsters.find(m => normalizeCompendiumName(m.name) === normTarget);
            if (srdFound) {
                return actionResponse<ExistenceConflictResult>({ conflict: true, existingId: srdFound.id, existingName: srdFound.name, existingCampaignId: 'system' });
            }
        }

        if (existing) {
            return actionResponse<ExistenceConflictResult>({ conflict: true, existingId: existing.id, existingName: existing.name, existingCampaignId: existing.campaignId });
        }
        return actionResponse<ExistenceConflictResult>({ conflict: false });
    } catch (e: any) {
        return actionResponse<ExistenceConflictResult>(null, e.message);
    }
}

export async function checkIfItemExists(name: string, campaignId: string) {
    try {
        const normTarget = normalizeCompendiumName(name);
        const allCandidates = db.prepare("SELECT id, name, campaignId FROM MagicItem WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[];
        let existing = allCandidates.find(i => normalizeCompendiumName(i.name) === normTarget);
        if (!existing) {
            const baseItems = getBaseItems();
            const srdFound = baseItems.find(i => normalizeCompendiumName(i.name) === normTarget);
            if (srdFound) {
                return actionResponse<ExistenceConflictResult>({ conflict: true, existingId: srdFound.id, existingName: srdFound.name, existingCampaignId: 'system' });
            }
        }
        if (existing) {
            return actionResponse<ExistenceConflictResult>({ conflict: true, existingId: existing.id, existingName: existing.name, existingCampaignId: existing.campaignId });
        }
        return actionResponse<ExistenceConflictResult>({ conflict: false });
    } catch (e: any) {
        return actionResponse<ExistenceConflictResult>(null, e.message);
    }
}

export async function checkIfSpellExists(name: string, campaignId: string) {
    try {
        const normTarget = normalizeCompendiumName(name);
        const allCandidates = db.prepare("SELECT id, name, campaignId FROM CustomSpell WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[];
        let existing = allCandidates.find(s => normalizeCompendiumName(s.name) === normTarget);
        if (!existing) {
            const baseSpells = getBaseSpells();
            const srdFound = baseSpells.find(s => normalizeCompendiumName(s.name) === normTarget);
            if (srdFound) {
                return actionResponse<ExistenceConflictResult>({ conflict: true, existingId: srdFound.id, existingName: srdFound.name, existingCampaignId: 'system' });
            }
        }
        if (existing) {
            return actionResponse<ExistenceConflictResult>({ conflict: true, existingId: existing.id, existingName: existing.name, existingCampaignId: existing.campaignId });
        }
        return actionResponse<ExistenceConflictResult>({ conflict: false });
    } catch (e: any) {
        return actionResponse<ExistenceConflictResult>(null, e.message);
    }
}

export async function checkIfSkillExists(name: string, campaignId: string) {
    try {
        const normTarget = normalizeCompendiumName(name);
        const allCandidates = db.prepare("SELECT id, name, campaignId FROM CustomSkill WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[];
        let existing = allCandidates.find(s => normalizeCompendiumName(s.name) === normTarget);
        if (!existing) {
            const baseSkills = getBaseSkills();
            const srdFound = baseSkills.find(s => normalizeCompendiumName(s.name) === normTarget);
            if (srdFound) {
                return actionResponse<ExistenceConflictResult>({ conflict: true, existingId: srdFound.id, existingName: srdFound.name, existingCampaignId: 'system' });
            }
        }
        if (existing) {
            return actionResponse<ExistenceConflictResult>({ conflict: true, existingId: existing.id, existingName: existing.name, existingCampaignId: existing.campaignId });
        }
        return actionResponse<ExistenceConflictResult>({ conflict: false });
    } catch (e: any) {
        return actionResponse<ExistenceConflictResult>(null, e.message);
    }
}

export async function deleteMonster(idOrName: string, monsterName?: string, campaignId?: string) {
    try {
        const targetName = (monsterName || idOrName || '').trim();
        const targetId = idOrName || '';

        // 1. Elimina da tabella SQLite per ID e per Nome
        if (targetId && targetId.length > 10) {
            const m = db.prepare("SELECT imageUrl FROM Monster WHERE id = ?").get(targetId) as { imageUrl: string } | undefined;
            if (m?.imageUrl) deleteAssetFile(m.imageUrl);
            db.prepare("DELETE FROM Monster WHERE id = ?").run(targetId);
        }
        if (targetName) {
            const norm = normalizeCompendiumName(targetName);
            const list = db.prepare("SELECT id, name, imageUrl FROM Monster").all() as { id: string; name: string; imageUrl: string }[];
            for (const item of list) {
                if (normalizeCompendiumName(item.name) === norm) {
                    if (item.imageUrl) deleteAssetFile(item.imageUrl);
                    db.prepare("DELETE FROM Monster WHERE id = ?").run(item.id);
                }
            }
        }

        // 2. Elimina dal file persistente di Sistema (custom-monsters.json)
        if (targetName) {
            const norm = normalizeCompendiumName(targetName);
            const existingSystem = readSystemJsonFile<any>('custom-monsters.json', 'monsters');
            const filteredSystem = existingSystem.filter((m: any) => normalizeCompendiumName(m.name) !== norm);
            if (filteredSystem.length !== existingSystem.length) {
                writeSystemJsonFile('custom-monsters.json', 'monsters', filteredSystem);
            }

            // 3. Aggiungi a deleted-monsters.json
            const deletedList = readSystemJsonFile<string>('deleted-monsters.json', 'deletedMonsters');
            if (!deletedList.some(d => normalizeCompendiumName(d) === norm)) {
                deletedList.push(norm);
                writeSystemJsonFile('deleted-monsters.json', 'deletedMonsters', deletedList);
            }
        }

        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function saveSpell(spell: any) {
    try {
        const now = new Date().toISOString();
        const spellCols = getTableCols('CustomSpell');
        const campaignId = spell.target === 'system'
            ? (ensureSystemCampaignRow(), 'system')
            : ensureValidCampaignId(spell.campaignId);
        const formattedName = formatTitleOrTag(spell.name) || 'Incantesimo';
        const existing = spell.id
            ? (db.prepare("SELECT id FROM CustomSpell WHERE id = ?").get(spell.id) as { id: string } | undefined)
            : (db.prepare("SELECT id FROM CustomSpell WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?").get(formattedName, campaignId) as { id: string } | undefined);
        const id = existing?.id || spell.id || randomUUID();
        const castingTime = spell.casting_time || spell.castingTime || '1 azione';
        const d: Record<string, any> = {
            id,
            campaignId,
            name: formattedName,
            level: String(spell.level ?? '0'),
            school: spell.school || 'Invocazione',
            casting_time: castingTime,
            range: spell.range || '18m',
            components: spell.components || 'V, S',
            duration: spell.duration || 'Istantanea',
            description: spell.description || '',
            classes: spell.classes || '',
            createdAt: spell.createdAt || now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => spellCols.includes(c.toLowerCase()));
        const updateSet = insertCols
            .filter(c => !['id', 'campaignId', 'createdAt'].includes(c))
            .map(c => `${c}=excluded.${c}`)
            .join(', ');
        db.prepare(`INSERT INTO CustomSpell (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`)
            .run(...insertCols.map(c => d[c]));
        return actionResponse({ id });
    } catch (e: any) { return actionResponse(null, e?.message || "Errore salvataggio incantesimo"); }
}

export async function deleteSpell(id: string) {
    try {
        db.prepare("DELETE FROM CustomSpell WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function saveSkill(skill: any) {
    try {
        const now = new Date().toISOString();
        const skillCols = getTableCols('CustomSkill');
        const campaignId = skill.target === 'system'
            ? (ensureSystemCampaignRow(), 'system')
            : ensureValidCampaignId(skill.campaignId);
        const cleanName = (skill.name || 'Abilità').trim();
        const existing = skill.id
            ? (db.prepare("SELECT id FROM CustomSkill WHERE id = ?").get(skill.id) as { id: string } | undefined)
            : (db.prepare("SELECT id FROM CustomSkill WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?").get(cleanName, campaignId) as { id: string } | undefined);
        const id = existing?.id || skill.id || randomUUID();
        const abilityVal = skill.ability || skill.abilityScore || skill.ability_score || 'Forza';
        const d: Record<string, any> = {
            id,
            campaignId,
            name: cleanName,
            ability: abilityVal,
            abilityScore: abilityVal,
            description: skill.description || '',
            createdAt: skill.createdAt || now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => skillCols.includes(c.toLowerCase()));
        db.prepare(`INSERT OR REPLACE INTO CustomSkill (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`).run(...insertCols.map(c => d[c]));
        return actionResponse({ id });
    } catch (e: any) { return actionResponse(null, e?.message || "Errore salvataggio abilità"); }
}

export async function deleteSkill(id: string) {
    try {
        db.prepare("DELETE FROM CustomSkill WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function bulkImportAction(campaignId: string, data: any) {
    try {
        let count = 0;
        
        db.transaction(() => {
            if (data.items) {
                for (const it of data.items) {
                    saveMagicItem({ ...it, campaignId, overwrite: true });
                    count++;
                }
            }
            if (data.monsters) {
                for (const m of data.monsters) {
                    saveMonster({ ...m, campaignId, overwrite: true });
                    count++;
                }
            }
            if (data.spells) {
                for (const spell of data.spells) {
                    saveSpell({ ...spell, campaignId, overwrite: true });
                    count++;
                }
            }
            if (data.skills) {
                for (const sk of data.skills) {
                    saveSkill({ ...sk, campaignId, overwrite: true });
                    count++;
                }
            }
        })();
        return actionResponse({ imported: count });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function getHomebrewRules(campaignId: string) {
    try {
        const rules = db.prepare("SELECT * FROM HomebrewRule WHERE campaignId = ? ORDER BY category ASC, title ASC").all(campaignId) as HomebrewRule[];
        return actionResponse(rules);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function saveHomebrewRule(data: Partial<HomebrewRule> & { campaignId?: string }) {
    try {
        const now = new Date().toISOString();
        const cols = getTableCols('HomebrewRule');
        const campaignId = ensureValidCampaignId(data.campaignId);
        const id = data.id || randomUUID();
        const d: Record<string, any> = {
            id,
            campaignId,
            title: (data.title || 'Nuova Regola').trim(),
            content: data.content || '',
            category: (data.category || 'Generale').trim() || 'Generale',
            isActive: data.isActive !== undefined ? (data.isActive ? 1 : 0) : 1,
            createdAt: data.createdAt || now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => cols.includes(c.toLowerCase()));
        const updateSet = insertCols
            .filter(c => !['id', 'campaignId', 'createdAt'].includes(c))
            .map(c => `${c}=excluded.${c}`)
            .join(', ');
        db.prepare(`INSERT INTO HomebrewRule (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`)
            .run(...insertCols.map(c => d[c]));
        return actionResponse(true, { id });
    } catch (e: any) { return actionResponse(false, null, e?.message || "Errore salvataggio regola homebrew"); }
}

export async function deleteHomebrewRule(id: string) {
    try {
        db.prepare("DELETE FROM HomebrewRule WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function toggleHomebrewRule(id: string) {
    try {
        const ruleCols = getTableCols('HomebrewRule');
        const hasUpdatedAt = ruleCols.includes('updatedat');
        if (hasUpdatedAt) {
            db.prepare("UPDATE HomebrewRule SET isActive = NOT isActive, updatedAt = ? WHERE id = ?").run(new Date().toISOString(), id);
        } else {
            db.prepare("UPDATE HomebrewRule SET isActive = NOT isActive WHERE id = ?").run(id);
        }
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function saveCustomMonsterAction(data: { campaignId: string; name: string; type: string; armorClass: string; hitPoints: string; challengeRating: string; stats?: any; actions?: any; traits?: any; }) {
    return saveMonster({ ...data, campaignId: data.campaignId });
}

export async function saveArmor(armor: any) {
    try {
        const id = armor.id || randomUUID();
        const now = new Date().toISOString();
        const cols = getTableCols('MagicItem');
        const existing = armor.id
            ? (db.prepare("SELECT name, campaignId FROM MagicItem WHERE id = ?").get(armor.id) as { name?: string; campaignId?: string } | undefined)
            : undefined;
        const previousName =
            (armor.previousName && String(armor.previousName).trim()) ||
            existing?.name ||
            undefined;
        const resolvedCampaignId = armor.campaignId || existing?.campaignId || 'system';
        const d: Record<string, any> = {
            id,
            name: formatTitleOrTag(armor.name) || 'Armatura',
            type: armor.type || 'Armatura',
            rarity: armor.rarity || 'Comune',
            description: cleanAiHallucinatoryLoops(armor.description) || '',
            cost: armor.cost || 'N/D',
            damage: armor.armorClass || armor.damage || '',
            weight: armor.weight || '',
            techType: armor.techType || 'defense',
            campaignId: resolvedCampaignId,
            createdAt: now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => cols.includes(c.toLowerCase()));
        const placeholders = insertCols.map(() => '?').join(',');
        const updateSet = insertCols
            .filter(c => !['id', 'campaignid', 'createdat'].includes(c.toLowerCase()))
            .map(c => `${c}=excluded.${c}`)
            .join(', ');
        db.prepare(`INSERT INTO MagicItem (${insertCols.join(',')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`).run(...insertCols.map(c => d[c]));
        propagateEquipmentEditToDb(
            {
                ...d,
                armorClass: armor.armorClass || armor.damage || '',
                strength: armor.strength,
                stealth: armor.stealth,
            },
            previousName,
            resolvedCampaignId
        );
        return actionResponse({ success: true, id });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function getSystemRulesAction() {
    'use server';
    try {
        const rules = readSystemJsonFile<any>('custom-rules.json', 'rules');
        return actionResponse(rules);
    } catch (e: any) {
        return actionResponse([], e.message);
    }
}

export async function importSystemRuleAction(rule: any) {
    'use server';
    try {
        const rules = readSystemJsonFile<any>('custom-rules.json', 'rules');
        const id = rule?.id || `custom-rule-${Date.now()}`;
        const now = new Date().toISOString();
        
        const index = rules.findIndex((r: any) => r.id === id);
        const updatedRule = {
            ...rule,
            id,
            title: formatTitleOrTag(rule?.title) || 'Regola di Sistema',
            updatedAt: now
        };

        if (index > -1) {
            rules[index] = updatedRule;
        } else {
            rules.push(updatedRule);
        }

        writeSystemJsonFile('custom-rules.json', 'rules', rules);
        return actionResponse({ success: true, id });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function importSystemRulesAction(rulesList: any[]) {
    'use server';
    try {
        const rules = readSystemJsonFile<any>('custom-rules.json', 'rules');
        const now = new Date().toISOString();
        let addedOrUpdated = 0;

        for (const rule of rulesList) {
            const id = rule?.id || `custom-rule-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
            const index = rules.findIndex((r: any) => r.id === id || (r.title && rule.title && r.title.toLowerCase().trim() === rule.title.toLowerCase().trim()));
            const updatedRule = {
                ...rule,
                id,
                title: formatTitleOrTag(rule?.title) || 'Regola di Sistema',
                updatedAt: now
            };

            if (index > -1) {
                rules[index] = updatedRule;
            } else {
                rules.push(updatedRule);
            }
            addedOrUpdated++;
        }

        writeSystemJsonFile('custom-rules.json', 'rules', rules);
        return actionResponse({ success: true, count: addedOrUpdated });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function importSystemMonsterAction(monster: any) {
    'use server';
    try {
        const monsters = readSystemJsonFile<any>('custom-monsters.json', 'monsters');
        const rawName = (monster?.name || 'Mostro Sconosciuto').toString().trim();
        const formattedName = formatTitleOrTag(rawName);
        const nameKey = formattedName.toLowerCase().trim();
        const now = new Date().toISOString();
        
        let finalImg = monster.imageUrl || null;
        if (finalImg && finalImg.startsWith('data:image/')) {
            finalImg = saveBase64ImageDirectly(finalImg, formattedName);
        }

        let finalThumb = monster.thumbnailUrl || null;
        if (finalThumb && finalThumb.startsWith('data:image/')) {
            finalThumb = saveBase64ImageDirectly(finalThumb, `${formattedName}-thumb`);
        }

        const deletedList = readSystemJsonFile<string>('deleted-monsters.json', 'deletedMonsters');
        if (deletedList.some(d => (d || '').toLowerCase().trim() === nameKey)) {
            writeSystemJsonFile('deleted-monsters.json', 'deletedMonsters', deletedList.filter(d => (d || '').toLowerCase().trim() !== nameKey));
        }

        const index = monsters.findIndex((m: any) => (m?.name || '').toString().toLowerCase().trim() === nameKey);
        const updatedMonster = {
            ...monster,
            name: formattedName,
            type: sanitizeMonsterType(monster.type),
            description: cleanAiHallucinatoryLoops(monster.description) || '',
            imageUrl: finalImg,
            thumbnailUrl: finalThumb,
            updatedAt: now
        };

        if (index > -1) {
            monsters[index] = updatedMonster;
        } else {
            monsters.push(updatedMonster);
        }

        writeSystemJsonFile('custom-monsters.json', 'monsters', monsters);
        return actionResponse({ success: true, name: formattedName });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function importSystemSpellAction(spell: any) {
    'use server';
    try {
        const spells = readSystemJsonFile<any>('custom-spells.json', 'spells');
        const name = (spell?.name || 'Incantesimo Sconosciuto').toString().trim();
        const nameKey = name.toLowerCase();
        const now = new Date().toISOString();
        
        const index = spells.findIndex((s: any) => (s?.name || '').toString().toLowerCase().trim() === nameKey);
        const updatedSpell = {
            ...spell,
            name: formatTitleOrTag(name),
            updatedAt: now
        };

        if (index > -1) {
            spells[index] = updatedSpell;
        } else {
            spells.push(updatedSpell);
        }

        writeSystemJsonFile('custom-spells.json', 'spells', spells);
        return actionResponse({ success: true, name });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function importSystemItemAction(item: any) {
    'use server';
    try {
        const items = readSystemJsonFile<any>('custom-items.json', 'items');
        const name = (item?.name || 'Oggetto Sconosciuto').toString().trim();
        const nameKey = name.toLowerCase();
        const now = new Date().toISOString();
        
        const index = items.findIndex((i: any) => (i?.name || '').toString().toLowerCase().trim() === nameKey);
        const updatedItem = {
            ...item,
            name: formatTitleOrTag(name),
            updatedAt: now
        };

        if (index > -1) {
            items[index] = updatedItem;
        } else {
            items.push(updatedItem);
        }

        writeSystemJsonFile('custom-items.json', 'items', items);
        return actionResponse({ success: true, name });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function bulkSaveImportedContentAction(inputCampaignId: string, payload: BulkImportPayload) {
    'use server';
    try {
        const campaignId = ensureValidCampaignId(inputCampaignId);
        let importedCount = 0;
        const now = new Date().toISOString();

        // 1. Salvataggio entità di Campagna nel database SQLite all'interno di un'unica transazione atomica
        db.transaction(() => {
            // A. Oggetti Campagna
            if (payload.items && payload.items.length > 0) {
                const campaignItems = payload.items.filter(i => i.target !== 'system');
                if (campaignItems.length > 0) {
                    const cols = getTableCols('MagicItem');
                    for (const entry of campaignItems) {
                        const it = entry.item || {};
                        const formattedName = formatTitleOrTag(it.name) || 'Oggetto Magico';
                        const existing = it.id 
                            ? db.prepare("SELECT id FROM MagicItem WHERE id = ?").get(it.id) as { id: string } | undefined
                            : db.prepare("SELECT id FROM MagicItem WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?").get(formattedName, campaignId) as { id: string } | undefined;
                        const id = existing?.id || it.id || randomUUID();

                        let finalImg = it.imageUrl || null;
                        if (finalImg && finalImg.startsWith('data:image/')) {
                            finalImg = saveBase64ImageDirectly(finalImg, formattedName);
                        }

                        const d: Record<string, any> = {
                            id,
                            name: formattedName,
                            type: it.type || 'Oggetto',
                            rarity: it.rarity || 'Comune',
                            attunement: it.attunement || 'No',
                            description: it.description || '',
                            cost: it.cost || 'N/D',
                            damage: it.damage || '',
                            weight: it.weight || '',
                            mastery: it.mastery || '',
                            techtype: it.techType || 'damage',
                            imageurl: finalImg,
                            campaignid: campaignId,
                            createdat: it.createdAt || now,
                            updatedat: now
                        };

                        if (existing) {
                            const updateCols = ['name', 'type', 'rarity', 'attunement', 'description', 'cost', 'damage', 'weight', 'mastery', 'techtype', 'imageurl', 'updatedat'].filter(c => cols.includes(c));
                            const setClause = updateCols.map(c => `${c} = ?`).join(', ');
                            db.prepare(`UPDATE MagicItem SET ${setClause} WHERE id = ?`).run(...updateCols.map(c => d[c]), id);
                        } else {
                            const insertCols = Object.keys(d).filter(c => cols.includes(c.toLowerCase()));
                            db.prepare(`INSERT INTO MagicItem (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`).run(...insertCols.map(c => d[c]));
                        }
                        importedCount++;
                    }
                }
            }

            // B. Mostri Campagna
            if (payload.monsters && payload.monsters.length > 0) {
                const campaignMonsters = payload.monsters.filter(m => m.target !== 'system');
                if (campaignMonsters.length > 0) {
                    const cols = getTableCols('Monster');
                    for (const entry of campaignMonsters) {
                        const m = entry.monster || {};
                        const formattedName = formatTitleOrTag(m.name) || 'Creatura';
                        const norm = formattedName.toLowerCase().trim();

                        const deletedList = readSystemJsonFile<string>('deleted-monsters.json', 'deletedMonsters');
                        if (deletedList.some(d => (d || '').toLowerCase().trim() === norm)) {
                            writeSystemJsonFile('deleted-monsters.json', 'deletedMonsters', deletedList.filter(d => (d || '').toLowerCase().trim() !== norm));
                        }

                        let finalImg = m.imageUrl || null;
                        if (finalImg && finalImg.startsWith('data:image/')) {
                            finalImg = saveBase64ImageDirectly(finalImg, formattedName);
                        }

                        let finalThumb = m.thumbnailUrl || null;
                        if (finalThumb && finalThumb.startsWith('data:image/')) {
                            finalThumb = saveBase64ImageDirectly(finalThumb, `${formattedName}_thumb`);
                        }

                        const existing = m.id
                            ? db.prepare("SELECT id FROM Monster WHERE id = ?").get(m.id) as { id: string } | undefined
                            : db.prepare("SELECT id FROM Monster WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?").get(formattedName, campaignId) as { id: string } | undefined;
                        const id = existing?.id || m.id || randomUUID();

                        const d: Record<string, any> = {
                            id,
                            name: formattedName,
                            type: sanitizeMonsterType(m.type),
                            armorclass: m.armorClass || '10',
                            hitpoints: m.hitPoints || '10',
                            challenge: m.challenge || '0',
                            description: cleanAiHallucinatoryLoops(m.description) || '',
                            imageurl: finalImg,
                            thumbnailurl: finalThumb || finalImg,
                            campaignid: campaignId,
                            createdat: m.createdAt || now,
                            updatedat: now
                        };

                        if (existing) {
                            const updateCols = ['name', 'type', 'armorclass', 'hitpoints', 'challenge', 'description', 'imageurl', 'thumbnailurl', 'updatedat'].filter(c => cols.includes(c));
                            const setClause = updateCols.map(c => `${c} = ?`).join(', ');
                            db.prepare(`UPDATE Monster SET ${setClause} WHERE id = ?`).run(...updateCols.map(c => d[c]), id);
                        } else {
                            const insertCols = Object.keys(d).filter(c => cols.includes(c.toLowerCase()));
                            db.prepare(`INSERT INTO Monster (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`).run(...insertCols.map(c => d[c]));
                        }
                        importedCount++;
                    }
                }
            }

            // C. Incantesimi Campagna
            if (payload.spells && payload.spells.length > 0) {
                const campaignSpells = payload.spells.filter(s => s.target !== 'system');
                if (campaignSpells.length > 0) {
                    const cols = getTableCols('CustomSpell');
                    const stmt = db.prepare(`INSERT INTO CustomSpell (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET name=excluded.name, level=excluded.level, school=excluded.school, casting_time=excluded.casting_time, range=excluded.range, components=excluded.components, duration=excluded.duration, description=excluded.description, classes=excluded.classes, updatedAt=excluded.updatedAt`);
                    for (const entry of campaignSpells) {
                        const s = entry.spell || {};
                        const id = s.id || randomUUID();
                        const d: Record<string, any> = {
                            id,
                            name: formatTitleOrTag(s.name) || 'Incantesimo',
                            level: s.level || '0',
                            school: s.school || 'Universale',
                            casting_time: s.casting_time || '1 azione',
                            range: s.range || 'Contatto',
                            components: s.components || 'V, S',
                            duration: s.duration || 'Istantanea',
                            description: s.description || '',
                            classes: s.classes || '',
                            campaignid: campaignId,
                            createdat: s.createdAt || now,
                            updatedat: now
                        };
                        stmt.run(...cols.map(c => d[c.toLowerCase()]));
                        importedCount++;
                    }
                }
            }

            // D. Abilità Campagna
            if (payload.skills && payload.skills.length > 0) {
                const campaignSkills = payload.skills;
                if (campaignSkills.length > 0) {
                    const cols = getTableCols('CustomSkill');
                    const stmt = db.prepare(`INSERT INTO CustomSkill (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET name=excluded.name, ability=excluded.ability, description=excluded.description, updatedAt=excluded.updatedAt`);
                    for (const entry of campaignSkills) {
                        const sk = entry.skill || {};
                        const id = sk.id || randomUUID();
                        const d: Record<string, any> = {
                            id,
                            name: formatTitleOrTag(sk.name) || 'Abilità',
                            ability: sk.ability || 'Varia',
                            description: sk.description || '',
                            campaignid: campaignId,
                            createdat: sk.createdAt || now,
                            updatedat: now
                        };
                        stmt.run(...cols.map(c => d[c.toLowerCase()]));
                        importedCount++;
                    }
                }
            }

            // E. Regole Homebrew Campagna
            if (payload.rules && payload.rules.length > 0) {
                const campaignRules = payload.rules.filter(r => r.target === 'campaign');
                if (campaignRules.length > 0) {
                    const cols = getTableCols('HomebrewRule');
                    const stmt = db.prepare(`INSERT INTO HomebrewRule (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')}) ON CONFLICT(id) DO UPDATE SET title=excluded.title, content=excluded.content, category=excluded.category, isActive=excluded.isActive, updatedAt=excluded.updatedAt`);
                    for (const entry of campaignRules) {
                        const r = entry.rule || {};
                        const id = r.id || randomUUID();
                        const d: Record<string, any> = {
                            id,
                            campaignid: campaignId,
                            title: formatTitleOrTag(r.title) || 'Regola Homebrew',
                            content: formatNarrativeText(r.content) || '',
                            category: r.chapterTitle || 'Generale',
                            isactive: 1,
                            createdat: r.createdAt || now,
                            updatedat: now
                        };
                        stmt.run(...cols.map(c => d[c.toLowerCase()]));
                        importedCount++;
                    }
                }
            }
        })();

        // 2. Salvataggio entità di Sistema nei file JSON (archiviati in data/system/ fuori da src per non innescare il watcher di Next.js)
        // A. Regole Sistema
        if (payload.rules && payload.rules.length > 0) {
            const systemRules = payload.rules.filter(r => r.target !== 'campaign');
            if (systemRules.length > 0) {
                const existing = readSystemJsonFile<any>('custom-rules.json', 'rules');
                for (const entry of systemRules) {
                    const r = entry.rule || {};
                    const id = r.id || `custom-rule-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
                    const idx = existing.findIndex((ex: any) => ex.id === id || (ex.title && r.title && ex.title.toLowerCase().trim() === r.title.toLowerCase().trim()));
                    const updated = {
                        ...r,
                        id,
                        title: formatTitleOrTag(r.title) || 'Regola di Sistema',
                        content: r.content || '',
                        sourceBook: r.sourceBook || 'phb',
                        chapterTitle: r.chapterTitle || (r.sourceBook === 'dmg' ? 'Strumenti del DM' : 'Regole Generali'),
                        tags: Array.isArray(r.tags) ? r.tags : [],
                        updatedAt: now
                    };
                    if (idx > -1) {
                        existing[idx] = updated;
                    } else {
                        existing.push(updated);
                    }
                    importedCount++;
                }
                writeSystemJsonFile('custom-rules.json', 'rules', existing);
            }
        }

        // B. Oggetti Sistema
        if (payload.items && payload.items.length > 0) {
            const systemItems = payload.items.filter(i => i.target === 'system');
            if (systemItems.length > 0) {
                const existing = readSystemJsonFile<any>('custom-items.json', 'items');
                for (const entry of systemItems) {
                    const it = entry.item || {};
                    const name = (it.name || 'Oggetto Magico').toString().trim();
                    const nameKey = name.toLowerCase();
                    const idx = existing.findIndex((ex: any) => (ex.name || '').toString().toLowerCase().trim() === nameKey);
                    const updated = {
                        ...it,
                        name: formatTitleOrTag(name),
                        updatedAt: now
                    };
                    if (idx > -1) {
                        existing[idx] = updated;
                    } else {
                        existing.push(updated);
                    }
                    importedCount++;
                }
                writeSystemJsonFile('custom-items.json', 'items', existing);
            }
        }

        // C. Mostri Sistema
        if (payload.monsters && payload.monsters.length > 0) {
            const systemMonsters = payload.monsters.filter(m => m.target === 'system');
            if (systemMonsters.length > 0) {
                const existing = readSystemJsonFile<any>('custom-monsters.json', 'monsters');
                const monsterCols = getTableCols('Monster');

                for (const entry of systemMonsters) {
                    const m = entry.monster || {};
                    const rawName = (m.name || 'Creatura').toString().trim();
                    const formattedName = formatTitleOrTag(rawName);
                    const nameKey = formattedName.toLowerCase().trim();

                    const deletedList = readSystemJsonFile<string>('deleted-monsters.json', 'deletedMonsters');
                    if (deletedList.some(d => (d || '').toLowerCase().trim() === nameKey)) {
                        writeSystemJsonFile('deleted-monsters.json', 'deletedMonsters', deletedList.filter(d => (d || '').toLowerCase().trim() !== nameKey));
                    }

                    let finalImg = m.imageUrl || null;
                    if (finalImg && finalImg.startsWith('data:image/')) {
                        finalImg = saveBase64ImageDirectly(finalImg, formattedName);
                    }

                    let finalThumb = m.thumbnailUrl || null;
                    if (finalThumb && finalThumb.startsWith('data:image/')) {
                        finalThumb = saveBase64ImageDirectly(finalThumb, `${formattedName}_thumb`);
                    }

                    const idx = existing.findIndex((ex: any) => (ex.name || '').toString().toLowerCase().trim() === nameKey);
                    const updated = {
                        ...m,
                        name: formattedName,
                        imageUrl: finalImg,
                        thumbnailUrl: finalThumb || finalImg,
                        updatedAt: now
                    };
                    if (idx > -1) {
                        existing[idx] = updated;
                    } else {
                        existing.push(updated);
                    }

                    // Se presente campaignId, sincronizziamo anche nella tabella SQLite Monster
                    if (campaignId) {
                        try {
                            const dbExisting = db.prepare("SELECT id FROM Monster WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND campaignId = ?").get(formattedName, campaignId) as { id: string } | undefined;
                            const targetId = dbExisting?.id || m.id || randomUUID();
                            const d: Record<string, any> = {
                                id: targetId,
                                name: formattedName,
                                type: sanitizeMonsterType(m.type),
                                armorclass: m.armorClass || '10',
                                hitpoints: m.hitPoints || '10',
                                challenge: m.challenge || '0',
                                description: cleanAiHallucinatoryLoops(m.description) || '',
                                imageurl: finalImg,
                                thumbnailurl: finalThumb || finalImg,
                                campaignid: campaignId,
                                createdat: m.createdAt || now,
                                updatedat: now
                            };
                            if (dbExisting) {
                                const updateCols = ['name', 'type', 'armorclass', 'hitpoints', 'challenge', 'description', 'imageurl', 'thumbnailurl', 'updatedat'].filter(c => monsterCols.includes(c));
                                const setClause = updateCols.map(c => `${c} = ?`).join(', ');
                                db.prepare(`UPDATE Monster SET ${setClause} WHERE id = ?`).run(...updateCols.map(c => d[c]), targetId);
                            } else {
                                const insertCols = Object.keys(d).filter(c => monsterCols.includes(c.toLowerCase()));
                                db.prepare(`INSERT INTO Monster (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`).run(...insertCols.map(c => d[c]));
                            }
                        } catch (sqlErr) {
                            console.warn("[BulkImport] Sync Monster SQLite error:", sqlErr);
                        }
                    }

                    importedCount++;
                }
                writeSystemJsonFile('custom-monsters.json', 'monsters', existing);
            }
        }

        // D. Incantesimi Sistema
        if (payload.spells && payload.spells.length > 0) {
            const systemSpells = payload.spells.filter(s => s.target === 'system');
            if (systemSpells.length > 0) {
                const existing = readSystemJsonFile<any>('custom-spells.json', 'spells');
                for (const entry of systemSpells) {
                    const s = entry.spell || {};
                    const name = (s.name || 'Incantesimo').toString().trim();
                    const nameKey = name.toLowerCase();
                    const idx = existing.findIndex((ex: any) => (ex.name || '').toString().toLowerCase().trim() === nameKey);
                    const updated = {
                        ...s,
                        name: formatTitleOrTag(name),
                        updatedAt: now
                    };
                    if (idx > -1) {
                        existing[idx] = updated;
                    } else {
                        existing.push(updated);
                    }
                    importedCount++;
                }
                writeSystemJsonFile('custom-spells.json', 'spells', existing);
            }
        }

        return actionResponse({ count: importedCount });
    } catch (e: any) {
        console.error("Errore bulkSaveImportedContentAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function deleteSystemRuleAction(id: string) {
    'use server';
    try {
        const rules = readSystemJsonFile<any>('custom-rules.json', 'rules');
        const filtered = rules.filter((r: any) => r.id !== id);
        writeSystemJsonFile('custom-rules.json', 'rules', filtered);
        return actionResponse({ success: true });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function deleteSystemChapterAction(sourceBook: string, chapterTitle: string) {
    'use server';
    try {
        const rules = readSystemJsonFile<any>('custom-rules.json', 'rules');
        const filtered = rules.filter((r: any) => !(r.sourceBook === sourceBook && (r.chapterTitle === chapterTitle || r.chapterId === chapterTitle)));
        writeSystemJsonFile('custom-rules.json', 'rules', filtered);
        return actionResponse({ success: true, count: rules.length - filtered.length });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function clearSystemRulesAction(sourceBook?: 'phb' | 'dmg' | 'all') {
    'use server';
    try {
        if (!sourceBook || sourceBook === 'all') {
            writeSystemJsonFile('custom-rules.json', 'rules', []);
        } else {
            const rules = readSystemJsonFile<any>('custom-rules.json', 'rules');
            const filtered = rules.filter((r: any) => r.sourceBook !== sourceBook);
            writeSystemJsonFile('custom-rules.json', 'rules', filtered);
        }
        return actionResponse({ success: true });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function saveWeapon(weapon: any) {
    try {
        const now = new Date().toISOString();
        const cols = getTableCols('Weapon');
        const id = weapon.id || randomUUID();
        const existing = weapon.id
            ? (db.prepare("SELECT name, campaignId FROM Weapon WHERE id = ?").get(weapon.id) as { name?: string; campaignId?: string } | undefined)
            : undefined;
        const previousName =
            (weapon.previousName && String(weapon.previousName).trim()) ||
            existing?.name ||
            undefined;
        const campaignId = weapon.campaignId || existing?.campaignId || 'system';
        const combinedDamage =
            weapon.damage && weapon.damageType && !String(weapon.damage).toLowerCase().includes(String(weapon.damageType).toLowerCase())
                ? `${weapon.damage} ${weapon.damageType}`.trim()
                : (weapon.damage || '1d6');
        const d: Record<string, any> = {
            id,
            campaignId,
            name: weapon.name,
            category: weapon.category || 'Semplice',
            type: weapon.type || weapon.category || 'Arma',
            damage: weapon.damage || '1d6',
            damageType: weapon.damageType || 'Perforante',
            properties: weapon.properties || '',
            mastery: weapon.mastery || '',
            cost: weapon.cost || '1 MO',
            weight: weapon.weight || '1 kg',
            rarity: weapon.rarity || 'Comune',
            createdAt: now,
            updatedAt: now
        };
        const insertCols = Object.keys(d).filter(c => cols.includes(c.toLowerCase()));
        db.prepare(`INSERT OR REPLACE INTO Weapon (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`).run(...insertCols.map(c => d[c]));
        propagateEquipmentEditToDb(
            {
                ...d,
                damage: combinedDamage,
                techType: 'damage',
                description: weapon.description || '',
            },
            previousName,
            campaignId
        );
        return actionResponse(true, { id });
    } catch (e: any) { return actionResponse(false, null, e?.message || "Errore salvataggio arma"); }
}