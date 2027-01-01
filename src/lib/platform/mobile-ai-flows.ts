'use client';

import { generateWithUserGeminiKey, testUserGeminiKey } from './mobile-gemini-client';
import { normalizeByokSlotId } from './secure-key-store';
import {
  getMobileActiveModel,
  getMobileSystemOverridePrompt,
  getMobileActiveHomebrewRulesString,
  logMobileApiUsage,
  getMobileDb,
  persistMobileTables,
  makeUuid,
} from './mobile-sqlite';
import { appendMobileAiLog } from './mobile-sqlite';
import { actionResponse } from '@/lib/utils';
import { formatNarrativeText, formatTitleOrTag, sanitizeMonsterType, cleanAiHallucinatoryLoops } from '@/lib/formatter';
import { normalizeWeaponMastery } from '@/lib/weapon-utils';
import type { GenerateNextSessionInput } from '@/lib/quest-types';
import type { TechType } from '@/lib/types';

async function runMobileAi(
  service: string,
  promptText: string | any[],
  systemInstruction?: string,
  responseSchema?: any,
  sectionKey?: string
): Promise<any> {
  const resolvedService = sectionKey || service;
  const model = await getMobileActiveModel(resolvedService);
  const systemPrompt = systemInstruction || (await getMobileSystemOverridePrompt(service.toLowerCase())) || 'Sei un assistente esperto per D&D 5e.';
  
  try {
    const res = await generateWithUserGeminiKey({
      contents: promptText,
      model,
      systemInstruction: systemPrompt,
      serviceName: resolvedService,
      ...(responseSchema ? { responseMimeType: 'application/json', responseSchema } : {}),
    });
    
    await logMobileApiUsage(service, 'success');
    appendMobileAiLog({ level: 'info', service, message: `Generazione completata con ${model}` });
    
    if (responseSchema && res.text) {
      try {
        return JSON.parse(res.text);
      } catch {
        // Fallback parsing if markdown wrapper exists
        const cleaned = res.text.replace(/```json/gi, '').replace(/```/g, '').trim();
        return JSON.parse(cleaned);
      }
    }
    return res.text;
  } catch (err: any) {
    await logMobileApiUsage(service, 'error');
    appendMobileAiLog({ level: 'error', service, message: err?.message || 'Errore IA' });
    throw err;
  }
}

export async function mobileTestServiceApiKey(serviceName: string, candidateKey?: string) {
  const slot = normalizeByokSlotId(serviceName);
  const model = await getMobileActiveModel(slot === 'GLOBAL' ? undefined : slot);
  const cleanCandidate = typeof candidateKey === 'string' && candidateKey.trim() ? candidateKey.trim() : undefined;
  const testRes = await testUserGeminiKey(cleanCandidate, model, slot);
  if (slot !== 'GLOBAL') {
    await logMobileApiUsage(slot, testRes.success ? 'success' : 'error');
  }
  return {
    success: testRes.success,
    data: {
      service: slot,
      latencyMs: testRes.latencyMs,
      model: testRes.model,
      message: testRes.message || (testRes.success ? 'Connessione stabilita con successo.' : 'Errore test.'),
    },
    error: testRes.error || null,
  };
}

export async function mobileTestAiModel(modelName: string) {
  const testRes = await testUserGeminiKey(undefined, modelName);
  return actionResponse({
    success: testRes.success,
    model: testRes.model,
    latencyMs: testRes.latencyMs,
    message: testRes.message,
    error: testRes.error,
  });
}

export async function mobileAskOracoloAi(prompt: string, history: { role: 'user' | 'model'; text: any }[], campaignId?: string) {
  try {
    const sanitizeText = (t: any): string => (typeof t === 'string' ? t : t ? JSON.stringify(t) : '');
    const chatContents = [
      ...(Array.isArray(history) ? history : []).map((h) => ({
        role: h.role === 'model' ? 'model' : 'user',
        parts: [{ text: sanitizeText(h.text) }],
      })),
      { role: 'user', parts: [{ text: sanitizeText(prompt) }] },
    ];
    const text = await runMobileAi('STORY', chatContents, "Sei l'Oracolo del Dungeon Master per D&D 5e. Fornisci risposte precise, utili e regolamentari.");
    const modelUsed = await getMobileActiveModel('STORY');
    const resultText = `${text}\n\n*(Modello IA: ${modelUsed})*`;
    return actionResponse({ text: resultText, modelUsed });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore Oracolo AI');
  }
}

export async function mobileInitializeAiSummary(campaignId: string) {
  try {
    const db = await getMobileDb();
    const camp = db.Campaign.find((c) => c.id === campaignId);
    if (!camp) throw new Error('Campagna non trovata.');
    const prompt = `Crea una sinossi iniziale epica e dettagliata per la campagna "${camp.name}" ambientata in "${camp.setting}". Descrizione: ${camp.description || 'Nessuna.'}`;
    const summary = await runMobileAi('SUMMARY', prompt, 'Sei un cronista di campagne epiche per D&D 5e.');
    camp.summary = summary;
    camp.updatedAt = new Date().toISOString();
    await persistMobileTables('Campaign');
    return actionResponse({ summary });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileSummarizeCampaign(campaignId: string) {
  try {
    const db = await getMobileDb();
    const camp = db.Campaign.find((c) => c.id === campaignId);
    const sessions = db.Session.filter((s) => s.campaignId === campaignId && !s.is_archived).sort((a, b) => a.session_number - b.session_number);
    if (sessions.length === 0) return actionResponse({ success: true });
    const history = sessions.map((s) => `Sessione ${s.session_number}: ${s.title}\n${s.notes || ''}`).join('\n---\n');
    const prompt = `Aggiorna la sinossi di campagna per "${camp?.name || 'Campagna'}" basandoti sulle seguenti sessioni:\n\n${history}`;
    const summary = await runMobileAi('SUMMARY', prompt, 'Sei il Grande Cronista. Distilla la storia in una sinossi coerente ed epica.');
    if (camp) {
      camp.summary = summary;
      camp.updatedAt = new Date().toISOString();
      await persistMobileTables('Campaign');
    }
    return actionResponse({ success: true, summary });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileGenerateArcSummary(arcId: string, sessionIds: string[]) {
  try {
    const db = await getMobileDb();
    const arc = db.StoryArc.find((a) => a.id === arcId);
    if (!arc) throw new Error('Arco non trovato.');
    const sessions = db.Session.filter((s) => sessionIds.includes(s.id)).sort((a, b) => a.session_number - b.session_number);
    const history = sessions.map((s) => `Sessione ${s.session_number}: ${s.title}\n${s.notes || ''}`).join('\n---\n');
    
    const schema = {
      type: 'OBJECT',
      properties: {
        newTitle: { type: 'STRING' },
        summary: { type: 'STRING' },
        worldImpact: { type: 'STRING' },
      },
      required: ['newTitle', 'summary', 'worldImpact'],
    };

    const prompt = `Analizza le sessioni di questo arco narrativo e produci un riassunto strutturato in JSON:\n\n${history}`;
    const result = await runMobileAi('SUMMARY', prompt, 'Sei un cronista di archi narrativi per D&D 5e.', schema);
    
    arc.title = result.newTitle || arc.title;
    arc.summary = result.summary || arc.summary;
    arc.world_impact = result.worldImpact || arc.world_impact;
    arc.updatedAt = new Date().toISOString();

    for (const s of sessions) {
      s.is_summarized = true;
      s.updatedAt = new Date().toISOString();
    }

    if (arc.status === 'active') {
      const camp = db.Campaign.find((c) => c.id === arc.campaignId);
      if (camp) camp.summary = arc.summary;
    }

    await persistMobileTables(['StoryArc', 'Session', 'Campaign']);
    return actionResponse({ success: true });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileGenerateNextSession(campaignWithRelations: any, recentSessions: any[], prompt: string, modification?: any) {
  try {
    const homebrewRulesStr = await getMobileActiveHomebrewRulesString(campaignWithRelations?.id);
    const pcsFormatted = (campaignWithRelations?.player_characters || []).map((pc: any) => `- **${pc.name}**: Livello ${pc.level || 1} ${pc.race || ''} ${pc.class || ''}`).join('\n') || 'Party di avventurieri';
    const sessionsFormatted = (recentSessions || []).slice(-3).map((s: any) => `Sessione ${s.session_number}: ${s.title}\n${(s.notes || '').slice(0, 300)}`).join('\n\n');

    const schema = {
      type: 'OBJECT',
      properties: {
        titleProposal: { type: 'STRING' },
        sessionOutline: { type: 'STRING' },
        xpAward: { type: 'NUMBER' },
        xpDetails: {
          type: 'OBJECT',
          properties: {
            combatXp: { type: 'NUMBER' },
            questMilestoneXp: { type: 'NUMBER' },
            explorationXp: { type: 'NUMBER' },
            roleplayDilemmaXp: { type: 'NUMBER' },
            xpBreakdownNotes: { type: 'STRING' },
          },
          required: ['combatXp', 'questMilestoneXp', 'explorationXp', 'roleplayDilemmaXp', 'xpBreakdownNotes'],
        },
        entities: {
          type: 'OBJECT',
          properties: {
            newMagicItems: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: { name: { type: 'STRING' }, type: { type: 'STRING' }, rarity: { type: 'STRING' }, description: { type: 'STRING' }, cost: { type: 'STRING' } },
                required: ['name', 'type', 'rarity', 'description'],
              },
            },
            newMonsters: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: { name: { type: 'STRING' }, type: { type: 'STRING' }, armorClass: { type: 'STRING' }, hitPoints: { type: 'STRING' }, challenge: { type: 'STRING' }, description: { type: 'STRING' } },
                required: ['name', 'armorClass', 'hitPoints', 'challenge'],
              },
            },
          },
        },
      },
      required: ['titleProposal', 'sessionOutline', 'xpAward', 'xpDetails', 'entities'],
    };

    const fullPrompt = `Campagna: ${campaignWithRelations?.name} (${campaignWithRelations?.setting})
Sinossi: ${campaignWithRelations?.summary || 'Nessuna'}
Sessioni recenti:
${sessionsFormatted}

Personaggi:
${pcsFormatted}

Regole Homebrew:
${homebrewRulesStr || 'Nessuna'}

Richiesta Master: ${prompt}
${modification ? `Modifica richiesta: ${modification.request} su ${modification.storyToModify}` : ''}
`;

    const res = await runMobileAi('STORY', fullPrompt, 'Sei un Dungeon Master esperto per D&D 5e. Genera la prossima sessione con dettagli tecnici in formato JSON.', schema);
    return actionResponse(true, res);
  } catch (e: any) {
    return actionResponse(false, null, e?.message || 'Errore generazione sessione');
  }
}

export async function mobileGenerateGranularQuest(config: any, modification?: any) {
  return mobileGenerateNextSession({ name: 'Campagna', setting: 'Fantasy' }, [], config.customPrompt || 'Genera una quest epica', modification);
}

export async function mobileAnalyzeManualQuest(campaignId: string, questText: string) {
  try {
    const db = await getMobileDb();
    const pcs = db.PlayerCharacter.filter((pc) => pc.campaignId === campaignId).map((pc) => pc.name);
    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        sessionOutline: { type: 'STRING' },
        estimatedXp: { type: 'NUMBER' },
        entities: {
          type: 'OBJECT',
          properties: {
            newMagicItems: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, type: { type: 'STRING' }, rarity: { type: 'STRING' }, description: { type: 'STRING' } }, required: ['name', 'type', 'rarity', 'description'] } },
            newMonsters: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, armorClass: { type: 'STRING' }, hitPoints: { type: 'STRING' }, challenge: { type: 'STRING' }, description: { type: 'STRING' } }, required: ['name', 'armorClass', 'hitPoints', 'challenge'] } },
          },
        },
      },
      required: ['title', 'sessionOutline', 'estimatedXp', 'entities'],
    };
    const prompt = `Campagna ID: ${campaignId}\nPG del party (escludi dai PNG): ${pcs.join(', ') || 'Nessuno'}\n\nTesto della quest:\n${questText}`;
    const res = await runMobileAi('EXTRACTION', prompt, 'Analizza il testo della quest inserito dal DM ed estrai entità e struttura in JSON.', schema);
    return actionResponse({
      ...res,
      xpAward: res?.estimatedXp ?? 0,
    });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileScanSessionForLoot(sessionId: string) {
  try {
    const db = await getMobileDb();
    const session = db.Session.find((s) => s.id === sessionId);
    if (!session || !session.notes) throw new Error('Sessione non trovata.');

    const schema = {
      type: 'OBJECT',
      properties: {
        newMagicItems: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, type: { type: 'STRING' }, rarity: { type: 'STRING' }, description: { type: 'STRING' }, cost: { type: 'STRING' } }, required: ['name', 'type', 'rarity', 'description'] } },
        newMonsters: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, armorClass: { type: 'STRING' }, hitPoints: { type: 'STRING' }, challenge: { type: 'STRING' }, description: { type: 'STRING' } }, required: ['name', 'armorClass', 'hitPoints', 'challenge'] } },
        rewards: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, description: { type: 'STRING' } }, required: ['name', 'description'] } },
      },
      required: ['newMagicItems', 'newMonsters', 'rewards'],
    };

    const entities = await runMobileAi('EXTRACTION', session.notes, 'Estrai tesori, oggetti magici, mostri e ricompense da queste note di sessione in JSON.', schema);
    const now = new Date().toISOString();

    for (const item of entities?.newMagicItems || []) {
      const itemId = makeUuid();
      db.MagicItem.push({
        id: itemId,
        campaignId: session.campaignId,
        name: formatTitleOrTag(item.name),
        type: item.type || 'Oggetto Magico',
        rarity: item.rarity || 'Comune',
        attunement: 'No',
        description: item.description || '',
        cost: item.cost || 'N/D',
        techType: 'damage',
        createdAt: now,
        updatedAt: now,
      });
      db.SessionLoot.push({ sessionId, entityId: itemId, entityType: 'item' });
    }

    for (const m of entities?.newMonsters || []) {
      const monsterId = makeUuid();
      db.Monster.push({
        id: monsterId,
        campaignId: session.campaignId,
        name: formatTitleOrTag(m.name),
        type: 'Mostro',
        armorClass: String(m.armorClass || '10'),
        hitPoints: String(m.hitPoints || '10'),
        challenge: String(m.challenge || '1'),
        description: m.description || '',
        createdAt: now,
        updatedAt: now,
      });
      db.SessionLoot.push({ sessionId, entityId: monsterId, entityType: 'monster' });
    }

    for (const r of entities?.rewards || []) {
      db.Reward.push({
        id: makeUuid(),
        campaignId: session.campaignId,
        sessionId,
        name: formatTitleOrTag(r.name),
        description: r.description || '',
      });
    }

    session.loot_scanned = true;
    session.updatedAt = now;
    await persistMobileTables(['MagicItem', 'Monster', 'Reward', 'SessionLoot', 'Session']);
    return actionResponse({ success: true });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}


export async function mobileGenerateLocation(input: any) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        sight: { type: 'STRING' },
        sound: { type: 'STRING' },
        smell: { type: 'STRING' },
        pointsOfInterest: { type: 'ARRAY', items: { type: 'STRING' } },
        secret: { type: 'STRING' },
        mapSvg: { type: 'STRING' },
      },
      required: ['title', 'sight', 'sound', 'smell', 'pointsOfInterest', 'secret'],
    };
    const res = await runMobileAi('WORLD', `Genera un luogo fantastico per D&D 5e. Contesto: ${input.prompt || input.atmosphere || 'Dungeon o città'}`, 'Sei un Architetto di Mondi per D&D 5e.', schema);
    return actionResponse(res);
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileGenerateMap(input: any) {
  try {
    const mapType = input?.mapType || 'Dungeon';
    const complexity = input?.complexity || 'Semplice';
    const mode = input?.mode || 'blueprint';

    if (mode === 'svg') {
      const svgPrompt = `Genera una mappa SVG per D&D 5e (${mapType}, ${complexity}). Restituisci SOLO <svg viewBox="0 0 1000 700">...</svg> con sfondo TRASPARENTE (nessun rect fill="white") e data-master-only="true" su trappole/segreti. Richiesta: ${input?.prompt || ''}`;
      const contents: any = input?.photoDataUri
        ? [{ inlineData: { mimeType: 'image/jpeg', data: String(input.photoDataUri).replace(/^data:[^;]+;base64,/, '') } }, { text: svgPrompt }]
        : svgPrompt;
      const svgText = await runMobileAi('WORLD', contents, 'Sei un cartografo fantasy esperto. Restituisci esclusivamente codice SVG puro.');
      const match = String(svgText || '').match(/<svg[\s\S]*?>[\s\S]*?<\/svg>/i);
      return actionResponse({
        svgString: match ? match[0] : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700"><text x="500" y="350" fill="#26211c" text-anchor="middle">Mappa Non Disponibile</text></svg>',
      });
    }

    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        visualStyle: { type: 'STRING' },
        baseTerrain: { type: 'STRING' },
        rooms: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              id: { type: 'STRING' },
              name: { type: 'STRING' },
              x: { type: 'NUMBER' },
              y: { type: 'NUMBER' },
              w: { type: 'NUMBER' },
              h: { type: 'NUMBER' },
              shape: { type: 'STRING' },
              floor: { type: 'STRING' },
              walled: { type: 'BOOLEAN' },
              masterOnly: { type: 'BOOLEAN' },
            },
            required: ['name', 'x', 'y', 'w', 'h'],
          },
        },
        paths: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              kind: { type: 'STRING' },
              width: { type: 'NUMBER' },
              masterOnly: { type: 'BOOLEAN' },
              points: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: { x: { type: 'NUMBER' }, y: { type: 'NUMBER' } },
                  required: ['x', 'y'],
                },
              },
            },
            required: ['kind', 'points'],
          },
        },
        zones: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              kind: { type: 'STRING' },
              x: { type: 'NUMBER' },
              y: { type: 'NUMBER' },
              r: { type: 'NUMBER' },
            },
            required: ['kind', 'x', 'y', 'r'],
          },
        },
        stamps: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              kind: { type: 'STRING' },
              x: { type: 'NUMBER' },
              y: { type: 'NUMBER' },
              scale: { type: 'NUMBER' },
              rotation: { type: 'NUMBER' },
              masterOnly: { type: 'BOOLEAN' },
              label: { type: 'STRING' },
            },
            required: ['kind', 'x', 'y'],
          },
        },
        pins: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              content: { type: 'STRING' },
              category: { type: 'STRING' },
              x: { type: 'NUMBER' },
              y: { type: 'NUMBER' },
              masterOnly: { type: 'BOOLEAN' },
              matchedEntityName: { type: 'STRING' },
            },
            required: ['title', 'content', 'category', 'x', 'y'],
          },
        },
      },
      required: ['rooms', 'paths', 'stamps', 'pins'],
    };

    const isSingleRoomPrompt = /\b(singol[ao] stanza|una stanza|stanza singola|single room|una sola camera|singola camera)\b/i.test(
      input?.prompt || ''
    );
    const minRooms = isSingleRoomPrompt ? 1 : complexity === 'Dettagliata' ? 5 : 3;
    const entitiesBlock =
      Array.isArray(input?.knownEntities) && input.knownEntities.length > 0
        ? `\nEntità reali della campagna (usa matchedEntityName esatto nei pin quando rilevante):\n${input.knownEntities
            .map((e: any) => `- ${e.name} [${e.type}]`)
            .join('\n')}`
        : '';

    const layoutBlock =
      input?.proceduralLayout?.rooms?.length
        ? `\nPlanimetria procedurale 0..100 (non sovrapporre le stanze):\nStanze: ${JSON.stringify(
            input.proceduralLayout.rooms
          )}\nCorridoi: ${JSON.stringify(input.proceduralLayout.corridors)}`
        : '';

    const promptText = `Progetta una mappa JSON strutturata (coordinate 0..100 dove x=0,y=0 è NORD-OVEST e x=100,y=100 è SUD-EST) per D&D 5e.
Tipo: ${mapType} | Dettaglio: ${complexity}
Descrizione: ${input?.prompt || 'Scenario fantasy'}${layoutBlock}${entitiesBlock}
REGOLE:
- Geografia: Nord y 6..32, Centro y 34..64, Sud y 66..92; Ovest x 6..32, Est x 66..92. Se ci sono 2 piani, affianca Piano Terra (Ovest) e Piano Superiore (Est) con scale.
- visualStyle: usa "night" su cripte, caverne o sotterranei gelidi/bui; "parchment" su manieri, città diurne e mappe regionali.
- rooms (OBBLIGATORIO almeno ${minRooms} stanze/caverne con x,y,w,h validi): shape "irregular" per caverne/tunnel organici, "ellipse" per pozzi/cisterne, "rect" per sale squadrate.
- paths: collega sempre tutte le stanze fino al loro interno con corridoi/strade (mai staccati a metà).
- zones: forest, water, swamp, sand, snow, rubble, lava, grass, dirt, mushrooms, slime, arcane, emerald, chasm.
- Timbri validi: tree-oak, tree-pine, tree-palm, boulder, stalagmite, bush, mountain, waterfall, door-wood, door-double, door-secret, stairs-straight, stairs-spiral, pillar, bridge, chest, altar, table-round, table-rect, bed, barrel, campfire, trap-spikes, compass, tower, castle-ruin, camp-tent, anchor.
- Usa masterOnly:true SOLO per porte segrete, trappole e tesori nascosti (mai su aree pubbliche).`;

    const contents: any = input?.photoDataUri
      ? [{ inlineData: { mimeType: 'image/jpeg', data: String(input.photoDataUri).replace(/^data:[^;]+;base64,/, '') } }, { text: promptText }]
      : promptText;

    let blueprint: any = null;
    try {
      blueprint = await runMobileAi(
        'WORLD',
        contents,
        'Sei un Architetto Cartografo per D&D 5e. Restituisci esclusivamente JSON strutturato.',
        schema
      );
      if (Array.isArray(blueprint)) blueprint = blueprint[0] || null;
      if (blueprint?.blueprint) blueprint = blueprint.blueprint;
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (
        msg.includes('chiave') ||
        msg.includes('quota') ||
        msg.includes('429') ||
        msg.includes('timeout') ||
        msg.includes('503') ||
        msg.includes('resource_exhausted')
      ) {
        throw err;
      }
      blueprint = null;
    }

    const hasRooms = Array.isArray(blueprint?.rooms) && blueprint.rooms.length > 0;
    const hasZones = Array.isArray(blueprint?.zones) && blueprint.zones.length > 0;

    if (!hasRooms && (!hasZones || mapType === 'Dungeon')) {
      const retryPrompt = `${promptText}\nRESTITUISCI SOLO JSON PURO (nessun markdown) con almeno ${minRooms} stanze in "rooms" più "paths", "zones", "stamps" e "pins".`;
      const retryContents: any = input?.photoDataUri
        ? [{ inlineData: { mimeType: 'image/jpeg', data: String(input.photoDataUri).replace(/^data:[^;]+;base64,/, '') } }, { text: retryPrompt }]
        : retryPrompt;
      const retryRaw = await runMobileAi(
        'WORLD',
        retryContents,
        'Sei un Architetto Cartografo per D&D 5e. Rispondi esclusivamente con un oggetto JSON valido.'
      );
      try {
        const cleaned = String(retryRaw || '')
          .replace(/```json/gi, '')
          .replace(/```/g, '')
          .trim()
          .replace(/,(\s*[}\]])/g, '$1');
        const sIdx = cleaned.indexOf('{');
        const eIdx = cleaned.lastIndexOf('}');
        let parsedRetry = JSON.parse(
          (sIdx !== -1 && eIdx > sIdx ? cleaned.slice(sIdx, eIdx + 1) : cleaned).replace(/,(\s*[}\]])/g, '$1')
        );
        if (Array.isArray(parsedRetry)) parsedRetry = parsedRetry[0] || {};
        if (parsedRetry?.blueprint) parsedRetry = parsedRetry.blueprint;
        if ((parsedRetry?.rooms?.length || 0) >= (blueprint?.rooms?.length || 0)) {
          blueprint = parsedRetry;
        }
      } catch {
        // mantieni eventuale risposta precedente o fallback procedurale
      }
    }

    if (!blueprint || typeof blueprint !== 'object') {
      blueprint = { rooms: [], paths: [], zones: [], stamps: [], pins: [] };
    }

    if (
      (!Array.isArray(blueprint.rooms) || blueprint.rooms.length === 0) &&
      Array.isArray(input?.proceduralLayout?.rooms) &&
      input.proceduralLayout.rooms.length > 0
    ) {
      blueprint.rooms = input.proceduralLayout.rooms.map((pr: any, idx: number) => ({
        id: pr.id || `R${idx + 1}`,
        name: idx === 0 ? 'Ingresso' : `Stanza ${idx + 1}`,
        x: pr.x,
        y: pr.y,
        w: pr.w,
        h: pr.h,
        shape: 'rect',
        floor: 'stone',
        walled: true,
        masterOnly: false,
      }));
      if (!Array.isArray(blueprint.stamps) || blueprint.stamps.length === 0) {
        blueprint.stamps = (input.proceduralLayout.corridors || []).map((c: any) => ({
          kind: 'door-wood',
          x: c.doorX,
          y: c.doorY,
          scale: 0.85,
          rotation: 0,
        }));
      }
    }

    if (
      (!Array.isArray(blueprint.paths) || blueprint.paths.length === 0) &&
      Array.isArray(input?.proceduralLayout?.corridors) &&
      Array.isArray(blueprint.rooms) &&
      blueprint.rooms.length > 0
    ) {
      blueprint.paths = input.proceduralLayout.corridors.map((c: any) => ({
        kind: 'corridor',
        width: 3.4,
        masterOnly: false,
        points: [
          { x: c.fromX, y: c.fromY },
          { x: c.midX, y: c.midY },
          { x: c.toX, y: c.toY },
        ],
      }));
    }

    if (
      (!Array.isArray(blueprint.rooms) || blueprint.rooms.length === 0) &&
      (!Array.isArray(blueprint.zones) || blueprint.zones.length === 0)
    ) {
      throw new Error("L'IA ha restituito una planimetria vuota. Riprova tra qualche secondo.");
    }

    return actionResponse({ blueprint });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileSuggestStoryMaps(input: {
  storyTitle?: string;
  storyText: string;
  campaignSetting?: string;
  knownEntities?: Array<{ name: string; type: string; role?: string }>;
}) {
  try {
    const cleanText = (input?.storyText || '').trim();
    if (!cleanText) {
      throw new Error('Inserisci o genera prima il testo della storia per proporre le mappe.');
    }
    const schema = {
      type: 'OBJECT',
      properties: {
        suggestions: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              mapType: { type: 'STRING' },
              complexity: { type: 'STRING' },
              reason: { type: 'STRING' },
              prompt: { type: 'STRING' },
            },
            required: ['title', 'mapType', 'complexity', 'reason', 'prompt'],
          },
        },
      },
      required: ['suggestions'],
    };
    const entitiesHint =
      Array.isArray(input.knownEntities) && input.knownEntities.length > 0
        ? `\nEntità campagna (cita nei prompt se pertinenti): ${input.knownEntities
            .slice(0, 24)
            .map((e) => e.name)
            .join(', ')}`
        : '';
    const prompt = `Analizza questa storia di D&D 5e e proponi 2-4 mappe utili (Dungeon, Città o Regionale).
Titolo: ${input.storyTitle || 'Sessione'}
Ambientazione: ${input.campaignSetting || 'Fantasy'}${entitiesHint}
Testo:\n${cleanText.slice(0, 8000)}`;
    const parsed = await runMobileAi(
      'SUMMARY',
      prompt,
      'Sei un Architetto Cartografo per D&D 5e. Proponi mappe concrete in formato JSON.',
      schema
    );
    const list = Array.isArray(parsed?.suggestions) ? parsed.suggestions : [];
    const suggestions = list.slice(0, 5).map((s: any, idx: number) => {
      const rawType = String(s?.mapType || '').toLowerCase();
      const mapType = rawType.includes('citt') ? 'Città' : rawType.includes('region') ? 'Regionale' : 'Dungeon';
      const complexity = String(s?.complexity || '').toLowerCase().includes('sempl') ? 'Semplice' : 'Dettagliata';
      return {
        title: String(s?.title || `Mappa #${idx + 1}`).trim(),
        mapType,
        complexity,
        reason: String(s?.reason || 'Area chiave della storia.').trim(),
        prompt: String(s?.prompt || s?.title || '').trim(),
      };
    });
    return actionResponse({ suggestions });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore analisi storia per mappe');
  }
}

export async function mobileGenerateNpc(input: any) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING' },
        race: { type: 'STRING' },
        occupation: { type: 'STRING' },
        appearance: { type: 'STRING' },
        personality: { type: 'STRING' },
        mannerism: { type: 'STRING' },
        secret: { type: 'STRING' },
        encounterHook: { type: 'STRING' },
      },
      required: ['name', 'race', 'occupation', 'appearance', 'personality', 'mannerism', 'secret', 'encounterHook'],
    };
    const res = await runMobileAi('WORLD', `Genera un PNG dettagliato per D&D 5e. Contesto: ${JSON.stringify(input)}`, 'Sei un Maestro delle Relazioni e dei PNG per D&D 5e.', schema);
    return actionResponse(res);
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileUpdateNpcIdentity(npcId: string, instruction: string) {
  try {
    const db = await getMobileDb();
    const npc = db.Npc.find((n) => n.id === npcId);
    if (!npc) throw new Error('PNG non trovato.');
    const details = typeof npc.details === 'string' ? JSON.parse(npc.details || '{}') : npc.details;
    const prompt = `Aggiorna l'identità di questo PNG (${npc.name}): ${JSON.stringify(details)}. Istruzione: ${instruction}`;
    const schema = {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING' },
        race: { type: 'STRING' },
        occupation: { type: 'STRING' },
        appearance: { type: 'STRING' },
        personality: { type: 'STRING' },
        mannerism: { type: 'STRING' },
        secret: { type: 'STRING' },
        encounterHook: { type: 'STRING' },
      },
      required: ['name', 'race', 'occupation', 'appearance', 'personality', 'mannerism', 'secret', 'encounterHook'],
    };
    const res = await runMobileAi('WORLD', prompt, 'Aggiorna i dati del PNG in JSON.', schema);
    npc.name = res.name || npc.name;
    npc.race = res.race || npc.race;
    npc.occupation = res.occupation || npc.occupation;
    npc.details = JSON.stringify(res);
    npc.updatedAt = new Date().toISOString();
    await persistMobileTables('Npc');
    return actionResponse({ success: true, details: res });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileDeepNpcElaboration(npcId: string, focusTopic: string) {
  try {
    const db = await getMobileDb();
    const npc = db.Npc.find((n) => n.id === npcId);
    if (!npc) throw new Error('PNG non trovato.');
    const details = typeof npc.details === 'string' ? JSON.parse(npc.details || '{}') : npc.details;
    const prompt = `Approfondisci il background e i segreti del PNG "${npc.name}" focalizzandoti su: "${focusTopic}". Dati attuali: ${JSON.stringify(details)}`;
    const text = await runMobileAi('WORLD', prompt, 'Sei un narratore di D&D 5e.');
    return actionResponse({ elaboration: text });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileGenerateShop(input: any) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        shopName: { type: 'STRING' },
        ownerName: { type: 'STRING' },
        ownerDescription: { type: 'STRING' },
        customItems: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: { name: { type: 'STRING' }, type: { type: 'STRING' }, rarity: { type: 'STRING' }, cost: { type: 'STRING' }, description: { type: 'STRING' } },
            required: ['name', 'type', 'rarity', 'cost', 'description'],
          },
        },
      },
      required: ['shopName', 'ownerName', 'ownerDescription', 'customItems'],
    };
    const res = await runMobileAi(
      'SHOPS',
      `Genera una bottega per D&D 5e (tipo: ${input?.shopType || 'Mercante Generale'}) con ${input?.numAiItems ?? 3} oggetti unici normali${input?.generateCursed ? ' più 2 oggetti maledetti ("Occasioni Irripetibili")' : ''}. Se numAiItems > 0 includi sempre almeno una pozione (preferibilmente curativa). ${input?.shopType === 'Bernard' ? 'Il negozio si chiama obbligatoriamente "Il magnifico emporio di Bernard" e Bernard non vende oggetti maledetti.' : ''} Contesto: ${JSON.stringify(input)}`,
      'Sei un Dungeon Master esperto in botteghe fantastiche. Rispondi in italiano.',
      schema
    );
    return actionResponse(res);
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileGenerateCombat(input: any) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        scenario: { type: 'STRING' },
        enemies: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: { name: { type: 'STRING' }, quantity: { type: 'NUMBER' }, stats: { type: 'STRING' }, description: { type: 'STRING' } },
            required: ['name', 'quantity', 'stats', 'description'],
          },
        },
        strategy: { type: 'STRING' },
        xpTotal: { type: 'NUMBER' },
      },
      required: ['title', 'scenario', 'enemies', 'strategy', 'xpTotal'],
    };
    const res = await runMobileAi('STORY', `Genera un incontro di combattimento bilanciato per D&D 5e. Contesto: ${JSON.stringify(input)}`, 'Sei un Maestro della Strategia per D&D 5e.', schema);
    return actionResponse(res);
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileGenerateTreasure(input: any) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: { name: { type: 'STRING' }, type: { type: 'STRING' }, rarity: { type: 'STRING' }, description: { type: 'STRING' }, cost: { type: 'STRING' }, isCursed: { type: 'BOOLEAN' }, techType: { type: 'STRING' } },
            required: ['name', 'type', 'rarity', 'description', 'cost'],
          },
        },
      },
      required: ['title', 'items'],
    };
    const res = await runMobileAi('STORY', `Genera un tesoro memorabile per D&D 5e. Contesto: ${JSON.stringify(input)}`, 'Sei un Maestro dei Tesori per D&D 5e.', schema);
    return actionResponse(res);
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileQuickImprov(input: any) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: { text: { type: 'STRING' }, focus: { type: 'STRING' }, isFalse: { type: 'BOOLEAN' } },
            required: ['text', 'focus', 'isFalse'],
          },
        },
      },
      required: ['items'],
    };
    const res = await runMobileAi('STORY', `Fornisci spunti di improvvisazione istantanea per D&D 5e. Richiesta: ${JSON.stringify(input)}`, "Sei l'Oste della Taverna.", schema);
    return actionResponse(res);
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileGenerateQuickQuest(input: any) {
  try {
    const db = await getMobileDb();
    const camp = input?.campaignId ? db.Campaign.find((c) => c.id === input.campaignId) : null;
    const homebrewRulesStr = input?.campaignId ? await getMobileActiveHomebrewRulesString(input.campaignId) : '';
    const { getSituationLabel } = await import('@/lib/quick-quest-presets');

    const situationLabel = input?.customSituation?.trim() || getSituationLabel(input?.situation || '');
    const truthMode = input?.truthMode || 'normal';
    const partyLevel = Number(input?.partyLevel) || 3;
    const partySize = Number(input?.partySize) || 4;
    const duration = input?.duration || 'mini';
    const tone = input?.tone || 'misto';
    const includeCombat = input?.includeCombat !== false;

    const durationHint =
      duration === 'lampo'
        ? 'Incontro lampo da 15-30 min: crea esattamente 2 scene essenziali.'
        : duration === 'sessione'
          ? 'Quest completa da sessione (3+ ore): crea 4 scene ben ritmate.'
          : 'Mini-quest da 1-2 ore: crea 3 scene dinamiche con bivi chiari.';

    const truthRule =
      truthMode === 'false_rumor'
        ? 'DICERIA FALSA (DEPISTAGGIO): NON rendere MAI letteralmente vera la diceria. Spiega in dmTruth e rumorResolutionNote la vera realtà nascosta, chi ha sparso il falso e perché (trappola, copertura, equivoco, rivalità).'
        : truthMode === 'true_rumor'
          ? 'DICERIA VERA: conferma il nucleo dello spunto in dmTruth aggiungendo una complicazione o dettaglio nascosto interessante.'
          : 'SPUNTO LIBERO: scegli la verità narrativa più coinvolgente per il DM.';

    const combatRule = includeCombat
      ? `Includi un incontro bilanciato per ${partySize} PG liv. ${partyLevel} con alternativa non violenta.`
      : 'Evita combattimenti obbligati: usa pericolo ambientale, tensione sociale o fuga.';

    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        situationLabel: { type: 'STRING' },
        readAloudHook: { type: 'STRING' },
        dmTruth: { type: 'STRING' },
        rumorResolutionNote: { type: 'STRING' },
        npc: {
          type: 'OBJECT',
          properties: {
            name: { type: 'STRING' },
            role: { type: 'STRING' },
            trait: { type: 'STRING' },
            secret: { type: 'STRING' },
          },
          required: ['name', 'role', 'trait', 'secret'],
        },
        scenes: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              summary: { type: 'STRING' },
              choices: { type: 'ARRAY', items: { type: 'STRING' } },
              skillCheck: { type: 'STRING' },
              twist: { type: 'STRING' },
            },
            required: ['title', 'summary'],
          },
        },
        encounter: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            threat: { type: 'STRING' },
            tactics: { type: 'STRING' },
            escapeOption: { type: 'STRING' },
            xpEstimate: { type: 'NUMBER' },
          },
          required: ['title', 'threat', 'tactics'],
        },
        rewards: { type: 'ARRAY', items: { type: 'STRING' } },
        nextHook: { type: 'STRING' },
      },
      required: ['title', 'readAloudHook', 'dmTruth', 'npc', 'scenes', 'encounter', 'rewards'],
    };

    const prompt = `Genera una quest al volo per D&D 5e in italiano, giocabile immediatamente al tavolo.
Campagna: ${input?.campaignName || camp?.name || 'Campagna D&D'} (${input?.campaignSetting || camp?.setting || 'Fantasy'})
${homebrewRulesStr ? `Regole Homebrew:\n${homebrewRulesStr}\n` : ''}
Situazione: ${situationLabel}
Party: ${partySize} PG liv. ${partyLevel}
Durata: ${durationHint}
Tono: ${tone}
Combattimento: ${combatRule}
${input?.hookText?.trim() ? `Spunto / Diceria: "${input.hookText.trim()}"` : 'Spunto: inventa tu un aggancio immediato coerente con la situazione.'}
${truthRule}
Includi readAloudHook da leggere ad alta voce, dmTruth riservato al DM, un PNG con tratto e segreto, scene con scelte/prove CD/twist, encounter con alternativa non violenta e stima PX, ricompense e nextHook.`;

    const raw = await runMobileAi(
      'STORY',
      prompt,
      "Sei un assistente d'improvvisazione al tavolo per Dungeon Master di D&D 5e. Rispondi esclusivamente in JSON valido.",
      schema
    );

    const normalized = {
      title: formatTitleOrTag(raw?.title) || `Quest: ${situationLabel}`,
      situationLabel,
      readAloudHook: formatNarrativeText(raw?.readAloudHook || ''),
      dmTruth: formatNarrativeText(raw?.dmTruth || ''),
      rumorResolutionNote: formatNarrativeText(raw?.rumorResolutionNote || ''),
      npc: {
        name: formatTitleOrTag(raw?.npc?.name) || 'Sconosciuto',
        role: formatTitleOrTag(raw?.npc?.role) || 'Contatto locale',
        trait: formatNarrativeText(raw?.npc?.trait || ''),
        secret: formatNarrativeText(raw?.npc?.secret || ''),
      },
      scenes: Array.isArray(raw?.scenes)
        ? raw.scenes.map((s: any) => ({
            title: formatTitleOrTag(s?.title) || 'Scena',
            summary: formatNarrativeText(s?.summary || ''),
            choices: Array.isArray(s?.choices) ? s.choices.map((c: any) => formatNarrativeText(String(c || ''))).filter(Boolean) : [],
            skillCheck: formatNarrativeText(s?.skillCheck || ''),
            twist: formatNarrativeText(s?.twist || ''),
          })).filter((s: any) => s.summary.length > 0)
        : [],
      encounter: {
        title: formatTitleOrTag(raw?.encounter?.title) || 'Ostacolo Imprevisto',
        threat: formatNarrativeText(raw?.encounter?.threat || ''),
        tactics: formatNarrativeText(raw?.encounter?.tactics || ''),
        escapeOption: formatNarrativeText(raw?.encounter?.escapeOption || ''),
        xpEstimate: Number.isFinite(Number(raw?.encounter?.xpEstimate)) ? Math.max(0, Math.round(Number(raw.encounter.xpEstimate))) : 0,
      },
      rewards: Array.isArray(raw?.rewards) ? raw.rewards.map((r: any) => formatNarrativeText(String(r || ''))).filter(Boolean) : [],
      nextHook: formatNarrativeText(raw?.nextHook || ''),
    };

    return actionResponse(true, normalized);
  } catch (e: any) {
    return actionResponse(false, null, e?.message || 'Errore generazione Quest al Volo');
  }
}

export async function mobileExtractLore(input: any) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        category: { type: 'STRING' },
        subtitle: { type: 'STRING' },
        content: { type: 'STRING' },
        tags: { type: 'STRING' },
      },
      required: ['title', 'category', 'content'],
    };
    const res = await runMobileAi('IMPORT', `Estrai un dossier di Lore enciclopedico da: ${JSON.stringify(input)}`, 'Sei il Grande Archivista di Candlekeep.', schema);
    return actionResponse(res);
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileExpandLore(entryId: string, instruction: string) {
  try {
    const db = await getMobileDb();
    const entry = db.LoreEntry.find((l) => l.id === entryId);
    if (!entry) throw new Error('Voce Lore non trovata.');
    const prompt = `Espandi questo dossier di Lore (${entry.title}):\n\n${entry.content}\n\nIstruzione: ${instruction}`;
    const text = await runMobileAi('IMPORT', prompt, 'Sei il Grande Archivista di Candlekeep.');
    entry.content = formatNarrativeText(`${entry.content}\n\n${text}`);
    entry.updatedAt = new Date().toISOString();
    await persistMobileTables('LoreEntry');
    return actionResponse({ success: true, content: entry.content });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileRefineLoreDraft(draftText: string, instruction: string) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        category: { type: 'STRING' },
        subtitle: { type: 'STRING' },
        content: { type: 'STRING' },
        tags: { type: 'STRING' },
      },
      required: ['title', 'category', 'content'],
    };
    const res = await runMobileAi('IMPORT', `Rifinisci e struttura questa bozza di Lore. Istruzione: ${instruction}\n\nBozza:\n${draftText}`, 'Sei il Grande Archivista di Candlekeep.', schema);
    return actionResponse(res);
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileConsolidateLoreEntry(entryId: string) {
  try {
    const db = await getMobileDb();
    const entry = db.LoreEntry.find((l) => l.id === entryId);
    if (!entry) throw new Error('Voce non trovata.');
    const prompt = `Consolida e pulisci la voce di Lore "${entry.title}":\n\n${entry.content}`;
    const cleaned = await runMobileAi('IMPORT', prompt, 'Sei il Grande Archivista di Candlekeep.');
    entry.content = formatNarrativeText(cleaned);
    entry.updatedAt = new Date().toISOString();
    await persistMobileTables('LoreEntry');
    return actionResponse({ success: true, content: entry.content });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileSynthesizeInbox(campaignId: string) {
  try {
    const db = await getMobileDb();
    const inboxNotes = db.LoreEntry.filter((l) => l.campaignId === campaignId && l.status === 'inbox');
    if (inboxNotes.length === 0) return actionResponse({ success: true, planSummary: 'Nessuna nota in inbox.', newCount: 0, updateCount: 0, processedNotesCount: 0 });

    const combined = inboxNotes.map((n) => `### ${n.title}\n${n.content}`).join('\n\n---\n\n');
    const prompt = `Sintetizza queste note di inbox in dossier di Lore ufficiali per la campagna:\n\n${combined}`;
    const text = await runMobileAi('IMPORT', prompt, 'Sei il Grande Archivista.');

    const newId = makeUuid();
    const now = new Date().toISOString();
    db.LoreEntry.push({
      id: newId,
      campaignId,
      title: 'Sintesi Note di Sessione',
      category: 'cronaca',
      subtitle: 'Sintesi Inbox',
      content: formatNarrativeText(text),
      tags: 'sintesi, inbox',
      status: 'canonical',
      createdAt: now,
      updatedAt: now,
    });

    db.LoreEntry = db.LoreEntry.filter((l) => l.campaignId !== campaignId || l.status !== 'inbox');
    await persistMobileTables('LoreEntry');

    return actionResponse({
      success: true,
      planSummary: 'Sintesi inbox completata con successo.',
      newCount: 1,
      updateCount: 0,
      processedNotesCount: inboxNotes.length,
    });
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileCatalogHandbook(input: any) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        monsters: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, armorClass: { type: 'STRING' }, hitPoints: { type: 'STRING' }, challenge: { type: 'STRING' }, description: { type: 'STRING' } } } },
        items: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, type: { type: 'STRING' }, rarity: { type: 'STRING' }, description: { type: 'STRING' }, cost: { type: 'STRING' } } } },
        spells: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' }, level: { type: 'STRING' }, school: { type: 'STRING' }, description: { type: 'STRING' } } } },
      },
    };
    const contents: any = input?.photoDataUri
      ? [
          {
            inlineData: {
              mimeType: input.photoDataUri.match(/^data:([^;]+);/)?.[1] || 'image/jpeg',
              data: input.photoDataUri.replace(/^data:[^;]+;base64,/, ''),
            },
          },
          `Cataloga gli elementi di D&D 5e presenti in questa pagina/immagine (manuale: ${input.sourceManual || 'Standard'}, filtro: ${input.targetContentType || 'all'}).`,
        ]
      : `Cataloghiamo questo testo di D&D 5e:\n\n${input?.content || input}`;
    const res = await runMobileAi('IMPORT', contents, 'Sei il Grande Bibliotecario di Candlekeep.', schema);
    return actionResponse(res);
  } catch (e: any) {
    return actionResponse(null, e.message);
  }
}

export async function mobileCatalogHandbookNew(input: any) {
  return mobileCatalogHandbook(input);
}

export async function mobileParsePdf(base64Data: string, mimeType: string = 'application/pdf') {
  try {
    const res = await runMobileAi('IMPORT', [
      {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      },
      'Trascrivi fedelmente e in modo dettagliato tutto il testo contenuto in questo documento o immagine di D&D 5e.',
    ]);
    return actionResponse(res || 'Testo estratto con successo.');
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore parsing PDF/Immagine');
  }
}

export async function mobileReconstructCompendiumFromCampaign(campaignId: string) {
  try {
    const db = await getMobileDb();
    const sessions = db.Session.filter((s) => s.campaignId === campaignId || s.campaignId === 'system');
    const arcs = db.StoryArc.filter((a) => a.campaignId === campaignId || a.campaignId === 'system');
    const lore = db.LoreEntry.filter((l) => l.campaignId === campaignId || l.campaignId === 'system');
    const rewards = db.Reward.filter((r) => r.campaignId === campaignId);

    if (!sessions.length && !arcs.length && !lore.length && !rewards.length) {
      return actionResponse(
        null,
        'Nessuna sessione, quest, arco narrativo o voce di lore trovata nella campagna da cui ricostruire i dati.'
      );
    }

    const aggregatedText = [
      ...sessions.map((s) => `[SESSIONE: ${s.title}]\nNote: ${s.notes || ''}`),
      ...arcs.map((a) => `[ARCO NARRATIVO: ${a.title}]\nDescrizione: ${a.summary || ''}`),
      ...lore.map((l) => `[LORE: ${l.title}]\nContenuto: ${l.content || ''}`),
      ...rewards.map((r) => `[RICOMPENSA: ${r.name}]\nDescrizione: ${r.description || ''}`),
    ]
      .join('\n\n---\n\n')
      .slice(0, 30000);

    const norm = (s: string) => String(s || '').trim().toLowerCase();
    const existingNpcs = new Set(db.Npc.filter((n) => n.campaignId === campaignId || n.campaignId === 'system').map((n) => norm(n.name)));
    const existingItems = new Set(db.MagicItem.filter((i) => i.campaignId === campaignId || i.campaignId === 'system').map((i) => norm(i.name)));
    const existingMonsters = new Set(db.Monster.filter((m) => m.campaignId === campaignId || m.campaignId === 'system').map((m) => norm(m.name)));
    const existingSpells = new Set(db.CustomSpell.filter((s) => s.campaignId === campaignId || s.campaignId === 'system').map((s) => norm(s.name)));

    const schema = {
      type: 'OBJECT',
      properties: {
        npcs: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              race: { type: 'STRING' },
              gender: { type: 'STRING' },
              alignment: { type: 'STRING' },
              role: { type: 'STRING' },
              description: { type: 'STRING' },
              location: { type: 'STRING' },
              personality: { type: 'STRING' },
              inventory: { type: 'STRING' },
            },
          },
        },
        items: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              type: { type: 'STRING' },
              rarity: { type: 'STRING' },
              attunement: { type: 'STRING' },
              cost: { type: 'STRING' },
              description: { type: 'STRING' },
              properties: { type: 'STRING' },
            },
          },
        },
        monsters: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              type: { type: 'STRING' },
              challengeRating: { type: 'STRING' },
              hitPoints: { type: 'STRING' },
              armorClass: { type: 'STRING' },
              description: { type: 'STRING' },
            },
          },
        },
        spells: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              level: { type: 'STRING' },
              school: { type: 'STRING' },
              castingTime: { type: 'STRING' },
              range: { type: 'STRING' },
              components: { type: 'STRING' },
              duration: { type: 'STRING' },
              description: { type: 'STRING' },
            },
          },
        },
      },
    };

    const prompt = `Sei un Dungeon Master esperto di D&D 5e.\nAnalizza il seguente testo estratto dalla campagna e identifica tutti i PNG, Oggetti, Mostri e Incantesimi menzionati.\n\nTESTO CAMPAGNA:\n${aggregatedText}`;
    const parsed = await runMobileAi('EXTRACTION', prompt, undefined, schema);
    const now = new Date().toISOString();
    let npcsCount = 0;
    let itemsCount = 0;
    let monstersCount = 0;
    let spellsCount = 0;

    if (Array.isArray(parsed?.npcs)) {
      for (const npc of parsed.npcs) {
        if (!npc?.name || existingNpcs.has(norm(npc.name))) continue;
        existingNpcs.add(norm(npc.name));
        db.Npc.push({
          id: makeUuid(),
          campaignId,
          name: npc.name,
          role: npc.role || 'PNG Quest',
          race: npc.race || 'Umano',
          gender: npc.gender || 'Sconosciuto',
          alignment: npc.alignment || 'Neutrale',
          description: npc.description || '',
          location: npc.location || 'Varie',
          personality: npc.personality || '',
          inventory: npc.inventory || '',
          createdAt: now,
          updatedAt: now,
        });
        npcsCount++;
      }
    }
    if (Array.isArray(parsed?.items)) {
      for (const item of parsed.items) {
        if (!item?.name || existingItems.has(norm(item.name))) continue;
        existingItems.add(norm(item.name));
        db.MagicItem.push({
          id: makeUuid(),
          campaignId,
          name: item.name,
          type: item.type || 'Oggetto Magico',
          rarity: item.rarity || 'Raro',
          attunement: item.attunement || 'No',
          cost: item.cost || '100 mo',
          description: item.description || '',
          properties: item.properties || '',
          createdAt: now,
          updatedAt: now,
        });
        itemsCount++;
      }
    }
    if (Array.isArray(parsed?.monsters)) {
      for (const m of parsed.monsters) {
        if (!m?.name || existingMonsters.has(norm(m.name))) continue;
        existingMonsters.add(norm(m.name));
        db.Monster.push({
          id: makeUuid(),
          campaignId,
          name: m.name,
          type: m.type || 'Umanoide',
          challengeRating: m.challengeRating || '1',
          hitPoints: m.hitPoints || '30',
          armorClass: m.armorClass || '13',
          description: m.description || '',
          createdAt: now,
          updatedAt: now,
        });
        monstersCount++;
      }
    }
    if (Array.isArray(parsed?.spells)) {
      for (const s of parsed.spells) {
        if (!s?.name || existingSpells.has(norm(s.name))) continue;
        existingSpells.add(norm(s.name));
        db.CustomSpell.push({
          id: makeUuid(),
          campaignId,
          name: s.name,
          level: s.level || '1° Livello',
          school: s.school || 'Invocazione',
          castingTime: s.castingTime || '1 azione',
          range: s.range || '18 metri',
          components: s.components || 'V, S',
          duration: s.duration || 'Istantanea',
          description: s.description || '',
          createdAt: now,
          updatedAt: now,
        });
        spellsCount++;
      }
    }

    await persistMobileTables(['Npc', 'MagicItem', 'Monster', 'CustomSpell']);
    const total = npcsCount + itemsCount + monstersCount + spellsCount;
    const message =
      total > 0
        ? `Ricostruzione completata con successo! Ricreati: ${npcsCount} PNG, ${itemsCount} Oggetti/Armi, ${monstersCount} Mostri e ${spellsCount} Incantesimi.`
        : 'Tutti gli elementi citati nelle quest e nella storia risultano già presenti nel database.';
    return actionResponse({
      message,
      counts: { npcs: npcsCount, items: itemsCount, monsters: monstersCount, spells: spellsCount },
    });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore durante la ricostruzione compendio');
  }
}

export async function mobileGenerateBastionContent(input: {
  mode: 'event' | 'facility' | 'overview';
  bastionName: string;
  ownerName: string;
  characterLevel?: number;
  locationName?: string;
  facilityName?: string;
  eventTitle?: string;
  eventMechanics?: string;
  customPrompt?: string;
}) {
  try {
    const schema = {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        narrative: { type: 'STRING' },
        hirelingNote: { type: 'STRING' },
        plotHook: { type: 'STRING' },
      },
      required: ['title', 'narrative'],
    };

    const locPart = input.locationName ? ` situato presso ${input.locationName}` : '';
    const extraPart = input.customPrompt ? `\nIndicazioni DM: ${input.customPrompt}` : '';
    let prompt = '';
    if (input.mode === 'facility') {
      prompt = `Sei un DM esperto di D&D 5e (regole Bastioni DMG 2024).\nDescrivi in italiano la struttura "${input.facilityName || 'Struttura'}" del Bastione "${input.bastionName}" di ${input.ownerName} (Livello ${input.characterLevel ?? 5})${locPart}.${extraPart}\nIncludi titolo evocativo, descrizione sensoriale breve, descrizione/nome del dipendente responsabile e uno spunto narrativo.`;
    } else if (input.mode === 'overview') {
      prompt = `Sei un DM esperto di D&D 5e (regole Bastioni DMG 2024).\nDescrivi in italiano il Bastione "${input.bastionName}" di ${input.ownerName} (Livello ${input.characterLevel ?? 5})${locPart}.${extraPart}\nIncludi titolo araldico, descrizione atmosferica dell'architettura e una voce locale.`;
    } else {
      prompt = `Sei un DM esperto di D&D 5e (regole Bastioni DMG 2024).\nRacconta in italiano l'evento "${input.eventTitle || 'Evento del Bastione'}" per "${input.bastionName}" di ${input.ownerName}${locPart}.\n${input.eventMechanics ? `Meccanica: ${input.eventMechanics}` : ''}${extraPart}\nIncludi titolo, narrazione giocabile, nota del siniscalco e 1-2 scelte immediate per il tavolo.`;
    }

    const parsed = await runMobileAi('WORLD', prompt, undefined, schema);
    return actionResponse({
      title: formatTitleOrTag(String(parsed?.title || input.eventTitle || input.facilityName || input.bastionName)),
      narrative: formatNarrativeText(String(parsed?.narrative || '')),
      hirelingNote: parsed?.hirelingNote ? formatNarrativeText(String(parsed.hirelingNote)) : '',
      plotHook: parsed?.plotHook ? formatNarrativeText(String(parsed.plotHook)) : '',
    });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore generazione IA Bastione offline.');
  }
}

const VALID_EQUIPMENT_TECH_TYPES = new Set<TechType>([
  'damage',
  'defense',
  'cure',
  'alchemy',
  'charges',
  'reward',
  'none',
]);

function isMissingEquipmentField(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  return !s || s === '—' || s === '-' || s.toLowerCase() === 'n/d';
}

function normalizeEquipmentTechType(raw: unknown, typeHint?: string): TechType {
  const s = String(raw || '').trim().toLowerCase() as TechType;
  if (VALID_EQUIPMENT_TECH_TYPES.has(s)) return s;
  const t = String(typeHint || '').toLowerCase();
  if (t.includes('armatura') || t.includes('scudo')) return 'defense';
  if (t.includes('pozion') || t.includes('alchim') || t.includes('velen')) return 'alchemy';
  if (t.includes('arma') || t.includes('spada') || t.includes('arco')) return 'damage';
  return 'charges';
}

function normalizeEquipmentWeight(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s || s === '—' || s === '-' || s.toLowerCase() === 'n/d') return '';
  if (s.toLowerCase().includes('kg')) return s;
  if (/^\d+(?:[.,]\d+)?$/.test(s)) return `${s.replace('.', ',')} kg`;
  return s;
}

const EQUIPMENT_AI_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    name: { type: 'STRING' },
    type: { type: 'STRING' },
    rarity: { type: 'STRING' },
    attunement: { type: 'STRING' },
    cost: { type: 'STRING' },
    damage: { type: 'STRING' },
    weight: { type: 'STRING' },
    mastery: { type: 'STRING' },
    techType: { type: 'STRING' },
    description: { type: 'STRING' },
  },
  required: ['name', 'type', 'rarity', 'attunement', 'cost', 'damage', 'weight', 'mastery', 'techType', 'description'],
};

function parseEquipmentObject(raw: unknown): Record<string, any> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, any>;
  }
  const cleaned = String(raw || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('La risposta IA non contiene un oggetto JSON valido.');
  }
}

export type MobileGenerateEquipmentAiPayload =
  | { mode: 'complete'; item: Record<string, any> }
  | { mode: 'enrich'; item: Record<string, any> }
  | { mode: 'generate'; prompt?: string; categoryHint?: string; sectionMode?: string; styleHint?: 'base' | 'special' };

export async function mobileGenerateEquipmentAi(payload: MobileGenerateEquipmentAiPayload): Promise<{
  success: boolean;
  data?: Record<string, any>;
  error?: string;
}> {
  try {
    const systemInstruction =
      'Sei un esperto game designer e Dungeon Master di D&D 5e (edizione italiana 2024). Rispondi esclusivamente con un oggetto JSON valido in italiano.';

    if (payload.mode === 'complete') {
      const item = payload.item || {};
      const name = String(item?.name || '').trim();
      if (!name) {
        return {
          success: false,
          error: 'Inserisci almeno il nome prima di completare i dati con l’IA.',
        };
      }

      const completionPrompt = `Devi completare i campi mancanti o vuoti per il seguente equipaggiamento di D&D 5e, mantenendo coerenti i campi già presenti.

Dati attuali forniti dall'utente:
${JSON.stringify({
  name: item.name || '',
  type: item.type || '',
  rarity: item.rarity || '',
  attunement: item.attunement || '',
  cost: item.cost || '',
  damage: item.damage || '',
  weight: item.weight || '',
  mastery: item.mastery || '',
  techType: item.techType || '',
  description: item.description || '',
}, null, 2)}

Regole OBBLIGATORIE per il risultato JSON (tutto in ITALIANO):
1. Restituisci ESCLUSIVAMENTE un oggetto JSON valido con queste chiavi:
   "name", "type", "rarity", "attunement", "cost", "damage", "weight", "mastery", "techType", "description".
2. "weight": peso realistico in chilogrammi secondo il sistema metrico D&D 5e italiano (es. "1,5 kg", "0,5 kg", "9 kg", "0,25 kg"). Usa sempre l'unità "kg" e la virgola per i decimali. Se un oggetto è privo di peso significativo usa comunque una stima realistica (es. "0,1 kg" per anelli/pergamene, "0,5 kg" per pozioni).
3. "cost": prezzo in monete italiane D&D 5e (es. "50 mo", "15 ma", "500 mo").
4. "rarity": una tra "Comune", "Non comune", "Rara", "Molto rara", "Leggendaria".
5. "damage": per armi indica dado e tipo danno (es. "1d8 tagliente"); per armature/scudi indica la CA (es. "CA 16" o "CA +2"); per oggetti a cariche o curativi indica effetto sintetico (es. "2d4+2 PF" o "3 cariche"); altrimenti "".
6. "mastery": SOLO se è un'arma, scegli la Padronanza D&D 5e (2024) italiana più adatta tra:
   "Drenare", "Graffio", "Incalzare", "Lentezza", "Sbilanciare", "Scalfire", "Spinta", "Vessazione".
   Se NON è un'arma lascia "".
7. "attunement": "No", "Sì" o "Sì (requisito)".
8. "techType": uno tra "damage", "defense", "cure", "alchemy", "charges", "reward", "none".
9. "description": descrizione completa in italiano con meccaniche, tiri salvezza/CD, proprietà e lore breve (non svuotare o accorciare la descrizione se è già ricca).`;

      const raw = await runMobileAi('SHOPS', completionPrompt, systemInstruction, EQUIPMENT_AI_RESPONSE_SCHEMA, 'SHOPS');
      const generated = parseEquipmentObject(raw);

      const isGenericType = (v: unknown) => {
        const s = String(v || '').trim().toLowerCase();
        return !s || isMissingEquipmentField(s) || ['arma', 'armatura', 'oggetto meraviglioso', 'oggetto magico', 'personalizzato', 'equipaggiamento', 'oggetto'].includes(s);
      };
      const merged = {
        name,
        type: !isGenericType(item.type) ? String(item.type).trim() : String(generated.type || item.type || 'Equipaggiamento').trim(),
        rarity: !isMissingEquipmentField(item.rarity) ? String(item.rarity).trim() : String(generated.rarity || 'Comune').trim(),
        attunement: !isMissingEquipmentField(item.attunement)
          ? String(item.attunement).trim()
          : String(generated.attunement || 'No').trim(),
        cost: !isMissingEquipmentField(item.cost) ? String(item.cost).trim() : String(generated.cost || '10 mo').trim(),
        damage: !isMissingEquipmentField(item.damage) ? String(item.damage).trim() : String(generated.damage || '').trim(),
        weight: !isMissingEquipmentField(item.weight)
          ? normalizeEquipmentWeight(item.weight)
          : normalizeEquipmentWeight(generated.weight || '0,5 kg'),
        mastery: !isMissingEquipmentField(item.mastery)
          ? normalizeWeaponMastery(item.mastery)
          : normalizeWeaponMastery(generated.mastery),
        techType:
          item.techType && VALID_EQUIPMENT_TECH_TYPES.has(item.techType) && item.techType !== 'none'
            ? (item.techType as TechType)
            : normalizeEquipmentTechType(generated.techType, generated.type || item.type),
        description: !isMissingEquipmentField(item.description)
          ? String(item.description).trim()
          : String(generated.description || `${name}: oggetto personalizzato di D&D 5e.`).trim(),
      };

      return { success: true, data: merged };
    }

    if (payload.mode === 'enrich') {
      const item = payload.item || {};
      const name = String(item?.name || '').trim();
      const rawDescription = String(item?.description || '').trim();
      if (!name && !rawDescription) {
        return {
          success: false,
          error: 'Inserisci almeno il nome o una bozza di descrizione da arricchire.',
        };
      }

      const enrichPrompt = `Il tuo compito è ARRICCHIRE la descrizione e completare eventuali campi mancanti per questo equipaggiamento di D&D 5e (edizione italiana 2024), MANTENENDO FEDELMENTE tutto ciò che l'utente ha già scritto.

Dati attuali forniti dall'utente:
${JSON.stringify({
  name: name || '',
  type: item.type || '',
  rarity: item.rarity || '',
  attunement: item.attunement || '',
  cost: item.cost || '',
  damage: item.damage || '',
  weight: item.weight || '',
  mastery: item.mastery || '',
  techType: item.techType || '',
  description: rawDescription,
}, null, 2)}

Regole OBBLIGATORIE per il risultato JSON (tutto in ITALIANO):
1. Restituisci ESCLUSIVAMENTE un oggetto JSON valido con queste chiavi:
   "name", "type", "rarity", "attunement", "cost", "damage", "weight", "mastery", "techType", "description".
2. REGOLA MASSIMA per "description": MANTIENI INTATTI tutti i concetti, nomi, numeri, effetti e vincoli già scritti dall'utente; non cancellare, non accorciare e non contraddire nulla! Integra dettagli pratici, proprietà, meccaniche 5e (2024) e breve spunto descrittivo coerenti. NON aggiungere poteri magici se l'utente descrive un oggetto semplice/comune.
3. Compila anche eventuali campi vuoti coerentemente con quanto descritto dall'utente.
4. "weight": peso in kg con virgola (es. "1,5 kg", "0,5 kg").
5. "cost": prezzo in monete D&D 5e italiane (es. "25 mo", "15 ma").
6. "rarity": "Comune", "Non comune", "Rara", "Molto rara" o "Leggendaria".
7. "mastery": SOLO se è un'arma, una tra "Drenare", "Graffio", "Incalzare", "Lentezza", "Sbilanciare", "Scalfire", "Spinta", "Vessazione"; altrimenti "".
8. "attunement": "No", "Sì" o "Sì (requisito)".
9. "techType": uno tra "damage", "defense", "cure", "alchemy", "charges", "reward", "none".`;

      const raw = await runMobileAi('SHOPS', enrichPrompt, systemInstruction, EQUIPMENT_AI_RESPONSE_SCHEMA, 'SHOPS');
      const generated = parseEquipmentObject(raw);
      const isGenericType = (v: unknown) => {
        const s = String(v || '').trim().toLowerCase();
        return !s || isMissingEquipmentField(s) || ['arma', 'armatura', 'oggetto meraviglioso', 'oggetto magico', 'personalizzato', 'equipaggiamento', 'oggetto'].includes(s);
      };
      const merged = {
        name: name || String(generated.name || 'Equipaggiamento').trim(),
        type: !isGenericType(item.type) ? String(item.type).trim() : String(generated.type || item.type || 'Equipaggiamento').trim(),
        rarity: !isMissingEquipmentField(item.rarity) ? String(item.rarity).trim() : String(generated.rarity || 'Comune').trim(),
        attunement: !isMissingEquipmentField(item.attunement) ? String(item.attunement).trim() : String(generated.attunement || 'No').trim(),
        cost: !isMissingEquipmentField(item.cost) ? String(item.cost).trim() : String(generated.cost || '10 mo').trim(),
        damage: !isMissingEquipmentField(item.damage) ? String(item.damage).trim() : String(generated.damage || '').trim(),
        weight: !isMissingEquipmentField(item.weight) ? normalizeEquipmentWeight(item.weight) : normalizeEquipmentWeight(generated.weight || '0,5 kg'),
        mastery: !isMissingEquipmentField(item.mastery) ? normalizeWeaponMastery(item.mastery) : normalizeWeaponMastery(generated.mastery),
        techType:
          item.techType && VALID_EQUIPMENT_TECH_TYPES.has(item.techType) && item.techType !== 'none'
            ? (item.techType as TechType)
            : normalizeEquipmentTechType(generated.techType, generated.type || item.type),
        description: String(generated.description || rawDescription || '').trim(),
      };
      return { success: true, data: merged };
    }

    const userPrompt = String(payload.prompt || '').trim();
    const categoryHint = String(payload.categoryHint || 'random').trim().toLowerCase();
    const sectionMode = String(payload.sectionMode || 'all').trim().toLowerCase();
    const styleHint = String(payload.styleHint || 'base').trim().toLowerCase();
    const promptAsksSpecial =
      /\b(magic\w*|incantat\w*|rar[aoie]|molto rar\w*|leggendari\w*|artefatt\w*|maledett\w*|runic\w*|reliquia|reliquie|elfic\w*|nanic\w*|drow|draconic\w*|divin\w*|infernal\w*|celestial\w*|spettral\w*|fuoco|fiammeggi\w*|gelo|ghiacci\w*|fulmine|tuono|acido|velen\w*|luce|ombra|oscur\w*|radios\w*|necrotic\w*|psichic\w*|portale|carich\w*|volant\w*|invisibil\w*|\+[123]|speciale|particolare|unic[ao]|mistic\w*|alchemic\w*|arcan\w*)\b/i.test(
        userPrompt
      );
    const wantsSpecial = styleHint === 'special' || promptAsksSpecial;

    const categoryInstruction = wantsSpecial
      ? categoryHint === 'weapon'
        ? 'Genera una NUOVA ARMA particolare o magica.'
        : categoryHint === 'armor'
          ? 'Genera una NUOVA ARMATURA o SCUDO particolare o magico.'
          : categoryHint === 'item'
            ? 'Genera un NUOVO OGGETTO MERAVIGLIOSO, POZIONE, ANELLO, BACCHETTA o RELIQUIA.'
            : sectionMode === 'armory'
              ? 'Genera casualmente una NUOVA ARMA o ARMATURA/SCUDO particolare o magico per l’Armeria.'
              : sectionMode === 'magic'
                ? 'Genera casualmente un NUOVO OGGETTO MAGICO, POZIONE o RELIQUIA interessante.'
                : 'Genera casualmente un nuovo equipaggiamento speciale o magico (arma, armatura o oggetto).'
      : categoryHint === 'weapon'
        ? 'Genera un’ARMA BASE/STANDARD di D&D 5e (2024), NON magica, realistica e comune.'
        : categoryHint === 'armor'
          ? 'Genera un’ARMATURA o uno SCUDO BASE/STANDARD di D&D 5e (2024), NON magico, realistico e comune.'
          : categoryHint === 'item'
            ? 'Genera un OGGETTO o ATTREZZATURA BASE/STANDARD di D&D 5e (2024), NON magico, pratico e comune.'
            : 'Genera un pezzo di equipaggiamento BASE/STANDARD di D&D 5e (2024), NON magico, comune e realistico.';

    const randomThemes = [
      'forgiato nelle profondità naniche',
      'intriso di magia silvana elfica',
      'reliquia di un antico ordine cavalleresco',
      'manufatto alchemico o d’artificiere',
      'bottino esotico di un’isola dimenticata',
      'equipaggiamento tattico da esploratore',
    ];
    const pickedTheme = randomThemes[Math.floor(Math.random() * randomThemes.length)];

    const requestLine = userPrompt
      ? wantsSpecial
        ? `Richiesta specifica dell'utente: "${userPrompt}".`
        : `Richiesta dell'utente: "${userPrompt}". Mantieni l'oggetto BASE/STANDARD e non magico se non sono richiesti poteri magici o caratteristiche speciali.`
      : wantsSpecial
        ? `Nessun prompt specifico: crea un elemento originale e particolare ispirato al tema "${pickedTheme}".`
        : 'Nessun prompt specifico: scegli un classico equipaggiamento BASE/STANDARD D&D 5e (2024) non magico (rarità "Comune", sintonia "No").';

    const genPrompt = `${categoryInstruction}
${requestLine}

Regole OBBLIGATORIE per il risultato JSON (tutto in ITALIANO):
1. Restituisci ESCLUSIVAMENTE un oggetto JSON valido con queste chiavi:
   "name", "type", "rarity", "attunement", "cost", "damage", "weight", "mastery", "techType", "description".
2. "name": ${wantsSpecial ? 'nome evocativo in italiano.' : 'nome semplice e classico in italiano.'}
3. "type": es. "Arma da Guerra da Mischia", "Armatura Leggera", "Equipaggiamento da avventuriero", "Pozione", "Oggetto meraviglioso", "Anello".
4. "rarity": ${wantsSpecial ? 'una tra "Comune", "Non comune", "Rara", "Molto rara", "Leggendaria".' : '"Comune" (NON magico salvo richiesta esplicita).'}
5. "attunement": ${wantsSpecial ? '"No", "Sì" o "Sì (requisito)".' : '"No".'}
6. "cost": prezzo bilanciato in monete D&D 5e italiane (es. "25 mo", "15 ma", "5 mo").
7. "damage": per armi dado e tipo (es. "1d6 tagliente"), per armature/scudi CA (es. "CA 14 + DES (max 2)" o "CA +2"), per oggetti curativi/a cariche indica il valore sintetico (es. "2d4+2 PF" o "3 cariche"), altrimenti "".
8. "weight": peso realistico in chilogrammi in italiano con la virgola (es. "1,5 kg", "0,5 kg", "6 kg").
9. "mastery": SOLO se è un'arma, scegli la Padronanza 5e (2024) italiana tra:
   "Drenare", "Graffio", "Incalzare", "Lentezza", "Sbilanciare", "Scalfire", "Spinta", "Vessazione".
   Altrimenti "".
10. "techType": uno tra "damage", "defense", "cure", "alchemy", "charges", "reward", "none".
11. "description": descrizione completa in italiano con meccaniche chiare di gioco (azioni, bonus, CD, cariche) e breve spunto narrativo.`;

    const raw = await runMobileAi('SHOPS', genPrompt, systemInstruction, EQUIPMENT_AI_RESPONSE_SCHEMA, 'SHOPS');
    const parsed = parseEquipmentObject(raw);
    const itemType = String(parsed.type || 'Equipaggiamento').trim();

    const normalized = {
      name: String(parsed.name || 'Oggetto Misterioso').trim(),
      type: itemType,
      rarity: String(parsed.rarity || 'Comune').trim(),
      attunement: String(parsed.attunement || 'No').trim(),
      cost: String(parsed.cost || '25 mo').trim(),
      damage: String(parsed.damage || '').trim(),
      weight: normalizeEquipmentWeight(parsed.weight || '0,5 kg'),
      mastery: normalizeWeaponMastery(parsed.mastery),
      techType: normalizeEquipmentTechType(parsed.techType, itemType),
      description: String(parsed.description || 'Equipaggiamento creato con l’aiuto dell’IA.').trim(),
    };

    return { success: true, data: normalized };
  } catch (e: any) {
    return {
      success: false,
      error: e?.message || 'Errore durante la generazione IA dell’equipaggiamento.',
    };
  }
}

export async function mobileGenerateSpellOrSkillAi(payload: {
  kind: 'spell' | 'skill';
  name: string;
  hint?: string;
  className?: string;
  current?: Record<string, any>;
}): Promise<{ success: boolean; data?: any; error?: string }> {
  try {
    const kind = payload.kind === 'skill' ? 'skill' : 'spell';
    const name = String(payload.name || '').trim();
    const hint = String(payload.hint || '').trim();
    const className = String(payload.className || '').trim();
    const current = payload.current && typeof payload.current === 'object' ? payload.current : {};

    if (!name) {
      return { success: false, error: 'Inserisci almeno il nome da generare.' };
    }

    const extractObj = (raw: any): Record<string, any> => {
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw;
      const cleaned = String(raw || '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      try {
        return JSON.parse(cleaned);
      } catch {
        const s = cleaned.indexOf('{');
        const e = cleaned.lastIndexOf('}');
        if (s !== -1 && e > s) return JSON.parse(cleaned.slice(s, e + 1));
        throw new Error('Risposta IA non valida.');
      }
    };

    const systemInstruction =
      'Sei un esperto Dungeon Master di D&D 5e (2024/2014). Rispondi ESCLUSIVAMENTE con un oggetto JSON valido in italiano.';

    if (kind === 'spell') {
      const schema = {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          level: { type: 'STRING' },
          school: { type: 'STRING' },
          casting_time: { type: 'STRING' },
          range: { type: 'STRING' },
          components: { type: 'STRING' },
          duration: { type: 'STRING' },
          classes: { type: 'STRING' },
          description: { type: 'STRING' },
        },
        required: ['name', 'level', 'school', 'casting_time', 'range', 'components', 'duration', 'description'],
      };
      const prompt = `Genera o completa la scheda completa in ITALIANO per l'incantesimo D&D 5e "${name}".
${className ? `Classe: ${className}.` : ''}
${hint ? `Indicazioni: "${hint}".` : ''}
${current.description ? `Note attuali: """${current.description}"""` : ''}
Restituisci JSON con name, level ("0"-"9"), school, casting_time, range, components, duration, classes, description (regole complete e scala agli slot superiori).`;

      const raw = await runMobileAi('SPELLS', prompt, systemInstruction, schema, 'SPELLS');
      const parsed = extractObj(raw);
      const lvlRaw = String(parsed.level ?? current.level ?? '1').toLowerCase();
      const lvlMatch = lvlRaw.includes('trucchetto') ? '0' : (lvlRaw.match(/([0-9])/)?.[1] || '1');
      return {
        success: true,
        data: {
          name: String(parsed.name || name).trim(),
          level: lvlMatch,
          school: String(parsed.school || current.school || 'Invocazione').trim(),
          casting_time: String(parsed.casting_time || current.casting_time || '1 azione').trim(),
          range: String(parsed.range || current.range || '18m').trim(),
          components: String(parsed.components || current.components || 'V, S').trim(),
          duration: String(parsed.duration || current.duration || 'Istantanea').trim(),
          classes: String(parsed.classes || className || '').trim(),
          description: String(parsed.description || current.description || '').trim(),
        },
      };
    }

    const schema = {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING' },
        ability: { type: 'STRING' },
        badge: { type: 'STRING' },
        level: { type: 'NUMBER' },
        description: { type: 'STRING' },
      },
      required: ['name', 'ability', 'description'],
    };
    const prompt = `Genera o completa la scheda completa in ITALIANO per l'abilità, talento o privilegio di classe D&D 5e "${name}".
${className ? `Classe: ${className}.` : ''}
${hint ? `Indicazioni: "${hint}".` : ''}
${current.description ? `Note attuali: """${current.description}"""` : ''}
Restituisci JSON con name, ability (es. "Saggezza" o "Privilegio di Classe"), badge (es. "Azione Bonus", "Passivo"), level (1-20), description (regole complete, usi e recupero).`;

    const raw = await runMobileAi('SKILLS', prompt, systemInstruction, schema, 'SKILLS');
    const parsed = extractObj(raw);
    const parsedLevel = parseInt(String(parsed.level ?? current.level ?? '1'), 10);
    return {
      success: true,
      data: {
        name: String(parsed.name || name).trim(),
        ability: String(parsed.ability || current.ability || 'Privilegio di Classe').trim(),
        badge: String(parsed.badge || current.badge || '').trim(),
        level: Number.isFinite(parsedLevel) ? Math.min(20, Math.max(1, parsedLevel)) : 1,
        description: String(parsed.description || current.description || '').trim(),
      },
    };
  } catch (e: any) {
    return {
      success: false,
      error: e?.message || 'Errore durante la generazione IA.',
    };
  }
}

