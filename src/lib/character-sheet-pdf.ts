'use client';

import type { jsPDF } from 'jspdf';
import {
  calcProficiencyBonus,
  calcStatMod,
  type RangerSheetData,
} from '@/lib/character-sheet-types';
import { getClassTemplateById, materializeClassFeatures } from '@/lib/class-templates';
import { savePdfDocument, type SavedExportResult } from '@/lib/export-utils';

function pdfSafe(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/★/g, '[M]')
    .replace(/✓|✔/g, '[x]')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/•/g, '-')
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, '')
    .replace(/[\u2600-\u27BF]/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

function fmtMod(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}

async function loadImageAsJpegDataUrl(src?: string | null): Promise<string | null> {
  if (!src || typeof window === 'undefined' || typeof Image === 'undefined') return null;
  const trimmed = src.trim();
  if (!trimmed) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeout = setTimeout(() => resolve(null), 3000);
    img.onload = () => {
      clearTimeout(timeout);
      try {
        const maxSide = 420;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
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
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      clearTimeout(timeout);
      resolve(null);
    };
    img.src = trimmed;
  });
}

export async function exportCharacterSheetPdf(
  data: RangerSheetData,
  options?: {
    characterNameFallback?: string;
    classLabel?: string;
  }
): Promise<SavedExportResult> {
  const { jsPDF } = await import('jspdf');
  const doc: jsPDF = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const margin = 11;
  const contentW = pageW - margin * 2;
  const bottomLimit = pageH - 14;

  const charName =
    pdfSafe(data.header.characterName) ||
    pdfSafe(options?.characterNameFallback) ||
    'Personaggio';
  const level = Math.max(1, Number(data.header.level) || 1);
  const pb = data.proficiencyBonus || calcProficiencyBonus(level);
  const template = getClassTemplateById(data.classTemplateId, data.header.className);
  const className = pdfSafe(data.header.className || options?.classLabel || template.className);

  const strMod = calcStatMod(data.stats.strength);
  const dexMod = calcStatMod(data.stats.dexterity);
  const conMod = calcStatMod(data.stats.constitution);
  const intMod = calcStatMod(data.stats.intelligence);
  const wisMod = calcStatMod(data.stats.wisdom);
  const chaMod = calcStatMod(data.stats.charisma);

  const ACCENT: [number, number, number] = [138, 35, 35];
  const DARK: [number, number, number] = [28, 25, 23];
  const MUTED: [number, number, number] = [100, 95, 90];
  const LIGHT_BG: [number, number, number] = [247, 245, 240];
  const BORDER: [number, number, number] = [185, 178, 168];

  let y = 14;

  const drawPageHeader = (subtitle: string, addNewPage = false) => {
    if (addNewPage) {
      doc.addPage('a4', 'portrait');
    }
    doc.setFillColor(...ACCENT);
    doc.rect(margin, 9, contentW, 1.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...DARK);
    doc.text(charName.toUpperCase(), margin, 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(
      pdfSafe(`${className} Liv. ${level}${data.header.specialization ? ` - ${data.header.specialization}` : ''} | ${subtitle}`),
      pageW - margin,
      15,
      { align: 'right' }
    );

    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.line(margin, 17.5, pageW - margin, 17.5);
    y = 22;
  };

  const ensureSpace = (neededMm: number, subtitle: string) => {
    if (y + neededMm > bottomLimit) {
      drawPageHeader(subtitle, true);
      return true;
    }
    return false;
  };

  const drawSectionBar = (title: string) => {
    ensureSpace(11, title);
    doc.setFillColor(240, 234, 224);
    doc.setDrawColor(...ACCENT);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentW, 6.2, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...ACCENT);
    doc.text(pdfSafe(title).toUpperCase(), margin + 2.5, y + 4.3);
    y += 8.2;
  };

  const drawWrappedText = (text: string, x: number, maxW: number, fontSize = 8.5, lineHeight = 4, subtitle = 'Dettagli') => {
    const clean = pdfSafe(text);
    if (!clean) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...DARK);
    const lines: string[] = doc.splitTextToSize(clean, maxW);
    for (const line of lines) {
      ensureSpace(lineHeight + 2, subtitle);
      doc.text(line, x, y);
      y += lineHeight;
    }
  };

  // =========================================================================
  // PAGINA 1: ANAGRAFICA, CARATTERISTICHE, ABILITA, COMBATTIMENTO, ATTACCHI
  // =========================================================================
  drawPageHeader('Scheda Personaggio (Core & Combattimento)', false);

  // Box Anagrafica
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentW, 18, 1.5, 1.5, 'FD');

  const metaCols = [
    { label: 'GIOCATORE', value: pdfSafe(data.header.playerName) || '—' },
    { label: 'SPECIE', value: pdfSafe(data.header.species) || '—' },
    { label: 'BACKGROUND', value: pdfSafe(data.header.background) || '—' },
    { label: 'ALLINEAMENTO', value: pdfSafe(data.header.alignment) || '—' },
    { label: 'TAGLIA', value: pdfSafe(data.header.size) || 'Media' },
    { label: 'PX', value: pdfSafe(data.header.xp) || '0' },
  ];
  const colW = contentW / 3;
  metaCols.forEach((item, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const cx = margin + col * colW + 3;
    const cy = y + 4.5 + row * 8.2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED);
    doc.text(item.label, cx, cy);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...DARK);
    doc.text(item.value.slice(0, 32), cx, cy + 3.6);
  });
  y += 21.5;

  // Striscia Ispirazione / Competenza / Percezione / Velocita / Iniziativa / CA
  const passivePerc =
    10 +
    wisMod +
    (data.skills.perception?.prof ? pb : 0) +
    (data.skills.perception?.mastery ? pb : 0);

  const quickBoxes = [
    { label: 'CA', value: String(data.armorClass ?? 10) },
    { label: 'INIZIATIVA', value: pdfSafe(data.initiative || fmtMod(dexMod)) },
    { label: 'VELOCITA', value: pdfSafe(data.speed || '9m') },
    { label: 'COMPETENZA', value: `+${pb}` },
    { label: 'PERC. PASSIVA', value: String(passivePerc) },
    { label: 'ISPIRAZIONE', value: data.heroicInspiration ? 'SI' : 'NO' },
  ];
  const qGap = 2;
  const qW = (contentW - qGap * (quickBoxes.length - 1)) / quickBoxes.length;
  quickBoxes.forEach((box, idx) => {
    const bx = margin + idx * (qW + qGap);
    doc.setFillColor(...LIGHT_BG);
    doc.setDrawColor(...ACCENT);
    doc.setLineWidth(0.35);
    doc.roundedRect(bx, y, qW, 13, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...MUTED);
    doc.text(box.label, bx + qW / 2, y + 4.2, { align: 'center' });
    doc.setFontSize(11);
    doc.setTextColor(...DARK);
    doc.text(box.value, bx + qW / 2, y + 10.2, { align: 'center' });
  });
  y += 16.5;

  // Box PF, Dadi Vita, Indebolimento, TS Morte & Competenze
  const halfW = (contentW - 3) / 2;
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(margin, y, halfW, 24, 1.5, 1.5, 'FD');
  doc.roundedRect(margin + halfW + 3, y, halfW, 24, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...ACCENT);
  doc.text('PUNTI FERITA & SALUTE', margin + 3, y + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...DARK);
  doc.text(
    `PF Attuali: ${data.hp.current ?? 0} / Max: ${data.hp.max ?? 10}   (Temp: ${data.hp.temp ?? 0})`,
    margin + 3,
    y + 9.5
  );
  doc.text(
    `Dadi Vita: ${data.hitDice.dieType || 'd10'} (${Math.max(0, (data.hitDice.total || level) - (data.hitDice.spent || 0))}/${data.hitDice.total || level} disp.)   |   Indebolimento: ${data.exhaustionLevel || 0}/6`,
    margin + 3,
    y + 14.3
  );
  doc.text(
    `TS Morte: Successi ${data.deathSaves.successes || 0}/3   |   Fallimenti ${data.deathSaves.failures || 0}/3`,
    margin + 3,
    y + 19.1
  );
  if (data.hp.conditions) {
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    doc.text(`Condizioni: ${pdfSafe(data.hp.conditions).slice(0, 56)}`, margin + 3, y + 22.8);
  }

  const rx = margin + halfW + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...ACCENT);
  doc.text('COMPETENZE', rx, y + 4.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...DARK);
  const armorProfs = [
    data.proficiencies.armor?.light ? 'Leggere' : '',
    data.proficiencies.armor?.medium ? 'Medie' : '',
    data.proficiencies.armor?.heavy ? 'Pesanti' : '',
    data.proficiencies.armor?.shields ? 'Scudi' : '',
  ]
    .filter(Boolean)
    .join(', ');
  const weaponProfs = [
    data.proficiencies.weapons?.simple ? 'Semplici' : '',
    data.proficiencies.weapons?.martial ? 'Marziali' : '',
  ]
    .filter(Boolean)
    .join(', ');
  doc.text(`Armature: ${armorProfs || 'Nessuna'}`, rx, y + 9.5);
  doc.text(`Armi: ${weaponProfs || 'Nessuna'}`, rx, y + 14.3);
  const toolsLines: string[] = doc.splitTextToSize(
    `Strumenti: ${pdfSafe(data.proficiencies.tools) || '—'}`,
    halfW - 6
  );
  doc.text(toolsLines.slice(0, 2), rx, y + 19.1);
  y += 27.5;

  // Griglia 6 Caratteristiche + TS + Abilita (2 righe x 3 colonne)
  drawSectionBar('Caratteristiche, Tiri Salvezza e Abilita');
  const statCols = [
    {
      label: 'FORZA',
      val: data.stats.strength,
      mod: strMod,
      saveProf: data.savingThrows.str,
      skills: [{ key: 'athletics', label: 'Atletica' }],
    },
    {
      label: 'DESTREZZA',
      val: data.stats.dexterity,
      mod: dexMod,
      saveProf: data.savingThrows.dex,
      skills: [
        { key: 'acrobatics', label: 'Acrobazia' },
        { key: 'stealth', label: 'Furtivita' },
        { key: 'sleightOfHand', label: 'Rapidita di Mano' },
      ],
    },
    {
      label: 'COSTITUZIONE',
      val: data.stats.constitution,
      mod: conMod,
      saveProf: data.savingThrows.con,
      skills: [],
    },
    {
      label: 'INTELLIGENZA',
      val: data.stats.intelligence,
      mod: intMod,
      saveProf: data.savingThrows.int,
      skills: [
        { key: 'arcana', label: 'Arcano' },
        { key: 'investigation', label: 'Indagare' },
        { key: 'nature', label: 'Natura' },
        { key: 'religion', label: 'Religione' },
        { key: 'history', label: 'Storia' },
      ],
    },
    {
      label: 'SAGGEZZA',
      val: data.stats.wisdom,
      mod: wisMod,
      saveProf: data.savingThrows.wis,
      skills: [
        { key: 'animalHandling', label: 'Addestrare Animali' },
        { key: 'insight', label: 'Intuizione' },
        { key: 'medicine', label: 'Medicina' },
        { key: 'perception', label: 'Percezione' },
        { key: 'survival', label: 'Sopravvivenza' },
      ],
    },
    {
      label: 'CARISMA',
      val: data.stats.charisma,
      mod: chaMod,
      saveProf: data.savingThrows.cha,
      skills: [
        { key: 'deception', label: 'Inganno' },
        { key: 'intimidation', label: 'Intimidire' },
        { key: 'performance', label: 'Intrattenere' },
        { key: 'persuasion', label: 'Persuasione' },
      ],
    },
  ];

  const cardGap = 2.5;
  const sCardW = (contentW - cardGap * 2) / 3;
  const rowHeights = [33, 41];

  for (let rowIdx = 0; rowIdx < 2; rowIdx++) {
    const rowItems = statCols.slice(rowIdx * 3, rowIdx * 3 + 3);
    const boxH = rowHeights[rowIdx];
    ensureSpace(boxH + 3, 'Caratteristiche');
    rowItems.forEach((st, colIdx) => {
      const sx = margin + colIdx * (sCardW + cardGap);
      doc.setFillColor(...LIGHT_BG);
      doc.setDrawColor(...BORDER);
      doc.roundedRect(sx, y, sCardW, boxH, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...ACCENT);
      doc.text(`${st.label}: ${st.val} (${fmtMod(st.mod)})`, sx + 2.5, y + 5);

      doc.setDrawColor(...BORDER);
      doc.line(sx + 2, y + 6.5, sx + sCardW - 2, y + 6.5);

      const saveBonus = fmtMod(st.mod + (st.saveProf ? pb : 0));
      doc.setFont('helvetica', st.saveProf ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...DARK);
      doc.text(`${st.saveProf ? '[x]' : '[ ]'} Tiro Salvezza`, sx + 2.5, y + 10.8);
      doc.text(saveBonus, sx + sCardW - 2.5, y + 10.8, { align: 'right' });

      let skY = y + 15.2;
      for (const sk of st.skills) {
        const skState = (data.skills as any)[sk.key] || { prof: false, mastery: false };
        const bonus = fmtMod(st.mod + (skState.mastery ? pb * 2 : skState.prof ? pb : 0));
        const mark = skState.mastery ? '[M]' : skState.prof ? '[x]' : '[ ]';
        doc.setFont('helvetica', skState.prof || skState.mastery ? 'bold' : 'normal');
        doc.setFontSize(7.4);
        doc.setTextColor(...DARK);
        doc.text(`${mark} ${sk.label}`, sx + 2.5, skY);
        doc.text(bonus, sx + sCardW - 2.5, skY, { align: 'right' });
        skY += 4.3;
      }
    });
    y += boxH + 3;
  }

  // Attacchi & Armi
  drawSectionBar('Attacchi & Armi');
  if (data.attacks && data.attacks.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text('NOME ARMA / ATTACCO', margin + 2, y);
    doc.text('BONUS', margin + 62, y);
    doc.text('DANNI', margin + 84, y);
    doc.text('TIPO / NOTE', margin + 112, y);
    y += 2;
    doc.setDrawColor(...BORDER);
    doc.line(margin, y, pageW - margin, y);
    y += 4;

    for (const atk of data.attacks) {
      const notes = pdfSafe([atk.type, atk.notes].filter(Boolean).join(' - '));
      const noteLines: string[] = doc.splitTextToSize(notes || '—', contentW - 114);
      const rowH = Math.max(5.5, noteLines.length * 3.8 + 1.5);
      ensureSpace(rowH + 1, 'Attacchi & Armi');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...DARK);
      doc.text(pdfSafe(atk.name || 'Attacco').slice(0, 32), margin + 2, y);

      doc.setFont('helvetica', 'normal');
      doc.text(pdfSafe(atk.bonus || '—'), margin + 62, y);
      doc.text(pdfSafe(atk.damage || '—'), margin + 84, y);
      doc.setFontSize(7.6);
      doc.text(noteLines, margin + 112, y);

      y += rowH;
      doc.setDrawColor(230, 226, 218);
      doc.line(margin, y - 1, pageW - margin, y - 1);
    }
  } else {
    drawWrappedText('Nessun attacco registrato.', margin + 2, contentW - 4, 8.2);
  }

  // =========================================================================
  // PAGINA 2: PRIVILEGI DI CLASSE & NOTE
  // =========================================================================
  drawPageHeader('Privilegi di Classe, Specie & Tratti', true);
  drawSectionBar(pdfSafe(data.classFeaturesTitle || `Privilegi di ${className}`));

  const features = materializeClassFeatures(data).sort((a, b) => (a.level || 1) - (b.level || 1));
  for (const feat of features) {
    const descParts: string[] = [];
    if (feat.hasMaxCount) {
      descParts.push(`${pdfSafe(feat.maxCountLabel || 'Massimo')}: ${feat.maxCount ?? 0}`);
    }
    if (feat.hasUses) {
      descParts.push(`Usi: ${feat.usesCurrent ?? 0} / ${feat.usesTotal ?? 0}`);
    }
    if (feat.hasField && feat.fieldValue) {
      descParts.push(
        `${feat.fieldLabel ? `${pdfSafe(feat.fieldLabel)}: ` : ''}${pdfSafe(feat.fieldValue)}`
      );
    }
    if (feat.secondaryFieldLabel && feat.secondaryFieldValue) {
      descParts.push(`${pdfSafe(feat.secondaryFieldLabel)}: ${pdfSafe(feat.secondaryFieldValue)}`);
    }
    if (feat.description) {
      descParts.push(pdfSafe(feat.description));
    }

    const bodyText = descParts.join('\n');
    const bodyLines: string[] = bodyText ? doc.splitTextToSize(bodyText, contentW - 6) : [];
    const blockH = 7 + bodyLines.length * 3.8 + 2.5;
    ensureSpace(Math.min(blockH, 32), 'Privilegi di Classe');

    doc.setFillColor(...LIGHT_BG);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(margin, y, contentW, 5.8, 1, 1, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.3);
    doc.setTextColor(...DARK);
    const featHeader = `${pdfSafe(feat.title)}${feat.badge ? ` (${pdfSafe(feat.badge)})` : feat.level ? ` (Liv. ${feat.level})` : ''}`;
    doc.text(featHeader.slice(0, 75), margin + 2.5, y + 4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    if (feat.unlocked) {
      doc.setTextColor(21, 128, 61);
      doc.text('SBLOCCATO', pageW - margin - 2.5, y + 4, { align: 'right' });
    } else {
      doc.setTextColor(...MUTED);
      doc.text('BLOCCATO', pageW - margin - 2.5, y + 4, { align: 'right' });
    }
    y += 7.5;

    if (bodyLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...DARK);
      for (const line of bodyLines) {
        ensureSpace(4.5, 'Privilegi di Classe');
        doc.text(line, margin + 2.5, y);
        y += 3.8;
      }
      y += 2;
    }
  }

  if (data.traitsNotes || data.generalNotes) {
    y += 2;
    drawSectionBar('Tratti, Competenze Speciali & Note Generali');
    if (data.traitsNotes) {
      drawWrappedText(data.traitsNotes, margin + 2, contentW - 4, 8.2, 4, 'Tratti & Note');
      y += 2;
    }
    if (data.generalNotes) {
      drawWrappedText(data.generalNotes, margin + 2, contentW - 4, 8.2, 4, 'Note Generali');
    }
  }

  // =========================================================================
  // PAGINA 3: EQUIPAGGIAMENTO, TESORO, SINTONIE & ZAINO
  // =========================================================================
  drawPageHeader('Equipaggiamento, Tesoro & Zaino', true);

  drawSectionBar('Tesoro & Armatura');
  const coins = [
    { l: 'MR', v: data.treasure?.cp ?? 0 },
    { l: 'MA', v: data.treasure?.sp ?? 0 },
    { l: 'ME', v: data.treasure?.ep ?? 0 },
    { l: 'MO', v: data.treasure?.gp ?? 0 },
    { l: 'MP', v: data.treasure?.pp ?? 0 },
  ];
  const coinW = 19;
  coins.forEach((c, idx) => {
    const cx = margin + idx * (coinW + 2);
    doc.setFillColor(...LIGHT_BG);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(cx, y, coinW, 11, 1.2, 1.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED);
    doc.text(c.l, cx + coinW / 2, y + 3.8, { align: 'center' });
    doc.setFontSize(9.5);
    doc.setTextColor(...DARK);
    doc.text(String(c.v), cx + coinW / 2, y + 8.8, { align: 'center' });
  });

  const attCount = (data.attunements || []).filter(Boolean).length;
  const armorX = margin + coins.length * (coinW + 2) + 2;
  const armorW = pageW - margin - armorX;
  doc.setFillColor(...LIGHT_BG);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(armorX, y, armorW, 11, 1.2, 1.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...ACCENT);
  doc.text(`ARMATURA & SINTONIE (${attCount}/3)`, armorX + 2.5, y + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...DARK);
  const armorTxt = data.armorDetails?.name
    ? `${pdfSafe(data.armorDetails.name)} ${data.armorDetails.bonus ? `(${pdfSafe(data.armorDetails.bonus)})` : ''} ${data.armorDetails.desc ? `- ${pdfSafe(data.armorDetails.desc)}` : ''}`
    : 'Nessuna armatura annotata';
  doc.text(armorTxt.slice(0, 48), armorX + 2.5, y + 8.6);
  y += 14.5;

  // Equipaggiamento indossato
  drawSectionBar('Equipaggiamento Indossato');
  const wornSlots = [
    { key: 'face', label: 'Viso' },
    { key: 'head', label: 'Testa' },
    { key: 'neck', label: 'Collo' },
    { key: 'back', label: 'Schiena' },
    { key: 'body', label: 'Corpo' },
    { key: 'torso', label: 'Torso' },
    { key: 'arms', label: 'Braccia' },
    { key: 'hands', label: 'Mani' },
    { key: 'ring1', label: 'Anello (S)' },
    { key: 'ring2', label: 'Anello (D)' },
    { key: 'feet', label: 'Piedi' },
  ];
  for (const slot of wornSlots) {
    const fb = slot.key === 'ring1' ? 'ringLeft' : slot.key === 'ring2' ? 'ringRight' : slot.key;
    const item = (data.wornEquipment as any)?.[slot.key] || (data.wornEquipment as any)?.[fb] || {};
    const nameStr = pdfSafe(item.name);
    const descStr = pdfSafe(item.desc ?? item.description);
    ensureSpace(5.5, 'Equipaggiamento Indossato');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...MUTED);
    doc.text(`${slot.label}:`, margin + 2, y);
    doc.setFont('helvetica', nameStr ? 'bold' : 'normal');
    doc.setTextColor(...DARK);
    const valStr = nameStr ? `${nameStr}${descStr ? ` — ${descStr}` : ''}` : '—';
    const lines: string[] = doc.splitTextToSize(valStr, contentW - 28);
    doc.text(lines, margin + 26, y);
    y += Math.max(4.6, lines.length * 3.8 + 0.8);
  }
  y += 3;

  // Zaino & Consumabili
  drawSectionBar('Zaino in Scheda');
  if (data.backpack && data.backpack.length > 0) {
    for (const bp of data.backpack) {
      if (!bp.name && !bp.quantity) continue;
      ensureSpace(5, 'Zaino in Scheda');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...ACCENT);
      doc.text(`${bp.quantity ?? bp.qty ?? 1}x`, margin + 2, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...DARK);
      doc.text(pdfSafe(bp.name || 'Oggetto'), margin + 12, y);
      y += 4.5;
    }
  } else {
    drawWrappedText('Zaino vuoto.', margin + 2, contentW - 4, 8);
  }

  y += 3;
  drawSectionBar('Oggetti Consumabili & Cariche');
  if (data.consumables && data.consumables.length > 0) {
    for (const c of data.consumables) {
      if (!c.name) continue;
      const qty = c.qty ?? c.quantity ?? 1;
      const line = `${qty}x ${pdfSafe(c.name)}${c.charges ? ` [${pdfSafe(c.charges)}]` : ''}${c.desc || c.description ? ` — ${pdfSafe(c.desc || c.description)}` : ''}`;
      drawWrappedText(line, margin + 2, contentW - 4, 8, 4.2, 'Consumabili');
    }
  } else {
    drawWrappedText('Nessun oggetto consumabile annotato.', margin + 2, contentW - 4, 8);
  }

  // =========================================================================
  // PAGINA 4: INCANTESIMI & SLOT (se applicabile o presenti incantesimi)
  // =========================================================================
  const spellsArr = (data.spellsList && data.spellsList.length > 0 ? data.spellsList : data.spellList) || [];
  const spellAbilityRaw = (data.spellcasting?.ability || template.spellcastingAbility || '').toUpperCase();
  const isCaster = spellAbilityRaw && spellAbilityRaw !== 'NESSUNA' && spellAbilityRaw !== 'NONE';
  if (isCaster || spellsArr.length > 0) {
    drawPageHeader('Incantesimi & Magia', true);
    drawSectionBar('Statistiche da Incantatore & Slot');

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
    const spellDC = isCaster
      ? data.spellcasting?.spellSaveDCOverride || String(8 + pb + spellMod)
      : '—';
    const spellAtk = isCaster
      ? data.spellcasting?.spellAttackBonusOverride || fmtMod(pb + spellMod)
      : '—';

    doc.setFillColor(...LIGHT_BG);
    doc.setDrawColor(...BORDER);
    doc.roundedRect(margin, y, contentW, 13, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...DARK);
    doc.text(`Caratteristica: ${pdfSafe(data.spellcasting?.ability || '—')}`, margin + 3, y + 5);
    doc.text(`CD Tiro Salvezza: ${pdfSafe(spellDC)}`, margin + 62, y + 5);
    doc.text(`Bonus Attacco: ${pdfSafe(spellAtk)}`, margin + 122, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Trucchetti conosciuti: ${data.spellcasting?.cantripsKnown ?? 0}   |   Incantesimi preparati: ${data.spellcasting?.spellsPreparedCount ?? 0}`,
      margin + 3,
      y + 10.2
    );
    y += 16.5;

    // Slot summary
    if (template.id === 'warlock' && data.spellcasting?.pactMagic) {
      const pm = data.spellcasting.pactMagic;
      drawWrappedText(
        `Magia del Patto: ${pm.total} slot di ${pm.slotLevel}° livello (Spesi: ${pm.spent || 0})`,
        margin + 2,
        contentW - 4,
        8.5,
        4.5,
        'Slot Incantesimi'
      );
    }
    const slotSummaries: string[] = [];
    for (let lvl = 1; lvl <= 9; lvl++) {
      const s =
        (data.spellSlots as any)?.[`level${lvl}`] ||
        (data.spellcasting?.slots as any)?.[`lvl${lvl}`];
      if (s && (s.total > 0 || s.spent > 0)) {
        slotSummaries.push(`${lvl}° Liv: ${s.total} tot (${s.spent || 0} spesi)`);
      }
    }
    if (slotSummaries.length > 0) {
      drawWrappedText(`Slot: ${slotSummaries.join('  |  ')}`, margin + 2, contentW - 4, 8.2, 4.5, 'Slot Incantesimi');
      y += 2;
    }

    drawSectionBar('Grimorio & Lista Incantesimi');
    if (spellsArr.length > 0) {
      for (const sp of spellsArr) {
        if (!sp.name) continue;
        const prepMark = sp.prepared ? '[P]' : '[ ]';
        const headerLine = `${prepMark} Liv. ${pdfSafe(sp.level || '0')} - ${pdfSafe(sp.name)} (${pdfSafe(sp.school || '—')})`;
        const metaLine = [
          sp.range ? `Gittata: ${pdfSafe(sp.range)}` : '',
          (sp as any).componentsLaunch || (sp as any).componentsTime
            ? `Comp/Tempo: ${pdfSafe((sp as any).componentsLaunch || (sp as any).componentsTime)}`
            : '',
        ]
          .filter(Boolean)
          .join(' | ');
        const notesLines: string[] = sp.notes ? doc.splitTextToSize(pdfSafe(sp.notes), contentW - 8) : [];
        ensureSpace(9 + notesLines.length * 3.6, 'Incantesimi');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.3);
        doc.setTextColor(...DARK);
        doc.text(headerLine, margin + 2, y);
        y += 4;
        if (metaLine) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.4);
          doc.setTextColor(...MUTED);
          doc.text(metaLine.slice(0, 95), margin + 6, y);
          y += 3.6;
        }
        if (notesLines.length > 0) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.6);
          doc.setTextColor(...DARK);
          for (const nl of notesLines) {
            ensureSpace(4, 'Incantesimi');
            doc.text(nl, margin + 6, y);
            y += 3.6;
          }
        }
        y += 1.8;
      }
    } else {
      drawWrappedText('Nessun incantesimo registrato nella scheda.', margin + 2, contentW - 4, 8.2);
    }
  }

  // =========================================================================
  // PAGINA 5: ASPETTO, RITRATTO, BACKGROUND, COMPAGNO & FORME SELVATICHE
  // =========================================================================
  drawPageHeader('Aspetto, Background & Compagno', true);
  drawSectionBar('Aspetto Fisico, Ritratto & Personalita');

  const portraitDataUrl = await loadImageAsJpegDataUrl(data.appearance?.portraitUrl);
  const infoStartX = portraitDataUrl ? margin + 38 : margin;
  const infoW = portraitDataUrl ? contentW - 38 : contentW;
  const blockTopY = y;

  if (portraitDataUrl) {
    doc.setDrawColor(...ACCENT);
    doc.setLineWidth(0.4);
    doc.rect(margin, blockTopY, 34, 42);
    doc.addImage(portraitDataUrl, 'JPEG', margin + 0.5, blockTopY + 0.5, 33, 41, undefined, 'FAST');
  }

  const appLine = [
    data.appearance?.gender ? `Genere: ${pdfSafe(data.appearance.gender)}` : '',
    data.appearance?.age ? `Eta: ${pdfSafe(data.appearance.age)}` : '',
    data.appearance?.height ? `Altezza: ${pdfSafe(data.appearance.height)}` : '',
    data.appearance?.weight ? `Peso: ${pdfSafe(data.appearance.weight)}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
  if (appLine) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...DARK);
    const appLines: string[] = doc.splitTextToSize(appLine, infoW);
    doc.text(appLines, infoStartX, y + 3);
    y += appLines.length * 4 + 3;
  }

  const traitsTxt = pdfSafe(data.personality?.traits || data.backstory);
  if (traitsTxt) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...DARK);
    const tLines: string[] = doc.splitTextToSize(traitsTxt, infoW);
    for (const tl of tLines) {
      ensureSpace(4.5, 'Background & Personalita');
      doc.text(tl, infoStartX, y + 2);
      y += 3.9;
    }
  }
  if (portraitDataUrl && y < blockTopY + 44) {
    y = blockTopY + 44;
  }
  y += 3;

  if (data.backstory && data.personality?.traits && data.backstory !== data.personality.traits) {
    drawSectionBar('Storia & Backstory');
    drawWrappedText(data.backstory, margin + 2, contentW - 4, 8.2, 4, 'Backstory');
    y += 2;
  }

  if (data.allies?.name || data.allies?.description || data.enemies?.name || data.enemies?.description) {
    drawSectionBar('Alleati & Nemici');
    if (data.allies?.name || data.allies?.description) {
      drawWrappedText(
        `Alleati: ${pdfSafe([data.allies.name, data.allies.description].filter(Boolean).join(' — '))}`,
        margin + 2,
        contentW - 4,
        8.2,
        4,
        'Alleati & Nemici'
      );
      y += 1.5;
    }
    if (data.enemies?.name || data.enemies?.description) {
      drawWrappedText(
        `Nemici: ${pdfSafe([data.enemies.name, data.enemies.description].filter(Boolean).join(' — '))}`,
        margin + 2,
        contentW - 4,
        8.2,
        4,
        'Alleati & Nemici'
      );
    }
    y += 2;
  }

  if (data.companion?.name || (data.companion?.attacks && data.companion.attacks.length > 0)) {
    drawSectionBar('Compagno Animale / Cavalcatura');
    const c = data.companion;
    drawWrappedText(
      `${pdfSafe(c.name || 'Compagno')} (${pdfSafe(c.type || 'Bestia')}) | CA ${c.ac} | Vel. ${pdfSafe(c.speed)} | PF ${c.hp.current}/${c.hp.max}`,
      margin + 2,
      contentW - 4,
      8.5,
      4.5,
      'Compagno Animale'
    );
    const cs = c.stats;
    drawWrappedText(
      `FOR ${cs.str.val} (${fmtMod(cs.str.mod)}) | DES ${cs.dex.val} (${fmtMod(cs.dex.mod)}) | COS ${cs.con.val} (${fmtMod(cs.con.mod)}) | INT ${cs.int.val} (${fmtMod(cs.int.mod)}) | SAG ${cs.wis.val} (${fmtMod(cs.wis.mod)}) | CAR ${cs.cha.val} (${fmtMod(cs.cha.mod)})`,
      margin + 2,
      contentW - 4,
      7.8,
      4,
      'Compagno Animale'
    );
    if (c.senses) {
      drawWrappedText(`Sensi & Tratti: ${pdfSafe(c.senses)}`, margin + 2, contentW - 4, 8, 4, 'Compagno Animale');
    }
    if (c.attacks?.length) {
      for (const ca of c.attacks) {
        drawWrappedText(
          `- ${pdfSafe(ca.attack)}: ${pdfSafe(ca.bonus)} | Danni: ${pdfSafe(ca.damage)}`,
          margin + 4,
          contentW - 6,
          8,
          4,
          'Attacchi Compagno'
        );
      }
    }
    y += 2;
  }

  const validBeasts = (data.wildShape?.beasts || []).filter((b) => b.name && b.name.trim());
  if (validBeasts.length > 0) {
    drawSectionBar(`Forme Selvatiche (GS Max: ${pdfSafe(data.wildShape?.gsMax || '1/4')})`);
    for (const beast of validBeasts) {
      drawWrappedText(
        `${pdfSafe(beast.name)} (${pdfSafe(beast.size)} ${pdfSafe(beast.type)}) | CA ${beast.ac} | Iniz ${pdfSafe(beast.initiative)} | ${pdfSafe(beast.speed)}`,
        margin + 2,
        contentW - 4,
        8.2,
        4.2,
        'Forme Selvatiche'
      );
      if (beast.traits) {
        drawWrappedText(beast.traits, margin + 4, contentW - 6, 7.8, 3.8, 'Forme Selvatiche');
      }
      for (const ba of beast.attacks || []) {
        drawWrappedText(
          `- ${pdfSafe(ba.attack)}: ${pdfSafe(ba.bonus)} | Danni: ${pdfSafe(ba.damage)}`,
          margin + 5,
          contentW - 7,
          7.8,
          3.8,
          'Forme Selvatiche'
        );
      }
      y += 2;
    }
  }

  // Numeri di pagina su ogni foglio
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(
      `Tessitore di Cronache - Scheda di ${charName} (Liv. ${level})`,
      margin,
      pageH - 7
    );
    doc.text(`Pagina ${p} di ${totalPages}`, pageW - margin, pageH - 7, { align: 'right' });
  }

  const fileSlug = charName.replace(/\s+/g, '_').replace(/[^\w\-]/g, '') || 'Eroe';
  return savePdfDocument(doc, `Scheda_${fileSlug}_Liv${level}.pdf`);
}
