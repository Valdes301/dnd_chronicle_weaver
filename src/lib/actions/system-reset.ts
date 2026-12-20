'use server';

import db, { logApiUsage } from '@/lib/db';
import { actionResponse, normalizeCompendiumName } from '@/lib/utils';
import { readSystemJsonFile, writeSystemJsonFile, runAiWithRetry } from './utils';
import {
  getGenAI,
  safeGenerateContent,
  resolveServerSlotKey,
  formatGeminiErrorMessage,
} from '@/ai/genai-client';
import crypto from 'crypto';

export type ResetTargets = {
  npcs?: boolean;
  magicItems?: boolean;
  monsters?: boolean;
  spells?: boolean;
  skills?: boolean;
  shops?: boolean;
  locations?: boolean;
  combats?: boolean;
  lore?: boolean;
  rules?: boolean;
  sessions?: boolean;
  players?: boolean;
};

export async function resetCampaignSystemAction(campaignId: string, targets: ResetTargets): Promise<{ success: boolean; data: { success: boolean; counts: Record<string, number> } | null; error: string | null }> {
  try {
    const counts: Record<string, number> = {};
    const log = (msg: string) => console.log(`[RESET-ACTION] ${msg}`);

    db.transaction(() => {
      log(`Inizio reset per campagna ${campaignId} e sistema globale.`);

      if (targets.npcs) {
        const res = db.prepare("DELETE FROM Npc WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.npcs = res.changes;
      }

      if (targets.magicItems) {
        // 1. Wipe DB
        const res1 = db.prepare("DELETE FROM MagicItem WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        const res2 = db.prepare("DELETE FROM PossessedItems WHERE campaignId = ?").run(campaignId);
        counts.magicItems = res1.changes + res2.changes;

        // 2. Hide base JSON items + equipment (armor/weapons)
        const baseItems = [
          ...readSystemJsonFile<any>('magic-items.json', 'magicItems'),
          ...readSystemJsonFile<any>('common-items.json', 'commonItems'),
          ...readSystemJsonFile<any>('custom-items.json', 'items'),
          ...readSystemJsonFile<any>('equipment.json', 'armor'),
          ...readSystemJsonFile<any>('equipment.json', 'weapons'),
          ...readSystemJsonFile<any>('equipment.json', 'magicArmor'),
          ...readSystemJsonFile<any>('equipment.json', 'magicWeapons')
        ];
        const allNames = baseItems.map(i => i && i.name ? normalizeCompendiumName(i.name) : null).filter(Boolean) as string[];
        const existingDeleted = readSystemJsonFile<string>('deleted-items.json', 'deletedItems');
        const newDeleted = Array.from(new Set([...existingDeleted, ...allNames]));
        writeSystemJsonFile('deleted-items.json', 'deletedItems', newDeleted);
      }

      if (targets.monsters) {
        // 1. Wipe DB
        const res = db.prepare("DELETE FROM Monster WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.monsters = res.changes;

        // 2. Hide base JSON monsters
        const baseMonsters = [
          ...readSystemJsonFile<any>('monsters.json', 'monsters'),
          ...readSystemJsonFile<any>('custom-monsters.json', 'monsters')
        ];
        const allNames = baseMonsters.map(m => m && m.name ? normalizeCompendiumName(m.name) : null).filter(Boolean) as string[];
        const existingDeleted = readSystemJsonFile<string>('deleted-monsters.json', 'deletedMonsters');
        const newDeleted = Array.from(new Set([...existingDeleted, ...allNames]));
        writeSystemJsonFile('deleted-monsters.json', 'deletedMonsters', newDeleted);
      }

      if (targets.spells) {
        // 1. Wipe DB
        const res = db.prepare("DELETE FROM CustomSpell WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.spells = res.changes;

        // 2. Hide base JSON spells
        const baseSpells = [
          ...readSystemJsonFile<any>('spells.json', 'spells'),
          ...readSystemJsonFile<any>('custom-spells.json', 'spells')
        ];
        const allNames = baseSpells.map(s => s && s.name ? normalizeCompendiumName(s.name) : null).filter(Boolean) as string[];
        const existingDeleted = readSystemJsonFile<string>('deleted-spells.json', 'deletedSpells');
        const newDeleted = Array.from(new Set([...existingDeleted, ...allNames]));
        writeSystemJsonFile('deleted-spells.json', 'deletedSpells', newDeleted);
      }

      if (targets.skills) {
        // 1. Wipe DB
        const res = db.prepare("DELETE FROM CustomSkill WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.skills = res.changes;

        // 2. Hide base JSON skills
        const baseSkills = [
          ...readSystemJsonFile<any>('skills.json', 'skills'),
          ...readSystemJsonFile<any>('custom-skills.json', 'skills')
        ];
        const allNames = baseSkills.map(s => s && s.name ? normalizeCompendiumName(s.name) : null).filter(Boolean) as string[];
        const existingDeleted = readSystemJsonFile<string>('deleted-skills.json', 'deletedSkills');
        const newDeleted = Array.from(new Set([...existingDeleted, ...allNames]));
        writeSystemJsonFile('deleted-skills.json', 'deletedSkills', newDeleted);
      }

      if (targets.shops) {
        const res = db.prepare("DELETE FROM Shop WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.shops = res.changes;
      }
      if (targets.locations) {
        const res = db.prepare("DELETE FROM WorldLocation WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.locations = res.changes;
      }
      if (targets.combats) {
        const res = db.prepare("DELETE FROM Combat WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.combats = res.changes;
      }
      if (targets.lore) {
        const res1 = db.prepare("DELETE FROM LoreEntry WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        const res2 = db.prepare("DELETE FROM LoreVersion WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.lore = res1.changes + res2.changes;
      }
      if (targets.rules) {
        const res = db.prepare("DELETE FROM HomebrewRule WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.rules = res.changes;
        // Also empty the persistent JSON file
        writeSystemJsonFile('custom-rules.json', 'rules', []);
      }
      if (targets.sessions) {
        const res1 = db.prepare("DELETE FROM Session WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        const res2 = db.prepare("DELETE FROM StoryArc WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        const res3 = db.prepare("DELETE FROM CharacterEvent WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        const res4 = db.prepare("DELETE FROM Reward WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.sessions = res1.changes + res2.changes + res3.changes + res4.changes;
      }
      if (targets.players) {
        const res = db.prepare("DELETE FROM PlayerCharacter WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        db.prepare("DELETE FROM Bastion WHERE campaignId = ? OR campaignId = 'system'").run(campaignId);
        counts.players = res.changes;
      }
    })();

    log(`Reset completato. Conteggi: ${JSON.stringify(counts)}`);
    return actionResponse({ success: true, counts }, null);
  } catch (e: any) {
    console.error("[RESET-ACTION] Errore critico:", e);
    return actionResponse(null, e.message);
  }
}

export async function reconstructCompendiumFromCampaignAction(campaignId: string): Promise<{
  success: boolean;
  data: {
    message: string;
    counts: { npcs: number; items: number; monsters: number; spells: number };
  } | null;
  error: string | null;
}> {
  let aiCallStarted = false;
  let usedMasterFallback = false;
  try {
    const sessions = db.prepare("SELECT title, notes FROM Session WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[];
    const arcs = db.prepare("SELECT title, summary FROM StoryArc WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[];
    const lore = db.prepare("SELECT title, content FROM LoreEntry WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[];
    const rewards = db.prepare("SELECT name, description FROM Reward WHERE campaignId = ?").all(campaignId) as any[];

    if (!sessions.length && !arcs.length && !lore.length && !rewards.length) {
      return actionResponse(null, "Nessuna sessione, quest, arco narrativo o voce di lore trovata nella campagna da cui ricostruire i dati.");
    }

    const aggregatedText = [
      ...sessions.map(s => `[SESSIONE: ${s.title}]\nNote: ${s.notes || ''}`),
      ...arcs.map(a => `[ARCO NARRATIVO: ${a.title}]\nSintesi: ${a.summary || ''}`),
      ...lore.map(l => `[LORE: ${l.title}]\nContenuto: ${l.content || ''}`),
      ...rewards.map(r => `[RICOMPENSA: ${r.name}]\nDescrizione: ${r.description || ''}`)
    ].join('\n\n---\n\n').slice(0, 30000);

    const existingNpcs = new Set((db.prepare("SELECT name FROM Npc WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[]).map(n => normalizeCompendiumName(n.name)));
    const existingItems = new Set((db.prepare("SELECT name FROM MagicItem WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[]).map(i => normalizeCompendiumName(i.name)));
    const existingMonsters = new Set((db.prepare("SELECT name FROM Monster WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[]).map(m => normalizeCompendiumName(m.name)));
    const existingSpells = new Set((db.prepare("SELECT name FROM CustomSpell WHERE campaignId = ? OR campaignId = 'system'").all(campaignId) as any[]).map(s => normalizeCompendiumName(s.name)));

    const extractionSlot = resolveServerSlotKey('EXTRACTION');
    usedMasterFallback = extractionSlot.source === 'global_fallback';
    const genAi = getGenAI('EXTRACTION');

    const prompt = `Sei un Dungeon Master esperto di D&D 5e.
Analizza il seguente testo estratto dalla campagna/quest e identifica tutti i PNG (personaggi non giocanti), Oggetti Magici/Armi/Equipaggiamento, Mostri/Nemici e Incantesimi specifici menzionati.

TESTO CAMPAGNA:
${aggregatedText}

Restituisci ESCLUSIVAMENTE un oggetto JSON valido con la seguente struttura:
{
  "npcs": [
    {
      "name": "Nome PNG",
      "race": "Razza (es. Umano, Elfo, Nano)",
      "gender": "Genere",
      "alignment": "Allineamento (es. Legale Buono, Caotico Neutrale)",
      "role": "Ruolo o Professione (es. Mercante, Guardia, Alleato, Cattivo)",
      "description": "Descrizione dettagliata dell'aspetto, storia e personalità",
      "location": "Luogo in cui si trova",
      "personality": "Tratti di personalità",
      "inventory": "Equipaggiamento/Oggetti posseduti"
    }
  ],
  "items": [
    {
      "name": "Nome Oggetto",
      "type": "Tipo (es. Arma, Armatura, Oggetto Magico, Pozione, Anello)",
      "rarity": "Rarità (Comune, Non Comune, Raro, Molto Raro, Leggendario)",
      "attunement": "Sì / No / Requisito",
      "cost": "Valore (es. 500 mo)",
      "description": "Descrizione e proprietà dell'oggetto",
      "properties": "Proprietà e dettagli meccanici"
    }
  ],
  "monsters": [
    {
      "name": "Nome Mostro/Nemico",
      "type": "Tipo (es. Non-morto, Umanoide, Drago, Bestia)",
      "challengeRating": "Grado di Sfida (es. 1/2, 3, 5)",
      "hitPoints": "Punti Vita (es. 45 (6d8 + 18))",
      "armorClass": "Classe Armatura (es. 15 (Armatura di cuoio))",
      "description": "Descrizione tattica e aspetto del mostro"
    }
  ],
  "spells": [
    {
      "name": "Nome Incantesimo",
      "level": "Livello (es. Trucchetto, 1° Livello, 3° Livello)",
      "school": "Scuola di Magia (es. Evocazione, Invocazione)",
      "castingTime": "Tempo di Lancio (es. 1 azione)",
      "range": "Gittata (es. 18 metri)",
      "components": "Componenti (es. V, S, M)",
      "duration": "Durata (es. Concentrazione, fino a 1 minuto)",
      "description": "Effetto dettagliato dell'incantesimo"
    }
  ]
}`;

    const parseJsonObject = (rawText: string): any => {
      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
        throw new Error('INVALID_JSON: Risposta IA priva di oggetto JSON valido.');
      }
      const candidate = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(candidate);
      } catch (parseErr: any) {
        throw new Error(`INVALID_JSON: ${parseErr?.message || 'JSON non valido'}`);
      }
    };

    aiCallStarted = true;
    const parsed = await runAiWithRetry(
      async (model) => {
        const response = await safeGenerateContent(genAi, {
          model,
          contents: prompt,
          config: { responseMimeType: 'application/json' },
        });
        return parseJsonObject(response?.text || '{}');
      },
      undefined,
      'EXTRACTION'
    );

    logApiUsage('EXTRACTION', 'success');
    if (usedMasterFallback) {
      logApiUsage('MASTER', 'success');
    }

    const npcsCount = { val: 0 };
    const itemsCount = { val: 0 };
    const monstersCount = { val: 0 };
    const spellsCount = { val: 0 };

    db.transaction(() => {
      if (Array.isArray(parsed.npcs)) {
        for (const npc of parsed.npcs) {
          if (!npc.name) continue;
          const norm = normalizeCompendiumName(npc.name);
          if (existingNpcs.has(norm)) continue;
          const detailsPayload = JSON.stringify({
            role: npc.role || 'PNG Quest',
            occupation: npc.role || 'PNG Quest',
            appearance: npc.description || '',
            description: npc.description || '',
            location: npc.location || 'Varie',
            personality: npc.personality || '',
            inventory: npc.inventory || '',
          });
          db.prepare(`
            INSERT INTO Npc (id, campaignId, name, race, gender, age, status, alignment, details, updatedAt, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          `).run(
            crypto.randomUUID(),
            campaignId,
            npc.name,
            npc.race || 'Umano',
            npc.gender || 'Sconosciuto',
            '',
            'Vivo',
            npc.alignment || 'Neutrale',
            detailsPayload
          );
          npcsCount.val++;
        }
      }

      if (Array.isArray(parsed.items)) {
        for (const item of parsed.items) {
          if (!item.name) continue;
          const norm = normalizeCompendiumName(item.name);
          if (existingItems.has(norm)) continue;
          const fullDescription = [item.description || '', item.properties ? `Proprietà: ${item.properties}` : '']
            .filter(Boolean)
            .join('\n\n');
          db.prepare(`
            INSERT OR IGNORE INTO MagicItem (id, campaignId, name, type, rarity, attunement, cost, description, updatedAt, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          `).run(
            crypto.randomUUID(),
            campaignId,
            item.name,
            item.type || 'Oggetto Magico',
            item.rarity || 'Raro',
            item.attunement || 'No',
            item.cost || '100 mo',
            fullDescription
          );
          itemsCount.val++;
        }
      }

      if (Array.isArray(parsed.monsters)) {
        for (const m of parsed.monsters) {
          if (!m.name) continue;
          const norm = normalizeCompendiumName(m.name);
          if (existingMonsters.has(norm)) continue;
          db.prepare(`
            INSERT OR IGNORE INTO Monster (id, campaignId, name, type, challengeRating, hitPoints, armorClass, description, updatedAt, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          `).run(
            crypto.randomUUID(),
            campaignId,
            m.name,
            m.type || 'Umanoide',
            m.challengeRating || '1',
            m.hitPoints || '30',
            m.armorClass || '13',
            m.description || ''
          );
          monstersCount.val++;
        }
      }

      if (Array.isArray(parsed.spells)) {
        for (const s of parsed.spells) {
          if (!s.name) continue;
          const norm = normalizeCompendiumName(s.name);
          if (existingSpells.has(norm)) continue;
          db.prepare(`
            INSERT INTO CustomSpell (id, campaignId, name, level, school, casting_time, range, components, duration, description, updatedAt, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          `).run(
            crypto.randomUUID(),
            campaignId,
            s.name,
            s.level || '1° Livello',
            s.school || 'Invocazione',
            s.castingTime || '1 azione',
            s.range || '18 metri',
            s.components || 'V, S',
            s.duration || 'Istantanea',
            s.description || ''
          );
          spellsCount.val++;
        }
      }
    })();

    const totalCreated = npcsCount.val + itemsCount.val + monstersCount.val + spellsCount.val;
    const message = totalCreated > 0
      ? `Ricostruzione completata con successo! Ricreati: ${npcsCount.val} PNG, ${itemsCount.val} Oggetti/Armi, ${monstersCount.val} Mostri e ${spellsCount.val} Incantesimi.`
      : "Tutti gli elementi citati nelle quest e nella storia risultano già presenti nel database. Nessun nuovo elemento da ricreare.";

    return actionResponse({
      message,
      counts: {
        npcs: npcsCount.val,
        items: itemsCount.val,
        monsters: monstersCount.val,
        spells: spellsCount.val
      }
    });
  } catch (e: any) {
    if (aiCallStarted) {
      logApiUsage('EXTRACTION', 'error');
      if (usedMasterFallback) {
        logApiUsage('MASTER', 'error');
      }
    }
    const rawMsg = String(e?.message || e || 'Errore sconosciuto');
    const sqliteCode = typeof e?.code === 'string' && e.code.startsWith('SQLITE_') ? e.code : null;
    const formatted = sqliteCode
      ? `[${sqliteCode}] ${rawMsg}`
      : rawMsg.includes('INVALID_JSON')
        ? `[INVALID_JSON] Risposta IA non in formato JSON valido durante la ricostruzione.`
        : formatGeminiErrorMessage(e);
    console.error("[RECONSTRUCT-ACTION] Errore critico:", formatted, rawMsg);
    return actionResponse(null, formatted);
  }
}
