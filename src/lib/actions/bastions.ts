'use server';

import { randomUUID } from 'crypto';
import db, { logApiUsage } from '@/lib/db';
import { actionResponse } from '@/lib/utils';
import { worldAi, z } from '@/ai/genkit';
import { formatNarrativeText, formatTitleOrTag } from '@/lib/formatter';
import {
  BASTION_TURN_DAYS,
  getBastionEventForRoll,
  getDefaultStarterBasicFacilities,
  getSpecialFacilityById,
  rollAttackEvent,
} from '@/lib/bastion-rules';
import type {
  Bastion,
  BastionBasicFacilityInstance,
  BastionCompletedReward,
  BastionFacilityInstance,
  BastionLogEntry,
  BastionOrder,
  BastionProductionTask,
  BastionStatus,
} from '@/lib/types';

function ensureBastionTable() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS Bastion (
      id TEXT PRIMARY KEY,
      campaignId TEXT NOT NULL,
      playerCharacterId TEXT NOT NULL,
      name TEXT NOT NULL,
      locationId TEXT,
      description TEXT,
      imageUrl TEXT,
      characterLevel INTEGER NOT NULL DEFAULT 5,
      hasDefensiveWalls BOOLEAN DEFAULT 0,
      wallSquares INTEGER DEFAULT 0,
      armoryStocked BOOLEAN DEFAULT 0,
      defendersCount INTEGER DEFAULT 0,
      facilitiesJson TEXT DEFAULT '[]',
      basicFacilitiesJson TEXT DEFAULT '[]',
      productionQueueJson TEXT DEFAULT '[]',
      completedItemsJson TEXT DEFAULT '[]',
      treasuryGp INTEGER DEFAULT 0,
      currentDay INTEGER DEFAULT 0,
      currentTurn INTEGER DEFAULT 0,
      missedTurns INTEGER DEFAULT 0,
      status TEXT DEFAULT 'active',
      eventLogJson TEXT DEFAULT '[]',
      notes TEXT,
      createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (campaignId, playerCharacterId)
    );
    CREATE INDEX IF NOT EXISTS idx_bastion_campaign ON Bastion (campaignId);
    CREATE INDEX IF NOT EXISTS idx_bastion_pc ON Bastion (playerCharacterId);
  `);

  const cols = (db.prepare("PRAGMA table_info('Bastion')").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!cols.includes('productionQueueJson')) {
    db.exec("ALTER TABLE Bastion ADD COLUMN productionQueueJson TEXT DEFAULT '[]'");
  }
  if (!cols.includes('completedItemsJson')) {
    db.exec("ALTER TABLE Bastion ADD COLUMN completedItemsJson TEXT DEFAULT '[]'");
  }
}

function safeParseArray<T>(raw: any, fallback: T[] = []): T[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function mapRowToBastion(row: any): Bastion {
  return {
    id: row.id,
    campaignId: row.campaignId,
    playerCharacterId: row.playerCharacterId,
    name: row.name,
    locationId: row.locationId || null,
    description: row.description || '',
    imageUrl: row.imageUrl || null,
    characterLevel: Number(row.characterLevel) || 5,
    hasDefensiveWalls: Boolean(row.hasDefensiveWalls),
    wallSquares: Number(row.wallSquares) || 0,
    armoryStocked: Boolean(row.armoryStocked),
    defendersCount: Number(row.defendersCount) || 0,
    facilities: safeParseArray<BastionFacilityInstance>(row.facilitiesJson, []),
    basicFacilities: safeParseArray<BastionBasicFacilityInstance>(row.basicFacilitiesJson, []),
    productionQueue: safeParseArray<BastionProductionTask>(row.productionQueueJson, []),
    completedItems: safeParseArray<BastionCompletedReward>(row.completedItemsJson, []),
    treasuryGp: Number(row.treasuryGp) || 0,
    currentDay: Number(row.currentDay) || 0,
    currentTurn: Number(row.currentTurn) || 0,
    missedTurns: Number(row.missedTurns) || 0,
    status: (row.status || 'active') as BastionStatus,
    eventLog: safeParseArray<BastionLogEntry>(row.eventLogJson, []),
    notes: row.notes || '',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getBastionsAction(campaignId: string) {
  try {
    ensureBastionTable();
    if (!campaignId) return actionResponse([]);
    const rows = db
      .prepare('SELECT * FROM Bastion WHERE campaignId = ? ORDER BY updatedAt DESC')
      .all(campaignId) as any[];
    return actionResponse(rows.map(mapRowToBastion));
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore nel caricamento dei Bastioni.');
  }
}

export async function saveBastionAction(
  input: Partial<Bastion> & { campaignId: string; playerCharacterId: string; name: string }
) {
  try {
    ensureBastionTable();
    const campaignId = String(input.campaignId || '').trim();
    const playerCharacterId = String(input.playerCharacterId || '').trim();
    const name = String(input.name || '').trim();

    if (!campaignId || !playerCharacterId || !name) {
      return actionResponse(null, 'Campagna, Personaggio Giocante e nome del Bastione sono obbligatori.');
    }

    const existing = input.id
      ? (db.prepare('SELECT * FROM Bastion WHERE id = ?').get(input.id) as any)
      : (db
          .prepare('SELECT * FROM Bastion WHERE campaignId = ? AND playerCharacterId = ?')
          .get(campaignId, playerCharacterId) as any);

    const now = new Date().toISOString();
    const id = existing?.id || input.id || `bastion_${randomUUID()}`;
    const facilities = Array.isArray(input.facilities)
      ? input.facilities
      : existing
        ? safeParseArray<BastionFacilityInstance>(existing.facilitiesJson, [])
        : [];
    const basicFacilities = Array.isArray(input.basicFacilities)
      ? input.basicFacilities
      : existing
        ? safeParseArray<BastionBasicFacilityInstance>(existing.basicFacilitiesJson, [])
        : getDefaultStarterBasicFacilities();
    const productionQueue = Array.isArray(input.productionQueue)
      ? input.productionQueue
      : existing
        ? safeParseArray<BastionProductionTask>(existing.productionQueueJson, [])
        : [];
    const completedItems = Array.isArray(input.completedItems)
      ? input.completedItems.slice(0, 200)
      : existing
        ? safeParseArray<BastionCompletedReward>(existing.completedItemsJson, [])
        : [];
    const eventLog = Array.isArray(input.eventLog)
      ? input.eventLog.slice(0, 150)
      : existing
        ? safeParseArray<BastionLogEntry>(existing.eventLogJson, [])
        : [
            {
              id: `log_${randomUUID()}`,
              timestamp: now,
              turn: 0,
              day: 0,
              type: 'system',
              title: 'Bastione Fondato',
              description: `Creato "${name}" con 2 strutture base gratuite iniziali (1 Angusta e 1 Spaziosa, regole D&D 2024).`,
            },
          ];

    const payload = {
      id,
      campaignId,
      playerCharacterId,
      name,
      locationId: input.locationId ?? existing?.locationId ?? null,
      description: input.description ?? existing?.description ?? '',
      imageUrl: input.imageUrl ?? existing?.imageUrl ?? null,
      characterLevel: Math.max(1, Math.min(20, Number(input.characterLevel ?? existing?.characterLevel ?? 5))),
      hasDefensiveWalls: (input.hasDefensiveWalls ?? existing?.hasDefensiveWalls) ? 1 : 0,
      wallSquares: Math.max(0, Number(input.wallSquares ?? existing?.wallSquares ?? 0)),
      armoryStocked: (input.armoryStocked ?? existing?.armoryStocked) ? 1 : 0,
      defendersCount: Math.max(0, Number(input.defendersCount ?? existing?.defendersCount ?? 0)),
      facilitiesJson: JSON.stringify(facilities),
      basicFacilitiesJson: JSON.stringify(basicFacilities),
      productionQueueJson: JSON.stringify(productionQueue),
      completedItemsJson: JSON.stringify(completedItems),
      treasuryGp: Number(input.treasuryGp ?? existing?.treasuryGp ?? 0),
      currentDay: Math.max(0, Number(input.currentDay ?? existing?.currentDay ?? 0)),
      currentTurn: Math.max(0, Number(input.currentTurn ?? existing?.currentTurn ?? 0)),
      missedTurns: Math.max(0, Number(input.missedTurns ?? existing?.missedTurns ?? 0)),
      status: (input.status ?? existing?.status ?? 'active') as BastionStatus,
      eventLogJson: JSON.stringify(eventLog),
      notes: input.notes ?? existing?.notes ?? '',
      updatedAt: now,
    };

    if (existing) {
      db.prepare(`
        UPDATE Bastion SET
          name = ?, locationId = ?, description = ?, imageUrl = ?,
          characterLevel = ?, hasDefensiveWalls = ?, wallSquares = ?, armoryStocked = ?,
          defendersCount = ?, facilitiesJson = ?, basicFacilitiesJson = ?,
          productionQueueJson = ?, completedItemsJson = ?, treasuryGp = ?,
          currentDay = ?, currentTurn = ?, missedTurns = ?, status = ?,
          eventLogJson = ?, notes = ?, updatedAt = ?
        WHERE id = ?
      `).run(
        payload.name,
        payload.locationId,
        payload.description,
        payload.imageUrl,
        payload.characterLevel,
        payload.hasDefensiveWalls,
        payload.wallSquares,
        payload.armoryStocked,
        payload.defendersCount,
        payload.facilitiesJson,
        payload.basicFacilitiesJson,
        payload.productionQueueJson,
        payload.completedItemsJson,
        payload.treasuryGp,
        payload.currentDay,
        payload.currentTurn,
        payload.missedTurns,
        payload.status,
        payload.eventLogJson,
        payload.notes,
        payload.updatedAt,
        id
      );
    } else {
      db.prepare(`
        INSERT INTO Bastion (
          id, campaignId, playerCharacterId, name, locationId, description, imageUrl,
          characterLevel, hasDefensiveWalls, wallSquares, armoryStocked, defendersCount,
          facilitiesJson, basicFacilitiesJson, productionQueueJson, completedItemsJson,
          treasuryGp, currentDay, currentTurn, missedTurns, status, eventLogJson, notes,
          createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        payload.id,
        payload.campaignId,
        payload.playerCharacterId,
        payload.name,
        payload.locationId,
        payload.description,
        payload.imageUrl,
        payload.characterLevel,
        payload.hasDefensiveWalls,
        payload.wallSquares,
        payload.armoryStocked,
        payload.defendersCount,
        payload.facilitiesJson,
        payload.basicFacilitiesJson,
        payload.productionQueueJson,
        payload.completedItemsJson,
        payload.treasuryGp,
        payload.currentDay,
        payload.currentTurn,
        payload.missedTurns,
        payload.status,
        payload.eventLogJson,
        payload.notes,
        now,
        payload.updatedAt
      );
    }

    const saved = db.prepare('SELECT * FROM Bastion WHERE id = ?').get(id);
    return actionResponse(mapRowToBastion(saved));
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore durante il salvataggio del Bastione.');
  }
}

export async function deleteBastionAction(id: string) {
  try {
    ensureBastionTable();
    db.prepare('DELETE FROM Bastion WHERE id = ?').run(id);
    return actionResponse({ id });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore durante l’eliminazione del Bastione.');
  }
}

export async function advanceBastionTurnAction(
  bastionId: string,
  mode: 'orders' | 'maintain',
  options?: {
    customRoll?: number;
    ordersByInstance?: Record<string, { order: BastionOrder; notes?: string }>;
  }
) {
  try {
    ensureBastionTable();
    const row = db.prepare('SELECT * FROM Bastion WHERE id = ?').get(bastionId) as any;
    if (!row) return actionResponse(null, 'Bastione non trovato.');

    const bastion = mapRowToBastion(row);
    const nextTurn = bastion.currentTurn + 1;
    const nextDay = bastion.currentDay + BASTION_TURN_DAYS;
    const now = new Date().toISOString();

    let nextDefenders = bastion.defendersCount;
    let nextArmoryStocked = Boolean(bastion.armoryStocked);
    const nextMissedTurns = mode === 'maintain' ? bastion.missedTurns + 1 : 0;
    let nextStatus: BastionStatus = bastion.status;

    if (nextMissedTurns >= bastion.characterLevel && bastion.status === 'active') {
      nextStatus = 'abandoned';
    } else if (nextMissedTurns >= Math.max(2, Math.floor(bastion.characterLevel / 2)) && bastion.status === 'active') {
      nextStatus = 'neglected';
    } else if (mode === 'orders' && bastion.status === 'neglected') {
      nextStatus = 'active';
    }

    const updatedFacilities = bastion.facilities.map((fac) => {
      if (fac.status === 'damaged') {
        const left = (fac.damagedTurnsLeft ?? 1) - 1;
        if (left <= 0) {
          return { ...fac, status: 'active' as const, damagedTurnsLeft: 0 };
        }
        return { ...fac, damagedTurnsLeft: left };
      }
      if (mode === 'orders') {
        const assigned = options?.ordersByInstance?.[fac.instanceId];
        const chosenOrder = assigned?.order ?? fac.pendingOrder ?? null;
        if (chosenOrder) {
          return {
            ...fac,
            lastOrder: chosenOrder,
            lastOrderNotes: assigned?.notes || fac.lastOrderNotes || '',
            pendingOrder: null,
          };
        }
      }
      return fac;
    });

    const updatedBasicFacilities = bastion.basicFacilities.map((b) => {
      if ((b.underConstructionDaysLeft ?? 0) > 0) {
        return {
          ...b,
          underConstructionDaysLeft: Math.max(0, (b.underConstructionDaysLeft ?? 0) - BASTION_TURN_DAYS),
        };
      }
      return b;
    });

    const activeFacilityIds = new Set(
      updatedFacilities.filter((f) => f.status === 'active').map((f) => f.instanceId)
    );
    const remainingQueue: BastionProductionTask[] = [];
    const newlyCompleted: BastionCompletedReward[] = [];

    for (const task of bastion.productionQueue || []) {
      if (mode === 'orders' && activeFacilityIds.has(task.facilityInstanceId)) {
        const nextRemaining = Math.max(0, Number(task.remainingDays || 0) - BASTION_TURN_DAYS);
        if (nextRemaining <= 0) {
          newlyCompleted.push({
            id: `done_${randomUUID()}`,
            itemName: task.itemName,
            itemCategory: task.itemCategory || 'Artigianato Bastione',
            quantity: Math.max(1, Number(task.quantity) || 1),
            facilityName: task.facilityName,
            completedTurn: nextTurn,
            completedDay: nextDay,
            claimed: false,
            notes: task.notes,
            createdAt: now,
          });
        } else {
          remainingQueue.push({ ...task, remainingDays: nextRemaining });
        }
      } else {
        remainingQueue.push(task);
      }
    }

    const nextCompletedItems = [...newlyCompleted, ...(bastion.completedItems || [])].slice(0, 200);
    const newEntries: BastionLogEntry[] = [];

    if (newlyCompleted.length > 0) {
      newEntries.push({
        id: `log_${randomUUID()}`,
        timestamp: now,
        turn: nextTurn,
        day: nextDay,
        type: 'build',
        title: `Produzione Completata (${newlyCompleted.length})`,
        description: newlyCompleted
          .map((c) => `${c.itemName}${c.quantity > 1 ? ` ×${c.quantity}` : ''} (${c.facilityName})`)
          .join(' · '),
      });
    }

    if (mode === 'maintain') {
      const roll =
        options?.customRoll && options.customRoll >= 1 && options.customRoll <= 100
          ? Math.floor(options.customRoll)
          : Math.floor(Math.random() * 100) + 1;
      const evt = getBastionEventForRoll(roll);

      let attackSummary = '';
      let defendersDelta = 0;

      if (evt.id === 'attack') {
        const atk = rollAttackEvent({
          hasDefensiveWalls: Boolean(bastion.hasDefensiveWalls),
          armoryStocked: Boolean(bastion.armoryStocked),
        });
        const prevDef = nextDefenders;
        nextDefenders = Math.max(0, nextDefenders - atk.defendersLost);
        defendersDelta = nextDefenders - prevDef;
        if (nextArmoryStocked) nextArmoryStocked = false;
        attackSummary = ` Tiro Attacco ${atk.diceNotation}: [${atk.rolls.join(', ')}] → ${atk.defendersLost} Difensori persi${bastion.armoryStocked ? ' (Armeria esaurita)' : ''}.`;
        if (nextDefenders === 0 && updatedFacilities.length > 0) {
          const targetIdx = updatedFacilities.findIndex((f) => f.status === 'active');
          if (targetIdx !== -1) {
            updatedFacilities[targetIdx] = {
              ...updatedFacilities[targetIdx],
              status: 'damaged',
              damagedTurnsLeft: 1,
            };
            const def = getSpecialFacilityById(updatedFacilities[targetIdx].facilityId);
            attackSummary += ` Nessun Difensore rimasto: "${updatedFacilities[targetIdx].customName || def?.name || 'Struttura'}" danneggiata per 1 turno!`;
          }
        }
      }

      newEntries.push({
        id: `log_${randomUUID()}`,
        timestamp: now,
        turn: nextTurn,
        day: nextDay,
        type: evt.id === 'attack' ? 'attack' : 'maintain',
        title: `Turno #${nextTurn} — Manutenzione: ${evt.title}`,
        description: `${evt.summary}${attackSummary}`,
        details: evt.mechanics,
        roll,
        defendersDelta,
      });

      if (nextStatus === 'abandoned' && bastion.status !== 'abandoned') {
        newEntries.push({
          id: `log_${randomUUID()}`,
          timestamp: now,
          turn: nextTurn,
          day: nextDay,
          type: 'event',
          title: 'Bastione Trascurato e Abbandonato!',
          description: `Raggiunti ${nextMissedTurns} turni consecutivi senza ordini (pari al livello ${bastion.characterLevel} del PG): i dipendenti lasciano il Bastione secondo le regole DMG 2024.`,
        });
      }
    } else {
      const summaryParts = updatedFacilities
        .filter((f) => options?.ordersByInstance?.[f.instanceId] || f.lastOrder)
        .map((f) => {
          const def = getSpecialFacilityById(f.facilityId);
          const ord = options?.ordersByInstance?.[f.instanceId]?.order || f.lastOrder;
          return `${f.customName || def?.name || f.facilityId}: ${ord}`;
        });
      newEntries.push({
        id: `log_${randomUUID()}`,
        timestamp: now,
        turn: nextTurn,
        day: nextDay,
        type: 'turn',
        title: `Turno Bastione #${nextTurn} (+${BASTION_TURN_DAYS} gg)`,
        description:
          summaryParts.length > 0
            ? `Ordini impartiti: ${summaryParts.join(' · ')}`
            : 'Turno avanzato di 7 giorni con ordini alle strutture.',
      });
    }

    const nextLog = [...newEntries, ...bastion.eventLog].slice(0, 150);

    db.prepare(`
      UPDATE Bastion SET
        defendersCount = ?, armoryStocked = ?, facilitiesJson = ?, basicFacilitiesJson = ?,
        productionQueueJson = ?, completedItemsJson = ?,
        currentDay = ?, currentTurn = ?, missedTurns = ?, status = ?,
        eventLogJson = ?, updatedAt = ?
      WHERE id = ?
    `).run(
      nextDefenders,
      nextArmoryStocked ? 1 : 0,
      JSON.stringify(updatedFacilities),
      JSON.stringify(updatedBasicFacilities),
      JSON.stringify(remainingQueue),
      JSON.stringify(nextCompletedItems),
      nextDay,
      nextTurn,
      nextMissedTurns,
      nextStatus,
      JSON.stringify(nextLog),
      now,
      bastionId
    );

    const saved = db.prepare('SELECT * FROM Bastion WHERE id = ?').get(bastionId);
    return actionResponse({
      bastion: mapRowToBastion(saved),
      createdEntries: newEntries,
      completedItems: newlyCompleted,
    });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore durante l’avanzamento del Turno Bastione.');
  }
}

const BastionAiInputSchema = z.object({
  mode: z.enum(['event', 'facility', 'overview']),
  bastionName: z.string(),
  ownerName: z.string(),
  characterLevel: z.number().optional(),
  locationName: z.string().optional(),
  facilityName: z.string().optional(),
  eventTitle: z.string().optional(),
  eventMechanics: z.string().optional(),
  customPrompt: z.string().optional(),
  selectedModel: z.string().optional(),
});

const BastionAiOutputSchema = z.object({
  title: z.string(),
  narrative: z.string(),
  hirelingNote: z.string().optional(),
  plotHook: z.string().optional(),
});

const bastionAiPrompt = worldAi.definePrompt({
  name: 'bastionAiPrompt',
  input: { schema: BastionAiInputSchema },
  output: { schema: BastionAiOutputSchema },
  prompt: (input: z.infer<typeof BastionAiInputSchema>) => {
    if (input.mode === 'facility') {
      return `Sei un Dungeon Master esperto di D&D 5e (regole Bastioni DMG 2024).
Crea in italiano un dettaglio vivido e pronto per il tavolo per la struttura "${input.facilityName || 'Struttura Speciale'}" del Bastione "${input.bastionName}" di ${input.ownerName} (Livello ${input.characterLevel ?? 5})${input.locationName ? `, situato presso ${input.locationName}` : ''}.
${input.customPrompt ? `Indicazioni DM: ${input.customPrompt}` : ''}

Restituisci:
- title: nome o epiteto evocativo per l'ambiente
- narrative: descrizione sensoriale concisa (odori, suoni, arredi, atmosfera, 3-4 frasi)
- hirelingNote: nome, ruolo e vezzo caratteriale del dipendente principale
- plotHook: un breve spunto o voce locale legata a questa stanza`;
    }
    if (input.mode === 'overview') {
      return `Sei un Dungeon Master esperto di D&D 5e (regole Bastioni DMG 2024).
Scrivi in italiano una descrizione evocativa del Bastione "${input.bastionName}" appartenente a ${input.ownerName} (Livello ${input.characterLevel ?? 5})${input.locationName ? `, situato in ${input.locationName}` : ''}.
${input.customPrompt ? `Indicazioni DM: ${input.customPrompt}` : ''}

Restituisci:
- title: sottotitolo araldico o architettonico
- narrative: descrizione dell'aspetto esterno, dell'atmosfera e della reputazione locale (3-5 frasi)
- plotHook: un piccolo pettegolezzo o segreto locale legato alla tenuta`;
    }
    return `Sei un Dungeon Master esperto di D&D 5e (regole Bastioni DMG 2024).
Trasforma l'evento "${input.eventTitle || 'Evento del Bastione'}" in una scena narrativa giocabile per il Bastione "${input.bastionName}" di ${input.ownerName}${input.locationName ? ` (${input.locationName})` : ''}.
${input.eventMechanics ? `Meccanica ufficiale DMG 2024 da rispettare: ${input.eventMechanics}` : ''}
${input.customPrompt ? `Contesto aggiuntivo DM: ${input.customPrompt}` : ''}

Restituisci:
- title: titolo narrativo dell'evento
- narrative: cosa è successo al Bastione, chi è coinvolto e la situazione attuale al rientro del PG (4-5 frasi)
- hirelingNote: reazione o messaggio lasciato dal siniscalco/dipendente responsabile
- plotHook: 1-2 scelte o conseguenze immediate per il tavolo di gioco`;
  },
});

export async function generateBastionContentAction(input: {
  campaignId?: string;
  mode: 'event' | 'facility' | 'overview';
  bastionName: string;
  ownerName: string;
  characterLevel?: number;
  locationName?: string;
  facilityName?: string;
  eventTitle?: string;
  eventMechanics?: string;
  customPrompt?: string;
  selectedModel?: string;
}) {
  try {
    const { output } = await bastionAiPrompt({
      mode: input.mode,
      bastionName: input.bastionName || 'Bastione',
      ownerName: input.ownerName || 'Avventuriero',
      characterLevel: input.characterLevel,
      locationName: input.locationName,
      facilityName: input.facilityName,
      eventTitle: input.eventTitle,
      eventMechanics: input.eventMechanics,
      customPrompt: input.customPrompt,
      selectedModel: input.selectedModel,
    });
    logApiUsage('WORLD', 'success', 'generateBastionContentAction');
    return actionResponse({
      title: formatTitleOrTag(String(output?.title || input.eventTitle || input.facilityName || input.bastionName)),
      narrative: formatNarrativeText(String(output?.narrative || '')),
      hirelingNote: output?.hirelingNote ? formatNarrativeText(String(output.hirelingNote)) : '',
      plotHook: output?.plotHook ? formatNarrativeText(String(output.plotHook)) : '',
    });
  } catch (e: any) {
    logApiUsage('WORLD', 'error', e?.message || 'generateBastionContentAction');
    return actionResponse(null, e?.message || 'Errore nella generazione IA del Bastione.');
  }
}
