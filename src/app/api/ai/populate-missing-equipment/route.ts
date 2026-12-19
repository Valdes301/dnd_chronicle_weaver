import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import db, { ensureEquipmentSchema, ensureSystemCampaignRow, logApiUsage } from '@/lib/db';
import {
  formatGeminiErrorMessage,
  getGenAI,
  isTransientGeminiError,
  resolveServerSlotKey,
  safeGenerateContent,
} from '@/ai/genai-client';
import { runAiWithRetry } from '@/lib/actions/utils';
import { getAllArmor, getAllWeapons, getBaseItems, uniqueByName } from '@/lib/compendium-data';
import { normalizeCompendiumName } from '@/lib/utils';
import { formatTitleOrTag } from '@/lib/formatter';
import {
  computeWeaponAttackProfile,
  findBestWeaponOrItemMatch,
  formatWeightKg,
  inferMasteryFromWeaponNameOrType,
  normalizeWeaponMastery,
  parseWeightKg,
  resolveItemWeightKg,
  type CompendiumSearchCatalog,
} from '@/lib/weapon-utils';
import type { MagicItem, TechType } from '@/lib/types';

export const dynamic = 'force-dynamic';

type EquipCategory = 'Armi' | 'Armature' | 'Oggetti';

const VALID_TECH_TYPES = new Set<TechType>([
  'damage',
  'defense',
  'cure',
  'alchemy',
  'charges',
  'reward',
  'none',
]);

function isMissingField(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  const s = String(val).trim();
  return !s || s === '—' || s === '-' || s.toLowerCase() === 'n/d';
}

function normalizeWeightString(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (isMissingField(s)) return '';
  const parsed = parseWeightKg(s);
  if (parsed > 0) return formatWeightKg(parsed);
  return s.toLowerCase().includes('kg') ? s : `${s} kg`;
}

function isWeaponLike(item: { name?: string | null; type?: string | null; techType?: string | null }): boolean {
  const typeLow = String(item.type || '').toLowerCase();
  const nameLow = String(item.name || '').toLowerCase();
  if (isArmorLike(item)) return false;
  return (
    typeLow.includes('arma') ||
    typeLow.includes('weapon') ||
    nameLow.includes('spada') ||
    nameLow.includes('spadino') ||
    nameLow.includes('spadone') ||
    nameLow.includes('pugnale') ||
    nameLow.includes('ascia') ||
    nameLow.includes('accetta') ||
    nameLow.includes('martello') ||
    nameLow.includes('maglio') ||
    nameLow.includes('arco') ||
    nameLow.includes('balestra') ||
    nameLow.includes('lancia') ||
    nameLow.includes('giavellotto') ||
    nameLow.includes('picca') ||
    nameLow.includes('mazza') ||
    nameLow.includes('stocco') ||
    nameLow.includes('scimitarra') ||
    nameLow.includes('alabarda') ||
    nameLow.includes('falcione') ||
    nameLow.includes('falce') ||
    nameLow.includes('tridente') ||
    nameLow.includes('frusta') ||
    nameLow.includes('randello') ||
    nameLow.includes('fionda') ||
    nameLow.includes('cerbottana')
  );
}

function isArmorLike(item: { name?: string | null; type?: string | null }): boolean {
  const typeLow = String(item.type || '').toLowerCase();
  const nameLow = String(item.name || '').toLowerCase();
  return (
    typeLow.includes('armatura') ||
    typeLow.includes('scudo') ||
    typeLow.includes('corazza') ||
    typeLow.includes('armor') ||
    typeLow.includes('shield') ||
    nameLow.startsWith('armatura ') ||
    nameLow.startsWith('corazza ') ||
    nameLow.startsWith('cotta ') ||
    nameLow.startsWith('giaco ') ||
    nameLow.startsWith('scudo ') ||
    nameLow === 'scudo'
  );
}

function classifyCategory(item: { name?: string | null; type?: string | null; techType?: string | null }): EquipCategory {
  if (isArmorLike(item)) return 'Armature';
  if (isWeaponLike(item)) return 'Armi';
  return 'Oggetti';
}

function getMissingFieldLabels(item: Partial<MagicItem>): string[] {
  const missing: string[] = [];
  const weapon = isWeaponLike(item);
  const armor = isArmorLike(item);
  const weightKg = parseWeightKg(item.weight);

  if (weightKg <= 0 && isMissingField(item.weight)) missing.push('weight');
  if (weapon && !normalizeWeaponMastery(item.mastery)) missing.push('mastery');
  if ((weapon || armor) && isMissingField(item.damage)) missing.push('damage');
  if (isMissingField(item.cost)) missing.push('cost');
  if (isMissingField(item.description)) missing.push('description');
  if (isMissingField(item.type)) missing.push('type');
  return missing;
}

function itemNeedsPopulation(item: Partial<MagicItem>): boolean {
  const missing = getMissingFieldLabels(item);
  // Richiedi sempre peso, costo, descrizione, tipo; e padronanza/danno per armi e armature
  return missing.length > 0;
}

function normalizeTechType(raw: unknown, typeHint?: string): TechType {
  const s = String(raw || '').trim().toLowerCase() as TechType;
  if (VALID_TECH_TYPES.has(s) && s !== 'none') return s;
  const t = String(typeHint || '').toLowerCase();
  if (t.includes('armatura') || t.includes('scudo') || t.includes('corazza')) return 'defense';
  if (t.includes('guarig') || t.includes('cur')) return 'cure';
  if (t.includes('pozion') || t.includes('alchim') || t.includes('velen')) return 'alchemy';
  if (t.includes('arma') || t.includes('spada') || t.includes('arco')) return 'damage';
  return 'charges';
}

function extractJsonArray(rawText: string): any[] {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const extractFromParsed = (parsed: any): any[] | null => {
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') {
      for (const k of ['items', 'results', 'data', 'equipment']) {
        if (Array.isArray(parsed[k])) return parsed[k];
      }
      if (parsed.id || parsed.name) return [parsed];
    }
    return null;
  };

  try {
    const res = extractFromParsed(JSON.parse(cleaned));
    if (res) return res;
  } catch {
    const arrStart = cleaned.indexOf('[');
    const arrEnd = cleaned.lastIndexOf(']');
    if (arrStart !== -1 && arrEnd > arrStart) {
      const parsed = JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
      if (Array.isArray(parsed)) return parsed;
    }
    const objStart = cleaned.indexOf('{');
    const objEnd = cleaned.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      const parsed = JSON.parse(cleaned.slice(objStart, objEnd + 1));
      const res = extractFromParsed(parsed);
      if (res) return res;
    }
  }
  throw new Error('La risposta IA non contiene una lista JSON valida.');
}

// Dizionari deterministici PHB/DMG 5e (2024) italiani per armi, armature e oggetti comuni
const WEAPON_ARCHETYPES: Array<{
  keywords: string[];
  type: string;
  damage: string;
  weight: string;
  mastery: string;
  cost: string;
}> = [
  { keywords: ['spadone', 'spada a due mani'], type: 'Arma da Guerra da Mischia', damage: '2d6 tagliente', weight: '3 kg', mastery: 'Scalfire', cost: '50 mo' },
  { keywords: ['spada lunga'], type: 'Arma da Guerra da Mischia', damage: '1d8 tagliente', weight: '1,5 kg', mastery: 'Drenare', cost: '15 mo' },
  { keywords: ['spada corta'], type: 'Arma da Guerra da Mischia', damage: '1d6 perforante', weight: '1 kg', mastery: 'Vessazione', cost: '10 mo' },
  { keywords: ['stocco'], type: 'Arma da Guerra da Mischia', damage: '1d8 perforante', weight: '1 kg', mastery: 'Vessazione', cost: '25 mo' },
  { keywords: ['scimitarra'], type: 'Arma da Guerra da Mischia', damage: '1d6 tagliente', weight: '1,5 kg', mastery: 'Scalfire', cost: '25 mo' },
  { keywords: ['pugnale'], type: 'Arma Semplice da Mischia', damage: '1d4 perforante', weight: '0,5 kg', mastery: 'Graffio', cost: '2 mo' },
  { keywords: ['ascia bipenne', 'grande ascia'], type: 'Arma da Guerra da Mischia', damage: '1d12 tagliente', weight: '3,5 kg', mastery: 'Incalzare', cost: '30 mo' },
  { keywords: ['ascia da battaglia'], type: 'Arma da Guerra da Mischia', damage: '1d8 tagliente', weight: '2 kg', mastery: 'Sbilanciare', cost: '10 mo' },
  { keywords: ['accetta'], type: 'Arma Semplice da Mischia', damage: '1d6 tagliente', weight: '1 kg', mastery: 'Vessazione', cost: '5 mo' },
  { keywords: ['ascia'], type: 'Arma Semplice da Mischia', damage: '1d6 tagliente', weight: '1 kg', mastery: 'Vessazione', cost: '5 mo' },
  { keywords: ['alabarda'], type: 'Arma da Guerra da Mischia', damage: '1d10 tagliente', weight: '3 kg', mastery: 'Incalzare', cost: '20 mo' },
  { keywords: ['falcione'], type: 'Arma da Guerra da Mischia', damage: '1d10 tagliente', weight: '3 kg', mastery: 'Graffio', cost: '20 mo' },
  { keywords: ['maglio'], type: 'Arma da Guerra da Mischia', damage: '2d6 contundente', weight: '5 kg', mastery: 'Sbilanciare', cost: '10 mo' },
  { keywords: ['martello da guerra'], type: 'Arma da Guerra da Mischia', damage: '1d8 contundente', weight: '1 kg', mastery: 'Spinta', cost: '15 mo' },
  { keywords: ['martello leggero'], type: 'Arma Semplice da Mischia', damage: '1d4 contundente', weight: '1 kg', mastery: 'Scalfire', cost: '2 mo' },
  { keywords: ['morningstar', 'morgenstern'], type: 'Arma da Guerra da Mischia', damage: '1d8 perforante', weight: '2 kg', mastery: 'Drenare', cost: '15 mo' },
  { keywords: ['mazzafrusto'], type: 'Arma da Guerra da Mischia', damage: '1d8 contundente', weight: '1 kg', mastery: 'Drenare', cost: '10 mo' },
  { keywords: ['mazza'], type: 'Arma Semplice da Mischia', damage: '1d6 contundente', weight: '2 kg', mastery: 'Drenare', cost: '5 mo' },
  { keywords: ['randello pesante'], type: 'Arma Semplice da Mischia', damage: '1d8 contundente', weight: '5 kg', mastery: 'Spinta', cost: '2 ma' },
  { keywords: ['randello'], type: 'Arma Semplice da Mischia', damage: '1d4 contundente', weight: '1 kg', mastery: 'Lentezza', cost: '1 ma' },
  { keywords: ['lancia da cavaliere'], type: 'Arma da Guerra da Mischia', damage: '1d10 perforante', weight: '3 kg', mastery: 'Sbilanciare', cost: '10 mo' },
  { keywords: ['giavellotto'], type: 'Arma Semplice da Mischia', damage: '1d6 perforante', weight: '1 kg', mastery: 'Lentezza', cost: '5 ma' },
  { keywords: ['picca'], type: 'Arma da Guerra da Mischia', damage: '1d10 perforante', weight: '9 kg', mastery: 'Spinta', cost: '5 mo' },
  { keywords: ['lancia'], type: 'Arma Semplice da Mischia', damage: '1d6 perforante', weight: '1,5 kg', mastery: 'Drenare', cost: '1 mo' },
  { keywords: ['tridente'], type: 'Arma da Guerra da Mischia', damage: '1d8 perforante', weight: '2 kg', mastery: 'Sbilanciare', cost: '5 mo' },
  { keywords: ['frusta'], type: 'Arma da Guerra da Mischia', damage: '1d4 tagliente', weight: '1,5 kg', mastery: 'Lentezza', cost: '2 mo' },
  { keywords: ['falce'], type: 'Arma Semplice da Mischia', damage: '1d4 tagliente', weight: '1 kg', mastery: 'Scalfire', cost: '1 mo' },
  { keywords: ['bastone ferrato', 'bastone'], type: 'Arma Semplice da Mischia', damage: '1d6 contundente', weight: '2 kg', mastery: 'Sbilanciare', cost: '2 ma' },
  { keywords: ['arco lungo'], type: 'Arma da Guerra a Distanza', damage: '1d8 perforante', weight: '1 kg', mastery: 'Lentezza', cost: '50 mo' },
  { keywords: ['arco corto'], type: 'Arma Semplice a Distanza', damage: '1d6 perforante', weight: '1 kg', mastery: 'Vessazione', cost: '25 mo' },
  { keywords: ['balestra pesante'], type: 'Arma da Guerra a Distanza', damage: '1d10 perforante', weight: '9 kg', mastery: 'Spinta', cost: '50 mo' },
  { keywords: ['balestra a mano'], type: 'Arma da Guerra a Distanza', damage: '1d6 perforante', weight: '1,5 kg', mastery: 'Vessazione', cost: '75 mo' },
  { keywords: ['balestra leggera', 'balestra'], type: 'Arma Semplice a Distanza', damage: '1d8 perforante', weight: '2,5 kg', mastery: 'Lentezza', cost: '25 mo' },
  { keywords: ['fionda'], type: 'Arma Semplice a Distanza', damage: '1d4 contundente', weight: '0,1 kg', mastery: 'Lentezza', cost: '1 ma' },
  { keywords: ['cerbottana'], type: 'Arma da Guerra a Distanza', damage: '1 perforante', weight: '0,5 kg', mastery: 'Vessazione', cost: '10 mo' },
  { keywords: ['dardo'], type: 'Arma Semplice a Distanza', damage: '1d4 perforante', weight: '0,1 kg', mastery: 'Vessazione', cost: '5 mr' },
  { keywords: ['spada'], type: 'Arma da Guerra da Mischia', damage: '1d8 tagliente', weight: '1,5 kg', mastery: 'Drenare', cost: '15 mo' },
];

const ARMOR_ARCHETYPES: Array<{
  keywords: string[];
  type: string;
  armorClass: string;
  weight: string;
  cost: string;
}> = [
  { keywords: ['armatura completa', 'piastre complete', 'di piastre', 'armatura a piastre'], type: 'Armatura Pesante', armorClass: 'CA 18', weight: '32,5 kg', cost: '1.500 mo' },
  { keywords: ['mezza armatura'], type: 'Armatura Media', armorClass: 'CA 15 + mod Des (max 2)', weight: '20 kg', cost: '750 mo' },
  { keywords: ['corazza a piastre', 'corazza di piastre'], type: 'Armatura Media', armorClass: 'CA 14 + mod Des (max 2)', weight: '10 kg', cost: '400 mo' },
  { keywords: ['cotta di maglia'], type: 'Armatura Pesante', armorClass: 'CA 16', weight: '27,5 kg', cost: '75 mo' },
  { keywords: ['corazza di scaglie'], type: 'Armatura Media', armorClass: 'CA 14 + mod Des (max 2)', weight: '22,5 kg', cost: '50 mo' },
  { keywords: ['corazza a strisce'], type: 'Armatura Pesante', armorClass: 'CA 17', weight: '30 kg', cost: '200 mo' },
  { keywords: ['corazza ad anelli'], type: 'Armatura Pesante', armorClass: 'CA 14', weight: '20 kg', cost: '30 mo' },
  { keywords: ['giaco di maglia'], type: 'Armatura Media', armorClass: 'CA 13 + mod Des (max 2)', weight: '10 kg', cost: '50 mo' },
  { keywords: ['cuoio borchiato'], type: 'Armatura Leggera', armorClass: 'CA 12 + mod Des', weight: '6,5 kg', cost: '45 mo' },
  { keywords: ['armatura di pelle', 'di pelle'], type: 'Armatura Media', armorClass: 'CA 12 + mod Des (max 2)', weight: '6 kg', cost: '10 mo' },
  { keywords: ['armatura di cuoio', 'cuoio'], type: 'Armatura Leggera', armorClass: 'CA 11 + mod Des', weight: '5 kg', cost: '10 mo' },
  { keywords: ['imbottita'], type: 'Armatura Leggera', armorClass: 'CA 11 + mod Des', weight: '4 kg', cost: '5 mo' },
  { keywords: ['scudo'], type: 'Scudo', armorClass: 'CA +2', weight: '3 kg', cost: '10 mo' },
];

const COMMON_CATEGORY_DEFAULTS: Array<{
  keywords: string[];
  weight: string;
  techType?: TechType;
}> = [
  { keywords: ['pozione', 'elisir', 'tonico', 'fiala', 'antitossina', 'veleno'], weight: '0,25 kg', techType: 'alchemy' },
  { keywords: ['pergamena'], weight: '0,05 kg', techType: 'charges' },
  { keywords: ['anello'], weight: '0,05 kg', techType: 'charges' },
  { keywords: ['amuleto', 'collana', 'talismano', 'medaglione', 'spilla', 'ciondolo'], weight: '0,1 kg', techType: 'charges' },
  { keywords: ['bacchetta'], weight: '0,5 kg', techType: 'charges' },
  { keywords: ['verga', 'scettro'], weight: '1 kg', techType: 'charges' },
  { keywords: ['mantello', 'cappa', 'vesti', 'tunica'], weight: '1 kg', techType: 'defense' },
  { keywords: ['stivali', 'calzari', 'sandali'], weight: '0,5 kg', techType: 'charges' },
  { keywords: ['guanti', 'guantoni', 'bracciali'], weight: '0,25 kg', techType: 'charges' },
  { keywords: ['elmo', 'diadema', 'corona', 'cappello', 'cerchietto', 'cappuccio'], weight: '0,5 kg', techType: 'charges' },
  { keywords: ['cintura', 'cinturone', 'fascia'], weight: '0,5 kg', techType: 'charges' },
  { keywords: ['zaino', 'borsa'], weight: '2,5 kg', techType: 'none' },
  { keywords: ['sacchetto', 'borsello', 'astuccio', 'faretra'], weight: '0,5 kg', techType: 'none' },
  { keywords: ['corda'], weight: '5 kg', techType: 'none' },
  { keywords: ['torcia'], weight: '0,5 kg', techType: 'none' },
  { keywords: ['lanterna'], weight: '1 kg', techType: 'none' },
  { keywords: ['razione', 'razioni'], weight: '1 kg', techType: 'none' },
  { keywords: ['otre'], weight: '2,5 kg', techType: 'none' },
  { keywords: ['libro', 'tomo', 'manuale', 'grimorio', 'diario'], weight: '1,5 kg', techType: 'charges' },
  { keywords: ['gemma', 'pietra', 'cristallo', 'sfera', 'globo'], weight: '0,25 kg', techType: 'charges' },
];

function inferArchetypeDefaults(item: { name?: string | null; type?: string | null; rarity?: string | null }) {
  const combined = `${normalizeCompendiumName(item.name)} ${normalizeCompendiumName(item.type)}`;
  const rarityLow = String(item.rarity || '').toLowerCase();
  const isNonCommonMagic = Boolean(
    rarityLow &&
      !rarityLow.includes('comune') ||
      /\+[123]\b/.test(String(item.name || ''))
  );

  for (const w of WEAPON_ARCHETYPES) {
    if (w.keywords.some((k) => combined.includes(k))) {
      return {
        category: 'Armi' as EquipCategory,
        type: w.type,
        damage: w.damage,
        weight: w.weight,
        mastery: w.mastery,
        cost: isNonCommonMagic ? undefined : w.cost,
        techType: 'damage' as TechType,
      };
    }
  }

  for (const a of ARMOR_ARCHETYPES) {
    if (a.keywords.some((k) => combined.includes(k))) {
      return {
        category: 'Armature' as EquipCategory,
        type: a.type,
        damage: a.armorClass,
        weight: a.weight,
        mastery: '',
        cost: isNonCommonMagic ? undefined : a.cost,
        techType: 'defense' as TechType,
      };
    }
  }

  for (const c of COMMON_CATEGORY_DEFAULTS) {
    if (c.keywords.some((k) => combined.includes(k))) {
      return {
        category: 'Oggetti' as EquipCategory,
        weight: c.weight,
        techType: c.techType,
      };
    }
  }

  return null;
}

function buildLiveCatalog(campaignId: string): CompendiumSearchCatalog {
  const allWeapons = getAllWeapons();
  const allArmor = getAllArmor();
  const baseItems = getBaseItems();
  const dbRows = db
    .prepare(
      "SELECT * FROM MagicItem WHERE campaignId = ? OR campaignId = 'system' OR campaignId IS NULL ORDER BY CASE WHEN campaignId IS NULL OR campaignId = 'system' THEN 0 ELSE 1 END ASC, updatedAt ASC"
    )
    .all(campaignId) as MagicItem[];
  const allItems = uniqueByName(
    baseItems,
    dbRows.map((i) => ({ ...i, source: 'created' as const }))
  );
  return {
    allWeapons,
    allArmor,
    magicWeapons: [],
    magicArmor: [],
    allItems,
  };
}

function applyDeterministicBackfill(campaignId: string, includeSystem: boolean) {
  const now = new Date().toISOString();
  const allWeapons = getAllWeapons();
  const allArmor = getAllArmor();
  const baseItems = getBaseItems();

  const refMap = new Map<
    string,
    {
      type?: string;
      rarity?: string;
      attunement?: string;
      cost?: string;
      damage?: string;
      weight?: string;
      mastery?: string;
      techType?: string;
      description?: string;
    }
  >();

  for (const b of baseItems) {
    refMap.set(normalizeCompendiumName(b.name), b);
  }
  for (const w of allWeapons) {
    const key = normalizeCompendiumName(w.name);
    refMap.set(key, {
      ...(refMap.get(key) || {}),
      type: w.type,
      rarity: w.rarity,
      attunement: 'No',
      cost: w.cost,
      damage: w.damage,
      weight: w.weight,
      mastery: w.mastery,
      techType: 'damage',
      description: `Danno: ${w.damage}\nProprietà: ${w.properties}\nPadronanza 5e: ${w.mastery || '—'}\nPeso: ${w.weight}`,
    });
  }
  for (const a of allArmor) {
    const key = normalizeCompendiumName(a.name);
    refMap.set(key, {
      ...(refMap.get(key) || {}),
      type: a.type,
      rarity: a.rarity,
      attunement: 'No',
      cost: a.cost,
      damage: a.armorClass,
      weight: a.weight,
      techType: 'defense',
      description: `Classe Armatura: ${a.armorClass}\nForza Richiesta: ${a.strength}\nFurtività: ${a.stealth}\nPeso: ${a.weight}`,
    });
  }

  const scopeSql = includeSystem
    ? "SELECT * FROM MagicItem WHERE campaignId = ? OR campaignId = 'system' OR campaignId IS NULL"
    : 'SELECT * FROM MagicItem WHERE campaignId = ?';
  const rows = db.prepare(scopeSql).all(campaignId) as MagicItem[];

  const updateStmt = db.prepare(
    `UPDATE MagicItem SET type = ?, rarity = ?, attunement = ?, cost = ?, damage = ?, weight = ?, mastery = ?, techType = ?, description = ?, updatedAt = ? WHERE id = ?`
  );

  let deterministicUpdated = 0;
  const updatedManualItems: Array<{
    id: string;
    name: string;
    category: EquipCategory;
    filledFields: string[];
  }> = [];

  for (const row of rows) {
    const norm = normalizeCompendiumName(row.name);
    const exactRef = refMap.get(norm);
    const archRef = inferArchetypeDefaults(row);

    const inferredMastery = isWeaponLike(row)
      ? normalizeWeaponMastery(row.mastery) ||
        normalizeWeaponMastery(exactRef?.mastery) ||
        normalizeWeaponMastery(archRef?.mastery) ||
        inferMasteryFromWeaponNameOrType(row.name, row.type, allWeapons)
      : normalizeWeaponMastery(row.mastery);

    const nextType = !isMissingField(row.type)
      ? row.type!
      : exactRef?.type || archRef?.type || 'Equipaggiamento';
    const nextRarity = !isMissingField(row.rarity) ? row.rarity! : exactRef?.rarity || 'Comune';
    const nextAttunement = !isMissingField(row.attunement) ? row.attunement! : exactRef?.attunement || 'No';
    const nextCost = !isMissingField(row.cost)
      ? row.cost!
      : exactRef?.cost || archRef?.cost || 'N/D';
    const nextDamage = !isMissingField(row.damage)
      ? row.damage!
      : exactRef?.damage || archRef?.damage || '';
    const nextWeight =
      parseWeightKg(row.weight) > 0
        ? formatWeightKg(parseWeightKg(row.weight))
        : exactRef?.weight
          ? normalizeWeightString(exactRef.weight)
          : archRef?.weight
            ? normalizeWeightString(archRef.weight)
            : '';
    const nextMastery = inferredMastery || '';
    const nextTechType =
      row.techType && row.techType !== 'none'
        ? row.techType
        : exactRef?.techType || archRef?.techType || 'none';
    const nextDesc = !isMissingField(row.description)
      ? row.description!
      : exactRef?.description || '';

    const filledFields: string[] = [];
    if (nextWeight !== (row.weight || '') && nextWeight) filledFields.push(`Peso: ${nextWeight}`);
    if (nextMastery !== (row.mastery || '') && nextMastery) filledFields.push(`Padronanza: ${nextMastery}`);
    if (nextDamage !== (row.damage || '') && nextDamage) filledFields.push(`Stat: ${nextDamage}`);
    if (nextCost !== (row.cost || '') && !isMissingField(nextCost)) filledFields.push(`Costo: ${nextCost}`);
    if (nextDesc !== (row.description || '') && nextDesc) filledFields.push('Descrizione');

    const changed =
      nextType !== (row.type || '') ||
      nextRarity !== (row.rarity || '') ||
      nextAttunement !== (row.attunement || '') ||
      nextCost !== (row.cost || '') ||
      nextDamage !== (row.damage || '') ||
      nextWeight !== (row.weight || '') ||
      nextMastery !== (row.mastery || '') ||
      nextTechType !== (row.techType || '') ||
      nextDesc !== (row.description || '');

    if (changed) {
      updateStmt.run(
        nextType,
        nextRarity,
        nextAttunement,
        nextCost,
        nextDamage,
        nextWeight,
        nextMastery,
        nextTechType,
        nextDesc,
        now,
        row.id
      );
      deterministicUpdated++;
      updatedManualItems.push({
        id: row.id,
        name: row.name,
        category: classifyCategory({ name: row.name, type: nextType, techType: nextTechType }),
        filledFields: filledFields.length > 0 ? filledFields : ['Metadati base'],
      });
    }
  }

  // Crea eventuali oggetti personalizzati presenti solo sulle schede PG / zaino
  const catalog = buildLiveCatalog(campaignId);
  let createdFromSheets = 0;

  const maybeCreateCustomItem = (
    rawName: string,
    hints: {
      type?: string;
      damage?: string;
      weight?: string;
      mastery?: string;
      description?: string;
      techType?: TechType;
    }
  ) => {
    const cleanName = String(rawName || '').trim();
    if (cleanName.length < 2) return;
    const match = findBestWeaponOrItemMatch(cleanName, catalog);
    if (match && (match.matchedBy === 'exact' || match.matchedBy === 'normalized')) {
      return;
    }

    const formatted = formatTitleOrTag(cleanName) || cleanName;
    const existsInDb = db
      .prepare("SELECT id FROM MagicItem WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND (campaignId = ? OR campaignId = 'system')")
      .get(formatted, campaignId);
    if (existsInDb) return;

    const newId = randomUUID();
    const arch = inferArchetypeDefaults({ name: formatted, type: hints.type });
    const resolvedType = hints.type || arch?.type || 'Equipaggiamento';
    const inferredM = isWeaponLike({ name: formatted, type: resolvedType })
      ? normalizeWeaponMastery(hints.mastery) ||
        normalizeWeaponMastery(arch?.mastery) ||
        inferMasteryFromWeaponNameOrType(formatted, resolvedType, allWeapons)
      : normalizeWeaponMastery(hints.mastery);

    db.prepare(
      `INSERT OR IGNORE INTO MagicItem (id, name, type, rarity, attunement, description, cost, damage, weight, mastery, techType, source, campaignId, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'created', ?, ?, ?)`
    ).run(
      newId,
      formatted,
      resolvedType,
      'Comune',
      'No',
      hints.description || '',
      arch?.cost || 'N/D',
      hints.damage || arch?.damage || '',
      normalizeWeightString(hints.weight) || arch?.weight || '',
      inferredM || '',
      hints.techType || arch?.techType || normalizeTechType('', resolvedType),
      campaignId,
      now,
      now
    );

    catalog.allItems?.push({
      id: newId,
      campaignId,
      name: formatted,
      type: resolvedType,
      rarity: 'Comune',
      attunement: 'No',
      description: hints.description || '',
      cost: arch?.cost || 'N/D',
      damage: hints.damage || arch?.damage || '',
      weight: normalizeWeightString(hints.weight) || arch?.weight || '',
      mastery: inferredM || '',
      techType: hints.techType || arch?.techType || normalizeTechType('', resolvedType),
      source: 'created',
    });
    createdFromSheets++;
  };

  const pcs = db
    .prepare('SELECT id, sheetData FROM PlayerCharacter WHERE campaignId = ?')
    .all(campaignId) as Array<{ id: string; sheetData?: string | null }>;
  for (const pc of pcs) {
    if (!pc.sheetData) continue;
    try {
      const sheet = JSON.parse(pc.sheetData);
      if (Array.isArray(sheet.attacks)) {
        for (const atk of sheet.attacks) {
          if (atk?.name) {
            maybeCreateCustomItem(atk.name, {
              type: 'Arma',
              damage: [atk.damage, atk.type].filter(Boolean).join(' ').trim(),
              weight: atk.weight,
              mastery: atk.mastery,
              description: atk.notes,
              techType: 'damage',
            });
          }
        }
      }
      if (sheet.armorDetails?.name) {
        maybeCreateCustomItem(sheet.armorDetails.name, {
          type: 'Armatura',
          damage: sheet.armorDetails.bonus ? `CA ${sheet.armorDetails.bonus}` : '',
          weight: sheet.armorDetails.weight,
          description: sheet.armorDetails.desc,
          techType: 'defense',
        });
      }
      if (Array.isArray(sheet.backpack)) {
        for (const bp of sheet.backpack) {
          if (bp?.name) {
            maybeCreateCustomItem(bp.name, {
              type: 'Equipaggiamento',
              weight: bp.weight,
            });
          }
        }
      }
      if (Array.isArray(sheet.consumables)) {
        for (const c of sheet.consumables) {
          if (c?.name) {
            maybeCreateCustomItem(c.name, {
              type: 'Oggetto / Consumabile',
              weight: c.weight,
              description: c.desc ?? c.description,
              techType: 'charges',
            });
          }
        }
      }
      if (sheet.wornEquipment && typeof sheet.wornEquipment === 'object') {
        for (const val of Object.values(sheet.wornEquipment) as any[]) {
          if (val?.name) {
            maybeCreateCustomItem(val.name, {
              type: 'Oggetto meraviglioso',
              weight: val.weight,
              description: val.desc ?? val.description,
              techType: 'charges',
            });
          }
        }
      }
    } catch {
      // ignora sheetData malformati
    }
  }

  return { deterministicUpdated, createdFromSheets, updatedManualItems };
}

function syncSheetsAndBackpacksFromDb(campaignId: string): { sheetsUpdated: number; backpackItemsUpdated: number } {
  const now = new Date().toISOString();
  const catalog = buildLiveCatalog(campaignId);
  const allWeapons = catalog.allWeapons || [];

  let backpackItemsUpdated = 0;
  const bpRows = db.prepare('SELECT * FROM CharacterBackpackItem WHERE campaignId = ?').all(campaignId) as any[];
  const updateBpStmt = db.prepare(
    'UPDATE CharacterBackpackItem SET weight = ?, mastery = ?, cost = ?, damage = ?, description = ? WHERE id = ?'
  );

  for (const row of bpRows) {
    const match = findBestWeaponOrItemMatch(row.name, catalog);
    const matchedItem: any = match?.item || null;

    const resolvedKg = resolveItemWeightKg(row.name, row.weight, catalog);
    const nextWeight =
      parseWeightKg(row.weight) > 0
        ? row.weight
        : resolvedKg > 0
          ? formatWeightKg(resolvedKg)
          : row.weight || '';

    const isWeaponCat =
      String(row.category || '').toLowerCase() === 'weapon' ||
      isWeaponLike({ name: row.name, type: matchedItem?.type });
    const nextMastery =
      normalizeWeaponMastery(row.mastery) ||
      (isWeaponCat
        ? normalizeWeaponMastery(matchedItem?.mastery) ||
          inferMasteryFromWeaponNameOrType(row.name, matchedItem?.type, allWeapons)
        : '');

    const nextCost = !isMissingField(row.cost)
      ? row.cost
      : !isMissingField(matchedItem?.cost)
        ? matchedItem.cost
        : row.cost || '';
    const nextDamage = !isMissingField(row.damage)
      ? row.damage
      : !isMissingField(matchedItem?.damage)
        ? matchedItem.damage
        : !isMissingField(matchedItem?.armorClass)
          ? matchedItem.armorClass
          : row.damage || '';
    const nextDesc = !isMissingField(row.description)
      ? row.description
      : !isMissingField(matchedItem?.description)
        ? matchedItem.description
        : row.description || '';

    if (
      nextWeight !== (row.weight || '') ||
      nextMastery !== (row.mastery || '') ||
      nextCost !== (row.cost || '') ||
      nextDamage !== (row.damage || '') ||
      nextDesc !== (row.description || '')
    ) {
      updateBpStmt.run(nextWeight, nextMastery, nextCost, nextDamage, nextDesc, row.id);
      backpackItemsUpdated++;
    }
  }

  let sheetsUpdated = 0;
  const pcs = db
    .prepare('SELECT id, name, sheetData FROM PlayerCharacter WHERE campaignId = ?')
    .all(campaignId) as Array<{ id: string; name: string; sheetData?: string | null }>;
  const updatePcStmt = db.prepare('UPDATE PlayerCharacter SET sheetData = ?, updatedAt = ? WHERE id = ?');

  for (const pc of pcs) {
    if (!pc.sheetData) continue;
    try {
      const sheet = JSON.parse(pc.sheetData);
      let modified = false;

      if (Array.isArray(sheet.attacks)) {
        for (let idx = 0; idx < sheet.attacks.length; idx++) {
          const atk = sheet.attacks[idx];
          if (!atk?.name?.trim()) continue;
          const match = findBestWeaponOrItemMatch(atk.name, catalog);
          const resolvedKg = resolveItemWeightKg(atk.name, atk.weight, catalog);

          if (isMissingField(atk.weight) && resolvedKg > 0) {
            atk.weight = formatWeightKg(resolvedKg);
            modified = true;
          }

          if (match) {
            const profile = computeWeaponAttackProfile(
              match,
              {
                stats: sheet.stats || {
                  strength: 10,
                  dexterity: 10,
                  constitution: 10,
                  intelligence: 10,
                  wisdom: 10,
                  charisma: 10,
                },
                proficiencyBonus: Number(sheet.proficiencyBonus) || 2,
                proficiencies: sheet.proficiencies || {},
              },
              catalog
            );

            if (!normalizeWeaponMastery(atk.mastery) && profile.mastery) {
              atk.mastery = profile.mastery;
              modified = true;
            }
            if (isMissingField(atk.damage) && profile.damage) {
              atk.damage = profile.damage;
              modified = true;
            }
            if (isMissingField(atk.type) && profile.type) {
              atk.type = profile.type;
              modified = true;
            }
            if ((!atk.bonus || atk.bonus.trim() === '+') && profile.bonus) {
              atk.bonus = profile.bonus;
              modified = true;
            }
            if (isMissingField(atk.notes) && profile.notes) {
              atk.notes = profile.notes;
              modified = true;
            }
          } else {
            const fallbackMastery = inferMasteryFromWeaponNameOrType(atk.name, 'Arma', allWeapons);
            if (!normalizeWeaponMastery(atk.mastery) && fallbackMastery) {
              atk.mastery = fallbackMastery;
              modified = true;
            }
          }
        }
      }

      if (sheet.armorDetails?.name?.trim()) {
        const resolvedKg = resolveItemWeightKg(sheet.armorDetails.name, sheet.armorDetails.weight, catalog);
        if (isMissingField(sheet.armorDetails.weight) && resolvedKg > 0) {
          sheet.armorDetails.weight = formatWeightKg(resolvedKg);
          modified = true;
        }
      }

      if (Array.isArray(sheet.backpack)) {
        for (const bp of sheet.backpack) {
          if (!bp?.name?.trim()) continue;
          const resolvedKg = resolveItemWeightKg(bp.name, bp.weight, catalog);
          if (isMissingField(bp.weight) && resolvedKg > 0) {
            bp.weight = formatWeightKg(resolvedKg, false);
            modified = true;
          }
        }
      }

      if (Array.isArray(sheet.consumables)) {
        for (const c of sheet.consumables) {
          if (!c?.name?.trim()) continue;
          const resolvedKg = resolveItemWeightKg(c.name, c.weight, catalog);
          if (isMissingField(c.weight) && resolvedKg > 0) {
            c.weight = formatWeightKg(resolvedKg, false);
            modified = true;
          }
        }
      }

      if (sheet.wornEquipment && typeof sheet.wornEquipment === 'object') {
        for (const val of Object.values(sheet.wornEquipment) as any[]) {
          if (!val?.name?.trim()) continue;
          const resolvedKg = resolveItemWeightKg(val.name, val.weight, catalog);
          if (isMissingField(val.weight) && resolvedKg > 0) {
            val.weight = formatWeightKg(resolvedKg, false);
            modified = true;
          }
        }
      }

      if (modified) {
        updatePcStmt.run(JSON.stringify(sheet), now, pc.id);
        sheetsUpdated++;
      }
    } catch {
      // ignora JSON non valido
    }
  }

  return { sheetsUpdated, backpackItemsUpdated };
}

export async function POST(req: NextRequest) {
  let currentPhase: 'scan' | 'process-batch' = 'scan';
  let currentItemNames: string[] = [];
  let usedMasterFallback = false;
  let aiCallStarted = false;

  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action === 'process-batch' ? 'process-batch' : 'scan';
    currentPhase = action;
    const campaignId = String(body?.campaignId || '').trim();
    const includeSystem = body?.includeSystem !== false;

    if (!campaignId) {
      return NextResponse.json({ success: false, phase: currentPhase, errorCode: 'MISSING_CAMPAIGN', error: 'campaignId mancante.' }, { status: 400 });
    }

    ensureSystemCampaignRow();
    ensureEquipmentSchema();

    if (action === 'scan') {
      const { deterministicUpdated, createdFromSheets, updatedManualItems } = applyDeterministicBackfill(
        campaignId,
        includeSystem
      );
      const { sheetsUpdated, backpackItemsUpdated } = syncSheetsAndBackpacksFromDb(campaignId);

      const scopeSql = includeSystem
        ? "SELECT * FROM MagicItem WHERE campaignId = ? OR campaignId = 'system' OR campaignId IS NULL ORDER BY updatedAt ASC"
        : 'SELECT * FROM MagicItem WHERE campaignId = ? ORDER BY updatedAt ASC';
      const allDbItems = db.prepare(scopeSql).all(campaignId) as MagicItem[];

      const incompleteItems = allDbItems.filter((item) => itemNeedsPopulation(item));
      const incompleteIds = incompleteItems.map((item) => item.id);

      const byCategory = {
        Armi: { total: 0, manual: 0, pendingAi: 0 },
        Armature: { total: 0, manual: 0, pendingAi: 0 },
        Oggetti: { total: 0, manual: 0, pendingAi: 0 },
      };

      for (const item of allDbItems) {
        byCategory[classifyCategory(item)].total++;
      }
      for (const u of updatedManualItems) {
        byCategory[u.category].manual++;
      }

      const missingFieldsCount = {
        weight: 0,
        mastery: 0,
        damage: 0,
        cost: 0,
        description: 0,
      };

      const pendingItems = incompleteItems.map((item) => {
        const cat = classifyCategory(item);
        byCategory[cat].pendingAi++;
        const missing = getMissingFieldLabels(item);
        if (missing.includes('weight')) missingFieldsCount.weight++;
        if (missing.includes('mastery')) missingFieldsCount.mastery++;
        if (missing.includes('damage')) missingFieldsCount.damage++;
        if (missing.includes('cost')) missingFieldsCount.cost++;
        if (missing.includes('description')) missingFieldsCount.description++;
        return {
          id: item.id,
          name: item.name,
          category: cat,
          missingFields: missing,
        };
      });

      return NextResponse.json({
        success: true,
        data: {
          totalDbItems: allDbItems.length,
          alreadyComplete: Math.max(0, allDbItems.length - incompleteItems.length),
          deterministicUpdated,
          createdFromSheets,
          sheetsUpdated,
          backpackItemsUpdated,
          incompleteIds,
          pendingCount: incompleteIds.length,
          breakdown: {
            byCategory,
            missingFieldsCount,
            updatedManualItems: updatedManualItems.slice(0, 60),
            pendingItems,
          },
        },
      });
    }

    // action === 'process-batch'
    const itemIds: string[] = Array.isArray(body?.itemIds) ? body.itemIds.slice(0, 12) : [];
    if (itemIds.length === 0) {
      const syncStats = syncSheetsAndBackpacksFromDb(campaignId);
      return NextResponse.json({
        success: true,
        data: { processedCount: 0, updatedCount: 0, updatedItems: [], ...syncStats },
      });
    }

    const placeholders = itemIds.map(() => '?').join(',');
    const batchItems = db
      .prepare(`SELECT * FROM MagicItem WHERE id IN (${placeholders})`)
      .all(...itemIds) as MagicItem[];

    if (batchItems.length === 0) {
      return NextResponse.json({
        success: true,
        data: { processedCount: 0, updatedCount: 0, updatedItems: [], sheetsUpdated: 0, backpackItemsUpdated: 0 },
      });
    }

    currentItemNames = batchItems.map((i) => i.name);
    const shopsSlot = resolveServerSlotKey('SHOPS');
    usedMasterFallback = shopsSlot.source === 'global_fallback';
    const ai = getGenAI('SHOPS');

    // Payload compatto: inviamo solo i campi mancanti e un estratto breve per evitare JSON enormi o troncati
    const promptPayload = batchItems.map((i) => {
      const missingFields = getMissingFieldLabels(i);
      const needsDesc = missingFields.includes('description');
      return {
        id: i.id,
        name: i.name,
        type: i.type || '',
        rarity: i.rarity || '',
        missingFields,
        contextSnippet: !needsDesc && i.description ? String(i.description).replace(/\s+/g, ' ').slice(0, 140) : '',
      };
    });

    const batchPrompt = `Sei un esperto game designer di D&D 5e (edizione italiana 2024).
Per CIASCUN oggetto nella lista JSON qui sotto, completa SOLO i campi elencati in "missingFields" mantenendo esattamente lo stesso "id" e "name".

Lista oggetti:
${JSON.stringify(promptPayload)}

Regole OBBLIGATORIE per il JSON risultante (array di oggetti con chiavi: "id", "name", "type", "rarity", "attunement", "cost", "damage", "weight", "mastery", "techType", "description"):
- Restituisci ESCLUSIVAMENTE un array JSON valido di ${batchItems.length} oggetti nello stesso ordine.
- Se "description" NON è in "missingFields", lascia "description": "" (verrà mantenuta quella esistente nel DB).
- "weight": peso in chilogrammi D&D 5e italiano con virgola (es. "1,5 kg", "0,5 kg", "0,1 kg", "9 kg").
- "cost": prezzo D&D 5e in monete italiane (es. "50 mo", "250 mo", "15 ma").
- "damage": se arma dado+tipo (es. "1d8 tagliente"); se armatura/scudo CA (es. "CA 16" o "CA +2"); altrimenti "".
- "mastery": SOLO se è un'arma, una tra "Drenare", "Graffio", "Incalzare", "Lentezza", "Sbilanciare", "Scalfire", "Spinta", "Vessazione"; altrimenti "".
- "techType": uno tra "damage", "defense", "cure", "alchemy", "charges", "reward", "none".`;

    aiCallStarted = true;
    const generatedList = await runAiWithRetry(
      async (modelName) => {
        const res = await safeGenerateContent(
          ai,
          {
            model: modelName,
            contents: batchPrompt,
            config: {
              responseMimeType: 'application/json',
            },
          },
          'SHOPS'
        );
        return extractJsonArray(res?.text || '[]');
      },
      undefined,
      'SHOPS'
    );

    logApiUsage('SHOPS', 'success');
    if (usedMasterFallback) {
      logApiUsage('MASTER', 'success');
    }

    const byId = new Map<string, any>();
    const byName = new Map<string, any>();
    for (const g of generatedList) {
      if (g?.id) byId.set(String(g.id), g);
      if (g?.name) byName.set(normalizeCompendiumName(String(g.name)), g);
    }

    const now = new Date().toISOString();
    const updateStmt = db.prepare(
      `UPDATE MagicItem SET type = ?, rarity = ?, attunement = ?, cost = ?, damage = ?, weight = ?, mastery = ?, techType = ?, description = ?, updatedAt = ? WHERE id = ?`
    );

    let updatedCount = 0;
    const updatedItems: Array<{
      id: string;
      name: string;
      category: EquipCategory;
      filledFields: string[];
    }> = [];
    const allWeapons = getAllWeapons();

    const runUpdates = db.transaction(() => {
      for (let idx = 0; idx < batchItems.length; idx++) {
        const orig = batchItems[idx];
        const g =
          byId.get(orig.id) ||
          byName.get(normalizeCompendiumName(orig.name)) ||
          (generatedList.length === batchItems.length ? generatedList[idx] : null);
        if (!g) continue;

        const nextType = !isMissingField(orig.type) ? orig.type! : String(g.type || 'Equipaggiamento').trim();
        const nextRarity = !isMissingField(orig.rarity) ? orig.rarity! : String(g.rarity || 'Comune').trim();
        const nextAttunement = !isMissingField(orig.attunement) ? orig.attunement! : String(g.attunement || 'No').trim();
        const nextCost = !isMissingField(orig.cost) ? orig.cost! : String(g.cost || '10 mo').trim();
        const nextDamage = !isMissingField(orig.damage) ? orig.damage! : String(g.damage || '').trim();
        const nextWeight =
          parseWeightKg(orig.weight) > 0
            ? formatWeightKg(parseWeightKg(orig.weight))
            : normalizeWeightString(g.weight || '0,5 kg');

        const weaponCheck = isWeaponLike({ name: orig.name, type: nextType });
        const nextMastery =
          normalizeWeaponMastery(orig.mastery) ||
          (weaponCheck
            ? normalizeWeaponMastery(g.mastery) || inferMasteryFromWeaponNameOrType(orig.name, nextType, allWeapons)
            : '');

        const nextTechType =
          orig.techType && VALID_TECH_TYPES.has(orig.techType) && orig.techType !== 'none'
            ? orig.techType
            : normalizeTechType(g.techType, nextType);

        const nextDescription = !isMissingField(orig.description)
          ? orig.description!
          : String(g.description || `${orig.name}: equipaggiamento D&D 5e.`).trim();

        const filledFields: string[] = [];
        if (nextWeight !== (orig.weight || '') && nextWeight) filledFields.push(`Peso: ${nextWeight}`);
        if (nextMastery !== (orig.mastery || '') && nextMastery) filledFields.push(`Padronanza: ${nextMastery}`);
        if (nextDamage !== (orig.damage || '') && nextDamage) filledFields.push(`Stat: ${nextDamage}`);
        if (nextCost !== (orig.cost || '') && !isMissingField(nextCost)) filledFields.push(`Costo: ${nextCost}`);
        if (nextDescription !== (orig.description || '') && nextDescription) filledFields.push('Descrizione');

        updateStmt.run(
          nextType,
          nextRarity,
          nextAttunement,
          nextCost,
          nextDamage,
          nextWeight,
          nextMastery || '',
          nextTechType,
          nextDescription,
          now,
          orig.id
        );
        updatedCount++;
        updatedItems.push({
          id: orig.id,
          name: orig.name,
          category: classifyCategory({ name: orig.name, type: nextType, techType: nextTechType }),
          filledFields: filledFields.length > 0 ? filledFields : ['Completato'],
        });
      }
    });

    runUpdates();

    const syncStats = syncSheetsAndBackpacksFromDb(campaignId);

    return NextResponse.json({
      success: true,
      data: {
        processedCount: batchItems.length,
        updatedCount,
        updatedItems,
        ...syncStats,
      },
    });
  } catch (err: any) {
    if (aiCallStarted) {
      logApiUsage('SHOPS', 'error');
      if (usedMasterFallback) {
        logApiUsage('MASTER', 'error');
      }
    }

    const rawMessage = String(err?.message || err || 'Errore sconosciuto');
    const lower = rawMessage.toLowerCase();
    const isSqlite = Boolean(err?.code && String(err.code).startsWith('SQLITE_')) || lower.includes('no such column') || lower.includes('sqlite');
    const isRateLimit = lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota');
    const isOverload = lower.includes('503') || lower.includes('unavailable') || lower.includes('high demand');
    const isAuth = lower.includes('401') || lower.includes('403') || lower.includes('api_key_invalid') || lower.includes('nessuna chiave api');
    const isJson = lower.includes('json') || lower.includes('unexpected token') || lower.includes('lista json');
    const isTransient = !isSqlite && !isAuth && isTransientGeminiError(err);

    let errorCode = err?.code ? String(err.code) : 'UNKNOWN';
    if (isRateLimit) errorCode = 'RATE_LIMIT_429';
    else if (isOverload) errorCode = 'OVERLOAD_503';
    else if (isAuth) errorCode = 'AUTH_API_KEY';
    else if (isJson) errorCode = 'INVALID_JSON';
    else if (isSqlite && !err?.code) errorCode = 'SQLITE_ERROR';

    console.error(`[populate-missing-equipment] Errore in fase "${currentPhase}" [${errorCode}]`, {
      items: currentItemNames,
      error: rawMessage,
    });

    const formatted = isSqlite || isJson ? rawMessage : formatGeminiErrorMessage(err);
    return NextResponse.json(
      {
        success: false,
        transient: isTransient,
        rateLimited: isRateLimit,
        phase: currentPhase,
        errorCode,
        itemNames: currentItemNames,
        error: `[${currentPhase} · ${errorCode}] ${formatted}`,
      },
      { status: isRateLimit ? 429 : isTransient ? 503 : isAuth ? 401 : 500 }
    );
  }
}
