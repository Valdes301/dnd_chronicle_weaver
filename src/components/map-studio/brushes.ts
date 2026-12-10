import type { BrushConfig, BrushId, BrushPresetMeta, PressureCurve } from './types';

export const BRUSH_PRESETS: BrushPresetMeta[] = [
  // TERRENI & SUPERFICI
  {
    id: 'erba',
    label: 'Erba & Prato',
    category: 'terreno',
    description: 'Manto erboso con micro-fili e variazione organica.',
    defaultColor: '#4a7c3a',
    defaultSecondary: '#73a854',
    defaultSize: 48,
    defaultSpacing: 0.25,
    defaultScatter: 0.2,
    defaultOpacity: 0.9,
    previewBg: '#274020',
    swatchColors: ['#365e2a', '#4a7c3a', '#73a854'],
  },
  {
    id: 'terra',
    label: 'Terra Battuta',
    category: 'terreno',
    description: 'Terreno sterrato, sentieri e granuli di pietrisco.',
    defaultColor: '#7a593c',
    defaultSecondary: '#a37d56',
    defaultSize: 42,
    defaultSpacing: 0.22,
    defaultScatter: 0.25,
    defaultOpacity: 0.9,
    previewBg: '#3d2c1e',
    swatchColors: ['#573e29', '#7a593c', '#a37d56'],
  },
  {
    id: 'sabbia',
    label: 'Sabbia & Dune',
    category: 'terreno',
    description: 'Sabbia dorata con increspature e granulosità fine.',
    defaultColor: '#d4b475',
    defaultSecondary: '#edd39c',
    defaultSize: 52,
    defaultSpacing: 0.22,
    defaultScatter: 0.2,
    defaultOpacity: 0.85,
    previewBg: '#5e4e31',
    swatchColors: ['#b39252', '#d4b475', '#edd39c'],
  },
  {
    id: 'neve',
    label: 'Neve & Ghiaccio',
    category: 'terreno',
    description: 'Manto nevoso con riflessi cristallini e ombre fredde.',
    defaultColor: '#e4eef5',
    defaultSecondary: '#a7c6db',
    defaultSize: 54,
    defaultSpacing: 0.24,
    defaultScatter: 0.2,
    defaultOpacity: 0.92,
    previewBg: '#243542',
    swatchColors: ['#a7c6db', '#e4eef5', '#ffffff'],
  },
  {
    id: 'palude',
    label: 'Fango & Palude',
    category: 'terreno',
    description: 'Terreno acquitrinoso con muschio e pozze torbide.',
    defaultColor: '#485233',
    defaultSecondary: '#2d331f',
    defaultSize: 48,
    defaultSpacing: 0.25,
    defaultScatter: 0.3,
    defaultOpacity: 0.88,
    previewBg: '#1f2416',
    swatchColors: ['#2d331f', '#485233', '#6e7a48'],
  },
  {
    id: 'pietra',
    label: 'Lastricato Pietra',
    category: 'terreno',
    description: 'Pavimentazione in lastre di pietra per sale e piazze.',
    defaultColor: '#7a7e85',
    defaultSecondary: '#4b4e54',
    defaultSize: 44,
    defaultSpacing: 0.42,
    defaultScatter: 0.12,
    defaultOpacity: 0.95,
    previewBg: '#2b2d30',
    swatchColors: ['#4b4e54', '#7a7e85', '#a8adb5'],
  },
  {
    id: 'legno',
    label: 'Tavolato Legno',
    category: 'terreno',
    description: 'Assi di legno con venature per taverne, navi e ponti.',
    defaultColor: '#8c5a34',
    defaultSecondary: '#59361b',
    defaultSize: 38,
    defaultSpacing: 0.35,
    defaultScatter: 0.05,
    defaultOpacity: 0.95,
    previewBg: '#362111',
    swatchColors: ['#59361b', '#8c5a34', '#b57b4c'],
  },
  {
    id: 'lava',
    label: 'Magma & Lava',
    category: 'terreno',
    description: 'Fiume lavico incandescente con crosta vulcanica.',
    defaultColor: '#e84d15',
    defaultSecondary: '#ffcf33',
    defaultSize: 40,
    defaultSpacing: 0.2,
    defaultScatter: 0.15,
    defaultOpacity: 0.95,
    previewBg: '#2e1008',
    swatchColors: ['#591205', '#e84d15', '#ffcf33'],
  },

  // ACQUA
  {
    id: 'acqua',
    label: 'Acqua & Fondali',
    category: 'acqua',
    description: 'Fiumi, laghi e mari con sfumatura e caustiche leggere.',
    defaultColor: '#256996',
    defaultSecondary: '#55a4cf',
    defaultSize: 56,
    defaultSpacing: 0.18,
    defaultScatter: 0.08,
    defaultOpacity: 0.85,
    previewBg: '#102e45',
    swatchColors: ['#184a6e', '#256996', '#55a4cf'],
  },
  {
    id: 'acqua-schiuma',
    label: 'Onde & Riva',
    category: 'acqua',
    description: 'Schiuma bianca, increspature costiere e rapide fluviali.',
    defaultColor: '#dff5ff',
    defaultSecondary: '#7dc5e8',
    defaultSize: 28,
    defaultSpacing: 0.32,
    defaultScatter: 0.35,
    defaultOpacity: 0.85,
    previewBg: '#163f5c',
    swatchColors: ['#7dc5e8', '#bfe9fc', '#ffffff'],
  },

  // ROCCE & RILIEVI
  {
    id: 'rocce',
    label: 'Rocce & Massi',
    category: 'rocce',
    description: 'Agglomerati rocciosi sfaccettati con luce e ombra 3D.',
    defaultColor: '#72757a',
    defaultSecondary: '#3b3e42',
    defaultSize: 36,
    defaultSpacing: 0.45,
    defaultScatter: 0.55,
    defaultOpacity: 0.96,
    previewBg: '#25272b',
    swatchColors: ['#3b3e42', '#72757a', '#b3b7bd'],
  },
  {
    id: 'scogliera',
    label: 'Scogliera / Crinale',
    category: 'rocce',
    description: 'Tratteggio cartografico e pareti ripide lungo il tratto.',
    defaultColor: '#524942',
    defaultSecondary: '#241f1b',
    defaultSize: 32,
    defaultSpacing: 0.24,
    defaultScatter: 0.08,
    defaultOpacity: 0.95,
    previewBg: '#26211d',
    swatchColors: ['#241f1b', '#524942', '#8c7e73'],
  },

  // PIANTE & VEGETAZIONE
  {
    id: 'alberi',
    label: 'Alberi & Chiome',
    category: 'piante',
    description: 'Chiome arboree dall\'alto con ombra portata e fogliame.',
    defaultColor: '#2d5c2a',
    defaultSecondary: '#65a349',
    defaultSize: 54,
    defaultSpacing: 0.65,
    defaultScatter: 0.45,
    defaultOpacity: 0.96,
    previewBg: '#172e16',
    swatchColors: ['#1b3b18', '#2d5c2a', '#65a349'],
  },
  {
    id: 'cespugli',
    label: 'Cespugli & Siepi',
    category: 'piante',
    description: 'Sottobosco denso e macchie vegetali dettagliate.',
    defaultColor: '#3f7330',
    defaultSecondary: '#7db856',
    defaultSize: 30,
    defaultSpacing: 0.42,
    defaultScatter: 0.5,
    defaultOpacity: 0.94,
    previewBg: '#1c3315',
    swatchColors: ['#26471b', '#3f7330', '#7db856'],
  },
  {
    id: 'erba-alta',
    label: 'Felci & Ciuffi',
    category: 'piante',
    description: 'Micro-dettagli di erba alta, canne e fronde di felce.',
    defaultColor: '#5c8f38',
    defaultSecondary: '#98c963',
    defaultSize: 22,
    defaultSpacing: 0.48,
    defaultScatter: 0.65,
    defaultOpacity: 0.92,
    previewBg: '#223616',
    swatchColors: ['#3b6121', '#5c8f38', '#98c963'],
  },
  {
    id: 'funghi',
    label: 'Funghi Sotterranei',
    category: 'piante',
    description: 'Funghi da grotta e spore luminescenti per il Sottosuolo.',
    defaultColor: '#9c4ec9',
    defaultSecondary: '#4ee6d9',
    defaultSize: 24,
    defaultSpacing: 0.55,
    defaultScatter: 0.7,
    defaultOpacity: 0.92,
    previewBg: '#22152e',
    swatchColors: ['#572875', '#9c4ec9', '#4ee6d9'],
  },
  {
    id: 'alghe',
    label: 'Ninfee & Acquatiche',
    category: 'piante',
    description: 'Foglie di ninfea e vegetazione galleggiante su stagni.',
    defaultColor: '#48823c',
    defaultSecondary: '#e38ca9',
    defaultSize: 26,
    defaultSpacing: 0.6,
    defaultScatter: 0.65,
    defaultOpacity: 0.92,
    previewBg: '#153629',
    swatchColors: ['#2d5724', '#48823c', '#e38ca9'],
  },

  // ARCHITETTURA & PENNELLI TECNICI
  {
    id: 'muro',
    label: 'Muro Dungeon',
    category: 'architettura',
    description: 'Pareti spesse con bordo scuro nitido e ombra esterna.',
    defaultColor: '#262423',
    defaultSecondary: '#595450',
    defaultSize: 18,
    defaultSpacing: 0.14,
    defaultScatter: 0,
    defaultOpacity: 1,
    previewBg: '#171615',
    swatchColors: ['#141312', '#262423', '#595450'],
  },
  {
    id: 'macerie',
    label: 'Macerie & Rovine',
    category: 'architettura',
    description: 'Pietre crollate, mattoni spezzati e detriti di rovine.',
    defaultColor: '#696661',
    defaultSecondary: '#3b3936',
    defaultSize: 32,
    defaultSpacing: 0.45,
    defaultScatter: 0.6,
    defaultOpacity: 0.94,
    previewBg: '#242321',
    swatchColors: ['#3b3936', '#696661', '#9e9a93'],
  },
  {
    id: 'solido',
    label: 'Inchiostro / Penna',
    category: 'architettura',
    description: 'Tratto netto ad alta precisione ideale per tavoletta grafica.',
    defaultColor: '#18181b',
    defaultSecondary: '#52525b',
    defaultSize: 6,
    defaultSpacing: 0.08,
    defaultScatter: 0,
    defaultOpacity: 1,
    previewBg: '#27272a',
    swatchColors: ['#09090b', '#18181b', '#71717a'],
  },
  {
    id: 'morbido',
    label: 'Aerografo / Luce',
    category: 'architettura',
    description: 'Sfumatura morbida per ombreggiature, sentieri e luci.',
    defaultColor: '#f59e0b',
    defaultSecondary: '#fef08a',
    defaultSize: 60,
    defaultSpacing: 0.12,
    defaultScatter: 0,
    defaultOpacity: 0.45,
    previewBg: '#30220a',
    swatchColors: ['#b45309', '#f59e0b', '#fef08a'],
  },
];

export const FANTASY_SWATCHES = [
  '#18181b',
  '#3f3f46',
  '#7a7e85',
  '#d4d4d8',
  '#ffffff',
  '#2d5c2a',
  '#4a7c3a',
  '#73a854',
  '#7a593c',
  '#a37d56',
  '#d4b475',
  '#256996',
  '#55a4cf',
  '#524942',
  '#b91c1c',
  '#e84d15',
  '#f59e0b',
  '#9c4ec9',
];

export function applyPressureCurve(pressure: number, curve: PressureCurve): number {
  const p = Math.max(0.02, Math.min(1, pressure));
  if (curve === 'soft') return Math.pow(p, 0.65);
  if (curve === 'firm') return Math.pow(p, 1.65);
  return p;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16) || 0,
      g: parseInt(clean[1] + clean[1], 16) || 0,
      b: parseInt(clean[2] + clean[2], 16) || 0,
    };
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return { r: 100, g: 100, b: 100 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbaStr(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

function shiftHex(hex: string, delta: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r + delta)}, ${clamp(g + delta)}, ${clamp(b + delta)})`;
}

export interface DabParams {
  ctx: CanvasRenderingContext2D;
  brush: BrushConfig;
  x: number;
  y: number;
  angle: number; // stroke direction in radians
  pressure: number; // 0..1
  tiltX: number;
  tiltY: number;
  radius: number; // already computed effective radius
  alpha: number; // already computed effective alpha
  rand: () => number;
}

function drawPolygonRock(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  shadowColor: string,
  rotation: number,
  rand: () => number
) {
  const sides = 5 + Math.floor(rand() * 3);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const rad = r * (0.68 + rand() * 0.42);
    pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
  }

  // Ombra portata
  ctx.save();
  ctx.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x + r * 0.16, p.y + r * 0.22);
    else ctx.lineTo(p.x + r * 0.16, p.y + r * 0.22);
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fill();

  // Corpo roccia
  ctx.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  grad.addColorStop(0, shiftHex(color, 34));
  grad.addColorStop(0.55, color);
  grad.addColorStop(1, shadowColor);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = Math.max(0.8, r * 0.1);
  ctx.strokeStyle = 'rgba(15, 15, 18, 0.55)';
  ctx.stroke();

  // Crepa / sfaccettatura interna
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.25, cy - r * 0.2);
  ctx.lineTo(cx + (rand() - 0.3) * r * 0.25, cy + (rand() - 0.3) * r * 0.2);
  ctx.lineTo(pts[Math.floor(sides / 2)].x * 0.65 + cx * 0.35, pts[Math.floor(sides / 2)].y * 0.65 + cy * 0.35);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = Math.max(0.6, r * 0.06);
  ctx.stroke();
  ctx.restore();
}

function drawTreeCanopy(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  highlight: string,
  rand: () => number
) {
  ctx.save();
  // Ombra sotto chioma
  ctx.beginPath();
  ctx.arc(cx + r * 0.18, cy + r * 0.22, r * 0.95, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
  ctx.fill();

  // Lobi esterni della chioma
  const lobes = 7 + Math.floor(rand() * 4);
  ctx.beginPath();
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const lx = cx + Math.cos(a) * r * (0.45 + rand() * 0.18);
    const ly = cy + Math.sin(a) * r * (0.45 + rand() * 0.18);
    const lr = r * (0.45 + rand() * 0.15);
    ctx.moveTo(lx + lr, ly);
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
  }
  ctx.fillStyle = shiftHex(color, -18);
  ctx.fill();

  // Corpo fogliame principale
  const grad = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.28, r * 0.1, cx, cy, r);
  grad.addColorStop(0, highlight);
  grad.addColorStop(0.55, color);
  grad.addColorStop(1, shiftHex(color, -26));
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Foglie illuminate sulla parte alta-sinistra
  const leafSpots = 4 + Math.floor(rand() * 4);
  for (let i = 0; i < leafSpots; i++) {
    const la = -Math.PI * 0.9 + rand() * Math.PI * 0.9;
    const dist = rand() * r * 0.45;
    const sx = cx + Math.cos(la) * dist;
    const sy = cy + Math.sin(la) * dist;
    ctx.beginPath();
    ctx.arc(sx, sy, r * (0.14 + rand() * 0.12), 0, Math.PI * 2);
    ctx.fillStyle = rgbaStr(highlight, 0.45);
    ctx.fill();
  }
  ctx.restore();
}

export function renderBrushDab(params: DabParams): void {
  const { ctx, brush, x, y, angle, radius, alpha, rand, tiltX, tiltY } = params;
  if (radius < 0.5 || alpha <= 0.005) return;

  const scatterDist = brush.scatter * radius * 1.4;
  const scatterAngle = rand() * Math.PI * 2;
  const dx = brush.scatter > 0 ? x + Math.cos(scatterAngle) * scatterDist * rand() : x;
  const dy = brush.scatter > 0 ? y + Math.sin(scatterAngle) * scatterDist * rand() : y;
  const r = Math.max(0.8, radius * (1 - brush.jitterSize * 0.5 + rand() * brush.jitterSize));
  const rot = brush.jitterRotation ? rand() * Math.PI * 2 : angle;

  ctx.save();
  ctx.globalAlpha = Math.max(0.02, Math.min(1, alpha));

  switch (brush.id) {
    case 'solido': {
      const tiltScale = 1 + Math.min(0.45, Math.hypot(tiltX, tiltY) / 90);
      ctx.translate(dx, dy);
      ctx.rotate(tiltX !== 0 || tiltY !== 0 ? Math.atan2(tiltY, tiltX) : rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * tiltScale, r / Math.sqrt(tiltScale), 0, 0, Math.PI * 2);
      ctx.fillStyle = brush.color;
      ctx.fill();
      break;
    }

    case 'morbido': {
      const grad = ctx.createRadialGradient(dx, dy, r * brush.hardness * 0.25, dx, dy, r);
      grad.addColorStop(0, brush.color);
      grad.addColorStop(0.55, rgbaStr(brush.color, 0.45));
      grad.addColorStop(1, rgbaStr(brush.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'erba': {
      // Base morbida verde
      const grad = ctx.createRadialGradient(dx, dy, r * 0.15, dx, dy, r);
      grad.addColorStop(0, rgbaStr(brush.color, 0.55));
      grad.addColorStop(1, rgbaStr(brush.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();

      // Fili d'erba organici
      const blades = Math.max(4, Math.floor(r * 0.35));
      for (let i = 0; i < blades; i++) {
        const bx = dx + (rand() - 0.5) * r * 1.4;
        const by = dy + (rand() - 0.5) * r * 1.4;
        const len = r * (0.18 + rand() * 0.22);
        const tilt = -Math.PI / 2 + (rand() - 0.5) * 0.85;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(
          bx + Math.cos(tilt) * len * 0.5,
          by + Math.sin(tilt) * len * 0.6,
          bx + Math.cos(tilt) * len,
          by + Math.sin(tilt) * len
        );
        ctx.strokeStyle = rand() > 0.45 ? brush.secondaryColor : shiftHex(brush.color, -18);
        ctx.lineWidth = Math.max(0.8, r * 0.05);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
      break;
    }

    case 'terra': {
      const grad = ctx.createRadialGradient(dx, dy, r * 0.2, dx, dy, r);
      grad.addColorStop(0, rgbaStr(brush.color, 0.65));
      grad.addColorStop(1, rgbaStr(brush.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();

      // Granuli e ciottolini di terra
      const specks = Math.max(5, Math.floor(r * 0.4));
      for (let i = 0; i < specks; i++) {
        const ga = rand() * Math.PI * 2;
        const gd = rand() * r * 0.85;
        const px = dx + Math.cos(ga) * gd;
        const py = dy + Math.sin(ga) * gd;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.7, r * (0.03 + rand() * 0.06)), 0, Math.PI * 2);
        ctx.fillStyle = rand() > 0.5 ? brush.secondaryColor : shiftHex(brush.color, -28);
        ctx.fill();
      }
      break;
    }

    case 'sabbia': {
      const grad = ctx.createRadialGradient(dx, dy, r * 0.2, dx, dy, r);
      grad.addColorStop(0, rgbaStr(brush.color, 0.55));
      grad.addColorStop(1, rgbaStr(brush.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();

      // Increspature del vento
      ctx.strokeStyle = rgbaStr(brush.secondaryColor, 0.55);
      ctx.lineWidth = Math.max(0.9, r * 0.06);
      for (let i = 0; i < 2; i++) {
        const wy = dy + (rand() - 0.5) * r * 0.9;
        ctx.beginPath();
        ctx.moveTo(dx - r * 0.5, wy);
        ctx.quadraticCurveTo(dx, wy - r * 0.14, dx + r * 0.5, wy + r * 0.06);
        ctx.stroke();
      }
      // Granelli fini
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = rand() > 0.5 ? '#fff8dc' : shiftHex(brush.color, -25);
        ctx.fillRect(dx + (rand() - 0.5) * r * 1.2, dy + (rand() - 0.5) * r * 1.2, 1.4, 1.4);
      }
      break;
    }

    case 'neve': {
      const grad = ctx.createRadialGradient(dx, dy, r * 0.2, dx, dy, r);
      grad.addColorStop(0, rgbaStr(brush.color, 0.78));
      grad.addColorStop(0.7, rgbaStr(brush.secondaryColor, 0.28));
      grad.addColorStop(1, rgbaStr(brush.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 4; i++) {
        const sx = dx + (rand() - 0.5) * r * 1.1;
        const sy = dy + (rand() - 0.5) * r * 1.1;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.8, r * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'palude': {
      const grad = ctx.createRadialGradient(dx, dy, r * 0.1, dx, dy, r);
      grad.addColorStop(0, rgbaStr(brush.color, 0.65));
      grad.addColorStop(1, rgbaStr(brush.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();

      // Pozza scura + macchie muschio
      ctx.beginPath();
      ctx.ellipse(
        dx + (rand() - 0.5) * r * 0.5,
        dy + (rand() - 0.5) * r * 0.5,
        r * (0.22 + rand() * 0.22),
        r * (0.14 + rand() * 0.15),
        rand() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = rgbaStr(brush.secondaryColor, 0.65);
      ctx.fill();
      ctx.strokeStyle = 'rgba(155, 185, 110, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      break;
    }

    case 'pietra': {
      const count = 2 + Math.floor(rand() * 2);
      for (let i = 0; i < count; i++) {
        const sx = dx + (rand() - 0.5) * r * 0.9;
        const sy = dy + (rand() - 0.5) * r * 0.9;
        const sw = r * (0.42 + rand() * 0.32);
        const sh = r * (0.32 + rand() * 0.26);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate((rand() - 0.5) * 0.4);
        ctx.fillStyle = rand() > 0.5 ? brush.color : shiftHex(brush.color, rand() > 0.5 ? 14 : -14);
        ctx.strokeStyle = brush.secondaryColor;
        ctx.lineWidth = Math.max(1, r * 0.06);
        ctx.beginPath();
        ctx.roundRect(-sw / 2, -sh / 2, sw, sh, Math.max(2, sw * 0.15));
        ctx.fill();
        ctx.stroke();
        // Highlight superiore lastra
        ctx.beginPath();
        ctx.moveTo(-sw / 2 + 2, -sh / 2 + 2);
        ctx.lineTo(sw / 2 - 2, -sh / 2 + 2);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'legno': {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(angle);
      const plankH = Math.max(5, r * 0.42);
      for (let row = -1; row <= 1; row++) {
        const py = row * plankH;
        const pw = r * (1.2 + rand() * 0.45);
        ctx.fillStyle = row === 0 ? brush.color : shiftHex(brush.color, (rand() - 0.5) * 18);
        ctx.strokeStyle = brush.secondaryColor;
        ctx.lineWidth = Math.max(1, r * 0.05);
        ctx.fillRect(-pw / 2, py - plankH / 2, pw, plankH);
        ctx.strokeRect(-pw / 2, py - plankH / 2, pw, plankH);
        // Venatura sottile
        ctx.beginPath();
        ctx.moveTo(-pw * 0.4, py);
        ctx.lineTo(pw * 0.4, py + (rand() - 0.5) * 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'lava': {
      const grad = ctx.createRadialGradient(dx, dy, r * 0.08, dx, dy, r);
      grad.addColorStop(0, brush.secondaryColor);
      grad.addColorStop(0.45, brush.color);
      grad.addColorStop(0.82, '#691203');
      grad.addColorStop(1, 'rgba(30, 8, 4, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();

      // Frammenti crosta scura
      if (rand() > 0.35) {
        drawPolygonRock(ctx, dx + (rand() - 0.5) * r * 0.7, dy + (rand() - 0.5) * r * 0.7, r * 0.24, '#291512', '#120806', rot, rand);
      }
      break;
    }

    case 'acqua': {
      const grad = ctx.createRadialGradient(dx, dy, r * 0.15, dx, dy, r);
      grad.addColorStop(0, rgbaStr(brush.color, 0.68));
      grad.addColorStop(0.68, rgbaStr(brush.secondaryColor, 0.35));
      grad.addColorStop(1, rgbaStr(brush.color, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();

      // Riflessi d'acqua
      if (rand() > 0.45) {
        ctx.strokeStyle = rgbaStr('#e0f4ff', 0.35);
        ctx.lineWidth = Math.max(0.8, r * 0.04);
        const wy = dy + (rand() - 0.5) * r * 0.7;
        ctx.beginPath();
        ctx.moveTo(dx - r * 0.35, wy);
        ctx.quadraticCurveTo(dx, wy - r * 0.08, dx + r * 0.35, wy);
        ctx.stroke();
      }
      break;
    }

    case 'acqua-schiuma': {
      const puffs = 3 + Math.floor(rand() * 4);
      for (let i = 0; i < puffs; i++) {
        const px = dx + (rand() - 0.5) * r * 1.1;
        const py = dy + (rand() - 0.5) * r * 1.1;
        const pr = r * (0.16 + rand() * 0.24);
        const grad = ctx.createRadialGradient(px, py, 0, px, py, pr);
        grad.addColorStop(0, rgbaStr(brush.color, 0.85));
        grad.addColorStop(0.7, rgbaStr(brush.secondaryColor, 0.35));
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'rocce': {
      const cluster = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < cluster; i++) {
        const rx = dx + (rand() - 0.5) * r * 0.9;
        const ry = dy + (rand() - 0.5) * r * 0.9;
        const rr = r * (i === 0 ? 0.55 + rand() * 0.25 : 0.25 + rand() * 0.22);
        drawPolygonRock(ctx, rx, ry, rr, brush.color, brush.secondaryColor, rot + rand() * Math.PI, rand);
      }
      break;
    }

    case 'scogliera': {
      // Crinale + trattini cartografici (hachures) perpendicolari al movimento
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(angle);
      // Linea cresta principale
      ctx.strokeStyle = brush.secondaryColor;
      ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, 0);
      ctx.lineTo(r * 0.45, 0);
      ctx.stroke();

      // Ombra sul pendio inferiore
      const grad = ctx.createLinearGradient(0, 0, 0, r * 0.95);
      grad.addColorStop(0, rgbaStr(brush.color, 0.72));
      grad.addColorStop(1, rgbaStr(brush.color, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(-r * 0.45, 0, r * 0.9, r * 0.95);

      // Hachure ticks (trattini pendenza)
      const ticks = 3;
      for (let i = -1; i <= 1; i++) {
        const tx = i * r * 0.28;
        const tLen = r * (0.45 + rand() * 0.4);
        ctx.beginPath();
        ctx.moveTo(tx, 0);
        ctx.lineTo(tx + (rand() - 0.5) * r * 0.1, tLen);
        ctx.strokeStyle = brush.secondaryColor;
        ctx.lineWidth = Math.max(1, r * 0.08);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'alberi': {
      drawTreeCanopy(ctx, dx, dy, r * 0.85, brush.color, brush.secondaryColor, rand);
      break;
    }

    case 'cespugli': {
      const puffs = 4 + Math.floor(rand() * 3);
      for (let i = 0; i < puffs; i++) {
        const ba = rand() * Math.PI * 2;
        const bd = rand() * r * 0.45;
        const bx = dx + Math.cos(ba) * bd;
        const by = dy + Math.sin(ba) * bd;
        const br = r * (0.3 + rand() * 0.22);
        ctx.beginPath();
        ctx.arc(bx + 1.5, by + 2, br, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? brush.color : brush.secondaryColor;
        ctx.fill();
      }
      break;
    }

    case 'erba-alta': {
      const blades = 5 + Math.floor(rand() * 4);
      ctx.lineCap = 'round';
      for (let i = 0; i < blades; i++) {
        const spread = ((i / (blades - 1)) - 0.5) * 1.4;
        const tipX = dx + Math.sin(spread) * r * (0.7 + rand() * 0.4);
        const tipY = dy - Math.cos(spread * 0.6) * r * (0.65 + rand() * 0.35);
        ctx.beginPath();
        ctx.moveTo(dx + (rand() - 0.5) * r * 0.25, dy + r * 0.2);
        ctx.quadraticCurveTo(dx + spread * r * 0.3, dy - r * 0.2, tipX, tipY);
        ctx.strokeStyle = i % 2 === 0 ? brush.color : brush.secondaryColor;
        ctx.lineWidth = Math.max(1, r * 0.1);
        ctx.stroke();
      }
      break;
    }

    case 'funghi': {
      const count = 1 + Math.floor(rand() * 3);
      for (let i = 0; i < count; i++) {
        const mx = dx + (rand() - 0.5) * r * 1.05;
        const my = dy + (rand() - 0.5) * r * 1.05;
        const mr = r * (0.22 + rand() * 0.25);
        // Bagliore sottile
        const glow = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 1.7);
        glow.addColorStop(0, rgbaStr(brush.secondaryColor, 0.38));
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(mx, my, mr * 1.7, 0, Math.PI * 2);
        ctx.fill();

        // Cappello fungo
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? brush.color : brush.secondaryColor;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Puntini sul cappello
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.beginPath();
        ctx.arc(mx - mr * 0.3, my - mr * 0.25, mr * 0.18, 0, Math.PI * 2);
        ctx.arc(mx + mr * 0.28, my + mr * 0.1, mr * 0.13, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'alghe': {
      const pads = 1 + Math.floor(rand() * 2);
      for (let i = 0; i < pads; i++) {
        const px = dx + (rand() - 0.5) * r * 0.8;
        const py = dy + (rand() - 0.5) * r * 0.8;
        const pr = r * (0.38 + rand() * 0.28);
        const notchAngle = rand() * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.arc(px, py, pr, notchAngle + 0.25, notchAngle + Math.PI * 2 - 0.25);
        ctx.closePath();
        ctx.fillStyle = brush.color;
        ctx.fill();
        ctx.strokeStyle = shiftHex(brush.color, -25);
        ctx.lineWidth = 0.9;
        ctx.stroke();

        if (rand() > 0.65) {
          ctx.beginPath();
          ctx.arc(px + pr * 0.25, py - pr * 0.2, pr * 0.25, 0, Math.PI * 2);
          ctx.fillStyle = brush.secondaryColor;
          ctx.fill();
        }
      }
      break;
    }

    case 'muro': {
      // Ombra parete esterna + nucleo pieno
      ctx.beginPath();
      ctx.arc(dx + 2.5, dy + 3, r * 1.12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fillStyle = brush.color;
      ctx.fill();

      // Interno pietra leggero
      ctx.beginPath();
      ctx.arc(dx, dy, r * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = brush.secondaryColor;
      ctx.fill();
      break;
    }

    case 'macerie': {
      const chunks = 3 + Math.floor(rand() * 3);
      for (let i = 0; i < chunks; i++) {
        const cx = dx + (rand() - 0.5) * r * 1.25;
        const cy = dy + (rand() - 0.5) * r * 1.25;
        const cw = r * (0.18 + rand() * 0.25);
        const ch = r * (0.12 + rand() * 0.2);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rand() * Math.PI);
        ctx.fillStyle = rand() > 0.4 ? brush.color : brush.secondaryColor;
        ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 0.7;
        ctx.strokeRect(-cw / 2, -ch / 2, cw, ch);
        ctx.restore();
      }
      break;
    }
  }

  ctx.restore();
}

export function floodFillCanvas(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  fillHex: string,
  alpha: number = 1,
  tolerance: number = 34
): boolean {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return false;

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const startIdx = (sy * width + sx) * 4;
  const sr = data[startIdx];
  const sg = data[startIdx + 1];
  const sb = data[startIdx + 2];
  const sa = data[startIdx + 3];

  const { r: fr, g: fg, b: fb } = hexToRgb(fillHex);
  const fa = Math.round(Math.max(0, Math.min(1, alpha)) * 255);

  if (
    Math.abs(sr - fr) <= 4 &&
    Math.abs(sg - fg) <= 4 &&
    Math.abs(sb - fb) <= 4 &&
    Math.abs(sa - fa) <= 4
  ) {
    return false;
  }

  const visited = new Uint8Array(width * height);
  const matches = (pixelPos: number) => {
    const i = pixelPos * 4;
    return (
      Math.abs(data[i] - sr) <= tolerance &&
      Math.abs(data[i + 1] - sg) <= tolerance &&
      Math.abs(data[i + 2] - sb) <= tolerance &&
      Math.abs(data[i + 3] - sa) <= tolerance
    );
  };

  const stack: number[] = [sx, sy];
  while (stack.length > 0) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    let lx = x;
    while (lx >= 0 && !visited[y * width + lx] && matches(y * width + lx)) {
      lx--;
    }
    lx++;
    let rx = x;
    while (rx < width && !visited[y * width + rx] && matches(y * width + rx)) {
      rx++;
    }
    rx--;

    let spanAbove = false;
    let spanBelow = false;
    for (let px = lx; px <= rx; px++) {
      const pos = y * width + px;
      visited[pos] = 1;
      const i = pos * 4;
      data[i] = fr;
      data[i + 1] = fg;
      data[i + 2] = fb;
      data[i + 3] = fa;

      if (y > 0) {
        const upPos = (y - 1) * width + px;
        const upMatch = !visited[upPos] && matches(upPos);
        if (!spanAbove && upMatch) {
          stack.push(px, y - 1);
          spanAbove = true;
        } else if (spanAbove && !upMatch) {
          spanAbove = false;
        }
      }
      if (y < height - 1) {
        const downPos = (y + 1) * width + px;
        const downMatch = !visited[downPos] && matches(downPos);
        if (!spanBelow && downMatch) {
          stack.push(px, y + 1);
          spanBelow = true;
        } else if (spanBelow && !downMatch) {
          spanBelow = false;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return true;
}
