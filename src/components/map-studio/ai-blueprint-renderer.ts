import { safeJsonParse } from '@/lib/utils';
import type { Armor, MagicItem, Npc, NpcDetails, Weapon } from '@/lib/types';
import { BRUSH_PRESETS, renderBrushDab } from './brushes';
import { drawMapStamp, STAMP_PRESETS } from './stamps';
import type {
  AiMapAreaMaterial,
  AiMapBlueprint,
  AiMapKnownEntity,
  AiMapProceduralCorridor,
  AiMapProceduralLayout,
  AiMapProceduralRoom,
  BrushConfig,
  BrushId,
  MapLayerMeta,
  MapPin,
  MapStamp,
  PinCategory,
  PinEntityType,
  SavedMapProjectData,
  StampKind,
  VisualStyle,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createMulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h ^ (Date.now() & 0xfffff)) >>> 0;
}

/**
 * Genera una planimetria procedurale deterministica per dungeon con stanze
 * non sovrapposte, corridoi ortogonali e posizioni delle porte in coordinate 0..100.
 * Zero chiamate AI: garantisce muri e geometrie coerenti anche su Gemini Flash Lite gratuito.
 */
export function generateProceduralDungeonLayout(
  complexity: 'Semplice' | 'Dettagliata',
  seedHint = ''
): AiMapProceduralLayout {
  const rand = createMulberry32(hashSeed(seedHint || 'dungeon'));
  const cols = complexity === 'Semplice' ? 3 : 4;
  const rows = complexity === 'Semplice' ? 2 : 3;
  const targetRoomCount = complexity === 'Semplice'
    ? 4 + Math.floor(rand() * 2) // 4-5 stanze
    : 7 + Math.floor(rand() * 3); // 7-9 stanze

  const cells: Array<{ col: number; row: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      cells.push({ col: c, row: r });
    }
  }
  // Mescola celle disponibili per avere planimetrie sempre varie
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  const chosenCells = cells
    .slice(0, Math.min(targetRoomCount, cells.length))
    .sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));

  const marginX = 7;
  const marginY = 8;
  const usableW = 100 - marginX * 2;
  const usableH = 100 - marginY * 2;
  const cellW = usableW / cols;
  const cellH = usableH / rows;

  const rooms: AiMapProceduralRoom[] = chosenCells.map((cell, idx) => {
    const padX = 2.6;
    const padY = 2.8;
    const maxW = cellW - padX * 2;
    const maxH = cellH - padY * 2;
    const w = Math.round(clamp(maxW * (0.64 + rand() * 0.34), 11, maxW));
    const h = Math.round(clamp(maxH * (0.64 + rand() * 0.34), 12, maxH));
    const baseX = marginX + cell.col * cellW + padX;
    const baseY = marginY + cell.row * cellH + padY;
    const x = Math.round(baseX + rand() * Math.max(0.5, maxW - w));
    const y = Math.round(baseY + rand() * Math.max(0.5, maxH - h));
    return {
      id: `R${idx + 1}`,
      x,
      y,
      w,
      h,
    };
  });

  // Connessione minima ad albero (MST approssimato per distanza dai centri) + 1 loop se Dettagliata
  const connected = new Set<number>([0]);
  const edges: Array<[number, number]> = [];
  const centerOf = (rm: AiMapProceduralRoom) => ({
    x: rm.x + rm.w / 2,
    y: rm.y + rm.h / 2,
  });

  while (connected.size < rooms.length) {
    let bestA = 0;
    let bestB = 0;
    let bestDist = Infinity;
    for (const a of connected) {
      for (let b = 0; b < rooms.length; b++) {
        if (connected.has(b)) continue;
        const ca = centerOf(rooms[a]);
        const cb = centerOf(rooms[b]);
        const d = Math.hypot(ca.x - cb.x, ca.y - cb.y);
        if (d < bestDist) {
          bestDist = d;
          bestA = a;
          bestB = b;
        }
      }
    }
    connected.add(bestB);
    edges.push([bestA, bestB]);
  }

  // Aggiungi un anello tattico nelle mappe dettagliate per offrire più percorsi ai PG
  if (complexity === 'Dettagliata' && rooms.length >= 5) {
    const extraA = 0;
    const extraB = rooms.length - 1;
    const already = edges.some(
      ([u, v]) => (u === extraA && v === extraB) || (u === extraB && v === extraA)
    );
    if (!already) {
      edges.push([extraA, extraB]);
    }
  }

  const corridors: AiMapProceduralCorridor[] = edges.map(([aIdx, bIdx]) => {
    const rA = rooms[aIdx];
    const rB = rooms[bIdx];
    const cA = centerOf(rA);
    const cB = centerOf(rB);
    const horizFirst = rand() > 0.5;
    const midX = Math.round(horizFirst ? cB.x : cA.x);
    const midY = Math.round(horizFirst ? cA.y : cB.y);

    // Calcola un punto porta plausibile lungo il perimetro di rA
    let doorX = cA.x;
    let doorY = cA.y;
    if (horizFirst) {
      doorX = cB.x >= cA.x ? rA.x + rA.w : rA.x;
      doorY = cA.y;
    } else {
      doorX = cA.x;
      doorY = cB.y >= cA.y ? rA.y + rA.h : rA.y;
    }

    return {
      fromX: Math.round(cA.x),
      fromY: Math.round(cA.y),
      midX,
      midY,
      toX: Math.round(cB.x),
      toY: Math.round(cB.y),
      doorX: Math.round(doorX),
      doorY: Math.round(doorY),
    };
  });

  return { rooms, corridors };
}

/**
 * Determina se conviene iniettare la planimetria procedurale a griglia:
 * utile su prompt brevi/generici ("dungeon 5 stanze"), controproducente su
 * descrizioni narrative ricche con direzioni cardinali o caverne organiche.
 */
export function shouldUseProceduralDungeonLayout(
  prompt: string,
  mapType: string,
  hasSketch = false
): boolean {
  if (hasSketch || mapType !== 'Dungeon') return false;
  const clean = (prompt || '').trim();
  if (clean.length === 0) return true;
  if (clean.length >= 110) return false;
  const hasSpatialOrOrganicHints =
    /\b(nord|sud|est|ovest|north|south|east|west|cavern[ae]?|grott[ae]?|labirint|pozzo|nicchia|tunnel|abiss|sotterrane[oa]|faglia|crepaccio)\b/i.test(
      clean
    );
  return !hasSpatialOrOrganicHints;
}

/**
 * Estrae una lista compatta (max ~36 voci) di PNG, oggetti ed equipaggiamento reali
 * della campagna, dando priorità a quelli citati nel prompt/storia per risparmiare token.
 */
export function buildCompactKnownEntities(params: {
  npcs?: Npc[];
  items?: MagicItem[];
  weapons?: Weapon[];
  armor?: Armor[];
  magicWeapons?: MagicItem[];
  magicArmor?: Armor[] | MagicItem[];
  hintText?: string;
  maxCount?: number;
}): AiMapKnownEntity[] {
  const {
    npcs = [],
    items = [],
    weapons = [],
    armor = [],
    magicWeapons = [],
    magicArmor = [],
    hintText = '',
    maxCount = 34,
  } = params;

  const hintLower = hintText.toLowerCase();
  const seen = new Set<string>();
  const prioritized: AiMapKnownEntity[] = [];
  const secondary: AiMapKnownEntity[] = [];

  const pushEntity = (name: string, type: PinEntityType, role?: string, customPriority = false) => {
    const clean = (name || '').trim();
    if (!clean) return;
    const key = `${type}:${clean.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);

    const entry: AiMapKnownEntity = {
      name: clean,
      type,
      ...(role ? { role: role.slice(0, 40) } : {}),
    };
    const isMentioned = hintLower.length > 0 && hintLower.includes(clean.toLowerCase());
    if (isMentioned || customPriority) {
      prioritized.push(entry);
    } else {
      secondary.push(entry);
    }
  };

  for (const n of npcs) {
    const d = safeJsonParse<Partial<NpcDetails>>(n.details, {});
    const role = [n.race, d.occupation].filter(Boolean).join(', ');
    pushEntity(n.name, 'npc', role, true);
  }

  for (const it of items) {
    pushEntity(it.name, 'item', it.type || it.rarity, Boolean(it.isCustom));
  }

  for (const mw of magicWeapons) {
    pushEntity(mw.name, 'weapon', mw.rarity || mw.type, Boolean(mw.isCustom));
  }

  for (const ma of magicArmor) {
    pushEntity(ma.name, 'armor', (ma as MagicItem).rarity || (ma as Armor).type, Boolean((ma as MagicItem).isCustom));
  }

  for (const w of weapons.slice(0, 12)) {
    pushEntity(w.name, 'weapon', w.damage || w.type, false);
  }

  for (const a of armor.slice(0, 10)) {
    pushEntity(a.name, 'armor', a.armorClass || a.type, false);
  }

  return [...prioritized, ...secondary].slice(0, maxCount);
}

/**
 * Rimuove lo sfondo bianco opaco da un SVG AI e separa gli elementi `data-master-only="true"`
 * in un SVG dedicato al livello `layer-secrets`.
 */
export function splitMasterOnlySvg(rawSvg: string): {
  publicSvg: string;
  secretsSvg: string | null;
} {
  const trimmed = (rawSvg || '').trim();
  if (!trimmed) {
    return { publicSvg: '', secretsSvg: null };
  }

  if (typeof DOMParser !== 'undefined' && typeof XMLSerializer !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(trimmed, 'image/svg+xml');
      const root = doc.documentElement;
      if (root && root.nodeName.toLowerCase() === 'svg') {
        // Rimuovi rettangoli di sfondo bianco opaco che coprirebbero la texture pergamena/blueprint
        const rects = Array.from(root.querySelectorAll('rect'));
        for (const r of rects) {
          const w = (r.getAttribute('width') || '').trim();
          const h = (r.getAttribute('height') || '').trim();
          const fill = (r.getAttribute('fill') || '').trim().toLowerCase();
          const isFullWidth = w === '100%' || w === '1000' || w === '1600';
          const isFullHeight = h === '100%' || h === '700' || h === '1120';
          const isOpaqueWhite =
            fill === 'white' ||
            fill === '#fff' ||
            fill === '#ffffff' ||
            fill === 'rgb(255,255,255)' ||
            fill === 'rgb(255, 255, 255)';
          if (isFullWidth && isFullHeight && isOpaqueWhite) {
            r.parentNode?.removeChild(r);
          }
        }

        const secretNodes = Array.from(root.querySelectorAll('[data-master-only="true"]'));
        if (secretNodes.length === 0) {
          const serializer = new XMLSerializer();
          return { publicSvg: serializer.serializeToString(root), secretsSvg: null };
        }

        const secretRoot = root.cloneNode(false) as Element;
        for (const node of secretNodes) {
          secretRoot.appendChild(node.cloneNode(true));
          node.parentNode?.removeChild(node);
        }

        const serializer = new XMLSerializer();
        return {
          publicSvg: serializer.serializeToString(root),
          secretsSvg: serializer.serializeToString(secretRoot),
        };
      }
    } catch {
      // Fallback al parser testuale sotto
    }
  }

  const cleaned = trimmed.replace(
    /<rect[^>]*width=["'](?:100%|1000|1600)["'][^>]*fill=["'](?:white|#fff|#ffffff)["'][^>]*\/?>/gi,
    ''
  );
  return { publicSvg: cleaned, secretsSvg: null };
}

function getBrushConfig(id: BrushId, colorOverride?: string, secondaryOverride?: string): BrushConfig {
  const preset = BRUSH_PRESETS.find((b) => b.id === id) || BRUSH_PRESETS[0];
  return {
    id: preset.id,
    size: preset.defaultSize,
    opacity: preset.defaultOpacity,
    hardness: 0.72,
    spacing: preset.defaultSpacing,
    scatter: preset.defaultScatter,
    jitterSize: 0.25,
    jitterRotation: true,
    color: colorOverride || preset.defaultColor,
    secondaryColor: secondaryOverride || preset.defaultSecondary,
  };
}

function paintBrushStrokeOnCanvas(
  ctx: CanvasRenderingContext2D,
  brush: BrushConfig,
  points: Array<{ x: number; y: number }>,
  widthPx: number,
  alpha = 0.88,
  rand: () => number
) {
  if (points.length === 0) return;
  const effBrush: BrushConfig = { ...brush, size: widthPx };
  const radius = widthPx * 0.5;
  const step = Math.max(4, widthPx * Math.max(0.14, brush.spacing * 0.85));

  for (let i = 0; i < points.length; i++) {
    if (i === 0 && points.length === 1) {
      renderBrushDab({
        ctx,
        brush: effBrush,
        x: points[0].x,
        y: points[0].y,
        angle: 0,
        pressure: 0.7,
        tiltX: 0,
        tiltY: 0,
        radius,
        alpha,
        rand,
      });
      return;
    }
    if (i === 0) continue;
    const p0 = points[i - 1];
    const p1 = points[i];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dist = Math.hypot(dx, dy);
    const angle = dist > 0.1 ? Math.atan2(dy, dx) : 0;
    const steps = Math.max(1, Math.ceil(dist / step));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      renderBrushDab({
        ctx,
        brush: effBrush,
        x: p0.x + dx * t,
        y: p0.y + dy * t,
        angle,
        pressure: 0.72,
        tiltX: 0,
        tiltY: 0,
        radius,
        alpha,
        rand,
      });
    }
  }
}

function traceRoomShapePath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  shape: 'rect' | 'ellipse' | 'irregular'
) {
  ctx.beginPath();
  if (shape === 'ellipse') {
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(8, w / 2), Math.max(8, h / 2), 0, 0, Math.PI * 2);
    return;
  }
  if (shape !== 'irregular') {
    ctx.roundRect(x, y, w, h, 5);
    return;
  }

  // Contorno roccioso multi-armonica deterministico dalle coordinate della caverna
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.max(12, w / 2);
  const ry = Math.max(12, h / 2);
  const steps = 32;
  const phase1 = (x * 0.037 + y * 0.023) % (Math.PI * 2);
  const phase2 = (w * 0.041 + h * 0.031) % (Math.PI * 2);

  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const harmonic =
      1 +
      0.13 * Math.sin(a * 3 + phase1) +
      0.08 * Math.cos(a * 5 + phase2) +
      0.05 * Math.sin(a * 9 - phase1 * 0.7);
    const px = cx + Math.cos(a) * rx * harmonic;
    const py = cy + Math.sin(a) * ry * harmonic;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function fillTexturedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  material: AiMapAreaMaterial,
  shape: 'rect' | 'ellipse' | 'irregular',
  visualStyle: VisualStyle,
  rand: () => number
) {
  ctx.save();
  traceRoomShapePath(ctx, x, y, w, h, shape);
  ctx.clip();

  const isDark = visualStyle === 'night' || visualStyle === 'blueprint';
  const fills: Record<AiMapAreaMaterial, { base: string; accent: string; brushId: BrushId }> = {
    stone: {
      base: visualStyle === 'blueprint' ? '#134e7e' : isDark ? '#3a3836' : '#cfc5b0',
      accent: visualStyle === 'blueprint' ? 'rgba(186, 230, 253, 0.25)' : isDark ? 'rgba(12, 12, 14, 0.42)' : 'rgba(72, 68, 63, 0.28)',
      brushId: 'pietra',
    },
    wood: {
      base: isDark ? '#543822' : '#b7895c',
      accent: 'rgba(62, 36, 16, 0.35)',
      brushId: 'legno',
    },
    dirt: {
      base: isDark ? '#4a3a29' : '#bfa078',
      accent: 'rgba(69, 48, 28, 0.28)',
      brushId: 'terra',
    },
    grass: {
      base: isDark ? '#2a4224' : '#94b374',
      accent: 'rgba(42, 74, 32, 0.28)',
      brushId: 'erba',
    },
    sand: {
      base: isDark ? '#6e5c3b' : '#dfca96',
      accent: 'rgba(156, 124, 66, 0.28)',
      brushId: 'sabbia',
    },
    snow: {
      base: isDark ? '#708496' : '#e6eff6',
      accent: 'rgba(130, 165, 190, 0.34)',
      brushId: 'neve',
    },
    swamp: {
      base: isDark ? '#333b27' : '#7b8760',
      accent: 'rgba(42, 48, 28, 0.32)',
      brushId: 'palude',
    },
    lava: {
      base: '#992a0c',
      accent: 'rgba(255, 196, 46, 0.45)',
      brushId: 'lava',
    },
  };

  const cfg = fills[material] || fills.stone;
  const pad = shape === 'irregular' ? Math.max(w, h) * 0.25 : 0;
  ctx.fillStyle = cfg.base;
  ctx.fillRect(x - pad, y - pad, w + pad * 2, h + pad * 2);

  if (material === 'wood') {
    // Listoni continui di parquet anziché quadrati sparsi
    const plankH = 16;
    ctx.strokeStyle = isDark ? 'rgba(24, 14, 6, 0.45)' : 'rgba(82, 48, 22, 0.34)';
    ctx.lineWidth = 1.3;
    const startY = Math.floor(y);
    const endY = Math.ceil(y + h);
    for (let py = startY, row = 0; py <= endY; py += plankH, row++) {
      ctx.beginPath();
      ctx.moveTo(x - pad, py);
      ctx.lineTo(x + w + pad, py);
      ctx.stroke();

      // Giunti verticali sfalsati
      const plankLen = 58 + (row % 3) * 14;
      const offset = (row % 2) * (plankLen * 0.5);
      for (let px = x + offset; px < x + w; px += plankLen) {
        if (rand() > 0.15) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px, py + plankH);
          ctx.stroke();
        }
      }
      if (row % 2 === 0) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
        ctx.fillRect(x - pad, py, w + pad * 2, plankH);
      }
    }
  } else {
    // Micro-texture interna leggera con i pennelli nativi dello studio
    const brush = getBrushConfig(cfg.brushId);
    const step = Math.max(40, Math.min(w, h) * 0.42);
    const cols = Math.min(6, Math.max(2, Math.ceil(w / step)));
    const rows = Math.min(5, Math.max(2, Math.ceil(h / step)));
    for (let rr = 0; rr < rows; rr++) {
      for (let cc = 0; cc < cols; cc++) {
        const px = x + ((cc + 0.5) / cols) * w + (rand() - 0.5) * 14;
        const py = y + ((rr + 0.5) / rows) * h + (rand() - 0.5) * 14;
        renderBrushDab({
          ctx,
          brush: { ...brush, size: 32 },
          x: px,
          y: py,
          angle: rand() * Math.PI * 2,
          pressure: 0.6,
          tiltX: 0,
          tiltY: 0,
          radius: 16,
          alpha: 0.34,
          rand,
        });
      }
    }
  }

  // Ombreggiatura interna lungo il profilo esatto (stanza o caverna)
  traceRoomShapePath(ctx, x, y, w, h, shape);
  ctx.strokeStyle = cfg.accent;
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.restore();
}

const VALID_STAMP_KINDS = new Set<string>(STAMP_PRESETS.map((s) => s.kind));
const FOLIAGE_STAMPS = new Set<string>(['tree-oak', 'tree-pine', 'tree-palm', 'bush']);
const WATER_STAMPS = new Set<string>(['waterfall', 'anchor']);
const SECRET_STAMPS = new Set<string>(['door-secret', 'trap-spikes']);

function resolveStampKind(raw: string): StampKind {
  if (VALID_STAMP_KINDS.has(raw)) return raw as StampKind;
  const low = (raw || '').toLowerCase();
  if (low.includes('tree') || low.includes('alber')) return 'tree-oak';
  if (low.includes('pine') || low.includes('pino')) return 'tree-pine';
  if (low.includes('door') || low.includes('porta')) return 'door-wood';
  if (low.includes('chest') || low.includes('scrign') || low.includes('tesor')) return 'chest';
  if (low.includes('trap') || low.includes('trappol')) return 'trap-spikes';
  if (low.includes('stair') || low.includes('scal')) return 'stairs-straight';
  if (low.includes('altar')) return 'altar';
  if (low.includes('table') || low.includes('tavol')) return 'table-rect';
  if (low.includes('bed') || low.includes('lett')) return 'bed';
  if (low.includes('fire') || low.includes('fuoc') || low.includes('falo')) return 'campfire';
  if (low.includes('tower') || low.includes('torr')) return 'tower';
  if (low.includes('castle') || low.includes('castell') || low.includes('rovin')) return 'castle-ruin';
  if (low.includes('mount') || low.includes('mont')) return 'mountain';
  if (low.includes('rock') || low.includes('rocc') || low.includes('mass')) return 'boulder';
  return 'boulder';
}

const VALID_PIN_CATEGORIES = new Set<PinCategory>([
  'room',
  'trap',
  'treasure',
  'npc',
  'item',
  'weapon',
  'armor',
  'note',
  'secret',
  'clue',
]);

function resolvePinCategory(raw: string): PinCategory {
  if (VALID_PIN_CATEGORIES.has(raw as PinCategory)) return raw as PinCategory;
  const low = (raw || '').toLowerCase();
  if (low.includes('npc') || low.includes('png')) return 'npc';
  if (low.includes('trap') || low.includes('trapp')) return 'trap';
  if (low.includes('treas') || low.includes('tesor') || low.includes('scrign')) return 'treasure';
  if (low.includes('weapon') || low.includes('arm')) return low.includes('armat') ? 'armor' : 'weapon';
  if (low.includes('item') || low.includes('oggett')) return 'item';
  if (low.includes('secret') || low.includes('segret')) return 'secret';
  if (low.includes('clue') || low.includes('indiz')) return 'clue';
  if (low.includes('note') || low.includes('nota')) return 'note';
  return 'room';
}

function matchCampaignEntity(
  matchedEntityName: string | undefined,
  pinTitle: string,
  pinCategory: PinCategory,
  sources: {
    npcs?: Npc[];
    items?: MagicItem[];
    weapons?: Weapon[];
    armor?: Armor[];
    magicWeapons?: MagicItem[];
    magicArmor?: MagicItem[];
  }
): {
  entityType?: PinEntityType;
  entityId?: string | null;
  entityMeta?: string | null;
  imageUrl?: string | null;
  categoryOverride?: PinCategory;
} {
  const candidates = [matchedEntityName, pinTitle]
    .map((s) => (s || '').trim().toLowerCase())
    .filter((s) => s.length >= 2);

  if (candidates.length === 0) return {};

  const matchesName = (entityName: string) => {
    const target = (entityName || '').trim().toLowerCase();
    if (!target) return false;
    return candidates.some((c) => target === c || target.includes(c) || c.includes(target));
  };

  // 1. PNG reali (con ritratto imageUrl!)
  for (const n of sources.npcs || []) {
    if (matchesName(n.name)) {
      const d = safeJsonParse<Partial<NpcDetails>>(n.details, {});
      return {
        entityType: 'npc',
        entityId: n.id,
        entityMeta: [n.race, d.occupation].filter(Boolean).join(' • ') || null,
        imageUrl: d.imageUrl || null,
        categoryOverride: 'npc',
      };
    }
  }

  // 2. Armi magiche / personalizzate
  for (const mw of sources.magicWeapons || []) {
    if (matchesName(mw.name)) {
      return {
        entityType: 'weapon',
        entityId: mw.id || null,
        entityMeta: [mw.type, mw.rarity, mw.damage].filter(Boolean).join(' • ') || null,
        imageUrl: mw.imageUrl || mw.thumbnailUrl || null,
        categoryOverride: 'weapon',
      };
    }
  }

  // 3. Armature magiche
  for (const ma of sources.magicArmor || []) {
    if (matchesName(ma.name)) {
      return {
        entityType: 'armor',
        entityId: ma.id || null,
        entityMeta: [ma.type, ma.rarity, ma.damage].filter(Boolean).join(' • ') || null,
        imageUrl: ma.imageUrl || ma.thumbnailUrl || null,
        categoryOverride: 'armor',
      };
    }
  }

  // 4. Oggetti magici & tesori
  for (const it of sources.items || []) {
    if (matchesName(it.name)) {
      return {
        entityType: 'item',
        entityId: it.id || null,
        entityMeta: [it.type, it.rarity].filter(Boolean).join(' • ') || null,
        imageUrl: it.imageUrl || it.thumbnailUrl || null,
        categoryOverride: pinCategory === 'treasure' ? 'treasure' : 'item',
      };
    }
  }

  // 5. Armi / Armature compendio base
  for (const w of sources.weapons || []) {
    if (matchesName(w.name)) {
      return {
        entityType: 'weapon',
        entityId: null,
        entityMeta: [w.type, w.damage].filter(Boolean).join(' • ') || null,
        imageUrl: null,
        categoryOverride: 'weapon',
      };
    }
  }

  for (const a of sources.armor || []) {
    if (matchesName(a.name)) {
      return {
        entityType: 'armor',
        entityId: null,
        entityMeta: [a.type, a.armorClass].filter(Boolean).join(' • ') || null,
        imageUrl: null,
        categoryOverride: 'armor',
      };
    }
  }

  return {};
}

export interface RenderedBlueprintAssets {
  visualStyle: VisualStyle;
  backgroundColor: string;
  layerDataUrls: Record<string, string>;
  stamps: MapStamp[];
  pins: MapPin[];
  thumbnailDataUrl: string;
}

/**
 * Converte il blueprint JSON compatto generato dall'IA in livelli raster trasparenti,
 * timbri modificabili, segreti isolati su `layer-secrets` e pin collegati al DB reale.
 */
export function renderAiBlueprintToStudioAssets(
  blueprint: AiMapBlueprint,
  options: {
    width?: number;
    height?: number;
    startingPinNumber?: number;
    npcs?: Npc[];
    items?: MagicItem[];
    weapons?: Weapon[];
    armor?: Armor[];
    magicWeapons?: MagicItem[];
    magicArmor?: MagicItem[];
  } = {}
): RenderedBlueprintAssets {
  const width = options.width || 1600;
  const height = options.height || 1120;
  const rand = createMulberry32(hashSeed(blueprint.title || 'map'));

  const visualStyle: VisualStyle =
    blueprint.visualStyle === 'blueprint' ||
    blueprint.visualStyle === 'night' ||
    blueprint.visualStyle === 'standard'
      ? blueprint.visualStyle
      : 'parchment';

  const backgroundColor =
    visualStyle === 'blueprint'
      ? '#0b2c4d'
      : visualStyle === 'night'
        ? '#111318'
        : visualStyle === 'standard'
          ? '#f5efe0'
          : '#efe2c3';

  const makeLayerCanvas = () => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d')!;
    return { canvas: c, ctx, touched: false };
  };

  const layerTerrain = makeLayerCanvas();
  const layerWater = makeLayerCanvas();
  const layerStructure = makeLayerCanvas();
  const layerFoliage = makeLayerCanvas();
  const layerSecrets = makeLayerCanvas();

  const toX = (pct: number) => (clamp(pct, 1, 99) / 100) * width;
  const toY = (pct: number) => (clamp(pct, 1, 99) / 100) * height;

  // 1. Sottofondo terreno delicato e traslucido (così lo stile pergamena/blueprint resta vivo)
  const baseTerrainWash: Record<string, string> = {
    grass: 'rgba(74, 124, 58, 0.14)',
    dirt: 'rgba(122, 89, 60, 0.12)',
    sand: 'rgba(212, 180, 117, 0.16)',
    snow: 'rgba(228, 238, 245, 0.22)',
    swamp: 'rgba(72, 82, 51, 0.18)',
    water: 'rgba(37, 105, 150, 0.16)',
    stone: 'rgba(90, 94, 100, 0.12)',
    parchment: 'rgba(160, 125, 70, 0.05)',
  };
  if (blueprint.baseTerrain && baseTerrainWash[blueprint.baseTerrain]) {
    layerTerrain.ctx.fillStyle = baseTerrainWash[blueprint.baseTerrain];
    layerTerrain.ctx.fillRect(0, 0, width, height);
    layerTerrain.touched = true;
  }

  // 2. Zone naturali / biomi
  for (const z of blueprint.zones || []) {
    const cx = toX(z.x);
    const cy = toY(z.y);
    const rad = (clamp(z.r || 10, 2, 42) / 100) * Math.min(width, height);

    if (z.kind === 'water') {
      const grad = layerWater.ctx.createRadialGradient(cx, cy, rad * 0.15, cx, cy, rad);
      grad.addColorStop(0, 'rgba(30, 95, 145, 0.72)');
      grad.addColorStop(0.75, 'rgba(56, 138, 184, 0.45)');
      grad.addColorStop(1, 'rgba(56, 138, 184, 0)');
      layerWater.ctx.fillStyle = grad;
      layerWater.ctx.beginPath();
      layerWater.ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      layerWater.ctx.fill();
      layerWater.touched = true;
      continue;
    }

    if (z.kind === 'forest' || z.kind === 'mushrooms') {
      const brushId: BrushId = z.kind === 'mushrooms' ? 'funghi' : 'alberi';
      const brush = getBrushConfig(brushId);
      const count = z.kind === 'forest' ? Math.max(5, Math.round(rad / 26)) : Math.max(4, Math.round(rad / 32));
      for (let i = 0; i < count; i++) {
        const a = rand() * Math.PI * 2;
        const d = Math.sqrt(rand()) * rad * 0.85;
        renderBrushDab({
          ctx: layerFoliage.ctx,
          brush,
          x: cx + Math.cos(a) * d,
          y: cy + Math.sin(a) * d,
          angle: rand() * Math.PI * 2,
          pressure: 0.75,
          tiltX: 0,
          tiltY: 0,
          radius: brush.defaultSize * (0.42 + rand() * 0.25),
          alpha: 0.9,
          rand,
        });
      }
      layerFoliage.touched = true;
      continue;
    }

    if (z.kind === 'rubble') {
      const brush = getBrushConfig('macerie');
      const count = Math.max(4, Math.round(rad / 30));
      for (let i = 0; i < count; i++) {
        const a = rand() * Math.PI * 2;
        const d = Math.sqrt(rand()) * rad * 0.8;
        renderBrushDab({
          ctx: layerStructure.ctx,
          brush,
          x: cx + Math.cos(a) * d,
          y: cy + Math.sin(a) * d,
          angle: rand() * Math.PI * 2,
          pressure: 0.7,
          tiltX: 0,
          tiltY: 0,
          radius: 18 + rand() * 12,
          alpha: 0.88,
          rand,
        });
      }
      layerStructure.touched = true;
      continue;
    }

    if (z.kind === 'slime') {
      const sctx = layerTerrain.ctx;
      sctx.save();
      const grad = sctx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
      grad.addColorStop(0, 'rgba(147, 51, 234, 0.54)');
      grad.addColorStop(0.65, 'rgba(168, 85, 247, 0.36)');
      grad.addColorStop(1, 'rgba(147, 51, 234, 0)');
      sctx.fillStyle = grad;
      sctx.beginPath();
      sctx.arc(cx, cy, rad, 0, Math.PI * 2);
      sctx.fill();

      // Escrescenze organiche e pozze di bava violacea
      const blobs = Math.max(5, Math.round(rad / 18));
      for (let i = 0; i < blobs; i++) {
        const a = rand() * Math.PI * 2;
        const d = Math.sqrt(rand()) * rad * 0.72;
        const bx = cx + Math.cos(a) * d;
        const by = cy + Math.sin(a) * d;
        const br = 8 + rand() * Math.max(10, rad * 0.22);
        sctx.beginPath();
        sctx.ellipse(bx, by, br, br * (0.65 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
        sctx.fillStyle = i % 2 === 0 ? 'rgba(126, 34, 206, 0.48)' : 'rgba(216, 180, 254, 0.42)';
        sctx.fill();
        sctx.strokeStyle = 'rgba(88, 28, 135, 0.5)';
        sctx.lineWidth = 1.5;
        sctx.stroke();
      }
      sctx.restore();
      layerTerrain.touched = true;
      continue;
    }

    if (z.kind === 'arcane') {
      const actx = layerTerrain.ctx;
      actx.save();
      const grad = actx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
      grad.addColorStop(0, 'rgba(192, 132, 252, 0.62)');
      grad.addColorStop(0.55, 'rgba(109, 40, 217, 0.34)');
      grad.addColorStop(1, 'rgba(91, 33, 182, 0)');
      actx.fillStyle = grad;
      actx.beginPath();
      actx.arc(cx, cy, rad, 0, Math.PI * 2);
      actx.fill();

      // Anelli runici / distorsioni gravitazionali
      actx.strokeStyle = 'rgba(233, 213, 255, 0.65)';
      actx.lineWidth = 2;
      actx.setLineDash([8, 6]);
      actx.beginPath();
      actx.arc(cx, cy, rad * 0.68, 0, Math.PI * 2);
      actx.stroke();
      actx.beginPath();
      actx.arc(cx, cy, rad * 0.38, 0, Math.PI * 2);
      actx.stroke();
      actx.setLineDash([]);

      // Raggi runici e frammenti fluttuanti
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rand() * 0.3;
        actx.beginPath();
        actx.moveTo(cx + Math.cos(a) * rad * 0.38, cy + Math.sin(a) * rad * 0.38);
        actx.lineTo(cx + Math.cos(a) * rad * 0.72, cy + Math.sin(a) * rad * 0.72);
        actx.strokeStyle = 'rgba(192, 132, 252, 0.55)';
        actx.stroke();
      }
      actx.restore();
      layerTerrain.touched = true;
      continue;
    }

    if (z.kind === 'emerald') {
      const ectx = layerTerrain.ctx;
      ectx.save();
      const grad = ectx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
      grad.addColorStop(0, 'rgba(16, 185, 129, 0.58)');
      grad.addColorStop(0.55, 'rgba(52, 211, 153, 0.32)');
      grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ectx.fillStyle = grad;
      ectx.beginPath();
      ectx.arc(cx, cy, rad, 0, Math.PI * 2);
      ectx.fill();

      ectx.strokeStyle = 'rgba(167, 243, 208, 0.65)';
      ectx.lineWidth = 1.8;
      ectx.setLineDash([6, 5]);
      ectx.beginPath();
      ectx.arc(cx, cy, rad * 0.62, 0, Math.PI * 2);
      ectx.stroke();
      ectx.setLineDash([]);
      ectx.restore();
      layerTerrain.touched = true;
      continue;
    }

    if (z.kind === 'chasm') {
      const cctx = layerStructure.ctx;
      cctx.save();
      const grad = cctx.createRadialGradient(cx, cy, rad * 0.12, cx, cy, rad);
      grad.addColorStop(0, 'rgba(12, 10, 14, 0.86)');
      grad.addColorStop(0.7, 'rgba(30, 27, 34, 0.62)');
      grad.addColorStop(1, 'rgba(30, 27, 34, 0)');
      cctx.fillStyle = grad;
      cctx.beginPath();
      cctx.arc(cx, cy, rad, 0, Math.PI * 2);
      cctx.fill();

      // Bordo frastagliato del pozzo / baratro
      cctx.strokeStyle = visualStyle === 'blueprint' ? '#bae6fd' : '#1c1917';
      cctx.lineWidth = 3.5;
      cctx.beginPath();
      const segs = 24;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const rJitter = rad * (0.76 + (rand() - 0.5) * 0.14);
        const px = cx + Math.cos(a) * rJitter;
        const py = cy + Math.sin(a) * rJitter;
        if (i === 0) cctx.moveTo(px, py);
        else cctx.lineTo(px, py);
      }
      cctx.closePath();
      cctx.stroke();
      cctx.restore();
      layerStructure.touched = true;
      continue;
    }

    const terrainBrushMap: Record<string, BrushId> = {
      grass: 'erba',
      dirt: 'terra',
      sand: 'sabbia',
      snow: 'neve',
      swamp: 'palude',
      lava: 'lava',
    };
    const bId = terrainBrushMap[z.kind] || 'terra';
    const brush = getBrushConfig(bId);
    const dabs = Math.max(4, Math.round(rad / 28));
    for (let i = 0; i < dabs; i++) {
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * rad * 0.75;
      renderBrushDab({
        ctx: layerTerrain.ctx,
        brush,
        x: cx + Math.cos(a) * d,
        y: cy + Math.sin(a) * d,
        angle: rand() * Math.PI * 2,
        pressure: 0.65,
        tiltX: 0,
        tiltY: 0,
        radius: Math.max(22, rad * 0.42),
        alpha: 0.55,
        rand,
      });
    }
    layerTerrain.touched = true;
  }

  // 3. Percorsi (fiumi, strade, corridoi, mura, scogliere)
  for (const path of blueprint.paths || []) {
    const pts = (path.points || []).map((pt) => ({ x: toX(pt.x), y: toY(pt.y) }));
    if (pts.length < 2) continue;
    const strokePx = clamp((path.width || 3.8) * (width / 100), 10, 120);

    if (path.masterOnly) {
      const sctx = layerSecrets.ctx;
      sctx.save();
      sctx.strokeStyle = '#dc2626';
      sctx.lineWidth = Math.max(5, strokePx * 0.22);
      sctx.setLineDash([14, 10]);
      sctx.lineCap = 'round';
      sctx.lineJoin = 'round';
      sctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? sctx.moveTo(p.x, p.y) : sctx.lineTo(p.x, p.y)));
      sctx.stroke();
      sctx.restore();
      layerSecrets.touched = true;
      continue;
    }

    if (path.kind === 'river' || path.kind === 'coast') {
      paintBrushStrokeOnCanvas(layerWater.ctx, getBrushConfig('acqua'), pts, strokePx * 1.15, 0.76, rand);
      if (path.kind === 'coast') {
        paintBrushStrokeOnCanvas(layerWater.ctx, getBrushConfig('acqua-schiuma'), pts, strokePx * 0.45, 0.72, rand);
      }
      layerWater.touched = true;
    } else if (path.kind === 'road') {
      paintBrushStrokeOnCanvas(layerTerrain.ctx, getBrushConfig('terra'), pts, strokePx * 0.85, 0.65, rand);
      layerTerrain.touched = true;
    } else if (path.kind === 'lava') {
      paintBrushStrokeOnCanvas(layerTerrain.ctx, getBrushConfig('lava'), pts, strokePx, 0.85, rand);
      layerTerrain.touched = true;
    } else if (path.kind === 'cliff') {
      paintBrushStrokeOnCanvas(layerStructure.ctx, getBrushConfig('scogliera'), pts, strokePx * 0.7, 0.9, rand);
      layerStructure.touched = true;
    } else if (path.kind === 'wall') {
      const wctx = layerStructure.ctx;
      wctx.save();
      wctx.strokeStyle = visualStyle === 'blueprint' ? '#e0f2fe' : '#1f1d1a';
      wctx.lineWidth = Math.max(8, strokePx * 0.35);
      wctx.lineCap = 'round';
      wctx.lineJoin = 'round';
      wctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? wctx.moveTo(p.x, p.y) : wctx.lineTo(p.x, p.y)));
      wctx.stroke();
      wctx.restore();
      layerStructure.touched = true;
    } else {
      // Corridoio dungeon: adattato allo stile visivo (verrà coperto pulitamente dalle stanze)
      const sctx = layerStructure.ctx;
      const corridorWidth = clamp(strokePx * 1.1, 32, 76);
      const corridorWall =
        visualStyle === 'blueprint'
          ? '#bae6fd'
          : visualStyle === 'night'
            ? '#0b0c10'
            : '#26211c';
      const corridorFloor =
        visualStyle === 'blueprint'
          ? '#134e7e'
          : visualStyle === 'night'
            ? '#33312f'
            : '#c9bca3';

      sctx.save();
      sctx.lineCap = 'round';
      sctx.lineJoin = 'round';
      sctx.strokeStyle = corridorWall;
      sctx.lineWidth = corridorWidth + 14;
      sctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? sctx.moveTo(p.x, p.y) : sctx.lineTo(p.x, p.y)));
      sctx.stroke();

      sctx.strokeStyle = corridorFloor;
      sctx.lineWidth = corridorWidth;
      sctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? sctx.moveTo(p.x, p.y) : sctx.lineTo(p.x, p.y)));
      sctx.stroke();
      sctx.restore();
      layerStructure.touched = true;
    }
  }

  // 4. Stanze / Aree ordinate dalla più grande alla più piccola (così edifici interni restano visibili sopra ai cortili)
  const stamps: MapStamp[] = [];
  const labelStamps: Array<{ x: number; y: number; text: string }> = [];
  const labelColor =
    visualStyle === 'blueprint' || visualStyle === 'night' ? '#f8fafc' : '#241a0e';

  const orderedRooms = [...(blueprint.rooms || [])].sort(
    (a, b) => (Number(b.w || 15) * Number(b.h || 15)) - (Number(a.w || 15) * Number(a.h || 15))
  );

  for (let i = 0; i < orderedRooms.length; i++) {
    const rm = orderedRooms[i];
    const rx = (clamp(rm.x, 2, 92) / 100) * width;
    const ry = (clamp(rm.y, 2, 92) / 100) * height;
    const rw = (clamp(rm.w, 6, 80) / 100) * width;
    const rh = (clamp(rm.h, 6, 80) / 100) * height;
    const shape = rm.shape || 'rect';
    const floorMat: AiMapAreaMaterial = rm.floor || 'stone';
    const isSecret = Boolean(rm.masterOnly);
    const targetLayer = isSecret ? layerSecrets : layerStructure;
    const ctx = targetLayer.ctx;

    if (isSecret) {
      ctx.save();
      ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      traceRoomShapePath(ctx, rx, ry, rw, rh, shape);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      layerSecrets.touched = true;
    } else {
      // Cancella eventuali corridoi sottostanti all'interno della stanza così non tagliano i pavimenti
      ctx.save();
      traceRoomShapePath(ctx, rx, ry, rw, rh, shape);
      ctx.clip();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      const pad = shape === 'irregular' ? Math.max(rw, rh) * 0.25 : 0;
      ctx.fillRect(rx - pad, ry - pad, rw + pad * 2, rh + pad * 2);
      ctx.restore();

      fillTexturedRect(ctx, rx, ry, rw, rh, floorMat, shape, visualStyle, rand);

      if (rm.walled !== false) {
        ctx.save();
        ctx.strokeStyle = visualStyle === 'blueprint' ? '#e0f2fe' : '#1f1a15';
        ctx.lineWidth = shape === 'irregular' ? 7 : 8;
        ctx.lineJoin = 'round';
        ctx.shadowColor = 'rgba(0,0,0,0.28)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = 3;
        ctx.shadowOffsetY = 4;
        traceRoomShapePath(ctx, rx, ry, rw, rh, shape);
        ctx.stroke();
        ctx.restore();
      }
      layerStructure.touched = true;
    }

    if (rm.name && rm.name.trim()) {
      const cleanName = rm.name.trim().slice(0, 34);
      // Etichetta posizionata in alto nella stanza (lascia libero il centro per vasche, scale, altari e pin!)
      const lblY =
        shape === 'ellipse'
          ? Math.round(ry + Math.max(24, rh * 0.19))
          : Math.round(ry + Math.min(28, Math.max(18, rh * 0.16)));
      const lblX = Math.round(rx + rw / 2);
      labelStamps.push({ x: lblX, y: lblY, text: cleanName });
      stamps.push({
        id: `ai-lbl-${i}-${Date.now().toString(36)}`,
        kind: 'text-label',
        layerId: isSecret ? 'layer-secrets' : 'layer-structure',
        x: lblX,
        y: lblY,
        scale: 1,
        rotation: 0,
        opacity: 0.94,
        color: isSecret ? '#dc2626' : labelColor,
        label: cleanName,
        fontSize: clamp(Math.round(Math.min(rw, rh) * 0.095), 14, 21),
        masterOnly: isSecret,
      });
    }
  }

  // 5. Timbri vettoriali modificabili
  (blueprint.stamps || []).forEach((st, idx) => {
    const kind = resolveStampKind(st.kind);
    const preset = STAMP_PRESETS.find((p) => p.kind === kind);
    const isSecret = Boolean(st.masterOnly) || SECRET_STAMPS.has(kind);
    const targetLayerId = isSecret
      ? 'layer-secrets'
      : FOLIAGE_STAMPS.has(kind)
        ? 'layer-foliage'
        : WATER_STAMPS.has(kind)
          ? 'layer-water'
          : 'layer-structure';

    stamps.push({
      id: `ai-st-${idx}-${Date.now().toString(36)}`,
      kind,
      layerId: targetLayerId,
      x: Math.round(toX(st.x)),
      y: Math.round(toY(st.y)),
      scale: clamp(st.scale ?? preset?.defaultScale ?? 1, 0.45, 2.6),
      rotation: clamp(st.rotation ?? 0, -180, 180),
      opacity: 1,
      color: preset?.defaultColor || '#64748b',
      ...(st.label ? { label: st.label } : {}),
      masterOnly: isSecret,
    });
  });

  // 6. Segnalini (Pin) collegati automaticamente al DB della campagna (evita collisioni tra pin e con etichette!)
  let nextNum = options.startingPinNumber ?? 1;
  const placedCoords: Array<{ x: number; y: number }> = [];
  const pins: MapPin[] = (blueprint.pins || []).map((bpPin, idx) => {
    const baseCategory = resolvePinCategory(bpPin.category);
    const dbMatch = matchCampaignEntity(bpPin.matchedEntityName, bpPin.title, baseCategory, options);
    const num = nextNum++;
    let px = Math.round(toX(bpPin.x));
    let py = Math.round(toY(bpPin.y));

    const collidesWithLabel = (x: number, y: number) =>
      labelStamps.some((lbl) => {
        const halfW = Math.min(145, Math.max(55, lbl.text.length * 6.5));
        return Math.abs(x - lbl.x) < halfW && Math.abs(y - lbl.y) < 26;
      });

    if (collidesWithLabel(px, py)) {
      py = Math.round(clamp(py + 34, 24, height - 24));
    }

    for (let attempt = 0; attempt < 6; attempt++) {
      const collision =
        placedCoords.some((c) => Math.hypot(c.x - px, c.y - py) < 42) ||
        collidesWithLabel(px, py);
      if (!collision) break;
      const angle = (attempt * 1.15) + idx * 0.65;
      px = Math.round(clamp(px + Math.cos(angle) * 44, 24, width - 24));
      py = Math.round(clamp(py + Math.sin(angle) * 44, 24, height - 24));
    }
    placedCoords.push({ x: px, y: py });
    return {
      id: `ai-pin-${idx}-${Date.now().toString(36)}`,
      number: num,
      title: (bpPin.title || `Area ${num}`).trim(),
      content: (bpPin.content || '').trim(),
      x: px,
      y: py,
      category: dbMatch.categoryOverride || baseCategory,
      masterOnly: Boolean(bpPin.masterOnly),
      imageUrl: dbMatch.imageUrl || null,
      entityType: dbMatch.entityType,
      entityId: dbMatch.entityId || null,
      entityMeta: dbMatch.entityMeta || null,
    };
  });

  const layerDataUrls: Record<string, string> = {};
  if (layerTerrain.touched) layerDataUrls['layer-terrain'] = layerTerrain.canvas.toDataURL('image/png');
  if (layerWater.touched) layerDataUrls['layer-water'] = layerWater.canvas.toDataURL('image/png');
  if (layerStructure.touched) layerDataUrls['layer-structure'] = layerStructure.canvas.toDataURL('image/png');
  if (layerFoliage.touched) layerDataUrls['layer-foliage'] = layerFoliage.canvas.toDataURL('image/png');
  if (layerSecrets.touched) layerDataUrls['layer-secrets'] = layerSecrets.canvas.toDataURL('image/png');

  // 7. Miniatura immediata per l'Archivio e le Schede Storia
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 480;
  thumbCanvas.height = Math.round((height / width) * 480);
  const tctx = thumbCanvas.getContext('2d');
  if (tctx) {
    tctx.fillStyle = backgroundColor;
    tctx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
    const sx = thumbCanvas.width / width;
    const sy = thumbCanvas.height / height;
    const stack = [layerTerrain, layerWater, layerStructure, layerFoliage, layerSecrets];
    for (const l of stack) {
      if (l.touched) {
        tctx.drawImage(l.canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      }
    }
    tctx.save();
    tctx.scale(sx, sy);
    for (const st of stamps) {
      drawMapStamp(tctx, st, false);
    }
    tctx.restore();
  }

  return {
    visualStyle,
    backgroundColor,
    layerDataUrls,
    stamps,
    pins,
    thumbnailDataUrl: thumbCanvas.toDataURL('image/webp', 0.74),
  };
}

export function buildSavedProjectFromBlueprint(
  blueprint: AiMapBlueprint,
  options: {
    prompt?: string;
    mapType?: string;
    npcs?: Npc[];
    items?: MagicItem[];
    weapons?: Weapon[];
    armor?: Armor[];
    magicWeapons?: MagicItem[];
    magicArmor?: MagicItem[];
  } = {}
): { project: SavedMapProjectData; thumbnailDataUrl: string } {
  const width = 1600;
  const height = 1120;
  const rendered = renderAiBlueprintToStudioAssets(blueprint, {
    width,
    height,
    npcs: options.npcs,
    items: options.items,
    weapons: options.weapons,
    armor: options.armor,
    magicWeapons: options.magicWeapons,
    magicArmor: options.magicArmor,
  });

  const baseLayers: MapLayerMeta[] = [
    { id: 'layer-terrain', name: 'Terreno & Sfondo', kind: 'terrain', visible: true, locked: false, opacity: 1 },
    { id: 'layer-water', name: 'Acqua & Fiumi', kind: 'water', visible: true, locked: false, opacity: 1 },
    { id: 'layer-structure', name: 'Mura & Strutture', kind: 'structure', visible: true, locked: false, opacity: 1 },
    { id: 'layer-foliage', name: 'Vegetazione & Dettagli', kind: 'foliage', visible: true, locked: false, opacity: 1 },
    { id: 'layer-secrets', name: 'Segreti Master', kind: 'secrets', visible: true, locked: false, opacity: 1 },
  ];

  const project: SavedMapProjectData = {
    version: 2,
    width,
    height,
    backgroundColor: rendered.backgroundColor,
    visualStyle: rendered.visualStyle,
    layers: baseLayers.map((l) => ({
      ...l,
      imageDataUrl: rendered.layerDataUrls[l.id] || '',
    })),
    stamps: rendered.stamps,
    pins: rendered.pins,
    grid: {
      type: 'square',
      size: 48,
      color: rendered.visualStyle === 'blueprint' || rendered.visualStyle === 'night' ? '#cbd5e1' : '#1e293b',
      opacity: 0.25,
      metersPerCell: 1.5,
    },
    fogEnabled: false,
    fogDataUrl: null,
    prompt: options.prompt,
    mapType: options.mapType,
  };

  return {
    project,
    thumbnailDataUrl: rendered.thumbnailDataUrl,
  };
}
