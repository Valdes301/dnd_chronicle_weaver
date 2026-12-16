import { getGenAI, safeGenerateContent, getActiveFlashModel } from '@/ai/genai-client';
import { safeJsonParse } from '@/lib/utils';
import type {
  AiMapBlueprint,
  AiMapKnownEntity,
  AiMapProceduralLayout,
} from '@/components/map-studio/types';

export type GenerateMapInput = {
  prompt?: string;
  mapType?: 'Dungeon' | 'Città' | 'Regionale' | string;
  complexity?: 'Semplice' | 'Dettagliata' | string;
  mode?: 'blueprint' | 'svg';
  photoDataUri?: string;
  proceduralLayout?: AiMapProceduralLayout;
  knownEntities?: AiMapKnownEntity[];
  selectedModel?: string;
};

export type GenerateMapOutput = {
  svgString?: string;
  blueprint?: AiMapBlueprint;
};

function clampCoord(val: any, fallback: number, min = 0, max = 100): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function buildFallbackBlueprintFromProcedural(
  layout: AiMapProceduralLayout,
  promptText: string,
  mapType: string
): AiMapBlueprint {
  const rooms = (layout.rooms || []).map((r, idx) => ({
    id: r.id || `R${idx + 1}`,
    name: r.suggestedLabel || `Stanza ${idx + 1}`,
    x: clampCoord(r.x, 10),
    y: clampCoord(r.y, 10),
    w: clampCoord(r.w, 16, 6, 60),
    h: clampCoord(r.h, 16, 6, 60),
    shape: 'rect' as const,
    floor: 'stone' as const,
    walled: true,
  }));

  const paths = (layout.corridors || []).map((c) => ({
    kind: 'corridor' as const,
    width: 4,
    points: [
      { x: clampCoord(c.fromX, 20), y: clampCoord(c.fromY, 20) },
      { x: clampCoord(c.midX, 40), y: clampCoord(c.midY, 20) },
      { x: clampCoord(c.toX, 60), y: clampCoord(c.toY, 60) },
    ],
  }));

  const stamps = (layout.corridors || []).slice(0, 12).map((c) => ({
    kind: 'door-wood' as const,
    x: clampCoord(c.doorX, 25),
    y: clampCoord(c.doorY, 25),
    scale: 0.9,
  }));

  const pins = rooms.slice(0, 8).map((r, idx) => ({
    title: r.name,
    content: idx === 0 ? 'Ingresso principale dell\'area.' : `Area esplorabile di ${r.name}.`,
    category: 'room' as const,
    x: clampCoord(r.x + r.w / 2, 50),
    y: clampCoord(r.y + r.h / 2, 50),
  }));

  return {
    title: promptText.slice(0, 42) || `Mappa ${mapType}`,
    visualStyle: 'parchment',
    baseTerrain: 'stone',
    rooms,
    paths,
    zones: [],
    stamps,
    pins,
  };
}

function normalizeBlueprint(raw: any, input: GenerateMapInput): AiMapBlueprint {
  const fallbackStyle =
    input.mapType === 'Dungeon' ? 'parchment' : 'parchment';

  let rooms = Array.isArray(raw?.rooms)
    ? raw.rooms.map((r: any, idx: number) => ({
        id: r?.id || `R${idx + 1}`,
        name: String(r?.name || `Area ${idx + 1}`),
        x: clampCoord(r?.x, 10 + (idx % 3) * 28, 2, 92),
        y: clampCoord(r?.y, 12 + Math.floor(idx / 3) * 28, 2, 92),
        w: clampCoord(r?.w, 18, 6, 85),
        h: clampCoord(r?.h, 18, 6, 85),
        shape: (['rect', 'ellipse', 'irregular'].includes(r?.shape) ? r.shape : 'rect') as
          | 'rect'
          | 'ellipse'
          | 'irregular',
        floor: r?.floor || 'stone',
        walled: r?.walled !== undefined ? Boolean(r.walled) : input.mapType === 'Dungeon',
        masterOnly: Boolean(r?.masterOnly),
      }))
    : [];

  let paths = Array.isArray(raw?.paths)
    ? raw.paths
        .filter((p: any) => Array.isArray(p?.points) && p.points.length >= 2)
        .map((p: any) => ({
          kind: p.kind || 'corridor',
          width: clampCoord(p.width, 4, 1, 14),
          masterOnly: Boolean(p.masterOnly),
          points: p.points.map((pt: any) => ({
            x: clampCoord(pt?.x, 50),
            y: clampCoord(pt?.y, 50),
          })),
        }))
    : [];

  if (rooms.length === 0 && input.proceduralLayout?.rooms?.length) {
    const fb = buildFallbackBlueprintFromProcedural(
      input.proceduralLayout,
      input.prompt || '',
      input.mapType || 'Dungeon'
    );
    rooms = fb.rooms;
    if (paths.length === 0) paths = fb.paths;
  }

  const zones = Array.isArray(raw?.zones)
    ? raw.zones.map((z: any) => ({
        kind: z?.kind || 'rubble',
        x: clampCoord(z?.x, 50),
        y: clampCoord(z?.y, 50),
        r: clampCoord(z?.r, 12, 2, 45),
      }))
    : [];

  const stamps = Array.isArray(raw?.stamps)
    ? raw.stamps.map((s: any) => ({
        kind: s?.kind || 'pillar',
        x: clampCoord(s?.x, 50),
        y: clampCoord(s?.y, 50),
        scale: Number.isFinite(Number(s?.scale)) ? Math.max(0.4, Math.min(2.8, Number(s.scale))) : 1,
        rotation: Number.isFinite(Number(s?.rotation)) ? Number(s.rotation) : 0,
        masterOnly: Boolean(s?.masterOnly),
        label: s?.label ? String(s.label) : undefined,
      }))
    : [];

  const pins = Array.isArray(raw?.pins)
    ? raw.pins.map((p: any, idx: number) => ({
        title: String(p?.title || `Punto ${idx + 1}`),
        content: String(p?.content || ''),
        category: p?.category || 'room',
        x: clampCoord(p?.x, 50),
        y: clampCoord(p?.y, 50),
        masterOnly: Boolean(p?.masterOnly),
        matchedEntityName: p?.matchedEntityName ? String(p.matchedEntityName) : undefined,
      }))
    : [];

  return {
    title: raw?.title ? String(raw.title) : undefined,
    visualStyle: (['standard', 'parchment', 'blueprint', 'night'].includes(raw?.visualStyle)
      ? raw.visualStyle
      : fallbackStyle) as AiMapBlueprint['visualStyle'],
    baseTerrain: raw?.baseTerrain || (input.mapType === 'Regionale' ? 'grass' : 'stone'),
    rooms,
    paths,
    zones,
    stamps,
    pins,
  };
}

export async function generateMap(input: GenerateMapInput): Promise<GenerateMapOutput> {
  const genAi = getGenAI('WORLD');
  const model =
    (input.selectedModel && input.selectedModel.replace(/^googleai\//, '')) ||
    getActiveFlashModel('WORLD');

  const mode = input.mode || 'blueprint';
  const mapType = input.mapType || 'Dungeon';
  const complexity = input.complexity || 'Dettagliata';

  const contents: any[] = [];
  if (input.photoDataUri) {
    let base64Part = input.photoDataUri;
    let mimeType = 'image/jpeg';
    if (input.photoDataUri.includes(';base64,')) {
      const parts = input.photoDataUri.split(';base64,');
      mimeType = parts[0].replace('data:', '');
      base64Part = parts[1];
    }
    contents.push({
      inlineData: { mimeType, data: base64Part },
    });
  }

  if (mode === 'svg') {
    const svgPrompt = `Sei un Cartografo Esperto di D&D 5e. Genera una mappa tattica top-down pulita e ad alto contrasto in formato SVG (viewBox="0 0 1600 1120") senza testo di spiegazione intorno.
- Tipo Mappa: ${mapType}
- Complessità: ${complexity}
- Descrizione: ${input.prompt || 'Mappa tattica fantasy'}
- Inserisci eventuali passaggi segreti/trappole del DM dentro un gruppo <g id="master-secrets">...</g> così possano essere separati dai giocatori.
Rispondi con un oggetto JSON: { "svgString": "<svg viewBox=\\"0 0 1600 1120\\" xmlns=\\"http://www.w3.org/2000/svg\\">...</svg>" }`;
    contents.push(svgPrompt);

    const response = await safeGenerateContent(
      genAi,
      {
        model,
        contents,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.4,
        },
      },
      'WORLD'
    );

    const parsed = safeJsonParse<any>(response.text || '', {});
    const svgMatch = String(response.text || '').match(/<svg[\s\S]*<\/svg>/i);
    const svgString = parsed?.svgString || (svgMatch ? svgMatch[0] : '');
    if (!svgString) {
      throw new Error('Il modello non ha restituito un tracciato SVG valido.');
    }
    return { svgString };
  }

  const entitiesNote =
    input.knownEntities && input.knownEntities.length > 0
      ? `\nENTITÀ REALE DELLA CAMPAGNA DA INTEGRARE NEI PINS (usa esattamente il nome in "matchedEntityName" quando posizioni un segnalino collegato):\n${input.knownEntities
          .map((e) => `- [${e.type}] ${e.name}${e.role ? ` (${e.role})` : ''}`)
          .join('\n')}`
      : '';

  const proceduralNote = input.proceduralLayout
    ? `\nPLANIMETRIA PROCEDURALE DI RIFERIMENTO (usa queste stanze e corridoi in coordinate 0..100 assegnando nomi evocativi, arredi/timbri e punti di interesse):\n${JSON.stringify(
        input.proceduralLayout
      )}`
    : '';

  const blueprintPrompt = `Sei l'Architetto Cartografo di D&D 5e Map Studio. Progetta una mappa strutturata top-down con coordinate percentuali (tutte le x, y, w, h vanno da 0 a 100).

SPECIFICHE:
- Tipologia: ${mapType}
- Complessità: ${complexity}
- Descrizione / Prompt: ${input.prompt || 'Ambientazione fantasy D&D 5e'}
${input.photoDataUri ? '- È stato allegato uno schizzo di riferimento: rispetta la disposizione spaziale delle aree disegnate nell\'immagine.' : ''}
${proceduralNote}
${entitiesNote}

TIPOLOGIE VALIDE PER I CAMPI:
- visualStyle: "parchment" | "standard" | "blueprint" | "night"
- baseTerrain: "stone" | "grass" | "dirt" | "sand" | "snow" | "swamp" | "water" | "parchment"
- rooms[].shape: "rect" | "ellipse" | "irregular"
- rooms[].floor: "stone" | "wood" | "dirt" | "grass" | "sand" | "snow" | "swamp" | "lava"
- paths[].kind: "corridor" | "road" | "river" | "coast" | "wall" | "cliff" | "lava"
- zones[].kind: "forest" | "water" | "swamp" | "sand" | "snow" | "rubble" | "lava" | "grass" | "dirt" | "mushrooms" | "slime" | "arcane" | "emerald" | "chasm"
- stamps[].kind: "tree-oak" | "tree-pine" | "tree-palm" | "boulder" | "stalagmite" | "bush" | "mountain" | "waterfall" | "door-wood" | "door-double" | "door-secret" | "stairs-straight" | "stairs-spiral" | "pillar" | "bridge" | "chest" | "altar" | "table-round" | "table-rect" | "bed" | "barrel" | "campfire" | "trap-spikes" | "compass" | "tower" | "castle-ruin" | "camp-tent" | "anchor"
- pins[].category: "room" | "trap" | "treasure" | "npc" | "item" | "weapon" | "armor" | "note" | "secret" | "clue"

Restituisci ESCLUSIVAMENTE un JSON valido con la seguente struttura:
{
  "title": "Nome breve della mappa",
  "visualStyle": "parchment",
  "baseTerrain": "stone",
  "rooms": [{ "id": "R1", "name": "...", "x": 15, "y": 20, "w": 20, "h": 18, "shape": "rect", "floor": "stone", "walled": true, "masterOnly": false }],
  "paths": [{ "kind": "corridor", "width": 4, "masterOnly": false, "points": [{ "x": 25, "y": 29 }, { "x": 50, "y": 29 }] }],
  "zones": [{ "kind": "rubble", "x": 45, "y": 60, "r": 10 }],
  "stamps": [{ "kind": "door-wood", "x": 35, "y": 29, "scale": 1, "rotation": 0, "masterOnly": false }],
  "pins": [{ "title": "...", "content": "...", "category": "room", "x": 25, "y": 29, "masterOnly": false, "matchedEntityName": "" }]
}`;

  contents.push(blueprintPrompt);

  const response = await safeGenerateContent(
    genAi,
    {
      model,
      contents,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.35,
      },
    },
    'WORLD'
  );

  const parsed = safeJsonParse<any>(response.text || '', null);
  if (!parsed && !input.proceduralLayout) {
    throw new Error('Impossibile decodificare il blueprint generato dall\'IA.');
  }

  return {
    blueprint: normalizeBlueprint(parsed || {}, input),
  };
}
