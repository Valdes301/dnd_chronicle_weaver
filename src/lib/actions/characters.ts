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
import { logAiError } from '@/lib/ai-logger';
import type { Session, CampaignWithRelations, Campaign, MagicItem, Monster, PlayerCharacter, Spell, Skill, LetterPreset, Shop, WorldLocation, Npc, NpcDetails, Combat, CombatDetails, GenerateCombatInput, GenerateNpcInput, GenerateShopInput, GenerateLocationInput, Reward, GenerateTreasureInput, CharacterEvent, StoryArc, HomebrewRule, ApiStats, LoreEntry, LoreVersion, GranularQuestConfig, PcXpAward, ExistenceConflictResult, BulkImportPayload } from '@/lib/types';
import { DND5E_LEVEL_XP, getLevelFromXp } from '@/lib/dnd5e-xp';
import { calcProficiencyBonus } from '@/lib/character-sheet-types';
import { propagateBackpackItemToSheetData } from '@/lib/equipment-sync';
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

export async function savePlayerCharacter(pc: any) {
    try {
        const id = pc.id || randomUUID();
        const now = new Date().toISOString();
        const rawName = pc.name || 'Personaggio';
        const formattedName = formatTitleOrTag(rawName);

        let finalImageUrl = pc.imageUrl || null;
        if (finalImageUrl && finalImageUrl.startsWith('data:image/')) {
            finalImageUrl = saveBase64ImageDirectly(finalImageUrl, formattedName);
        }
        
        let existingOwnerDeviceId: string | null = null;
        let existingRow: { imageUrl: string; ownerDeviceId?: string | null; experiencePoints?: number | null; sheetData?: string | null; level?: number | null } | undefined;
        if (pc.id) {
            existingRow = db.prepare("SELECT imageUrl, ownerDeviceId, experiencePoints, sheetData, level FROM PlayerCharacter WHERE id = ?").get(pc.id) as any;
            if (existingRow) {
                existingOwnerDeviceId = existingRow.ownerDeviceId || null;
                if (existingRow.imageUrl && existingRow.imageUrl !== finalImageUrl) {
                    deleteAssetFile(existingRow.imageUrl);
                }
            }
        }

        const resolvedOwnerDeviceId = pc.ownerDeviceId !== undefined ? (pc.ownerDeviceId || null) : existingOwnerDeviceId;
        const resolvedLevel = Math.max(1, Math.min(20, Number(pc.level ?? existingRow?.level ?? 1) || 1));
        const rawIncomingXp =
            pc.experiencePoints !== undefined && pc.experiencePoints !== null
                ? Number(pc.experiencePoints)
                : Number(existingRow?.experiencePoints ?? 0);
        const resolvedXp = Math.max(
            Number.isFinite(rawIncomingXp) ? rawIncomingXp : 0,
            DND5E_LEVEL_XP[resolvedLevel] ?? 0
        );
        const syncedLevel = Math.max(resolvedLevel, getLevelFromXp(resolvedXp));

        const cols = getTableCols('PlayerCharacter');
        let sheetDataStr: string | null = null;
        if (pc.sheetData !== undefined) {
            if (typeof pc.sheetData === 'object' && pc.sheetData !== null) {
                const obj = { ...pc.sheetData };
                if (obj.header) {
                    obj.header = { ...obj.header, level: syncedLevel, xp: String(resolvedXp) };
                }
                sheetDataStr = JSON.stringify(obj);
            } else if (typeof pc.sheetData === 'string' && pc.sheetData.trim()) {
                try {
                    const obj = JSON.parse(pc.sheetData);
                    if (obj && typeof obj === 'object') {
                        if (!obj.header) obj.header = {};
                        obj.header.level = syncedLevel;
                        obj.header.xp = String(resolvedXp);
                        sheetDataStr = JSON.stringify(obj);
                    } else {
                        sheetDataStr = pc.sheetData;
                    }
                } catch {
                    sheetDataStr = pc.sheetData;
                }
            } else {
                sheetDataStr = pc.sheetData ?? null;
            }
        } else if (existingRow?.sheetData) {
            try {
                const parsed = JSON.parse(existingRow.sheetData);
                if (parsed && typeof parsed === 'object') {
                    if (!parsed.header) parsed.header = {};
                    parsed.header.characterName = formattedName;
                    if (pc.race !== undefined) parsed.header.species = pc.race ?? '';
                    if (pc.class !== undefined && pc.class) parsed.header.className = String(pc.class).toUpperCase();
                    if (pc.archetype !== undefined) parsed.header.specialization = pc.archetype ?? '';
                    if (pc.background !== undefined) parsed.header.background = pc.background ?? '';
                    parsed.header.level = syncedLevel;
                    parsed.header.xp = String(resolvedXp);
                    parsed.proficiencyBonus = calcProficiencyBonus(syncedLevel);
                    if (pc.hitPoints !== undefined && pc.hitPoints !== null) {
                        if (!parsed.hp) parsed.hp = { max: pc.hitPoints, current: pc.hitPoints, temp: 0, conditions: '' };
                        else parsed.hp.max = pc.hitPoints;
                    }
                    if (pc.armorClass !== undefined && pc.armorClass !== null) {
                        parsed.armorClass = pc.armorClass;
                    }
                    if (parsed.stats) {
                        if (pc.strength !== undefined && pc.strength !== null) parsed.stats.strength = pc.strength;
                        if (pc.dexterity !== undefined && pc.dexterity !== null) parsed.stats.dexterity = pc.dexterity;
                        if (pc.constitution !== undefined && pc.constitution !== null) parsed.stats.constitution = pc.constitution;
                        if (pc.intelligence !== undefined && pc.intelligence !== null) parsed.stats.intelligence = pc.intelligence;
                        if (pc.wisdom !== undefined && pc.wisdom !== null) parsed.stats.wisdom = pc.wisdom;
                        if (pc.charisma !== undefined && pc.charisma !== null) parsed.stats.charisma = pc.charisma;
                    }
                    if (finalImageUrl && parsed.appearance) {
                        parsed.appearance.portraitUrl = finalImageUrl;
                    }
                    const prevLevel = Number(existingRow.level ?? 1) || 1;
                    if (syncedLevel > prevLevel) {
                        parsed.pendingLevelUp = {
                            fromLevel: parsed.pendingLevelUp?.fromLevel ?? prevLevel,
                            toLevel: syncedLevel,
                            updatedAt: now,
                        };
                    }
                    sheetDataStr = JSON.stringify(parsed);
                } else {
                    sheetDataStr = existingRow.sheetData;
                }
            } catch {
                sheetDataStr = existingRow.sheetData;
            }
        }

        const d: Record<string, any> = { id, campaignId: pc.campaignId, name: formattedName, race: pc.race ?? null, class: pc.class ?? null, archetype: pc.archetype ?? null, level: syncedLevel, hitPoints: pc.hitPoints ?? null, armorClass: pc.armorClass ?? null, strength: pc.strength ?? null, dexterity: pc.dexterity ?? null, constitution: pc.constitution ?? null, intelligence: pc.intelligence ?? null, wisdom: pc.wisdom ?? null, charisma: pc.charisma ?? null, background: pc.background ?? null, imageUrl: finalImageUrl, spells: pc.spells ?? null, traits: pc.traits ?? null, ideals: pc.ideals ?? null, bonds: pc.bonds ?? null, flaws: pc.flaws ?? null, experiencePoints: resolvedXp, sheetData: sheetDataStr, ownerDeviceId: resolvedOwnerDeviceId, createdAt: pc.createdAt || now, updatedAt: now };
        const insertCols = Object.keys(d).filter(c => cols.includes(c.toLowerCase()));
        const placeholders = insertCols.map(() => '?').join(',');
        const updateSet = insertCols.filter(c => !['id', 'campaignid', 'createdat'].includes(c.toLowerCase())).map(c => `${c}=excluded.${c}`).join(', ');
        db.prepare(`INSERT INTO PlayerCharacter (${insertCols.join(',')}) VALUES (${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`).run(...insertCols.map(c => d[c]));

        if (resolvedOwnerDeviceId) {
            try {
                db.prepare(`
                    UPDATE Device
                    SET assigned_pc_id = ?,
                        character_name = COALESCE(NULLIF(?, ''), character_name),
                        last_active = ?
                    WHERE id = ?
                `).run(id, formattedName, now, resolvedOwnerDeviceId);
            } catch {}
        }

        return actionResponse({ id, imageUrl: finalImageUrl, ownerDeviceId: resolvedOwnerDeviceId, level: syncedLevel, experiencePoints: resolvedXp });
    } catch (e: any) { 
        return actionResponse(null, e.message); 
    }
}

export async function deletePlayerCharacter(id: string) {
    try {
        const pc = db.prepare("SELECT imageUrl FROM PlayerCharacter WHERE id = ?").get(id) as { imageUrl: string };
        if (pc) deleteAssetFile(pc.imageUrl);
        db.prepare("DELETE FROM CharacterBackpackItem WHERE characterId = ?").run(id);
        db.prepare("DELETE FROM PlayerCharacter WHERE id = ?").run(id);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function getCharacterHistory(charId: string) {
    try {
        const history = db.prepare(`SELECT e.*, s.session_number as sessionNumber, s.title as sessionTitle FROM CharacterEvent e JOIN Session s ON e.sessionId = s.id WHERE e.characterId = ? ORDER BY e.order_index ASC`).all(charId) as any[];
        return actionResponse(history);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function updateCharacterEvent(eventId: string, description: string) {
    try {
        db.prepare("UPDATE CharacterEvent SET eventDescription = ? WHERE id = ?").run(description, eventId);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function deleteCharacterEvent(eventId: string) {
    try {
        db.prepare("DELETE FROM CharacterEvent WHERE id = ?").run(eventId);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function reorderCharacterEvents(orderedIds: string[]) {
    try {
        db.transaction(() => {
            const updateStmt = db.prepare("UPDATE CharacterEvent SET order_index = ? WHERE id = ?");
            orderedIds.forEach((id, idx) => updateStmt.run(idx, id));
        })();
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function migrateOldCharacters(campaignId: string, oldData: string) {
  try {
    const chars = JSON.parse(oldData);
    db.transaction(() => {
      const now = new Date().toISOString();
      const cols = getTableCols('PlayerCharacter');
      for (const char of chars) {
        const id = char.id || randomUUID();
        const d: Record<string, any> = { id, campaignId, name: char.name, class: char.class, archetype: char.archetype, level: char.level, hitPoints: char.hitPoints, armorClass: char.armorClass, strength: char.strength, dexterity: char.dexterity, constitution: char.constitution, intelligence: char.intelligence, wisdom: char.wisdom, charisma: char.charisma, background: char.background, imageUrl: char.imageUrl, spells: char.spells, traits: char.traits, ideals: char.ideals, bonds: char.bonds, flaws: char.flaws, createdAt: now, updatedAt: now };
        const insertCols = Object.keys(d).filter(c => cols.includes(c.toLowerCase()));
        db.prepare(`INSERT OR IGNORE INTO PlayerCharacter (${insertCols.join(',')}) VALUES (${insertCols.map(() => '?').join(',')})`).run(...insertCols.map(c => d[c]));
      }
    })();
    return actionResponse({ success: true });
  } catch (e: any) { return actionResponse(null, e.message); }
}

export async function getCharacterBackpackItems(characterId: string) {
    try {
        const items = db.prepare("SELECT * FROM CharacterBackpackItem WHERE characterId = ? AND COALESCE(quantity, 0) > 0 ORDER BY createdAt DESC").all(characterId);
        return actionResponse(items);
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function saveCharacterBackpackItem(item: any) {
    try {
        const id = item.id || randomUUID();
        const now = new Date().toISOString();
        const normalizedQty = Number.isFinite(Number(item.quantity)) ? Math.max(0, Number(item.quantity)) : 1;
        if (normalizedQty <= 0) {
            if (item.id) {
                db.prepare("DELETE FROM CharacterBackpackItem WHERE id = ?").run(id);
            }
            return actionResponse({ id, success: true, deleted: true, item: null });
        }
        const existingRow = item.id
            ? (db.prepare("SELECT * FROM CharacterBackpackItem WHERE id = ?").get(item.id) as any)
            : undefined;
        const previousName =
            (item.previousName && String(item.previousName).trim()) ||
            existingRow?.name ||
            undefined;
        const storageLocation = String(item.storageLocation || '').trim() || 'zaino';
        db.prepare(`
            INSERT INTO CharacterBackpackItem (id, campaignId, characterId, name, category, rarity, quantity, charges, cost, damage, properties, weight, mastery, description, imageUrl, isEquipped, slot, storageLocation, source, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                category = excluded.category,
                rarity = excluded.rarity,
                quantity = excluded.quantity,
                charges = excluded.charges,
                cost = excluded.cost,
                damage = excluded.damage,
                properties = excluded.properties,
                weight = excluded.weight,
                mastery = excluded.mastery,
                description = excluded.description,
                imageUrl = excluded.imageUrl,
                isEquipped = excluded.isEquipped,
                slot = excluded.slot,
                storageLocation = excluded.storageLocation
        `).run(
            id,
            item.campaignId,
            item.characterId,
            item.name || 'Oggetto',
            item.category || 'gear',
            item.rarity || null,
            normalizedQty,
            item.charges ?? null,
            item.cost || null,
            item.damage || null,
            item.properties || null,
            item.weight || null,
            item.mastery || null,
            item.description || null,
            item.imageUrl || null,
            item.isEquipped ? 1 : 0,
            item.slot || null,
            storageLocation,
            item.source || 'player_added',
            item.createdAt || now
        );
        const saved = db.prepare("SELECT * FROM CharacterBackpackItem WHERE id = ?").get(id) as any;
        if (saved && saved.characterId) {
            try {
                const pcRow = db
                    .prepare("SELECT id, armorClass, sheetData FROM PlayerCharacter WHERE id = ?")
                    .get(saved.characterId) as { id: string; armorClass?: string | null; sheetData?: string | null } | undefined;
                if (pcRow?.sheetData) {
                    const parsed = JSON.parse(pcRow.sheetData);
                    if (parsed && typeof parsed === 'object') {
                        const updatedSheet = propagateBackpackItemToSheetData(parsed, saved, previousName);
                        if (updatedSheet) {
                            const nextAc =
                                typeof updatedSheet.armorClass === 'number' && Number.isFinite(updatedSheet.armorClass)
                                    ? String(updatedSheet.armorClass)
                                    : (pcRow.armorClass ?? null);
                            db.prepare("UPDATE PlayerCharacter SET sheetData = ?, armorClass = ?, updatedAt = ? WHERE id = ?").run(
                                JSON.stringify(updatedSheet),
                                nextAc,
                                now,
                                pcRow.id
                            );
                        }
                    }
                }
            } catch (syncErr) {
                console.warn('[saveCharacterBackpackItem/propagate] Avviso sincronizzazione scheda:', syncErr);
            }
        }
        return actionResponse({ id, success: true, item: saved });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function deleteCharacterBackpackItem(itemId: string) {
    try {
        db.prepare("DELETE FROM CharacterBackpackItem WHERE id = ?").run(itemId);
        return actionResponse({ success: true });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function sendItemToCharacterBackpack(campaignId: string, characterId: string, item: any) {
    try {
        const id = randomUUID();
        const now = new Date().toISOString();
        const normalizedQty = Number.isFinite(Number(item.quantity)) ? Math.max(1, Number(item.quantity)) : 1;
        const storageLocation = String(item.storageLocation || '').trim() || 'zaino';
        db.prepare(`
            INSERT INTO CharacterBackpackItem (id, campaignId, characterId, name, category, rarity, quantity, charges, cost, damage, properties, weight, mastery, description, imageUrl, isEquipped, slot, storageLocation, source, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'master_sent', ?)
        `).run(
            id,
            campaignId,
            characterId,
            item.name || 'Oggetto Inviato',
            item.category || 'gear',
            item.rarity || null,
            normalizedQty,
            item.charges || null,
            item.cost || null,
            item.damage || null,
            item.properties || null,
            item.weight || null,
            item.mastery || null,
            item.description || '',
            item.imageUrl || null,
            0,
            null,
            storageLocation,
            now
        );
        return actionResponse({ success: true, id });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

type StarterKitItem = {
    name: string;
    category?: string;
    rarity?: string | null;
    quantity?: number;
    charges?: string | null;
    cost?: string | null;
    damage?: string | null;
    properties?: string | null;
    weight?: string | null;
    mastery?: string | null;
    description?: string | null;
    storageLocation?: string | null;
};

export async function applyStarterKitToCharacter(
    campaignId: string,
    characterId: string,
    customItems?: StarterKitItem[]
) {
    try {
        const now = new Date().toISOString();
        const defaultStarterItems: StarterKitItem[] = [
            { name: 'Zaino da esploratore', category: 'gear', quantity: 1, weight: '2,5 kg', description: 'Include zaino, sacco a pelo, 10 giorni di razioni e borraccia.' },
            { name: 'Pozione di Guarigione', category: 'consumable', quantity: 2, rarity: 'Comune', charges: '2 usi', damage: '2d4+2', weight: '0,25 kg', description: 'Recupera punti ferita quando bevuta.' },
            { name: 'Torcia', category: 'consumable', quantity: 5, weight: '0,5 kg', description: 'Emana luce viva per 1 ora.' },
            { name: 'Corda di canapa (15m)', category: 'gear', quantity: 1, weight: '5 kg', description: 'Corda robusta per scalate o legature.' },
            { name: 'Razioni da viaggio (1 giorno)', category: 'consumable', quantity: 7, weight: '1 kg', description: 'Cibo conservato per i viaggi.' },
            { name: 'Frecce', category: 'gear', quantity: 20, weight: '0,05 kg', description: 'Scorta di frecce da caccia e combattimento.' },
        ];
        const starterItems: StarterKitItem[] = Array.isArray(customItems) && customItems.length > 0
            ? customItems.filter((it) => it && String(it.name || '').trim())
            : defaultStarterItems;

        if (starterItems.length === 0) {
            return actionResponse(null, 'Nessun oggetto valido selezionato per il kit iniziale.');
        }

        db.transaction(() => {
            const stmt = db.prepare(`
                INSERT INTO CharacterBackpackItem (id, campaignId, characterId, name, category, rarity, quantity, charges, cost, damage, properties, weight, mastery, description, imageUrl, isEquipped, slot, storageLocation, source, createdAt)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, 'starter_kit', ?)
            `);
            for (const item of starterItems) {
                stmt.run(
                    randomUUID(),
                    campaignId,
                    characterId,
                    String(item.name).trim(),
                    item.category || 'gear',
                    item.rarity || null,
                    Number.isFinite(Number(item.quantity)) ? Math.max(1, Number(item.quantity)) : 1,
                    item.charges || null,
                    item.cost || null,
                    item.damage || null,
                    item.properties || null,
                    item.weight || null,
                    item.mastery || null,
                    item.description || null,
                    null,
                    String(item.storageLocation || '').trim() || 'zaino',
                    now
                );
            }
        })();

        return actionResponse({ success: true, count: starterItems.length });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}