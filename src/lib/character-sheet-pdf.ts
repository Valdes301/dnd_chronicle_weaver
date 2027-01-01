'use client';

import type { jsPDF } from 'jspdf';
import {
  calcProficiencyBonus,
  calcStatMod,
  type RangerSheetData,
  type SheetFeatureItem,
} from '@/lib/character-sheet-types';
import { getClassTemplateById, materializeClassFeatures } from '@/lib/class-templates';
import { DEFAULT_EXPORT_SUBFOLDER, savePdfDocument, type SavedExportResult } from '@/lib/export-utils';
import { resolveCachedMobileAsset, warmMobileAssetCache } from '@/lib/platform/mobile-assets';
import {
  computeSheetTotalWeightBreakdown,
  formatWeightKg,
  normalizeWeaponMastery,
} from '@/lib/weapon-utils';

// ============================================================================
// UTILITY TESTO WIN-ANSI SAFE
// ============================================================================
function pdfSafe(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/★/g, '*')
    .replace(/✓|✔/g, 'x')
    .replace(/⬟/g, '')
    .replace(/▲/g, '')
    .replace(/■/g, '')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/[•·]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/\r\n/g, '\n')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function fmtMod(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}

function fmtSigned(raw: unknown, fallback = '+0'): string {
  if (raw === null || raw === undefined || String(raw).trim() === '') return fallback;
  const s = pdfSafe(raw);
  if (/^\d+$/.test(s)) return `+${s}`;
  return s;
}

// ============================================================================
// CARICAMENTO IMMAGINI (RITRATTO + SIMBOLI ALLEATI/NEMICI)
// ============================================================================
async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Errore lettura blob immagine'));
    reader.readAsDataURL(blob);
  });
}

async function renderSourceToJpeg(
  srcUrl: string,
  useCors: boolean
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    if (useCors) {
      img.crossOrigin = 'anonymous';
    }
    const timeout = setTimeout(() => resolve(null), 4500);
    img.onload = () => {
      clearTimeout(timeout);
      try {
        const natW = img.naturalWidth || img.width || 1;
        const natH = img.naturalHeight || img.height || 1;
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(natW, natH));
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', 0.9),
          width: w,
          height: h,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };
    img.src = srcUrl;
  });
}

let warmedAssetCacheOnce = false;
async function loadImageAsJpegDataUrl(
  src?: string | null
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!src || typeof window === 'undefined') return null;
  const trimmed = src.trim();
  if (!trimmed) return null;

  if (!trimmed.startsWith('data:') && !warmedAssetCacheOnce) {
    try {
      await warmMobileAssetCache();
    } catch {
      // ignore idb errors
    }
    warmedAssetCacheOnce = true;
  }

  const resolved = trimmed.startsWith('data:')
    ? trimmed
    : resolveCachedMobileAsset(trimmed) || trimmed;

  if (resolved.startsWith('data:image/')) {
    return renderSourceToJpeg(resolved, false);
  }

  try {
    const fetchUrl =
      resolved.startsWith('/') && window.location?.origin
        ? `${window.location.origin}${resolved}`
        : resolved;
    const response = await fetch(fetchUrl, { credentials: 'same-origin' });
    if (response.ok) {
      const blob = await response.blob();
      const dataUrl = await blobToDataUrl(blob);
      if (dataUrl) {
        const rendered = await renderSourceToJpeg(dataUrl, false);
        if (rendered) return rendered;
      }
    }
  } catch {
    // fallback diretto via Image
  }

  const corsTry = await renderSourceToJpeg(resolved, true);
  if (corsTry) return corsTry;
  return renderSourceToJpeg(resolved, false);
}

// ============================================================================
// PRIMITIVE VETTORIALI STILE JJ5R (D&D 5e 2024)
// ============================================================================
type RGB = [number, number, number];
const INK: RGB = [20, 20, 20];
const MUTED: RGB = [90, 90, 90];
const SUBTLE: RGB = [150, 150, 150];
const CRIMSON: RGB = [180, 32, 32];
const WHITE: RGB = [255, 255, 255];
const LIGHT_SHADE: RGB = [245, 245, 245];

function drawPolygon(
  doc: jsPDF,
  pts: Array<[number, number]>,
  style: 'S' | 'F' | 'FD' | 'DF' = 'S'
) {
  if (pts.length < 3) return;
  const relLines: Array<[number, number]> = [];
  for (let i = 1; i < pts.length; i++) {
    relLines.push([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]]);
  }
  relLines.push([pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]]);
  doc.lines(relLines, pts[0][0], pts[0][1], [1, 1], style, true);
}

function drawChamferFrame(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  options?: {
    chamfer?: number;
    double?: boolean;
    fillColor?: RGB | null;
    strokeColor?: RGB;
    lineWidth?: number;
  }
) {
  const c = options?.chamfer ?? 2.2;
  const stroke = options?.strokeColor ?? INK;
  const lw = options?.lineWidth ?? 0.45;
  const pts: Array<[number, number]> = [
    [x + c, y],
    [x + w - c, y],
    [x + w, y + c],
    [x + w, y + h - c],
    [x + w - c, y + h],
    [x + c, y + h],
    [x, y + h - c],
    [x, y + c],
  ];
  doc.setDrawColor(...stroke);
  doc.setLineWidth(lw);
  if (options?.fillColor) {
    doc.setFillColor(...options.fillColor);
    drawPolygon(doc, pts, 'FD');
  } else {
    drawPolygon(doc, pts, 'S');
  }

  if (options?.double) {
    const off = 0.85;
    const c2 = Math.max(1.2, c - 0.5);
    const ix = x + off;
    const iy = y + off;
    const iw = w - off * 2;
    const ih = h - off * 2;
    const innerPts: Array<[number, number]> = [
      [ix + c2, iy],
      [ix + iw - c2, iy],
      [ix + iw, iy + c2],
      [ix + iw, iy + ih - c2],
      [ix + iw - c2, iy + ih],
      [ix + c2, iy + ih],
      [ix, iy + ih - c2],
      [ix, iy + c2],
    ];
    doc.setLineWidth(0.22);
    drawPolygon(doc, innerPts, 'S');
  }
}

function drawDiamond(doc: jsPDF, cx: number, cy: number, r: number, filled: boolean) {
  const pts: Array<[number, number]> = [
    [cx, cy - r],
    [cx + r, cy],
    [cx, cy + r],
    [cx - r, cy],
  ];
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.28);
  if (filled) {
    doc.setFillColor(...INK);
    drawPolygon(doc, pts, 'FD');
  } else {
    doc.setFillColor(...WHITE);
    drawPolygon(doc, pts, 'FD');
  }
}

function drawSkillPip(doc: jsPDF, cx: number, cy: number, r: number, prof: boolean, mastery: boolean) {
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.25);
  if (mastery) {
    doc.setFillColor(...WHITE);
    doc.circle(cx, cy, r + 0.35, 'FD');
    doc.setFillColor(...INK);
    doc.circle(cx, cy, r * 0.58, 'F');
  } else if (prof) {
    doc.setFillColor(...INK);
    doc.circle(cx, cy, r, 'FD');
  } else {
    doc.setFillColor(...WHITE);
    doc.circle(cx, cy, r, 'FD');
  }
}

function drawShield(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  double = true,
  stroke: RGB = INK
) {
  const cx = x + w / 2;
  const pts: Array<[number, number]> = [
    [x, y + 1.4],
    [cx, y],
    [x + w, y + 1.4],
    [x + w, y + h * 0.58],
    [cx, y + h],
    [x, y + h * 0.58],
  ];
  doc.setDrawColor(...stroke);
  doc.setFillColor(...WHITE);
  doc.setLineWidth(0.45);
  drawPolygon(doc, pts, 'FD');
  if (double) {
    const pad = 0.85;
    const pts2: Array<[number, number]> = [
      [x + pad, y + 1.4 + pad * 0.7],
      [cx, y + pad],
      [x + w - pad, y + 1.4 + pad * 0.7],
      [x + w - pad, y + h * 0.57],
      [cx, y + h - pad],
      [x + pad, y + h * 0.57],
    ];
    doc.setLineWidth(0.2);
    drawPolygon(doc, pts2, 'S');
  }
}

function drawOctagonStat(doc: jsPDF, cx: number, cy: number, w: number, h: number, doubleFrame = false) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  const c = 3.2;
  const pts: Array<[number, number]> = [
    [x + c, y],
    [x + w - c, y],
    [x + w, y + c],
    [x + w, y + h - c],
    [x + w - c, y + h],
    [x + c, y + h],
    [x, y + h - c],
    [x, y + c],
  ];
  doc.setDrawColor(...INK);
  doc.setFillColor(...WHITE);
  doc.setLineWidth(doubleFrame ? 0.55 : 0.42);
  drawPolygon(doc, pts, 'FD');
  if (doubleFrame) {
    const off = 0.75;
    const c2 = 2.6;
    const ix = x + off;
    const iy = y + off;
    const iw = w - off * 2;
    const ih = h - off * 2;
    doc.setLineWidth(0.22);
    drawPolygon(
      doc,
      [
        [ix + c2, iy],
        [ix + iw - c2, iy],
        [ix + iw, iy + c2],
        [ix + iw, iy + ih - c2],
        [ix + iw - c2, iy + ih],
        [ix + c2, iy + ih],
        [ix, iy + ih - c2],
        [ix, iy + c2],
      ],
      'S'
    );
  }
}

function drawHeartIcon(doc: jsPDF, cx: number, cy: number, s: number, filled: boolean) {
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.25);
  doc.setFillColor(...(filled ? CRIMSON : WHITE));
  const pts: Array<[number, number]> = [
    [cx, cy + s * 0.95],
    [cx - s * 0.95, cy + s * 0.05],
    [cx - s * 0.85, cy - s * 0.55],
    [cx - s * 0.38, cy - s * 0.82],
    [cx, cy - s * 0.42],
    [cx + s * 0.38, cy - s * 0.82],
    [cx + s * 0.85, cy - s * 0.55],
    [cx + s * 0.95, cy + s * 0.05],
  ];
  drawPolygon(doc, pts, 'FD');
}

function drawSkullIcon(doc: jsPDF, cx: number, cy: number, r: number, filled: boolean) {
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.24);
  doc.setFillColor(...(filled ? INK : WHITE));
  doc.circle(cx, cy - r * 0.12, r * 0.78, 'FD');
  doc.rect(cx - r * 0.4, cy + r * 0.32, r * 0.8, r * 0.46, 'FD');
  const eyeColor: RGB = filled ? WHITE : INK;
  doc.setFillColor(...eyeColor);
  doc.circle(cx - r * 0.27, cy - r * 0.1, r * 0.15, 'F');
  doc.circle(cx + r * 0.27, cy - r * 0.1, r * 0.15, 'F');
}

function drawFeatureBadgeSymbol(doc: jsPDF, x: number, y: number, badgeRaw?: string) {
  const b = (badgeRaw || '').toLowerCase();
  if (!b) return 0;
  doc.setDrawColor(...INK);
  doc.setFillColor(...INK);
  if (b.includes('bonus')) {
    // Triangolo pieno ▲
    drawPolygon(
      doc,
      [
        [x + 1.1, y - 2.0],
        [x + 2.2, y],
        [x, y],
      ],
      'F'
    );
    return 2.8;
  }
  if (b.includes('azione')) {
    // Pentagono/esagono pieno ⬟
    drawPolygon(
      doc,
      [
        [x + 1.1, y - 2.1],
        [x + 2.2, y - 1.2],
        [x + 1.8, y],
        [x + 0.4, y],
        [x, y - 1.2],
      ],
      'F'
    );
    return 2.8;
  }
  if (b.includes('reazione')) {
    // Stella/rombo pieno
    drawDiamond(doc, x + 1.1, y - 1.0, 1.0, true);
    return 2.8;
  }
  if (b.includes('uso')) {
    // Quadratino pieno ■
    doc.rect(x, y - 1.9, 1.9, 1.9, 'F');
    return 2.6;
  }
  return 0;
}

function drawClassCrest(doc: jsPDF, cx: number, cy: number, r: number, templateId: string) {
  doc.setDrawColor(...INK);
  doc.setFillColor(...WHITE);
  doc.setLineWidth(0.5);
  doc.circle(cx, cy, r, 'FD');
  doc.setLineWidth(0.22);
  doc.circle(cx, cy, r - 1.1, 'S');

  // Rosa dei venti / Freccia stilizzata al centro per Ranger e classi affini
  doc.setFillColor(...INK);
  doc.setDrawColor(...INK);
  if (templateId === 'ranger' || templateId === 'druid') {
    // Stella a 4 punte + anello centrale stile JJ5r Ranger
    drawPolygon(
      doc,
      [
        [cx, cy - r * 0.72],
        [cx + 1.5, cy - 1.5],
        [cx + r * 0.72, cy],
        [cx + 1.5, cy + 1.5],
        [cx, cy + r * 0.72],
        [cx - 1.5, cy + 1.5],
        [cx - r * 0.72, cy],
        [cx - 1.5, cy - 1.5],
      ],
      'F'
    );
    doc.setFillColor(...WHITE);
    doc.circle(cx, cy, 1.9, 'FD');
    doc.setFillColor(...INK);
    doc.circle(cx, cy, 0.85, 'F');
  } else if (templateId === 'fighter' || templateId === 'paladin' || templateId === 'barbarian') {
    // Scudo & spade stilizzate
    drawShield(doc, cx - r * 0.42, cy - r * 0.48, r * 0.84, r * 0.96, false, INK);
    doc.setLineWidth(0.65);
    doc.line(cx - r * 0.55, cy + r * 0.45, cx + r * 0.55, cy - r * 0.45);
    doc.line(cx + r * 0.55, cy + r * 0.45, cx - r * 0.55, cy - r * 0.45);
  } else if (templateId === 'wizard' || templateId === 'sorcerer' || templateId === 'warlock') {
    // Occhio / stella arcana
    drawPolygon(
      doc,
      [
        [cx, cy - r * 0.68],
        [cx + r * 0.56, cy + r * 0.45],
        [cx - r * 0.56, cy + r * 0.45],
      ],
      'S'
    );
    drawPolygon(
      doc,
      [
        [cx, cy + r * 0.68],
        [cx + r * 0.56, cy - r * 0.45],
        [cx - r * 0.56, cy - r * 0.45],
      ],
      'S'
    );
    doc.circle(cx, cy, 1.6, 'F');
  } else {
    // Emblema generico D&D
    drawDiamond(doc, cx, cy, r * 0.55, false);
    doc.circle(cx, cy, 1.8, 'F');
  }
}

function drawDndTopHeader(doc: jsPDF, leftTitle: string) {
  if (leftTitle) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK);
    doc.text(pdfSafe(leftTitle).toUpperCase(), 5, 8.2);
  }
  doc.setFont('times', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...CRIMSON);
  doc.text('DUNGEONS & DRAGONS', 105, 7.6, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.text('5e 2024', 105, 9.8, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...MUTED);
  doc.text('TESSITORE DI CRONACHE', 205, 8.2, { align: 'right' });
}

// ============================================================================
// ESPORTAZIONE PDF 4 PAGINE FEDELI A JJ5R
// ============================================================================
export async function exportCharacterSheetPdf(
  data: RangerSheetData,
  options?: {
    characterNameFallback?: string;
    classLabel?: string;
    portraitUrlFallback?: string | null;
  }
): Promise<SavedExportResult> {
  const { jsPDF } = await import('jspdf');
  const doc: jsPDF = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const charName =
    pdfSafe(data.header.characterName) ||
    pdfSafe(options?.characterNameFallback) ||
    'Personaggio';
  const level = Math.max(1, Number(data.header.level) || 1);
  const pb = data.proficiencyBonus || calcProficiencyBonus(level);
  const template = getClassTemplateById(data.classTemplateId, data.header.className);
  const className = pdfSafe(data.header.className || options?.classLabel || template.className).toUpperCase();

  const strMod = calcStatMod(data.stats.strength);
  const dexMod = calcStatMod(data.stats.dexterity);
  const conMod = calcStatMod(data.stats.constitution);
  const intMod = calcStatMod(data.stats.intelligence);
  const wisMod = calcStatMod(data.stats.wisdom);
  const chaMod = calcStatMod(data.stats.charisma);

  const portraitCandidate = data.appearance?.portraitUrl || options?.portraitUrlFallback || null;
  const [portraitImg, alliesImg, enemiesImg] = await Promise.all([
    loadImageAsJpegDataUrl(portraitCandidate),
    loadImageAsJpegDataUrl(data.allies?.imageUrl || null),
    loadImageAsJpegDataUrl(data.enemies?.imageUrl || null),
  ]);

  // ==========================================================================
  // PAGINA 1 — SCHEDA PERSONAGGIO (SCHEMA ESATTO JJ5R)
  // ==========================================================================
  drawDndTopHeader(doc, '');

  // 1) BOX ANAGRAFICA SINISTRA (x: 4.5..70, y: 11..35)
  drawChamferFrame(doc, 4.5, 11, 65.5, 24, { chamfer: 2.2, lineWidth: 0.45 });
  const drawUnderField = (
    fx: number,
    fy: number,
    fw: number,
    label: string,
    val: string,
    maxChars = 28
  ) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...INK);
    if (val) doc.text(pdfSafe(val).slice(0, maxChars), fx + 0.5, fy - 1.1);
    doc.setDrawColor(...SUBTLE);
    doc.setLineWidth(0.2);
    doc.line(fx, fy, fx + fw, fy);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5);
    doc.setTextColor(...MUTED);
    doc.text(label, fx, fy + 2.3);
  };
  drawUnderField(7, 16.5, 60.5, 'NOME GIOCATORE', data.header.playerName, 40);
  drawUnderField(7, 23.8, 30, 'BACKGROUND', data.header.background, 20);
  drawUnderField(39, 23.8, 28.5, 'ALLINEAMENTO', data.header.alignment, 18);
  drawUnderField(7, 31.1, 24, 'SPECIE', data.header.species, 16);
  drawUnderField(33, 31.1, 18, 'TAGLIA', data.header.size || 'Media', 12);
  drawUnderField(53, 31.1, 14.5, 'PX', data.header.xp || '0', 10);

  // 2) RIQUADRO CENTRALE NOME DEL PERSONAGGIO (x: 71.5..137.5, y: 11..35)
  drawChamferFrame(doc, 71.5, 11, 66, 24, { chamfer: 2.6, double: true, lineWidth: 0.5 });
  doc.setFont('times', 'bold');
  const nameSize = charName.length > 22 ? 10.5 : charName.length > 15 ? 12.5 : 15;
  doc.setFontSize(nameSize);
  doc.setTextColor(...INK);
  doc.text(charName.slice(0, 32), 104.5, 24.5, { align: 'center' });
  doc.setDrawColor(...SUBTLE);
  doc.setLineWidth(0.2);
  doc.line(77, 30.2, 132, 30.2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.setTextColor(...MUTED);
  doc.text('NOME DEL PERSONAGGIO', 104.5, 33.2, { align: 'center' });

  // 3) RIQUADRO CLASSE & LIVELLO DESTRA (x: 139..205.5, y: 11..35)
  drawChamferFrame(doc, 139, 11, 66.5, 24, { chamfer: 2.4, lineWidth: 0.45 });
  drawClassCrest(doc, 151.5, 23, 10.2, template.id);

  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...INK);
  doc.text(className.slice(0, 14), 182, 18.8, { align: 'center' });

  // Specializzazione
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...INK);
  if (data.header.specialization) {
    doc.text(pdfSafe(data.header.specialization).slice(0, 22), 163.5, 25.2);
  }
  doc.setDrawColor(...SUBTLE);
  doc.setLineWidth(0.2);
  doc.line(163, 26.2, 190.5, 26.2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.setTextColor(...MUTED);
  doc.text('SPECIALIZZAZIONE', 176.5, 28.5, { align: 'center' });

  // Cerchio Livello
  doc.setDrawColor(...INK);
  doc.setFillColor(...WHITE);
  doc.setLineWidth(0.45);
  doc.circle(198, 25.2, 5.8, 'FD');
  doc.setLineWidth(0.2);
  doc.circle(198, 25.2, 5.0, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...INK);
  doc.text(String(level), 198, 26.8, { align: 'center' });
  doc.setFontSize(4.6);
  doc.setTextColor(...MUTED);
  doc.text('LIVELLO', 198, 33.2, { align: 'center' });

  // 4) FASCIA 6 CARATTERISTICHE + ABILITA (y: 37..88)
  const abilities = [
    {
      label: 'FORZA',
      val: data.stats.strength,
      mod: strMod,
      save: data.savingThrows.str,
      primary: true,
      skills: [{ key: 'athletics', label: 'ATLETICA' }],
    },
    {
      label: 'DESTREZZA',
      val: data.stats.dexterity,
      mod: dexMod,
      save: data.savingThrows.dex,
      primary: false,
      skills: [
        { key: 'acrobatics', label: 'ACROBAZIA' },
        { key: 'stealth', label: 'FURTIVITA' },
        { key: 'sleightOfHand', label: 'RAPIDITA DI MANO' },
      ],
    },
    {
      label: 'COSTITUZIONE',
      val: data.stats.constitution,
      mod: conMod,
      save: data.savingThrows.con,
      primary: false,
      skills: [],
    },
    {
      label: 'INTELLIGENZA',
      val: data.stats.intelligence,
      mod: intMod,
      save: data.savingThrows.int,
      primary: false,
      skills: [
        { key: 'arcana', label: 'ARCANO' },
        { key: 'investigation', label: 'INDAGARE' },
        { key: 'nature', label: 'NATURA' },
        { key: 'religion', label: 'RELIGIONE' },
        { key: 'history', label: 'STORIA' },
      ],
    },
    {
      label: 'SAGGEZZA',
      val: data.stats.wisdom,
      mod: wisMod,
      save: data.savingThrows.wis,
      primary: false,
      skills: [
        { key: 'animalHandling', label: 'ADDESTRARE ANIMALI' },
        { key: 'insight', label: 'INTUIZIONE' },
        { key: 'medicine', label: 'MEDICINA' },
        { key: 'perception', label: 'PERCEZIONE' },
        { key: 'survival', label: 'SOPRAVVIVENZA' },
      ],
    },
    {
      label: 'CARISMA',
      val: data.stats.charisma,
      mod: chaMod,
      save: data.savingThrows.cha,
      primary: false,
      skills: [
        { key: 'deception', label: 'INGANNO' },
        { key: 'intimidation', label: 'INTIMIDIRE' },
        { key: 'performance', label: 'INTRATTENERE' },
        { key: 'persuasion', label: 'PERSUASIONE' },
      ],
    },
  ];

  const abW = 32.3;
  const abGap = 1.44;
  abilities.forEach((ab, idx) => {
    const colX = 4.5 + idx * (abW + abGap);
    const centerX = colX + abW / 2;

    doc.setFont('times', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK);
    doc.text(ab.label, centerX, 39.8, { align: 'center' });

    // Ottagono grande modificatore
    drawOctagonStat(doc, centerX, 50.2, 20.5, 18.2, idx === 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...INK);
    doc.text(fmtMod(ab.mod), centerX, 51.2, { align: 'center' });

    // Badge inferiore punteggio base
    doc.setDrawColor(...INK);
    doc.setFillColor(...WHITE);
    doc.setLineWidth(0.35);
    doc.roundedRect(centerX - 4.8, 56.2, 9.6, 5.2, 1.8, 1.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.text(String(ab.val ?? 10), centerX, 59.9, { align: 'center' });

    // Tiro salvezza
    const saveY = 64.5;
    drawDiamond(doc, colX + 2.2, saveY - 0.8, 1.35, Boolean(ab.save));
    const saveVal = fmtMod(ab.mod + (ab.save ? pb : 0));
    doc.setDrawColor(...SUBTLE);
    doc.setLineWidth(0.2);
    doc.line(colX + 4.3, saveY, colX + 9.8, saveY);
    doc.setFont('helvetica', ab.save ? 'bold' : 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...INK);
    doc.text(saveVal, colX + 7.0, saveY - 0.5, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.text('TIRO SALVEZZA', colX + 10.6, saveY - 0.1);

    // Abilita della colonna
    let sy = 68.3;
    for (const sk of ab.skills) {
      const state = (data.skills as any)[sk.key] || { prof: false, mastery: false };
      const bonus = fmtMod(ab.mod + (state.mastery ? pb * 2 : state.prof ? pb : 0));
      drawSkillPip(doc, colX + 2.2, sy - 0.8, 1.15, Boolean(state.prof), Boolean(state.mastery));
      doc.setDrawColor(...SUBTLE);
      doc.setLineWidth(0.18);
      doc.line(colX + 4.3, sy, colX + 9.5, sy);
      doc.setFont('helvetica', state.prof || state.mastery ? 'bold' : 'normal');
      doc.setFontSize(6.4);
      doc.setTextColor(...INK);
      doc.text(bonus, colX + 6.9, sy - 0.5, { align: 'center' });
      doc.setFontSize(5.4);
      doc.text(sk.label, colX + 10.3, sy - 0.1);
      sy += 3.6;
    }
  });

  // 5) MOSAICO COMBATTIMENTO CENTRALE (y: 72..149)
  // 5a. Ispirazione Eroica (x: 4.5..33.5, y: 74..88.5)
  drawChamferFrame(doc, 4.5, 74, 29, 14.2, { chamfer: 2.0, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...INK);
  doc.text('ISPIRAZIONE', 19, 77.6, { align: 'center' });
  doc.text('EROICA', 19, 80.2, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(data.heroicInspiration ? 'SI' : '-', 19, 85.8, { align: 'center' });

  // 5b. Competenza (x: 4.5..33.5, y: 89.5..104.5)
  drawChamferFrame(doc, 4.5, 89.5, 29, 14.5, { chamfer: 3.0, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...INK);
  doc.text('COMPETENZA', 19, 93.3, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(`+${pb}`, 19, 100.8, { align: 'center' });

  // 5c. Velocita (sotto Destrezza, x: 35..66.5, y: 81.5..93.5)
  drawChamferFrame(doc, 35, 81.5, 31.5, 11.8, { chamfer: 1.8, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...INK);
  doc.text('VELOCITA', 50.75, 84.8, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(pdfSafe(data.speed || '9m').slice(0, 12), 50.75, 90.6, { align: 'center' });

  // 5d. Percezione Passiva (x: 35..66.5, y: 94.5..104)
  const passivePerc =
    10 +
    wisMod +
    (data.skills.perception?.prof ? pb : 0) +
    (data.skills.perception?.mastery ? pb : 0);
  drawChamferFrame(doc, 35, 94.5, 31.5, 9.5, { chamfer: 1.5, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(5.5);
  doc.setTextColor(...INK);
  doc.text('PERCEZIONE PASSIVA', 50.75, 97.6, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(String(passivePerc), 50.75, 102.4, { align: 'center' });

  // 5e. Competenze (Armature / Armi / Strumenti, x: 4.5..66.5, y: 105.5..131)
  drawChamferFrame(doc, 4.5, 105.5, 62, 25.5, { chamfer: 2.0, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...INK);
  doc.text('COMPETENZE', 35.5, 109.2, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.text('ARMATURE', 12.5, 112.4, { align: 'center' });
  doc.text('ARMI', 31, 112.4, { align: 'center' });
  doc.text('STRUMENTI', 51, 112.4, { align: 'center' });

  const armRows = [
    { lbl: 'LEG.', active: Boolean(data.proficiencies.armor?.light) },
    { lbl: 'MED.', active: Boolean(data.proficiencies.armor?.medium) },
    { lbl: 'PES.', active: Boolean(data.proficiencies.armor?.heavy) },
    { lbl: 'SCUDI', active: Boolean(data.proficiencies.armor?.shields) },
  ];
  armRows.forEach((ar, i) => {
    const ry = 115.6 + i * 3.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(...INK);
    doc.text(ar.lbl, 7, ry);
    drawSkillPip(doc, 17, ry - 0.8, 1.05, ar.active, false);
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(...INK);
  let wy = 116;
  if (data.proficiencies.weapons?.simple) {
    doc.text('Semplici', 31, wy, { align: 'center' });
    wy += 3.8;
  }
  if (data.proficiencies.weapons?.martial) {
    doc.text('Marziali', 31, wy, { align: 'center' });
  }
  const toolsList = doc.splitTextToSize(pdfSafe(data.proficiencies.tools) || '-', 22);
  doc.setFontSize(6.1);
  doc.text(toolsList.slice(0, 4), 40.5, 115.6);

  // 5f. Iniziativa + Scudo CA (sotto Costituzione, x: 68.5..91, y: 74..131)
  drawChamferFrame(doc, 68.5, 74, 22.5, 16.5, { chamfer: 2.0, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...INK);
  doc.text('INIZIATIVA', 79.75, 77.6, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(fmtSigned(data.initiative || fmtMod(dexMod)), 79.75, 86.2, { align: 'center' });

  drawShield(doc, 68.5, 92.5, 22.5, 38.5, true, INK);
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  doc.text('CA', 79.75, 102.5, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(String(data.armorClass ?? 10), 79.75, 113.5, { align: 'center' });
  doc.setFontSize(5.4);
  doc.setTextColor(...MUTED);
  doc.text('SCUDO', 79.75, 121.8, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...INK);
  doc.text(data.proficiencies.armor?.shields ? 'SI' : '-', 79.75, 124.8, { align: 'center' });

  // 5g. Punti Ferita + Dadi Vita + Indebolimento + TS vs Morte (x: 93..150, y: 90..131)
  drawChamferFrame(doc, 93, 90, 57, 41, { chamfer: 2.2, lineWidth: 0.45 });
  // Linea divisoria orizzontale sopra Indebolimento/TS Morte
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.32);
  doc.line(93.5, 117.2, 149.5, 117.2);
  // Linea divisoria verticale PF vs Dadi Vita
  doc.line(131.5, 90.5, 131.5, 117.2);

  doc.setFont('times', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...INK);
  doc.text('PUNTI FERITA', 112.25, 93.4, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.setTextColor(...MUTED);
  doc.text('MAX', 99.5, 96.2, { align: 'center' });
  doc.text('ATTUALI', 119.5, 96.2, { align: 'center' });
  doc.setFontSize(10.5);
  doc.setTextColor(...INK);
  doc.text(String(data.hp.max ?? 10), 99.5, 101.6, { align: 'center' });
  doc.setFontSize(12);
  doc.text(String(data.hp.current ?? 10), 119.5, 102, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.setTextColor(...MUTED);
  doc.text('TEMP', 99.5, 106.5, { align: 'center' });
  doc.text('CONDIZIONI & PERICOLI', 119.5, 106.5, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  doc.text(String(data.hp.temp ?? 0), 99.5, 111.5, { align: 'center' });
  if (data.hp.conditions) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.7);
    const condLines = doc.splitTextToSize(pdfSafe(data.hp.conditions), 22);
    doc.text(condLines.slice(0, 2), 119.5, 110.3, { align: 'center' });
  }

  // Dadi Vita
  doc.setFont('times', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...INK);
  doc.text('DADI VITA', 140.75, 93.4, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.1);
  doc.setTextColor(...MUTED);
  doc.text('TOT', 136, 96.2, { align: 'center' });
  doc.text('SPESI', 145.2, 115.4, { align: 'center' });
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text(String(data.hitDice.total ?? level), 136, 99.8, { align: 'center' });
  doc.setFontSize(12);
  doc.text(pdfSafe(data.hitDice.dieType || 'D10').toUpperCase(), 140.75, 106.2, { align: 'center' });
  doc.setFontSize(8.5);
  doc.text(String(data.hitDice.spent ?? 0), 145.2, 111.6, { align: 'center' });

  // Livelli di Indebolimento
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.25);
  doc.line(125.5, 117.2, 125.5, 131);
  doc.setFont('times', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(...INK);
  doc.text('LIVELLI DI INDEBOLIMENTO', 109.25, 120.5, { align: 'center' });
  const exh = Math.max(0, Math.min(6, Number(data.exhaustionLevel) || 0));
  for (let i = 1; i <= 6; i++) {
    const cx = 96.8 + (i - 1) * 4.8;
    const cy = 125.6;
    const isHit = i <= exh;
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.26);
    doc.setFillColor(...(isHit ? CRIMSON : WHITE));
    doc.circle(cx, cy, 1.9, 'FD');
    if (i < 6) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(...(isHit ? WHITE : INK));
      doc.text(String(i), cx, cy + 0.85, { align: 'center' });
    } else {
      drawSkullIcon(doc, cx, cy, 1.35, isHit);
    }
  }

  // TS vs Morte
  doc.setFont('times', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(...INK);
  doc.text('TS vs MORTE', 137.75, 120.5, { align: 'center' });
  const succ = Math.max(0, Math.min(3, Number(data.deathSaves?.successes) || 0));
  const fail = Math.max(0, Math.min(3, Number(data.deathSaves?.failures) || 0));
  for (let i = 0; i < 3; i++) {
    drawHeartIcon(doc, 128.5 + i * 3.4, 125.6, 1.35, i < succ);
  }
  for (let i = 0; i < 3; i++) {
    drawSkullIcon(doc, 139.5 + i * 3.4, 125.6, 1.35, i < fail);
  }

  // 5h. Box Alto a Destra: TRATTI, TALENTI & NOTE (x: 152..205.5, y: 86..151)
  drawChamferFrame(doc, 152, 86, 53.5, 65, { chamfer: 2.2, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...INK);
  doc.text('TRATTI, TALENTI & NOTE', 178.75, 90.2, { align: 'center' });
  doc.setDrawColor(...SUBTLE);
  doc.setLineWidth(0.2);
  doc.line(154.5, 91.5, 203, 91.5);
  if (data.traitsNotes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...INK);
    const tLines = doc.splitTextToSize(pdfSafe(data.traitsNotes), 48.5);
    doc.text(tLines.slice(0, 19), 154.5, 95);
  }

  // 6) BARRA ATTACCHI (x: 4.5..150, y: 132.5..151)
  drawChamferFrame(doc, 4.5, 132.5, 145.5, 18.5, { chamfer: 1.8, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...INK);
  doc.text('ATTACCO', 7, 136);
  doc.text('BONUS', 52, 136);
  doc.text('DANNI', 69, 136);
  doc.text('TIPO', 88, 136);
  doc.text('NOTE', 107, 136);
  doc.setDrawColor(...SUBTLE);
  doc.setLineWidth(0.18);
  for (let row = 0; row < 3; row++) {
    const ry = 140.4 + row * 4.2;
    doc.line(6.5, ry, 148, ry);
  }
  const atkList = (data.attacks || []).filter((a) => a.name || a.bonus || a.damage);
  atkList.slice(0, 3).forEach((atk, i) => {
    const ry = 139.6 + i * 4.2;
    const masteryLbl = normalizeWeaponMastery(atk.mastery);
    const noteFull = [
      masteryLbl ? `[Padr: ${masteryLbl}]` : '',
      atk.notes || '',
      atk.weight ? `(${atk.weight})` : '',
    ]
      .filter(Boolean)
      .join(' ');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...INK);
    doc.text(pdfSafe(atk.name).slice(0, 26), 7, ry);
    doc.setFont('helvetica', 'normal');
    doc.text(pdfSafe(atk.bonus).slice(0, 8), 52, ry);
    doc.text(pdfSafe(atk.damage).slice(0, 12), 69, ry);
    doc.text(pdfSafe(atk.type).slice(0, 12), 88, ry);
    doc.text(pdfSafe(noteFull).slice(0, 26), 107, ry);
  });

  // 7) PRIVILEGI DI CLASSE A 3 COLONNE (x: 4.5..205.5, y: 153..292)
  drawChamferFrame(doc, 4.5, 153, 201, 139, { chamfer: 2.6, double: true, lineWidth: 0.5 });
  doc.setFont('times', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  doc.text(pdfSafe(data.classFeaturesTitle || 'PRIVILEGI DI CLASSE').toUpperCase(), 105, 157.8, {
    align: 'center',
  });

  // Legenda simboli in alto a destra dentro Privilegi di Classe
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(4.9);
  doc.setTextColor(...MUTED);
  drawFeatureBadgeSymbol(doc, 149.5, 157.5, 'Azione');
  doc.text('Azione', 152.3, 157.5);
  drawFeatureBadgeSymbol(doc, 161.2, 157.5, 'Azione Bonus');
  doc.text('Az. Bonus', 164, 157.5);
  drawFeatureBadgeSymbol(doc, 175.8, 157.5, 'Reazione');
  doc.text('Reazione', 178.6, 157.5);
  drawFeatureBadgeSymbol(doc, 189.2, 157.5, 'Uso Limitato');
  doc.text('Uso Lim.', 192, 157.5);

  doc.setDrawColor(...INK);
  doc.setLineWidth(0.25);
  doc.line(6, 159.3, 204, 159.3);

  // Separatori verticali tra le 3 colonne
  const featTopY = 161.5;
  const featBotY = 290;
  doc.setDrawColor(...SUBTLE);
  doc.setLineWidth(0.25);
  doc.line(71.5, featTopY, 71.5, featBotY);
  doc.line(138.5, featTopY, 138.5, featBotY);

  // Raggruppamento nelle 3 colonne come JJ5r
  const materialized = materializeClassFeatures(data);
  const colBuckets: [SheetFeatureItem[], SheetFeatureItem[], SheetFeatureItem[]] = [[], [], []];
  const hasExplicitCols = materialized.some((f) => f.column === 1 || f.column === 2 || f.column === 3);
  if (hasExplicitCols) {
    materialized.forEach((feat) => {
      const idx = feat.column === 2 ? 1 : feat.column === 3 ? 2 : 0;
      colBuckets[idx].push(feat);
    });
  } else {
    const perCol = Math.ceil(materialized.length / 3);
    materialized.forEach((feat, idx) => {
      colBuckets[Math.min(2, Math.floor(idx / Math.max(1, perCol)))].push(feat);
    });
  }

  const colSpecs = [
    { x: 6.5, w: 63.5 },
    { x: 73, w: 63.5 },
    { x: 140, w: 63.5 },
  ];

  const renderFeatureColumn = (items: SheetFeatureItem[], cx: number, cw: number) => {
    // Prova scale font progressive affinche tutto stia nella colonna senza sforare
    const scales = [
      { title: 7.4, body: 5.9, lineH: 2.55, gap: 2.3 },
      { title: 6.9, body: 5.4, lineH: 2.3, gap: 1.7 },
      { title: 6.4, body: 4.9, lineH: 2.08, gap: 1.2 },
    ];
    let chosenScale = scales[scales.length - 1];

    const measurePass = (sc: (typeof scales)[0], doDraw: boolean): number => {
      let y = featTopY;
      for (const feat of items) {
        const startY = y;
        const rawTitle = pdfSafe(feat.title);
        const lvMatch = rawTitle.match(/^(Liv\.?\s*\d+)\s+(.*)$/i);
        const lvPrefix = lvMatch ? lvMatch[1].toUpperCase() : feat.level ? `LIV. ${feat.level}` : '';
        const cleanTitle = (lvMatch ? lvMatch[2] : rawTitle).toUpperCase();

        if (doDraw) {
          if (y + 3 > featBotY) break;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(sc.title - 0.8);
          doc.setTextColor(...MUTED);
          if (lvPrefix) {
            doc.text(lvPrefix, cx, y + 2.2);
          }

          doc.setFont('times', 'bold');
          doc.setFontSize(sc.title);
          doc.setTextColor(...INK);
          const titleSpaceX = lvPrefix ? cx + 10.5 : cx;
          doc.text(cleanTitle.slice(0, 26), titleSpaceX, y + 2.2);

          if (feat.badge) {
            drawFeatureBadgeSymbol(doc, cx + cw - 2.6, y + 2.2, feat.badge);
          }
          doc.setDrawColor(...SUBTLE);
          doc.setLineWidth(0.18);
          doc.line(cx, y + 3.0, cx + cw, y + 3.0);
        }
        y += 4.3;

        // Testo descrittivo + campi personalizzati
        const segments: string[] = [];
        if (feat.description?.trim()) {
          segments.push(pdfSafe(feat.description));
        }
        if (feat.hasField && (feat.fieldValue?.trim() || feat.fieldLabel?.trim())) {
          const fl = feat.fieldLabel ? `${pdfSafe(feat.fieldLabel)}: ` : '';
          segments.push(`${fl}${pdfSafe(feat.fieldValue || '________________')}`);
        }
        if (feat.secondaryFieldLabel || feat.secondaryFieldValue?.trim()) {
          segments.push(
            `${pdfSafe(feat.secondaryFieldLabel || 'Note')}: ${pdfSafe(feat.secondaryFieldValue || '________________')}`
          );
        }

        const textWidth = feat.hasUses ? cw - 22 : feat.hasMaxCount ? cw - 14 : cw;

        if (segments.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(sc.body);
          doc.setTextColor(...INK);
          for (const seg of segments) {
            const wrapped = doc.splitTextToSize(seg, Math.max(24, textWidth));
            for (const wl of wrapped) {
              if (doDraw) {
                if (y + sc.lineH > featBotY) break;
                doc.text(wl, cx, y + 1.6);
              }
              y += sc.lineH;
            }
          }
        }

        // Box interni stile JJ5r (TOT/ATTUALI oppure MAX)
        if (feat.hasUses) {
          const boxH = 6.2;
          const by = Math.max(startY + 4.0, y - boxH + 0.4);
          if (doDraw && by + boxH <= featBotY) {
            const bx = cx + cw - 20.5;
            drawChamferFrame(doc, bx, by, 20.5, boxH, { chamfer: 1.0, lineWidth: 0.3 });
            doc.setDrawColor(...SUBTLE);
            doc.line(bx + 10.25, by + 0.6, bx + 10.25, by + boxH - 0.6);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(...INK);
            doc.text(String(feat.usesTotal ?? 0), bx + 5.1, by + 3.8, { align: 'center' });
            doc.text(String(feat.usesCurrent ?? 0), bx + 15.3, by + 3.8, { align: 'center' });
            doc.setFontSize(4.1);
            doc.setTextColor(...MUTED);
            doc.text('TOT', bx + 5.1, by + 5.7, { align: 'center' });
            doc.text('ATTUALI', bx + 15.3, by + 5.7, { align: 'center' });
          }
          y = Math.max(y, by + boxH + 0.6);
        } else if (feat.hasMaxCount) {
          const boxH = 5.6;
          const by = Math.max(startY + 4.0, y - boxH + 0.4);
          if (doDraw && by + boxH <= featBotY) {
            const bx = cx + cw - 12.5;
            drawChamferFrame(doc, bx, by, 12.5, boxH, { chamfer: 0.9, lineWidth: 0.3 });
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(...INK);
            doc.text(String(feat.maxCount ?? 0), bx + 6.25, by + 3.4, { align: 'center' });
            doc.setFontSize(3.9);
            doc.setTextColor(...MUTED);
            doc.text(pdfSafe(feat.maxCountLabel || 'MAX').toUpperCase().slice(0, 10), bx + 6.25, by + 5.2, {
              align: 'center',
            });
          }
          y = Math.max(y, by + boxH + 0.6);
        }

        // Indicatore stato bloccato discreto se non ancora raggiunto
        if (feat.unlocked === false && !feat.fieldValue?.trim()) {
          // Mantiene spazio ordinato proprio come su scheda cartacea JJ5r
        }

        y += sc.gap;
      }
      return y;
    };

    for (const sc of scales) {
      if (measurePass(sc, false) <= featBotY) {
        chosenScale = sc;
        break;
      }
    }
    measurePass(chosenScale, true);
  };

  colSpecs.forEach((cs, idx) => renderFeatureColumn(colBuckets[idx], cs.x, cs.w));

  // ==========================================================================
  // PAGINA 2 — SCHEDA EQUIPAGGIAMENTO (SCHEMA ESATTO JJ5R)
  // ==========================================================================
  doc.addPage('a4', 'portrait');
  drawDndTopHeader(doc, 'SCHEDA EQUIPAGGIAMENTO');

  // Colonna Sinistra: Soldi & Tesoro + Zaino + Sintonie Attive (x: 4.5..70, y: 12..292)
  drawChamferFrame(doc, 4.5, 12, 65.5, 280, { chamfer: 2.4, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text('SOLDI & TESORO', 37.25, 16.5, { align: 'center' });

  const coins = [
    { lbl: 'MR', val: data.treasure?.cp ?? 0 },
    { lbl: 'MA', val: data.treasure?.sp ?? 0 },
    { lbl: 'ME', val: data.treasure?.ep ?? 0 },
    { lbl: 'MO', val: data.treasure?.gp ?? 0 },
    { lbl: 'MP', val: data.treasure?.pp ?? 0 },
  ];
  coins.forEach((c, i) => {
    const bx = 7.5 + i * 12.1;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(...INK);
    doc.text(c.lbl, bx + 5.2, 20.4, { align: 'center' });
    drawChamferFrame(doc, bx, 21.6, 10.4, 7.6, { chamfer: 1.0, lineWidth: 0.35 });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.text(String(c.val), bx + 5.2, 26.6, { align: 'center' });
  });

  const weightSummary = computeSheetTotalWeightBreakdown(data);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.6);
  doc.setTextColor(...(weightSummary.isOverloaded ? CRIMSON : MUTED));
  doc.text(
    pdfSafe(
      `CARICO: ${formatWeightKg(weightSummary.totalKg)} / ${formatWeightKg(weightSummary.capacityKg)}${
        weightSummary.isOverloaded ? ' (SOVRACCARICO)' : ''
      }`
    ),
    37.25,
    31.6,
    { align: 'center' }
  );

  // Zaino
  doc.setFont('times', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(...INK);
  doc.text('ZAINO', 34, 35.4, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5);
  doc.text("QTA'", 63.5, 36.8, { align: 'center' });
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.22);
  doc.line(58.5, 38, 58.5, 240);

  const bpItems = (data.backpack || []).filter((bp) => bp.name);
  let bpY = 41.5;
  bpItems.forEach((bp) => {
    if (bpY > 238) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...INK);
    const wrapped = doc.splitTextToSize(pdfSafe(bp.name), 48);
    wrapped.forEach((wl: string, wIdx: number) => {
      if (bpY > 238) return;
      doc.text(wl, 7.5, bpY);
      if (wIdx === 0) {
        doc.setFont('helvetica', 'bold');
        doc.text(String(bp.quantity ?? bp.qty ?? 1), 63.5, bpY, { align: 'center' });
        doc.setFont('helvetica', 'normal');
      }
      doc.setDrawColor(...LIGHT_SHADE);
      doc.line(7.5, bpY + 1.1, 67, bpY + 1.1);
      bpY += 4.3;
    });
  });

  // Sintonie Attive
  doc.setDrawColor(...SUBTLE);
  doc.setLineWidth(0.2);
  doc.line(7, 244, 67.5, 244);
  doc.setFont('times', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...INK);
  doc.text('SINTONIE ATTIVE', 37.25, 248.5, { align: 'center' });

  const attunedNames: string[] = [];
  if (Array.isArray(data.attunementSlots)) {
    data.attunementSlots.forEach((s) => {
      if (s && s.trim()) attunedNames.push(pdfSafe(s));
    });
  }
  Object.values(data.wornEquipment || {}).forEach((w) => {
    if (w && w.attuned && w.name) {
      if (!attunedNames.includes(pdfSafe(w.name))) attunedNames.push(pdfSafe(w.name));
    }
  });
  (data.extraWornSlots || []).forEach((w) => {
    if (w && w.attuned && w.name) {
      if (!attunedNames.includes(pdfSafe(w.name))) attunedNames.push(pdfSafe(w.name));
    }
  });
  for (let i = 0; i < 3; i++) {
    const ay = 258 + i * 11.5;
    const isFilled = Boolean(data.attunements?.[i] || attunedNames[i]);
    drawDiamond(doc, 9.2, ay - 1, 1.5, isFilled);
    if (attunedNames[i]) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.setTextColor(...INK);
      doc.text(attunedNames[i].slice(0, 32), 13, ay);
    }
    doc.setDrawColor(...SUBTLE);
    doc.setLineWidth(0.2);
    doc.line(12.5, ay + 1.2, 67, ay + 1.2);
  }

  // Colonna Destra Equipaggiamento (x: 72..205.5)
  // Box 1: EQUIPAGGIAMENTO INDOSSATO (y: 12..106)
  drawChamferFrame(doc, 72, 12, 133.5, 94, { chamfer: 2.2, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text('EQUIPAGGIAMENTO INDOSSATO', 138.75, 16.5, { align: 'center' });

  doc.setFont('times', 'bold');
  doc.setFontSize(5.8);
  doc.text('AREA DEL CORPO', 75, 20.6);
  doc.text('SINTONIA', 100, 20.6, { align: 'center' });
  doc.text('NOME OGGETTO', 110, 20.6);
  doc.text('DESCRIZIONE', 148, 20.6);

  const baseWornRows = [
    { key: 'face', label: 'VISO' },
    { key: 'head', label: 'TESTA' },
    { key: 'neck', label: 'COLLO' },
    { key: 'back', label: 'SCHIENA' },
    { key: 'body', label: 'CORPO' },
    { key: 'torso', label: 'TORSO' },
    { key: 'arms', label: 'BRACCIA' },
    { key: 'hands', label: 'MANI' },
    { key: 'ring1', fb: 'ringLeft', label: 'ANELLO (SIN)' },
    { key: 'ring2', fb: 'ringRight', label: 'ANELLO (DES)' },
    { key: 'feet', label: 'PIEDI' },
  ].map((slot) => ({
    label: slot.label,
    item:
      (data.wornEquipment as any)?.[slot.key] ||
      (slot.fb ? (data.wornEquipment as any)?.[slot.fb] : undefined) ||
      {},
  }));

  const extraWornRows = (data.extraWornSlots || [])
    .filter((w) => Boolean((w?.name || '').trim() || (w?.desc || w?.description || '').trim()))
    .map((w) => ({
      label: w.kind === 'neck' ? 'MEDAGLIONE' : 'ANELLO EXTRA',
      item: w,
    }));

  const renderWornRows = [...baseWornRows, ...extraWornRows].slice(0, 17);
  const rowStep = renderWornRows.length > 11 ? Math.max(4.5, 78 / renderWornRows.length) : 7.2;
  const startY = renderWornRows.length > 11 ? 25.2 : 26.2;
  const compactPdfRows = renderWornRows.length > 11;

  renderWornRows.forEach(({ label, item }, idx) => {
    const sy = startY + idx * rowStep;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(compactPdfRows ? 5.6 : 6.2);
    doc.setTextColor(...INK);
    doc.text(label, 75, sy);

    drawSkillPip(doc, 100, sy - 0.9, compactPdfRows ? 1.2 : 1.5, Boolean(item.attuned), false);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(compactPdfRows ? 5.9 : 6.6);
    if (item.name) {
      doc.text(pdfSafe(item.name).slice(0, 22), 110, sy);
    }
    const descVal = pdfSafe(item.desc ?? item.description);
    if (descVal) {
      doc.setFontSize(compactPdfRows ? 5.4 : 6.1);
      doc.text(descVal.slice(0, 38), 148, sy);
    }
    doc.setDrawColor(...LIGHT_SHADE);
    doc.line(74.5, sy + Math.min(1.6, rowStep * 0.25), 203, sy + Math.min(1.6, rowStep * 0.25));
  });

  // Box 2: ARMATURA & ARMI (y: 108..195)
  drawChamferFrame(doc, 72, 108, 133.5, 87, { chamfer: 2.2, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text('ARMATURA', 138.75, 112.5, { align: 'center' });
  doc.setFontSize(6.0);
  doc.text('NOME', 75, 116.5);
  doc.text('BONUS', 110, 116.5);
  doc.text('DESCRIZIONE', 129, 116.5);

  const armorEntries: Array<{ name: string; bonus: string; desc: string }> = [];
  if (data.armorDetails?.name || data.armorDetails?.bonus || data.armorDetails?.desc) {
    armorEntries.push({
      name: data.armorDetails.name || '',
      bonus: data.armorDetails.bonus || '',
      desc: data.armorDetails.desc || '',
    });
  }
  (data.armors || []).forEach((a) => {
    if (a.name || a.bonus || a.description) {
      armorEntries.push({ name: a.name, bonus: a.bonus, desc: a.description });
    }
  });
  armorEntries.slice(0, 3).forEach((ar, i) => {
    const ay = 121.2 + i * 5.2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(pdfSafe(ar.name).slice(0, 22), 75, ay);
    doc.setFont('helvetica', 'normal');
    doc.text(pdfSafe(ar.bonus).slice(0, 10), 110, ay);
    doc.text(pdfSafe(ar.desc).slice(0, 48), 129, ay);
    doc.setDrawColor(...LIGHT_SHADE);
    doc.line(75, ay + 1.3, 203, ay + 1.3);
  });

  // Sezione ARMI dentro Box 2
  doc.setDrawColor(...SUBTLE);
  doc.setLineWidth(0.2);
  doc.line(74.5, 137.5, 203, 137.5);
  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text('ARMI', 138.75, 142.2, { align: 'center' });
  doc.setFontSize(6.0);
  doc.text('NOME', 75, 146.5);
  doc.text('BONUS', 110, 146.5);
  doc.text('PROPRIETA', 128, 146.5);
  doc.text('DESCRIZIONE', 158, 146.5);

  const weaponRows: Array<{ name: string; bonus: string; prop: string; desc: string }> = [];
  (data.weapons || []).forEach((w) => {
    if (w.name || w.bonus) {
      weaponRows.push({
        name: w.name,
        bonus: w.bonus,
        prop: w.properties || '',
        desc: w.description || '',
      });
    }
  });
  if (weaponRows.length === 0) {
    (data.attacks || []).forEach((a) => {
      if (a.name || a.damage) {
        const masteryLbl = normalizeWeaponMastery(a.mastery);
        weaponRows.push({
          name: a.name,
          bonus: a.bonus,
          prop: [a.damage, a.type].filter(Boolean).join(' '),
          desc: [masteryLbl ? `Padr: ${masteryLbl}` : '', a.notes || '', a.weight ? `(${a.weight})` : '']
            .filter(Boolean)
            .join(' - '),
        });
      }
    });
  }
  weaponRows.slice(0, 8).forEach((wp, i) => {
    const wy = 151.5 + i * 5.1;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(pdfSafe(wp.name).slice(0, 21), 75, wy);
    doc.setFont('helvetica', 'normal');
    doc.text(pdfSafe(wp.bonus).slice(0, 10), 110, wy);
    doc.text(pdfSafe(wp.prop).slice(0, 18), 128, wy);
    doc.text(pdfSafe(wp.desc).slice(0, 30), 158, wy);
    doc.setDrawColor(...LIGHT_SHADE);
    doc.line(75, wy + 1.2, 203, wy + 1.2);
  });

  // Box 3: OGGETTI CONSUMABILI & MAGICI (y: 197..292)
  drawChamferFrame(doc, 72, 197, 133.5, 95, { chamfer: 2.2, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text('OGGETTI CONSUMABILI & MAGICI', 138.75, 201.8, { align: 'center' });
  doc.setFontSize(6.0);
  doc.text("QTA'", 78, 206.2, { align: 'center' });
  doc.text('NOME', 86, 206.2);
  doc.text('DESCRIZIONE', 124, 206.2);
  doc.text('CARICHE', 193, 206.2, { align: 'center' });
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.2);
  doc.line(83, 207.5, 83, 289.5);

  const consItems = (data.consumables || []).filter((c) => c.name);
  let consY = 211.5;
  consItems.slice(0, 14).forEach((c) => {
    if (consY > 289) return;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...INK);
    doc.text(String(c.qty ?? c.quantity ?? 1), 78, consY, { align: 'center' });
    doc.text(pdfSafe(c.name).slice(0, 22), 86, consY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.text(pdfSafe(c.desc ?? c.description).slice(0, 38), 124, consY);
    doc.text(pdfSafe(c.charges).slice(0, 10), 193, consY, { align: 'center' });
    doc.setDrawColor(...LIGHT_SHADE);
    doc.line(75, consY + 1.3, 203, consY + 1.3);
    consY += 5.4;
  });

  // ==========================================================================
  // PAGINA 3 — SCHEDA INCANTESIMI (SCHEMA ESATTO JJ5R)
  // ==========================================================================
  doc.addPage('a4', 'portrait');
  drawDndTopHeader(doc, 'SCHEDA INCANTESIMI');

  // Top Left: SLOT INCANTESIMO (x: 4.5..95, y: 12..46)
  drawChamferFrame(doc, 4.5, 12, 90.5, 34, { chamfer: 2.0, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...INK);
  doc.text('SLOT INCANTESIMO', 49.75, 16.4, { align: 'center' });

  const slotEntries: Array<{ lbl: string; total: number; spent: number }> = [];
  for (let lvl = 1; lvl <= 9; lvl++) {
    const s =
      (data.spellSlots as any)?.[`level${lvl}`] ||
      (data.spellcasting?.slots as any)?.[`lvl${lvl}`] ||
      { total: 0, spent: 0 };
    slotEntries.push({
      lbl: `${lvl}°`,
      total: Number(s?.total) || 0,
      spent: Number(s?.spent) || 0,
    });
  }
  const hasHighSlots = slotEntries.slice(5).some((s) => s.total > 0 || s.spent > 0);
  const visibleSlots = hasHighSlots ? slotEntries : slotEntries.slice(0, 5);
  const leftSplit = hasHighSlots ? 5 : 3;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.setTextColor(...MUTED);
  doc.text('Livello', 7.5, 20.5);
  doc.text('Totali', 18, 20.5);
  doc.text('Spesi', 28, 20.5);
  doc.text('Livello', 51.5, 20.5);
  doc.text('Totali', 62, 20.5);
  doc.text('Spesi', 72, 20.5);

  visibleSlots.forEach((sl, idx) => {
    const isRight = idx >= leftSplit;
    const rowIdx = isRight ? idx - leftSplit : idx;
    const sx = isRight ? 51.5 : 7.5;
    const rowStep = hasHighSlots ? 4.4 : 6.4;
    const sy = 25.0 + rowIdx * rowStep;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...INK);
    doc.text(sl.lbl, sx + 1.5, sy);
    doc.setFont('helvetica', 'normal');
    doc.text(sl.total > 0 ? String(sl.total) : '-', sx + 13, sy, { align: 'center' });
    const pipCount = Math.min(4, Math.max(sl.total, 2));
    for (let d = 0; d < pipCount; d++) {
      drawDiamond(doc, sx + 22 + d * 3.6, sy - 0.9, 1.25, d < sl.spent);
    }
  });

  if (template.id === 'warlock' && data.spellcasting?.pactMagic) {
    const pm = data.spellcasting.pactMagic;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6);
    doc.setTextColor(...CRIMSON);
    doc.text(
      `Magia del Patto: ${pm.total} slot di ${pm.slotLevel}° liv. (${pm.spent || 0} spesi)`,
      49.75,
      44,
      { align: 'center' }
    );
  }

  // Top Right: CARATTERISTICA DA INCANTATORE (x: 97..205.5, y: 12..46)
  const spellAbilityRaw = (
    data.spellcasting?.ability ||
    template.spellcastingAbility ||
    'SAGGEZZA'
  ).toUpperCase();
  const spellMod = spellAbilityRaw.startsWith('FOR')
    ? strMod
    : spellAbilityRaw.startsWith('DES')
      ? dexMod
      : spellAbilityRaw.startsWith('COS')
        ? conMod
        : spellAbilityRaw.startsWith('INT')
          ? intMod
          : spellAbilityRaw.startsWith('CAR')
            ? chaMod
            : wisMod;
  const effMod =
    typeof data.spellcasting?.modifierOverride === 'number'
      ? data.spellcasting.modifierOverride
      : spellMod;
  const isCaster = spellAbilityRaw !== 'NESSUNA' && spellAbilityRaw !== 'NONE';
  const spellDC = isCaster
    ? pdfSafe(data.spellcasting?.spellSaveDCOverride || String(8 + pb + effMod))
    : '-';
  const spellAtk = isCaster
    ? pdfSafe(data.spellcasting?.spellAttackBonusOverride || fmtMod(pb + effMod))
    : '-';

  doc.setFont('times', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...INK);
  doc.text('CARATTERISTICA DA INCANTATORE', 151.25, 15.2, { align: 'center' });
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text(pdfSafe(spellAbilityRaw), 112.5, 20.6, { align: 'center' });

  // Box TRUCCHETTI & PREPARATI
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.text('TRUCCHETTI', 105.5, 24.4, { align: 'center' });
  drawChamferFrame(doc, 97.5, 25.4, 16, 19.5, { chamfer: 1.4, double: true, lineWidth: 0.4 });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(String(data.spellcasting?.cantripsKnown ?? 0), 105.5, 37.2, { align: 'center' });

  doc.setFontSize(5.4);
  doc.text('PREPARATI', 124.5, 24.4, { align: 'center' });
  drawChamferFrame(doc, 116.5, 25.4, 16, 19.5, { chamfer: 1.4, double: true, lineWidth: 0.4 });
  doc.setFontSize(12);
  doc.text(String(data.spellcasting?.spellsPreparedCount ?? 0), 124.5, 37.2, { align: 'center' });

  // Ottagono Mod.
  drawOctagonStat(doc, 146.5, 34.5, 21.5, 21.5, true);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(isCaster ? fmtMod(effMod) : '-', 146.5, 35.5, { align: 'center' });
  doc.setFontSize(5.6);
  doc.setTextColor(...MUTED);
  doc.text('Mod.', 146.5, 42.5, { align: 'center' });

  // Cerchio Bonus Attacco Magico
  doc.setDrawColor(...INK);
  doc.setFillColor(...WHITE);
  doc.setLineWidth(0.5);
  doc.circle(171.5, 34.5, 11.2, 'FD');
  doc.setLineWidth(0.2);
  doc.circle(171.5, 34.5, 10.1, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...INK);
  doc.text(spellAtk, 171.5, 33.8, { align: 'center' });
  doc.setFontSize(4.6);
  doc.setTextColor(...MUTED);
  doc.text('Bonus Attacco', 171.5, 38.8, { align: 'center' });
  doc.text('Magico', 171.5, 41.2, { align: 'center' });

  // Scudo Classe Difficolta
  drawShield(doc, 185.5, 21.5, 20, 24.5, true, INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.0);
  doc.setTextColor(...INK);
  doc.text('Classe Difficolta', 195.5, 26.2, { align: 'center' });
  doc.setFontSize(13);
  doc.text(spellDC, 195.5, 36.2, { align: 'center' });

  // Legenda Incantesimi
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(...MUTED);
  doc.text(
    'Caratteristiche: C: Concentrazione, R: Rituale, M: Materiale, V: Vocale, S: Somatico / Tempo di Lancio: A: Azione, B: Azione Bonus, Z: Reazione',
    105,
    50.2,
    { align: 'center' }
  );

  // Box INCANTESIMI grande (y: 52.5..292)
  drawChamferFrame(doc, 4.5, 52.5, 201, 239.5, { chamfer: 2.6, double: true, lineWidth: 0.48 });
  doc.setFont('times', 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...INK);
  doc.text('INCANTESIMI', 105, 57.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.4);
  doc.setTextColor(...INK);
  doc.text('Prep.', 10.5, 61.5, { align: 'center' });
  doc.text('Liv', 20, 61.5, { align: 'center' });
  doc.text('Nome', 26, 61.5);
  doc.text('Scuola', 75, 61.5);
  doc.text('Gittata', 99, 61.5);
  doc.text('Caratt./T. Lancio', 120, 61.5);
  doc.text('Note', 150, 61.5);
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.22);
  doc.line(16.2, 58.5, 16.2, 289.5);
  doc.line(6.5, 63, 203.5, 63);

  const spellsArr = (
    data.spellsList && data.spellsList.length > 0 ? data.spellsList : data.spellList
  ) || [];
  const validSpells = spellsArr.filter((s) => s.name);
  const spellRowH = validSpells.length > 35 ? 4.8 : 5.6;
  let spy = 67.2;
  validSpells.forEach((sp) => {
    if (spy > 289) return;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...INK);
    doc.text(sp.prepared ? 'X' : '-', 10.5, spy, { align: 'center' });
    doc.text(pdfSafe(sp.level ?? '0').slice(0, 4), 20, spy, { align: 'center' });
    doc.text(pdfSafe(sp.name).slice(0, 30), 26, spy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.text(pdfSafe(sp.school).slice(0, 14), 75, spy);
    doc.text(pdfSafe(sp.range).slice(0, 13), 99, spy);
    doc.text(pdfSafe((sp as any).componentsLaunch || (sp as any).componentsTime).slice(0, 18), 120, spy);
    doc.text(pdfSafe(sp.notes).slice(0, 34), 150, spy);
    doc.setDrawColor(...LIGHT_SHADE);
    doc.line(6.5, spy + 1.3, 203.5, spy + 1.3);
    spy += spellRowH;
  });

  // ==========================================================================
  // PAGINA 4 — SCHEDA BACKGROUND (SCHEMA ESATTO JJ5R)
  // ==========================================================================
  doc.addPage('a4', 'portrait');
  drawDndTopHeader(doc, 'SCHEDA BACKGROUND');

  // Box superiore: ASPETTO (Ritratto) + DATI FISICI + BACKGROUND + ALLEATI / NEMICI (y: 12..155)
  drawChamferFrame(doc, 4.5, 12, 201, 143, { chamfer: 2.6, double: true, lineWidth: 0.48 });

  // Cornice ASPETTO sinistra (x: 8..68.5, y: 15.5..102)
  drawChamferFrame(doc, 8, 15.5, 60.5, 86.5, { chamfer: 2.2, double: true, lineWidth: 0.5 });
  if (portraitImg) {
    const pad = 2.0;
    const availW = 60.5 - pad * 2;
    const availH = 79 - pad * 2;
    const imgRatio = portraitImg.width / Math.max(1, portraitImg.height);
    const boxRatio = availW / availH;
    const drawW = imgRatio > boxRatio ? availW : availH * imgRatio;
    const drawH = imgRatio > boxRatio ? availW / imgRatio : availH;
    const dx = 8 + (60.5 - drawW) / 2;
    const dy = 15.5 + pad + (availH - drawH) / 2;
    doc.addImage(portraitImg.dataUrl, 'JPEG', dx, dy, drawW, drawH, undefined, 'FAST');
  }
  doc.setFont('times', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...INK);
  doc.text('ASPETTO', 38.25, 99.8, { align: 'center' });

  // Parte destra alta: NOME DEL PERSONAGGIO + Aspetto Fisico + Background e Personalita
  doc.setFont('times', 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...INK);
  doc.text(charName.toUpperCase().slice(0, 38), 137, 17.5, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.8);
  doc.setTextColor(...MUTED);
  doc.text('NOME DEL PERSONAGGIO', 137, 20.3, { align: 'center' });
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.24);
  doc.line(71.5, 21.4, 202.5, 21.4);

  const appItems = [
    { lbl: 'Genere', val: data.appearance?.gender, x: 72, y: 27.5 },
    { lbl: 'Eta', val: data.appearance?.age, x: 118, y: 27.5 },
    { lbl: 'Altezza', val: data.appearance?.height, x: 145, y: 27.5 },
    { lbl: 'Peso', val: data.appearance?.weight, x: 176, y: 27.5 },
    { lbl: 'Carnagione', val: data.appearance?.skin, x: 72, y: 34.5 },
    { lbl: 'Occhi', val: data.appearance?.eyes, x: 120, y: 34.5 },
    { lbl: 'Capelli', val: data.appearance?.hair, x: 162, y: 34.5 },
  ];
  appItems.forEach((ai) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...MUTED);
    doc.text(`${ai.lbl}:`, ai.x, ai.y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...INK);
    if (ai.val) {
      doc.text(pdfSafe(ai.val).slice(0, 18), ai.x + ai.lbl.length * 1.45 + 2.5, ai.y);
    }
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...MUTED);
  doc.text('Note:', 72, 41.2);
  if (data.appearance?.notes) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...INK);
    const nWrapped = doc.splitTextToSize(pdfSafe(data.appearance.notes), 118);
    doc.text(nWrapped.slice(0, 2), 82, 41.2);
  }

  // Background e Personalita
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.24);
  doc.line(71.5, 48.2, 202.5, 48.2);
  doc.setFont('times', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...INK);
  doc.text('BACKGROUND E PERSONALITA', 72, 52.6);

  const bgFullText = [
    data.backstory ? pdfSafe(data.backstory) : '',
    data.personality?.traits && data.personality.traits !== data.backstory
      ? `Personalita: ${pdfSafe(data.personality.traits)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
  if (bgFullText) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...INK);
    const bgLines = doc.splitTextToSize(bgFullText, 129);
    doc.text(bgLines.slice(0, 14), 72, 56.8);
  }

  // Sezione ALLEATI | NEMICI (y: 105..153)
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.28);
  doc.line(7, 105.5, 203, 105.5);
  doc.line(105, 107.5, 105, 152.5);

  const renderFaction = (
    fx: number,
    title: string,
    entity: { name?: string; description?: string },
    img: { dataUrl: string; width: number; height: number } | null
  ) => {
    doc.setFont('times', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...INK);
    doc.text(title, fx + 46, 109.8, { align: 'center' });

    // Riquadro SIMBOLO
    drawChamferFrame(doc, fx, 111.5, 34, 38, { chamfer: 1.8, double: true, lineWidth: 0.4 });
    if (img) {
      const pad = 1.6;
      const aw = 34 - pad * 2;
      const ah = 33 - pad * 2;
      const r = img.width / Math.max(1, img.height);
      const dw = r > aw / ah ? aw : ah * r;
      const dh = r > aw / ah ? aw / r : ah;
      doc.addImage(img.dataUrl, 'JPEG', fx + (34 - dw) / 2, 111.5 + pad + (ah - dh) / 2, dw, dh, undefined, 'FAST');
    }
    doc.setFont('times', 'bold');
    doc.setFontSize(5.0);
    doc.setTextColor(...MUTED);
    doc.text('SIMBOLO', fx + 17, 147.8, { align: 'center' });

    const fText = [entity?.name ? pdfSafe(entity.name) : '', entity?.description ? pdfSafe(entity.description) : '']
      .filter(Boolean)
      .join('\n');
    if (fText) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...INK);
      const lines = doc.splitTextToSize(fText, 57);
      doc.text(lines.slice(0, 10), fx + 36.5, 115);
    }
  };

  renderFaction(8, 'ALLEATI', data.allies || {}, alliesImg);
  renderFaction(108, 'NEMICI', data.enemies || {}, enemiesImg);

  // Bottom Left Frame: COMPAGNO (x: 4.5..104, y: 157..292)
  drawChamferFrame(doc, 4.5, 157, 99.5, 135, { chamfer: 2.2, double: true, lineWidth: 0.45 });
  const comp = data.companion;
  doc.setFont('times', 'bold');
  doc.setFontSize(5.4);
  doc.setTextColor(...MUTED);
  doc.text('COMPAGNO', 7.5, 163.5);
  doc.text('TAGLIA', 60, 163.5);
  doc.text('TIPO', 81, 163.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...INK);
  doc.text(pdfSafe(comp?.name).slice(0, 24), 7.5, 161.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(pdfSafe(comp?.size).slice(0, 10), 60, 161.2);
  doc.text(pdfSafe(comp?.type).slice(0, 12), 81, 161.2);
  doc.setDrawColor(...SUBTLE);
  doc.setLineWidth(0.2);
  doc.line(7.5, 165, 101, 165);

  // Punti Ferita Compagno + Dadi Vita + CA + Iniziativa + Velocita
  drawChamferFrame(doc, 7.5, 167, 36.5, 25.5, { chamfer: 1.5, lineWidth: 0.35 });
  doc.line(31.5, 167.5, 31.5, 192);
  doc.setFont('times', 'bold');
  doc.setFontSize(5.6);
  doc.setTextColor(...INK);
  doc.text('PUNTI FERITA', 19.5, 170.4, { align: 'center' });
  doc.text('DADI VITA', 37.75, 170.4, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(4.6);
  doc.setTextColor(...MUTED);
  doc.text('ATTUALI', 13, 190.5, { align: 'center' });
  doc.text('TEMP', 25.5, 178.5, { align: 'center' });
  doc.text('MAX', 25.5, 190.5, { align: 'center' });
  doc.text('USATI', 37.75, 178.5, { align: 'center' });
  doc.text('MAX', 37.75, 190.5, { align: 'center' });

  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  doc.text(String(comp?.hp?.current ?? 0), 13, 184, { align: 'center' });
  doc.setFontSize(7.6);
  doc.text(String(comp?.hp?.temp ?? 0), 25.5, 175.5, { align: 'center' });
  doc.text(String(comp?.hp?.max ?? 0), 25.5, 186.5, { align: 'center' });
  doc.text(String(comp?.hitDice?.used ?? 0), 37.75, 175.5, { align: 'center' });
  doc.text(String(comp?.hitDice?.max ?? 0), 37.75, 186.5, { align: 'center' });

  // CA + Iniziativa + Velocita Compagno
  drawShield(doc, 46, 167, 16, 14, false, INK);
  doc.setFont('times', 'bold');
  doc.setFontSize(5.4);
  doc.text('CA', 54, 171, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(String(comp?.ac ?? 10), 54, 177.2, { align: 'center' });

  drawChamferFrame(doc, 64, 167, 37, 14, { chamfer: 1.4, lineWidth: 0.35 });
  doc.setFont('times', 'bold');
  doc.setFontSize(5.4);
  doc.text('INIZIATIVA', 82.5, 170.6, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(fmtSigned(comp?.initiative || '+0'), 82.5, 177.2, { align: 'center' });

  drawChamferFrame(doc, 46, 183, 55, 9.5, { chamfer: 1.2, lineWidth: 0.35 });
  doc.setFont('times', 'bold');
  doc.setFontSize(5.4);
  doc.text('VELOCITA', 73.5, 186, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text(pdfSafe(comp?.speed || '9m'), 73.5, 190.8, { align: 'center' });

  // Mini Tabella Statistiche Compagno (FOR/DES/COS + INT/SAG/CAR + SENSI)
  const drawMiniStatGrid = (
    gx: number,
    gy: number,
    rows: Array<{ lbl: string; s: { val: number; mod: number; save: number } }>
  ) => {
    drawChamferFrame(doc, gx, gy, 33, 24, { chamfer: 1.2, lineWidth: 0.3 });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(4.4);
    doc.setTextColor(...MUTED);
    doc.text('Valore', gx + 12.5, gy + 3.2, { align: 'center' });
    doc.text('Mod.', gx + 20.5, gy + 3.2, { align: 'center' });
    doc.text('Tiro Sal.', gx + 28.5, gy + 3.2, { align: 'center' });
    rows.forEach((r, idx) => {
      const ry = gy + 8.6 + idx * 6.0;
      doc.setFont('times', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(...INK);
      doc.text(r.lbl, gx + 2, ry);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.text(String(r.s?.val ?? 10), gx + 12.5, ry, { align: 'center' });
      doc.text(fmtMod(r.s?.mod ?? 0), gx + 20.5, ry, { align: 'center' });
      doc.text(fmtMod(r.s?.save ?? 0), gx + 28.5, ry, { align: 'center' });
      doc.setDrawColor(...LIGHT_SHADE);
      doc.line(gx + 1.5, ry + 1.4, gx + 31.5, ry + 1.4);
    });
  };
  drawMiniStatGrid(7.5, 194.5, [
    { lbl: 'FOR', s: comp?.stats?.str || { val: 10, mod: 0, save: 0 } },
    { lbl: 'DES', s: comp?.stats?.dex || { val: 10, mod: 0, save: 0 } },
    { lbl: 'COS', s: comp?.stats?.con || { val: 10, mod: 0, save: 0 } },
  ]);
  drawMiniStatGrid(42, 194.5, [
    { lbl: 'INT', s: comp?.stats?.int || { val: 10, mod: 0, save: 0 } },
    { lbl: 'SAG', s: comp?.stats?.wis || { val: 10, mod: 0, save: 0 } },
    { lbl: 'CAR', s: comp?.stats?.cha || { val: 10, mod: 0, save: 0 } },
  ]);

  drawChamferFrame(doc, 76.5, 194.5, 24.5, 24, { chamfer: 1.2, lineWidth: 0.3 });
  doc.setFont('times', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(...INK);
  doc.text('SENSI', 88.75, 198, { align: 'center' });
  if (comp?.senses) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.8);
    const sLines = doc.splitTextToSize(pdfSafe(comp.senses), 21.5);
    doc.text(sLines.slice(0, 5), 78, 202.2);
  }

  // Tratti & Privilegi Compagno
  drawChamferFrame(doc, 7.5, 220.5, 93.5, 41, { chamfer: 1.6, lineWidth: 0.35 });
  doc.setFont('times', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...INK);
  doc.text('TRATTI & PRIVILEGI', 54.25, 224.2, { align: 'center' });
  if (comp?.traits) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    const ctLines = doc.splitTextToSize(pdfSafe(comp.traits), 89);
    doc.text(ctLines.slice(0, 10), 9.5, 228.5);
  }

  // Attacchi Compagno
  drawChamferFrame(doc, 7.5, 263.5, 93.5, 25.5, { chamfer: 1.4, lineWidth: 0.35 });
  doc.setFont('times', 'bold');
  doc.setFontSize(5.8);
  doc.text('ATTACCO', 9.5, 267);
  doc.text('BONUS', 39, 267);
  doc.text('DANNI', 54, 267);
  doc.text('NOTE', 71, 267);
  (comp?.attacks || []).slice(0, 4).forEach((ca, idx) => {
    const cy = 271.2 + idx * 4.2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.text(pdfSafe(ca.attack).slice(0, 18), 9.5, cy);
    doc.setFont('helvetica', 'normal');
    doc.text(pdfSafe(ca.bonus).slice(0, 7), 39, cy);
    doc.text(pdfSafe(ca.damage).slice(0, 10), 54, cy);
    doc.text(pdfSafe(ca.notes).slice(0, 18), 71, cy);
  });

  // Bottom Right Frame: TRATTI / PRIVILEGI / NOTE (x: 106..205.5, y: 157..292)
  drawChamferFrame(doc, 106, 157, 99.5, 135, { chamfer: 2.2, double: true, lineWidth: 0.45 });
  doc.setFont('times', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(...INK);
  doc.text('TRATTI / PRIVILEGI / NOTE', 155.75, 162.5, { align: 'center' });

  const rightNotesBlocks: string[] = [];
  if (data.generalNotes?.trim()) {
    rightNotesBlocks.push(pdfSafe(data.generalNotes));
  }
  const namedBeasts = (data.wildShape?.beasts || []).filter((b) => b.name && b.name.trim());
  if (namedBeasts.length > 0) {
    rightNotesBlocks.push(
      `FORME SELVATICHE (GS Max ${pdfSafe(data.wildShape?.gsMax || '1/4')}, Usi ${data.wildShape?.usesCurrent ?? 0}/${data.wildShape?.usesTotal ?? 0}):`
    );
    namedBeasts.forEach((b) => {
      const bAtks = (b.attacks || [])
        .map((ba) => `${pdfSafe(ba.attack)} ${pdfSafe(ba.bonus)} (${pdfSafe(ba.damage)})`)
        .join(', ');
      rightNotesBlocks.push(
        `- ${pdfSafe(b.name)} [${pdfSafe(b.size)} ${pdfSafe(b.type)}]: CA ${b.ac}, Vel ${pdfSafe(b.speed)}, Sensi: ${pdfSafe(b.senses || '-')}${b.traits ? ` | ${pdfSafe(b.traits)}` : ''}${bAtks ? ` | Attacchi: ${bAtks}` : ''}`
      );
    });
  }
  if (rightNotesBlocks.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...INK);
    let ny = 168.5;
    for (const blk of rightNotesBlocks) {
      const wrapped = doc.splitTextToSize(blk, 92);
      for (const wl of wrapped) {
        if (ny > 288) break;
        doc.text(wl, 109.5, ny);
        ny += 3.5;
      }
      ny += 1.5;
    }
  }

  const fileSlug = charName.replace(/\s+/g, '_').replace(/[^\w\-]/g, '') || 'Eroe';
  return savePdfDocument(doc, `Scheda_${fileSlug}_Liv${level}.pdf`, DEFAULT_EXPORT_SUBFOLDER);
}
