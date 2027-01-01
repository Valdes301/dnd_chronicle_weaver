import type { SystemRule } from '@/components/manuale-db';
import type { RangerSheetData } from '@/lib/character-sheet-types';
import type { Armor, MagicItem, Skill, Spell, Weapon } from '@/lib/types';
import baseEquipment from '@/lib/dnd-data/equipment.json';
import { normalizeCompendiumName } from '@/lib/utils';
import {
  computeWeaponAttackProfile,
  formatWeightKg,
  getWeaponMasteryInfo,
  normalizeWeaponMastery,
  parseWeightKg,
  type CompendiumMatchResult,
  type CompendiumSearchCatalog,
} from '@/lib/weapon-utils';

export type CompendiumSuggestionBadgeVariant =
  | 'emerald'
  | 'amber'
  | 'sky'
  | 'purple'
  | 'stone';

export interface CompendiumSuggestionItem<T = any> {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  badgeVariant?: CompendiumSuggestionBadgeVariant;
  data: T;
}

export type ArmorMatchResult = {
  kind: 'armor' | 'magicArmor';
  item: Armor | MagicItem;
  matchedBy: 'exact' | 'partial';
};

export type ItemMatchResult = {
  kind: 'item' | 'weapon' | 'armor' | 'magicWeapon' | 'magicArmor';
  item: MagicItem | Weapon | Armor;
  matchedBy: 'exact' | 'partial';
};

export type SkillOrRuleMatchResult =
  | { kind: 'skill'; item: Skill }
  | { kind: 'rule'; item: SystemRule };

function scoreTextMatch(candidate: string, normQuery: string, tierBonus = 0): number {
  const cNorm = normalizeCompendiumName(candidate);
  if (!cNorm) return -1;
  if (!normQuery) return 100 + tierBonus;
  if (cNorm === normQuery) return 1000 + tierBonus;
  if (cNorm.startsWith(normQuery)) return 750 - Math.min(200, cNorm.length - normQuery.length) + tierBonus;

  const qTokens = normQuery.split(' ').filter((t) => t.length >= 2);
  const cTokens = cNorm.split(' ').filter((t) => t.length >= 1);
  if (qTokens.length > 0 && qTokens.every((qt) => cTokens.some((ct) => ct.startsWith(qt) || ct.includes(qt)))) {
    return 600 - Math.min(180, Math.abs(cNorm.length - normQuery.length)) + tierBonus;
  }

  if (cNorm.includes(normQuery)) return 450 - Math.min(180, cNorm.length - normQuery.length) + tierBonus;
  if (normQuery.includes(cNorm) && cNorm.length >= 4) return 350 + tierBonus;
  return -1;
}

export function parseSpellLevelNumber(raw?: string | number | null): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.min(9, Math.trunc(raw)));
  }
  const str = String(raw || '').trim().toLowerCase();
  if (!str) return 0;
  if (str.includes('trucchett') || str.includes('cantrip')) return 0;
  const m = str.match(/(\d+)/);
  if (!m) return 0;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(9, n)) : 0;
}

export function searchArmorSuggestions(
  query: string,
  catalog: CompendiumSearchCatalog,
  limit = 10
): ArmorMatchResult[] {
  const normQuery = normalizeCompendiumName(query);
  const armors = catalog.allArmor || [];
  const magicArmor = catalog.magicArmor || [];
  const allItems = catalog.allItems || [];
  const extraArmorItems = allItems.filter((i) => {
    const t = String(i.type || '').toLowerCase();
    return t.includes('armatur') || t.includes('scud');
  });

  const seen = new Set<string>();
  const scored: Array<{ result: ArmorMatchResult; score: number }> = [];

  const consider = (item: Armor | MagicItem, kind: 'armor' | 'magicArmor', tierBonus: number) => {
    if (!item?.name) return;
    const key = normalizeCompendiumName(item.name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const sc = scoreTextMatch(item.name, normQuery, tierBonus);
    if (sc >= 0) {
      scored.push({
        result: { kind, item, matchedBy: sc >= 1000 ? 'exact' : 'partial' },
        score: sc,
      });
    }
  };

  magicArmor.forEach((a) => consider(a, 'magicArmor', 65));
  extraArmorItems.forEach((a) => consider(a, 'magicArmor', 55));
  armors.forEach((a) => consider(a, 'armor', 60));

  scored.sort((a, b) => b.score - a.score || a.result.item.name.localeCompare(b.result.item.name));
  return scored.slice(0, limit).map((x) => x.result);
}

export function computeArmorDetailsFromMatch(
  match: ArmorMatchResult,
  dexMod: number
): {
  name: string;
  bonus: string;
  desc: string;
  weight: string;
  suggestedAc: number | null;
} {
  const item: any = match.item || {};
  const name = String(item.name || '').trim();
  const rawAc = String(item.armorClass || '').trim();
  const weight = String(item.weight || '').trim();
  const descParts: string[] = [];

  if (item.type && String(item.type).trim()) descParts.push(String(item.type).trim());
  if (item.strength && String(item.strength).trim() && String(item.strength).trim() !== '—') {
    descParts.push(`For min: ${String(item.strength).trim()}`);
  }
  if (item.stealth && String(item.stealth).trim() && String(item.stealth).trim() !== '—') {
    descParts.push(`Furtività: ${String(item.stealth).trim()}`);
  }
  if (item.cost && String(item.cost).trim() && String(item.cost).trim() !== '—') {
    descParts.push(`Costo: ${String(item.cost).trim()}`);
  }
  if (item.rarity && String(item.rarity).trim() && String(item.rarity).trim().toLowerCase() !== 'comune') {
    descParts.push(String(item.rarity).trim());
  }
  if (item.description && String(item.description).trim()) {
    descParts.push(String(item.description).trim());
  }

  let bonus = rawAc;
  let suggestedAc: number | null = null;

  if (rawAc) {
    const plusOnly = rawAc.match(/\+\s*(\d+)/);
    const baseMatch = rawAc.match(/(?:CA\s*)?(\d{2})/i);
    const low = rawAc.toLowerCase();
    if (low.includes('ca +') && plusOnly) {
      bonus = `+${plusOnly[1]}`;
    } else if (baseMatch) {
      const base = parseInt(baseMatch[1], 10);
      if (low.includes('max 2')) {
        suggestedAc = base + Math.min(2, dexMod);
      } else if (low.includes('des')) {
        suggestedAc = base + dexMod;
      } else {
        suggestedAc = base;
      }
      bonus = rawAc;
    }
  } else if (item.description) {
    const descAcMatch = String(item.description).match(/bonus\s+di\s+\+\s*(\d+)\s+(?:alla\s+)?CA/i);
    if (descAcMatch) {
      bonus = `+${descAcMatch[1]}`;
    }
  }

  return {
    name,
    bonus,
    desc: descParts.join(' • '),
    weight,
    suggestedAc,
  };
}

export function searchItemSuggestions(
  query: string,
  catalog: CompendiumSearchCatalog,
  mode: 'all' | 'consumable' | 'worn' = 'all',
  limit = 10
): ItemMatchResult[] {
  const normQuery = normalizeCompendiumName(query);
  const allItems = catalog.allItems || [];
  const magicArmor = catalog.magicArmor || [];
  const magicWeapons = catalog.magicWeapons || [];
  const allArmor = catalog.allArmor || [];
  const allWeapons = catalog.allWeapons || [];

  const seen = new Set<string>();
  const scored: Array<{ result: ItemMatchResult; score: number }> = [];

  const consider = (
    item: MagicItem | Weapon | Armor,
    kind: ItemMatchResult['kind'],
    tierBonus: number
  ) => {
    if (!item?.name) return;
    const key = normalizeCompendiumName(item.name);
    if (!key || seen.has(key)) return;
    seen.add(key);

    const text = `${item.name} ${(item as any).type || ''} ${(item as any).description || ''}`.toLowerCase();
    let modeBoost = 0;
    if (mode === 'consumable') {
      if (/(pozion|pergam|elisir|antidot|ungu|polver|bomba|dardo|frecc|razion|torci|fiala|velen|carich|bacchett)/i.test(text)) {
        modeBoost = 35;
      }
    } else if (mode === 'worn') {
      if (/(anell|mantell|stival|guant|elmo|cappello|mascher|occhial|amuleto|collan|cintur|braccial|armatur|scud|vest|tunica|cappa|spilla|ciondol|corona)/i.test(text)) {
        modeBoost = 35;
      }
    }

    const sc = scoreTextMatch(item.name, normQuery, tierBonus + modeBoost);
    if (sc >= 0) {
      scored.push({
        result: { kind, item, matchedBy: sc >= 1000 ? 'exact' : 'partial' },
        score: sc,
      });
    }
  };

  allItems.forEach((i) => {
    const bonus = (i as any).source === 'created' ? 68 : 48;
    consider(i, 'item', bonus);
  });
  magicArmor.forEach((a) => consider(a, 'magicArmor', 58));
  magicWeapons.forEach((w) => consider(w, 'magicWeapon', mode === 'all' ? 58 : 30));
  if (mode === 'all' || mode === 'worn') {
    allArmor.forEach((a) => consider(a, 'armor', 52));
  }
  if (mode === 'all') {
    allWeapons.forEach((w) => consider(w, 'weapon', 44));
  }

  scored.sort((a, b) => b.score - a.score || a.result.item.name.localeCompare(b.result.item.name));
  return scored.slice(0, limit).map((x) => x.result);
}

function summarizeItemDescription(item: any): string {
  const parts: string[] = [];
  if (item.description && String(item.description).trim()) {
    return String(item.description).trim();
  }
  if (item.type) parts.push(String(item.type).trim());
  if (item.armorClass) parts.push(String(item.armorClass).trim());
  if (item.damage) parts.push(`Danno: ${String(item.damage).trim()}`);
  if (item.properties && item.properties !== '—') parts.push(String(item.properties).trim());
  if (item.stealth && item.stealth !== '—') parts.push(`Furtività: ${String(item.stealth).trim()}`);
  if (item.cost && item.cost !== '—') parts.push(`Costo: ${String(item.cost).trim()}`);
  return parts.join(' • ');
}

export function formatItemForWorn(match: ItemMatchResult): {
  name: string;
  desc: string;
  weight: string;
} {
  const item: any = match.item || {};
  return {
    name: String(item.name || '').trim(),
    desc: summarizeItemDescription(item),
    weight: String(item.weight || '').trim(),
  };
}

export function formatItemForConsumable(match: ItemMatchResult): {
  name: string;
  desc: string;
  weight: string;
  charges: string;
} {
  const item: any = match.item || {};
  const desc = summarizeItemDescription(item);
  let charges = '';
  const chargeMatch = desc.match(/(\d+)\s+carich[ea]/i);
  if (chargeMatch) {
    charges = chargeMatch[1];
  }
  return {
    name: String(item.name || '').trim(),
    desc,
    weight: String(item.weight || '').trim(),
    charges,
  };
}

export function searchSpellSuggestions(
  query: string,
  spells: Spell[] = [],
  limit = 10
): Spell[] {
  const normQuery = normalizeCompendiumName(query);
  const seen = new Set<string>();
  const scored: Array<{ spell: Spell; score: number }> = [];

  for (const sp of spells || []) {
    if (!sp?.name) continue;
    const key = normalizeCompendiumName(sp.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const tierBonus = sp.source === 'created' ? 30 : 0;
    const sc = scoreTextMatch(sp.name, normQuery, tierBonus);
    if (sc >= 0) {
      scored.push({ spell: sp, score: sc });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.spell.name.localeCompare(b.spell.name));
  return scored.slice(0, limit).map((x) => x.spell);
}

export function formatSpellForSheetRow(spell: Spell): {
  name: string;
  level: number;
  school: string;
  range: string;
  componentsTime: string;
  notes: string;
} {
  const timeComp = [
    spell.casting_time?.trim(),
    spell.components?.trim(),
  ]
    .filter(Boolean)
    .join(' / ');

  const notesParts = [
    spell.duration?.trim() ? `Durata: ${spell.duration.trim()}` : '',
    spell.description?.trim() || '',
  ].filter(Boolean);

  return {
    name: String(spell.name || '').trim(),
    level: parseSpellLevelNumber(spell.level),
    school: String(spell.school || '').trim(),
    range: String(spell.range || '').trim(),
    componentsTime: timeComp,
    notes: notesParts.join(' — '),
  };
}

export function searchSkillOrRuleSuggestions(
  query: string,
  skills: Skill[] = [],
  manualRules: SystemRule[] = [],
  limit = 10
): SkillOrRuleMatchResult[] {
  const normQuery = normalizeCompendiumName(query);
  const seen = new Set<string>();
  const scored: Array<{ result: SkillOrRuleMatchResult; score: number }> = [];

  for (const sk of skills || []) {
    if (!sk?.name) continue;
    const key = normalizeCompendiumName(sk.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const tierBonus = sk.source === 'created' ? 40 : 25;
    const sc = scoreTextMatch(sk.name, normQuery, tierBonus);
    if (sc >= 0) {
      scored.push({ result: { kind: 'skill', item: sk }, score: sc });
    }
  }

  for (const rule of manualRules || []) {
    const title = rule?.title || '';
    if (!title.trim()) continue;
    const key = normalizeCompendiumName(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const sc = scoreTextMatch(title, normQuery, 10);
    if (sc >= 0) {
      scored.push({ result: { kind: 'rule', item: rule }, score: sc });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const nameA = a.result.kind === 'skill' ? a.result.item.name : a.result.item.title;
    const nameB = b.result.kind === 'skill' ? b.result.item.name : b.result.item.title;
    return nameA.localeCompare(nameB);
  });

  return scored.slice(0, limit).map((x) => x.result);
}

export function computeWeaponEntryForSheet(
  match: CompendiumMatchResult,
  sheetData: Pick<RangerSheetData, 'stats' | 'proficiencyBonus' | 'proficiencies'>,
  catalog?: CompendiumSearchCatalog
): {
  name: string;
  bonus: string;
  properties: string;
  description: string;
  mastery: string;
  weight: string;
} {
  const item: any = match.item || {};
  const profile = computeWeaponAttackProfile(match, sheetData, catalog);
  const mastery = normalizeWeaponMastery(profile.mastery || item.mastery);
  const masteryInfo = getWeaponMasteryInfo(mastery);

  const descParts: string[] = [];
  if (item.damage && String(item.damage).trim() && String(item.damage).trim() !== '—') {
    descParts.push(`Danno: ${String(item.damage).trim()}`);
  } else if (profile.damage) {
    descParts.push(`Danno: ${profile.damage}${profile.type ? ` ${profile.type}` : ''}`);
  }
  if (item.type && String(item.type).trim()) {
    descParts.push(String(item.type).trim());
  }
  if (masteryInfo) {
    descParts.push(`Padronanza 5e: ${masteryInfo.label} (${masteryInfo.shortEffect})`);
  }
  if (item.cost && String(item.cost).trim() && String(item.cost).trim() !== '—') {
    descParts.push(`Costo: ${String(item.cost).trim()}`);
  }
  if (item.description && String(item.description).trim()) {
    descParts.push(String(item.description).trim());
  }

  return {
    name: profile.name,
    bonus: profile.bonus,
    properties: profile.notes,
    description: descParts.join(' • '),
    mastery,
    weight: profile.weight,
  };
}

export function isQuiverItem(item: any): boolean {
  if (!item) return false;
  const name = String(item.name || '').trim().toLowerCase();
  const type = String(item.type || '').trim().toLowerCase();
  const explicitQuiverType =
    type.includes('faretr') ||
    type.includes('quiver') ||
    type.includes('custodia per quadrell') ||
    type.includes('bolt case');
  if (explicitQuiverType) return true;

  // Esclude pile di munizioni il cui nome cita la faretra tra parentesi (es. "Frecce (faretra)")
  const isAmmoStackName = /^(frecc|quadrell|proiettil|dardo|dardi|agh[io]\b|biglie|sfere|arrow|bolt|bullet|sling bullet|blowgun needle)/i.test(name);
  if (isAmmoStackName) return false;

  // Esclude tipi esplicitamente munizioni
  if (type.includes('munizion') || type.includes('ammunition')) return false;

  return (
    name.includes('faretr') ||
    name.includes('quiver') ||
    name.includes('custodia per quadrell') ||
    name.includes('bolt case')
  );
}

export function isAmmoItem(item: any): boolean {
  if (!item || isQuiverItem(item)) return false;
  const name = String(item.name || '').toLowerCase();
  const type = String(item.type || '').toLowerCase();
  return (
    type.includes('munizion') ||
    type.includes('ammunition') ||
    name.includes('frecci') ||
    name.includes('quadrell') ||
    name.includes('proiettil') ||
    name.includes('aghi da cerbottana') ||
    name.includes('ago da cerbottana') ||
    name.includes('dardo') ||
    name.includes('dardi') ||
    name.includes('arrow') ||
    name.includes('bolt') ||
    name.includes('bullet') ||
    name.includes('needle')
  );
}

function getArmoryCandidates(catalog?: CompendiumSearchCatalog): any[] {
  const merged = [
    ...(catalog?.magicWeapons || []),
    ...(catalog?.allWeapons || []),
    ...(catalog?.allItems || []).filter((it) => isAmmoItem(it) || isQuiverItem(it)),
    ...(((baseEquipment as any)?.weapons || []) as any[]),
  ];
  const seen = new Set<string>();
  const unique: any[] = [];
  for (const item of merged) {
    if (!item?.name) continue;
    const key = normalizeCompendiumName(item.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

export function searchArmoryAmmoSuggestions(
  query: string,
  catalog?: CompendiumSearchCatalog,
  limit = 12
): any[] {
  const normQuery = normalizeCompendiumName(query);
  const candidates = getArmoryCandidates(catalog).filter((item) => isAmmoItem(item));
  const scored: Array<{ item: any; score: number }> = [];
  for (const item of candidates) {
    const tierBonus = item.source === 'created' ? 40 : 15;
    const sc = scoreTextMatch(item.name, normQuery, tierBonus);
    if (sc >= 0) {
      scored.push({ item, score: sc });
    }
  }
  scored.sort((a, b) => b.score - a.score || String(a.item.name).localeCompare(String(b.item.name)));
  return scored.slice(0, limit).map((x) => x.item);
}

export function searchQuiverSuggestions(
  query: string,
  catalog?: CompendiumSearchCatalog,
  limit = 10
): any[] {
  const normQuery = normalizeCompendiumName(query);
  const candidates = getArmoryCandidates(catalog).filter((item) => isQuiverItem(item));
  const scored: Array<{ item: any; score: number }> = [];
  for (const item of candidates) {
    const tierBonus = item.source === 'created' ? 40 : 15;
    const sc = scoreTextMatch(item.name, normQuery, tierBonus);
    if (sc >= 0) {
      scored.push({ item, score: sc });
    }
  }
  scored.sort((a, b) => b.score - a.score || String(a.item.name).localeCompare(String(b.item.name)));
  return scored.slice(0, limit).map((x) => x.item);
}

function formatUnitKgPrecise(kg: number): string {
  if (!Number.isFinite(kg) || kg <= 0) return '0,025 kg';
  const rounded = Math.round(kg * 10000) / 10000;
  return `${String(rounded).replace('.', ',')} kg`;
}

export function computeAmmoEntryFromArmory(item: any): {
  name: string;
  defaultQty: number;
  unitWeight: string;
  damage: string;
  properties: string;
  description: string;
  rarity: string;
} {
  const rawName = String(item?.name || '').trim();
  const packMatch = rawName.match(/\((\d+)\)\s*$/);
  const packSize = packMatch ? Math.max(1, parseInt(packMatch[1], 10)) : 1;
  const cleanName = rawName.replace(/\s*\(\d+\)\s*$/, '').trim() || rawName;

  const props = String(item?.properties || '').trim();
  const desc = String(item?.description || '').trim();
  const explicitUnitMatch = `${props} ${desc}`.match(/(\d+(?:[.,]\d+)?)\s*kg\s*(?:cad|l'uno|ciascun|unit)/i);

  let unitWeight = '0,025 kg';
  if (explicitUnitMatch) {
    unitWeight = formatUnitKgPrecise(parseFloat(explicitUnitMatch[1].replace(',', '.')));
  } else {
    const totalWeightKg = parseWeightKg(item?.weight);
    if (totalWeightKg > 0) {
      unitWeight = formatUnitKgPrecise(totalWeightKg / packSize);
    } else if (cleanName.toLowerCase().includes('quadrell') || cleanName.toLowerCase().includes('fionda')) {
      unitWeight = '0,0375 kg';
    } else if (cleanName.toLowerCase().includes('ago') || cleanName.toLowerCase().includes('aghi')) {
      unitWeight = '0,01 kg';
    } else if (cleanName.toLowerCase().includes('dardo')) {
      unitWeight = '0,125 kg';
    }
  }

  return {
    name: cleanName,
    defaultQty: packSize > 1 ? Math.min(packSize, 20) : 1,
    unitWeight,
    damage: String(item?.damage || '').trim() === '—' ? '' : String(item?.damage || '').trim(),
    properties: props,
    description: desc,
    rarity: String(item?.rarity || 'Comune').trim(),
  };
}

export function computeQuiverDefaultsFromArmory(item: any): {
  name: string;
  position: 'back' | 'leg';
  capacity: number;
  emptyWeight: string;
  isMagicWeightless: boolean;
  notes: string;
} {
  const name = String(item?.name || 'Faretra').trim();
  const props = String(item?.properties || '').trim();
  const desc = String(item?.description || '').trim();
  const combined = `${name} ${props} ${desc}`.toLowerCase();

  const position: 'back' | 'leg' =
    combined.includes('gamba') || combined.includes('coscia') || combined.includes('leg')
      ? 'leg'
      : 'back';

  const capMatch = combined.match(/capienz\w*\s*(?:di\s*)?(\d+)|fino a\s*(\d+)/i);
  let capacity = position === 'leg' ? 10 : 20;
  if (capMatch) {
    const parsed = parseInt(capMatch[1] || capMatch[2], 10);
    if (Number.isFinite(parsed) && parsed > 0) capacity = parsed;
  } else if (combined.includes('ehlonna') || combined.includes('efficient quiver')) {
    capacity = 60;
  }

  const isMagicWeightless =
    combined.includes('peso fisso') ||
    combined.includes('ehlonna') ||
    combined.includes('extradimension') ||
    combined.includes('indipendentemente dal contenuto') ||
    combined.includes('efficient quiver');

  const rawWeightKg = parseWeightKg(item?.weight);
  const emptyWeight =
    rawWeightKg > 0
      ? formatWeightKg(rawWeightKg)
      : isMagicWeightless
        ? '1 kg'
        : position === 'leg'
          ? '0,35 kg'
          : '0,5 kg';

  return {
    name,
    position,
    capacity,
    emptyWeight,
    isMagicWeightless,
    notes: desc || props,
  };
}

