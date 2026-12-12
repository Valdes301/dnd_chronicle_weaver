'use server';

/**
 * @fileOverview Flusso AI ottimizzato per API gratuite (Gemini Flash / Lite) per la generazione
 * di mappe D&D 5e in formato Blueprint JSON multi-livello (con fallback SVG trasparente).
 */

import { Type } from '@google/genai';
import { getActiveFlashModel, getGenAI, safeGenerateContent } from '@/ai/genai-client';
import type {
  AiMapBlueprint,
  AiMapKnownEntity,
  AiMapProceduralLayout,
} from '@/components/map-studio/types';

export interface GenerateMapInput {
  prompt: string;
  photoDataUri?: string;
  mapType?: 'Dungeon' | 'Città' | 'Regionale';
  complexity?: 'Semplice' | 'Dettagliata';
  mode?: 'blueprint' | 'svg';
  proceduralLayout?: AiMapProceduralLayout;
  knownEntities?: AiMapKnownEntity[];
}

export interface GenerateMapOutput {
  blueprint?: AiMapBlueprint;
  svgString?: string;
}

function parseDataUri(dataUri: string): { mimeType: string; data: string } | null {
  const match = dataUri.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!match) return null;
  return { mimeType: match[1] || 'image/jpeg', data: match[2].trim() };
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function repairJsonText(raw: string): string {
  let s = (raw || '').replace(/```json/gi, '').replace(/```/g, '').trim();
  const firstObj = s.indexOf('{');
  const firstArr = s.indexOf('[');
  const start =
    firstObj !== -1 && (firstArr === -1 || firstObj < firstArr) ? firstObj : firstArr;
  if (start > 0) {
    s = s.slice(start);
  }
  // Rimuovi eventuali caratteri dopo l'ultima parentesi chiusa plausibile solo se bilanciamento lo consente
  s = s.replace(/,(\s*[}\]])/g, '$1');
  return s;
}

function closeTruncatedJson(s: string): string {
  // Taglia fino all'ultima virgola o parentesi chiusa valida prima di chiudere lo stack aperto
  let clean = s.replace(/,\s*$/, '');
  const stack: string[] = [];
  let inStr = false;
  let escape = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') stack.pop();
  }
  if (inStr) {
    clean += '"';
  }
  clean = clean.replace(/[:,]\s*$/, '');
  while (stack.length > 0) {
    clean += stack.pop();
  }
  return clean.replace(/,(\s*[}\]])/g, '$1');
}

function extractJsonObject(rawText: string): any {
  const repaired = repairJsonText(rawText);
  let parsed: any;
  try {
    parsed = JSON.parse(repaired);
  } catch {
    try {
      const startObj = repaired.indexOf('{');
      const endObj = repaired.lastIndexOf('}');
      if (startObj !== -1 && endObj > startObj) {
        const sliced = repaired.slice(startObj, endObj + 1).replace(/,(\s*[}\]])/g, '$1');
        parsed = JSON.parse(sliced);
      } else {
        throw new Error('retry-truncate');
      }
    } catch {
      try {
        parsed = JSON.parse(closeTruncatedJson(repaired));
      } catch {
        throw new Error('Risposta JSON non valida dal modello.');
      }
    }
  }
  if (Array.isArray(parsed)) {
    parsed = parsed[0] || {};
  }
  if (parsed && typeof parsed === 'object' && parsed.blueprint && typeof parsed.blueprint === 'object') {
    parsed = parsed.blueprint;
  }
  return parsed;
}

const VALID_AREA_MATERIALS = new Set([
  'stone',
  'wood',
  'dirt',
  'grass',
  'sand',
  'snow',
  'swamp',
  'lava',
]);

const VALID_ZONE_KINDS = new Set([
  'forest',
  'water',
  'swamp',
  'sand',
  'snow',
  'rubble',
  'lava',
  'grass',
  'dirt',
  'mushrooms',
  'slime',
  'arcane',
  'emerald',
  'chasm',
]);

function sanitizeBlueprint(raw: any, input: GenerateMapInput): AiMapBlueprint {
  const rawRooms = Array.isArray(raw?.rooms) ? raw.rooms : [];
  const rawPaths = Array.isArray(raw?.paths) ? raw.paths : [];
  const rawZones = Array.isArray(raw?.zones) ? raw.zones : [];
  const rawStamps = Array.isArray(raw?.stamps) ? raw.stamps : [];
  const rawPins = Array.isArray(raw?.pins) ? raw.pins : [];

  let sanitizedRooms = rawRooms
    .filter((r: any) => r && (r.w !== undefined || r.x !== undefined || r.name))
    .slice(0, 14)
    .map((r: any, i: number) => {
      const w = clampNum(r?.w, 6, 80, 18);
      const h = clampNum(r?.h, 6, 80, 18);
      const x = clampNum(r?.x, 2, Math.max(2, 96 - w), 20);
      const y = clampNum(r?.y, 2, Math.max(2, 96 - h), 20);
      return {
        id: r?.id || `R${i + 1}`,
        name: String(r?.name || `Area ${i + 1}`).trim(),
        x,
        y,
        w,
        h,
        shape:
          r?.shape === 'ellipse' || r?.shape === 'irregular'
            ? (r.shape as 'ellipse' | 'irregular')
            : ('rect' as const),
        floor: VALID_AREA_MATERIALS.has(r?.floor) ? r.floor : 'stone',
        walled: r?.walled !== false,
        masterOnly: Boolean(r?.masterOnly),
      };
    });

  // Se era stato fornito un layout procedurale e l'IA ha comunque restituito stanze vuote,
  // idratiamo anche stanze e porte (mai solo corridoi vuoti).
  const hasProceduralFallback =
    sanitizedRooms.length === 0 &&
    input.proceduralLayout?.rooms &&
    input.proceduralLayout.rooms.length > 0;

  if (hasProceduralFallback && input.proceduralLayout) {
    sanitizedRooms = input.proceduralLayout.rooms.map((pr, idx) => ({
      id: pr.id || `R${idx + 1}`,
      name: idx === 0 ? 'Ingresso' : `Stanza ${idx + 1}`,
      x: clampNum(pr.x, 2, 90, 20),
      y: clampNum(pr.y, 2, 90, 20),
      w: clampNum(pr.w, 6, 80, 18),
      h: clampNum(pr.h, 6, 80, 18),
      shape: 'rect' as const,
      floor: 'stone' as const,
      walled: true,
      masterOnly: false,
    }));
  }

  const sanitizedPaths = rawPaths
    .filter((p: any) => Array.isArray(p?.points) && p.points.length >= 2)
    .map((p: any) => ({
      kind: p.kind || 'corridor',
      width: clampNum(p.width, 1, 14, p.kind === 'river' ? 4.5 : 3.4),
      masterOnly: Boolean(p.masterOnly),
      points: p.points.map((pt: any) => ({
        x: clampNum(pt?.x, 1, 99, 50),
        y: clampNum(pt?.y, 1, 99, 50),
      })),
    }));

  if (
    sanitizedPaths.length === 0 &&
    input.proceduralLayout?.corridors &&
    input.proceduralLayout.corridors.length > 0 &&
    sanitizedRooms.length > 0
  ) {
    for (const c of input.proceduralLayout.corridors) {
      sanitizedPaths.push({
        kind: 'corridor',
        width: 3.4,
        masterOnly: false,
        points: [
          { x: c.fromX, y: c.fromY },
          { x: c.midX, y: c.midY },
          { x: c.toX, y: c.toY },
        ],
      });
    }
  }

  const sanitizedStamps = rawStamps.slice(0, 36).map((s: any) => ({
    kind: s?.kind || 'boulder',
    x: clampNum(s?.x, 2, 98, 50),
    y: clampNum(s?.y, 2, 98, 50),
    scale: clampNum(s?.scale, 0.45, 2.5, 1),
    rotation: clampNum(s?.rotation, -180, 180, 0),
    masterOnly: Boolean(s?.masterOnly),
    ...(s?.label ? { label: String(s.label).trim() } : {}),
  }));

  if (hasProceduralFallback && sanitizedStamps.length === 0 && input.proceduralLayout?.corridors) {
    for (const c of input.proceduralLayout.corridors) {
      sanitizedStamps.push({
        kind: 'door-wood',
        x: clampNum(c.doorX, 2, 98, 50),
        y: clampNum(c.doorY, 2, 98, 50),
        scale: 0.85,
        rotation: 0,
        masterOnly: false,
      });
    }
  }

  const sanitizedPins = rawPins.slice(0, 16).map((p: any, i: number) => ({
    title: String(p?.title || `Punto ${i + 1}`).trim(),
    content: String(p?.content || '').trim(),
    category: p?.category || 'room',
    x: clampNum(p?.x, 2, 98, 50),
    y: clampNum(p?.y, 2, 98, 50),
    masterOnly: Boolean(p?.masterOnly),
    ...(p?.matchedEntityName ? { matchedEntityName: String(p.matchedEntityName).trim() } : {}),
  }));

  if (hasProceduralFallback && sanitizedPins.length === 0 && sanitizedRooms.length > 0) {
    sanitizedRooms.slice(0, 5).forEach((rm: any, idx: number) => {
      sanitizedPins.push({
        title: rm.name,
        content: idx === 0 ? 'Punto di accesso principale all’area.' : 'Camera esplorabile del complesso.',
        category: 'room',
        x: clampNum(rm.x + rm.w / 2, 3, 97, 50),
        y: clampNum(rm.y + rm.h / 2, 3, 97, 50),
        masterOnly: false,
      });
    });
  }

  return {
    title: typeof raw?.title === 'string' ? raw.title.trim() : undefined,
    visualStyle:
      raw?.visualStyle === 'blueprint' ||
      raw?.visualStyle === 'night' ||
      raw?.visualStyle === 'standard'
        ? raw.visualStyle
        : 'parchment',
    baseTerrain: raw?.baseTerrain || (input.mapType === 'Dungeon' ? 'stone' : 'parchment'),
    rooms: sanitizedRooms,
    paths: sanitizedPaths.slice(0, 24),
    zones: rawZones.slice(0, 18).map((z: any) => ({
      kind: VALID_ZONE_KINDS.has(z?.kind) ? z.kind : 'rubble',
      x: clampNum(z?.x, 2, 98, 50),
      y: clampNum(z?.y, 2, 98, 50),
      r: clampNum(z?.r, 2, 42, 10),
    })),
    stamps: sanitizedStamps,
    pins: sanitizedPins,
  };
}

export async function generateMap(input: GenerateMapInput): Promise<GenerateMapOutput> {
  const ai = getGenAI('WORLD');
  const model = getActiveFlashModel('WORLD');
  const mapType = input.mapType || 'Dungeon';
  const complexity = input.complexity || 'Semplice';
  const mode = input.mode || 'blueprint';
  const parsedSketch = input.photoDataUri ? parseDataUri(input.photoDataUri) : null;

  if (mode === 'svg') {
    const svgPrompt = `Sei un Architetto Cartografo per D&D 5e. Genera codice SVG puro per una mappa di tipo: ${mapType}.
REGOLE SVG:
1. Output: SOLO <svg viewBox="0 0 1000 700" xmlns="http://www.w3.org/2000/svg">...</svg> senza markdown o commenti.
2. SFONDO TRASPARENTE: NON inserire <rect width="100%" height="100%" fill="white"/>! La tela sottostante ha già texture pergamena/blueprint.
3. Linee nitide (stroke="#1f1a15", stroke-width="2.5", fill="none" o riempimenti leggermente traslucidi rgba).
4. Etichette delle stanze centrate nelle aree (<text text-anchor="middle" dominant-baseline="central" font-weight="bold">).
5. Segreti SOLO per il Master: aggiungi attributo data-master-only="true" e usa stroke/fill="#dc2626" su trappole, passaggi segreti e tesori nascosti.
6. Richiesta: ${input.prompt} (Complessità: ${complexity}).${
      parsedSketch
        ? '\n7. SCHIZZO FORNITO: Analizza l\'immagine allegata e convertila fedelmente in SVG vettoriale rispettando proporzioni e stanze disegnate.'
        : ''
    }`;

    const contents: any = parsedSketch
      ? [
          { inlineData: { mimeType: parsedSketch.mimeType, data: parsedSketch.data } },
          { text: svgPrompt },
        ]
      : svgPrompt;

    const res = await safeGenerateContent(
      ai,
      { model, contents, config: { temperature: 0.35 } },
      'WORLD'
    );
    const raw = (res?.text || '').trim();
    const svgMatch = raw.match(/<svg[\s\S]*?>[\s\S]*?<\/svg>/i);
    if (!svgMatch) {
      throw new Error("L'IA non è riuscita a generare un SVG valido. Riprova o usa la modalità Studio Multi-Livello.");
    }
    return { svgString: svgMatch[0] };
  }

  const entitiesBlock =
    Array.isArray(input.knownEntities) && input.knownEntities.length > 0
      ? `\nENTITÀ REALI DELLA CAMPAGNA (se coerenti con la scena, crea pin con matchedEntityName identico al campo name):\n${input.knownEntities
          .map((e) => `- ${e.name} [${e.type}${e.role ? `: ${e.role}` : ''}]`)
          .join('\n')}`
      : '';

  const proceduralBlock =
    mapType === 'Dungeon' && !parsedSketch && input.proceduralLayout?.rooms?.length
      ? `\nPLANIMETRIA PROCEDURALE PRE-CALCOLATA (coordinate 0..100, NON far sovrapporre le stanze: usa esattamente x,y,w,h indicati e aggiungi i corridoi tra i punti forniti, popolando nomi, pavimenti, porte alle coordinate doorX/doorY, arredi e pin! Puoi aggiungere 1 eventuale stanza/passaggio segreto con masterOnly:true):\nStanze: ${JSON.stringify(
          input.proceduralLayout.rooms
        )}\nCorridoi e Porte: ${JSON.stringify(input.proceduralLayout.corridors)}`
      : '';

  const sketchBlock = parsedSketch
    ? `\nSCHIZZO DEL MASTER ALLEGATO: Analizza lo schizzo e ricostruisci con precisione stanze, zone naturali, fiumi, timbri e punti d'interesse nelle relative coordinate percentuali 0..100.`
    : '';

  const isSingleRoomPrompt = /\b(singol[ao] stanza|una stanza|stanza singola|single room|una sola camera|singola camera)\b/i.test(
    input.prompt || ''
  );
  const minRooms = isSingleRoomPrompt ? 1 : complexity === 'Dettagliata' ? 5 : 3;
  const blueprintPrompt = `Sei un Architetto Cartografo per D&D 5e. Progetta una mappa JSON strutturata (coordinate normalizzate 0..100 dove x=0,y=0 è NORD-OVEST/alto-sinistra e x=100,y=100 è SUD-EST/basso-destra).
Tipo Mappa: ${mapType} | Dettaglio: ${complexity}
Descrizione: ${input.prompt || 'Scenario fantasy per D&D 5e'}
${proceduralBlock}${sketchBlock}${entitiesBlock}

REGOLE TASSATIVE DI COSTRUZIONE (NON restituire mai array vuoti):
1. GEOGRAFIA CARDINALE & LIVELLI: Nord = y 6..32, Centro = y 34..64, Sud = y 66..92; Ovest = x 6..32, Est = x 66..92. Disponi stanze, nicchie, caverne e corridoi in modo fedele alle direzioni descritte. Se la descrizione prevede 2 PIANI/LIVELLI (Piano Terra + Piano Superiore), affianca i due piani chiaramente (es. Ovest x 5..46 = Piano Terra, Est x 54..95 = Piano Superiore) includendo scale di collegamento.
2. visualStyle: usa "night" per cripte, caverne, sotterranei gelidi/bui o con illuminazione fioca/foschia notturna; usa "parchment" per manieri, città diurne e mappe regionali; usa "blueprint" per piante tecniche.
3. rooms (OBBLIGATORIO almeno ${minRooms} ${minRooms === 1 ? 'stanza principale' : 'stanze/aree'} con nomi italiani chiari e concisi):
   - shape: usa "irregular" per caverne naturali, grotte e tunnel organici; "ellipse" per pozzi, cripte circolari o mausolei tondi; "rect" per sale, edifici, manieri o cortili.
   - floor: "stone", "wood", "dirt", "swamp", "sand", "snow", "grass", "lava". Imposta walled:true (o false per piazze/cancellate aperte).
   - masterOnly:true SOLO per vere camere/passaggi segreti nascosti (MAI su aree pubbliche come pilastri o cortili).
4. paths (connessioni continue): ogni stanza/porta deve essere collegata alle adiacenti tramite "corridor" o "road" che entrano fin DENTRO al centro delle rispettive stanze (mai corridoi staccati o sospesi a metà strada!). Usa anche "river"/"coast" o "cliff"/"wall".
5. zones (effetti ambientali): scegli tra "forest", "water", "swamp", "sand", "snow", "rubble", "lava", "grass", "dirt", "mushrooms", "slime" (bava viola), "arcane" (rune/distorsioni viola), "emerald" (lampi/portali verde smeraldo), "chasm" (baratri/pozzi).
6. stamps (arredi e natura, minimo 5 elementi; evita di sovrapporre i timbri al bordo superiore delle stanze dove vanno i titoli): tree-oak, tree-pine, tree-palm, boulder, stalagmite, bush, mountain, waterfall, door-wood, door-double, door-secret, stairs-straight, stairs-spiral, pillar, bridge, chest, altar, table-round, table-rect, bed, barrel, campfire, trap-spikes, compass, tower, castle-ruin, camp-tent, anchor.
   - Sui viali alberati piazza più timbri tree-oak/tree-pine lungo i percorsi. Metti masterOnly:true su door-secret, trap-spikes e forzieri nascosti.
7. pins (da ${Math.max(2, minRooms)} a ${complexity === 'Dettagliata' ? 8 : 5} segnalini utili al DM): categorie room, trap, treasure, npc, item, weapon, armor, note, secret, clue. Imposta masterOnly:true su trappole/segreti/tesori nascosti. Se posizioni un PNG o oggetto della lista campagna, imposta matchedEntityName esattamente uguale al suo name. Sii sintetico nel campo content (1-2 frasi).`;

  const contents: any = parsedSketch
    ? [
        { inlineData: { mimeType: parsedSketch.mimeType, data: parsedSketch.data } },
        { text: blueprintPrompt },
      ]
    : blueprintPrompt;

  const responseSchema = {
    type: Type.OBJECT,
    description: 'Planimetria cartografica strutturata per D&D 5e con coordinate 0..100.',
    properties: {
      title: { type: Type.STRING, description: 'Titolo breve della mappa in italiano.' },
      visualStyle: { type: Type.STRING, description: 'parchment, night o blueprint.' },
      baseTerrain: { type: Type.STRING, description: 'stone, dirt, grass, sand, snow, swamp, water o parchment.' },
      rooms: {
        type: Type.ARRAY,
        description: `Almeno ${minRooms} stanze, caverne o aree distinte con coordinate non nulle.`,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            name: { type: Type.STRING, description: 'Nome italiano della stanza o caverna.' },
            x: { type: Type.NUMBER, description: 'Bordo sinistro 2..85.' },
            y: { type: Type.NUMBER, description: 'Bordo superiore 2..85.' },
            w: { type: Type.NUMBER, description: 'Larghezza 8..45.' },
            h: { type: Type.NUMBER, description: 'Altezza 8..45.' },
            shape: { type: Type.STRING, description: 'rect, ellipse o irregular (per caverne).' },
            floor: { type: Type.STRING, description: 'stone, wood, dirt, swamp, sand, snow, grass o lava.' },
            walled: { type: Type.BOOLEAN },
            masterOnly: { type: Type.BOOLEAN },
          },
          required: ['name', 'x', 'y', 'w', 'h'],
        },
      },
      paths: {
        type: Type.ARRAY,
        description: 'Corridoi, tunnel, strade o fiumi che collegano le aree.',
        items: {
          type: Type.OBJECT,
          properties: {
            kind: { type: Type.STRING, description: 'corridor, road, river, coast, wall, cliff o lava.' },
            width: { type: Type.NUMBER },
            masterOnly: { type: Type.BOOLEAN },
            points: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  x: { type: Type.NUMBER },
                  y: { type: Type.NUMBER },
                },
                required: ['x', 'y'],
              },
            },
          },
          required: ['kind', 'points'],
        },
      },
      zones: {
        type: Type.ARRAY,
        description: 'Macchie ambientali: rubble, slime, arcane, chasm, water, mushrooms, lava, forest.',
        items: {
          type: Type.OBJECT,
          properties: {
            kind: { type: Type.STRING },
            x: { type: Type.NUMBER },
            y: { type: Type.NUMBER },
            r: { type: Type.NUMBER },
          },
          required: ['kind', 'x', 'y', 'r'],
        },
      },
      stamps: {
        type: Type.ARRAY,
        description: 'Timbri di arredo e natura: stairs-straight, door-secret, chest, boulder, stalagmite, altar, pillar, trap-spikes, ecc.',
        items: {
          type: Type.OBJECT,
          properties: {
            kind: { type: Type.STRING },
            x: { type: Type.NUMBER },
            y: { type: Type.NUMBER },
            scale: { type: Type.NUMBER },
            rotation: { type: Type.NUMBER },
            masterOnly: { type: Type.BOOLEAN },
            label: { type: Type.STRING },
          },
          required: ['kind', 'x', 'y'],
        },
      },
      pins: {
        type: Type.ARRAY,
        description: 'Segnalini interattivi numerati per il Dungeon Master.',
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            content: { type: Type.STRING },
            category: { type: Type.STRING },
            x: { type: Type.NUMBER },
            y: { type: Type.NUMBER },
            masterOnly: { type: Type.BOOLEAN },
            matchedEntityName: { type: Type.STRING },
          },
          required: ['title', 'content', 'category', 'x', 'y'],
        },
      },
    },
    required: ['rooms', 'paths', 'stamps', 'pins'],
  };

  let parsed: any = null;
  let primarySucceeded = false;

  try {
    const response = await safeGenerateContent(
      ai,
      {
        model,
        contents,
        config: {
          temperature: 0.35,
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
          responseSchema,
        },
      },
      'WORLD'
    );
    const rawText = (response?.text || '').trim();
    if (rawText) {
      parsed = extractJsonObject(rawText);
      const roomCount = Array.isArray(parsed?.rooms) ? parsed.rooms.length : 0;
      const zoneCount = Array.isArray(parsed?.zones) ? parsed.zones.length : 0;
      if (roomCount > 0 || (mapType !== 'Dungeon' && zoneCount > 0)) {
        primarySucceeded = true;
      }
    }
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    const isTransientOrFatal =
      msg.includes('nessuna chiave') ||
      msg.includes('interrotta') ||
      msg.includes('quota') ||
      msg.includes('429') ||
      msg.includes('timeout') ||
      msg.includes('524') ||
      msg.includes('503') ||
      msg.includes('resource_exhausted');
    if (isTransientOrFatal) {
      throw err;
    }
    // Passa al retry automatico senza responseSchema rigido solo per errori JSON/schema
  }

  if (!primarySucceeded) {
    const retryTextPrompt = `${blueprintPrompt}\n\nATTENZIONE: Il tentativo precedente ha prodotto stanze vuote o JSON incompleto. Restituisci SOLO un oggetto JSON valido con almeno ${minRooms} oggetti nell'array "rooms", più "paths", "zones", "stamps" e "pins" completamente compilati.\nEsempio formato esatto:\n{"title":"Pozzo Nanico","visualStyle":"night","baseTerrain":"stone","rooms":[{"id":"R1","name":"Pozzo di Estrazione","x":36,"y":8,"w":26,"h":18,"shape":"rect","floor":"stone","walled":true}],"paths":[{"kind":"corridor","width":4,"points":[{"x":49,"y":26},{"x":49,"y":42}]}],"zones":[{"kind":"arcane","x":49,"y":36,"r":8},{"kind":"slime","x":54,"y":65,"r":14}],"stamps":[{"kind":"stairs-straight","x":46,"y":14},{"kind":"chest","x":84,"y":62,"masterOnly":true}],"pins":[{"title":"Pozzo Nord","content":"Antico pozzo nanico con rune gravitazionali.","category":"room","x":49,"y":16}]}`;

    const retryContents: any = parsedSketch
      ? [
          { inlineData: { mimeType: parsedSketch.mimeType, data: parsedSketch.data } },
          { text: retryTextPrompt },
        ]
      : retryTextPrompt;

    const retryResponse = await safeGenerateContent(
      ai,
      {
        model,
        contents: retryContents,
        config: {
          temperature: 0.4,
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
        },
      },
      'WORLD'
    );

    const retryRaw = (retryResponse?.text || '').trim();
    if (!retryRaw && !parsed) {
      throw new Error("L'IA non ha restituito dati per la mappa.");
    }
    if (retryRaw) {
      try {
        const retryParsed = extractJsonObject(retryRaw);
        const retryRooms = Array.isArray(retryParsed?.rooms) ? retryParsed.rooms.length : 0;
        const origRooms = Array.isArray(parsed?.rooms) ? parsed.rooms.length : 0;
        if (retryRooms >= origRooms || !parsed) {
          parsed = retryParsed;
        }
      } catch {
        if (!parsed) {
          throw new Error("L'IA ha restituito un formato JSON non valido. Riprova a generare la mappa.");
        }
      }
    }
  }

  const sanitized = sanitizeBlueprint(parsed, input);
  if (sanitized.rooms.length === 0 && (sanitized.zones?.length || 0) === 0) {
    throw new Error(
      "L'IA ha generato una struttura vuota senza stanze o caverne. Riprova tra qualche secondo."
    );
  }

  return {
    blueprint: sanitized,
  };
}
