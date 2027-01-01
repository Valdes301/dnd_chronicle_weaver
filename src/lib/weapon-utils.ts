import type { Armor, MagicItem, Weapon } from '@/lib/types';
import type { RangerSheetData } from '@/lib/character-sheet-types';
import { normalizeCompendiumName } from '@/lib/utils';

export interface WeaponMasteryDefinition {
  id: string;
  label: string;
  name: string;
  englishName: string;
  aliases: string[];
  shortEffect: string;
  shortDescription: string;
  description: string;
  fullDescription: string;
  manualRuleId: string;
}

export const WEAPON_MASTERIES: WeaponMasteryDefinition[] = [
  {
    id: 'drenare',
    label: 'Drenare',
    name: 'Drenare',
    englishName: 'Sap',
    aliases: ['drenare', 'sap', 'fiaccare'],
    shortEffect: 'Il bersaglio colpito ha Svantaggio al suo prossimo tiro per colpire.',
    shortDescription: 'Il bersaglio colpito ha Svantaggio al suo prossimo tiro per colpire.',
    description:
      'Se colpisci una creatura con quest’arma, quel bersaglio subisce Svantaggio al suo prossimo tiro per colpire prima dell’inizio del tuo prossimo turno.',
    fullDescription:
      'Se colpisci una creatura con quest’arma, quel bersaglio subisce Svantaggio al suo prossimo tiro per colpire prima dell’inizio del tuo prossimo turno.',
    manualRuleId: 'sheet-mastery-drenare',
  },
  {
    id: 'graffio',
    label: 'Graffio',
    name: 'Graffio',
    englishName: 'Graze',
    aliases: ['graffio', 'graze'],
    shortEffect: 'Anche se manchi, infliggi danni pari al modificatore di caratteristica.',
    shortDescription: 'Anche se manchi, infliggi danni pari al modificatore di caratteristica.',
    description:
      'Se il tuo tiro per colpire con quest’arma manca una creatura, puoi comunque infliggere a quella creatura danni pari al modificatore della caratteristica usata per l’attacco (dello stesso tipo dell’arma).',
    fullDescription:
      'Se il tuo tiro per colpire con quest’arma manca una creatura, puoi comunque infliggere a quella creatura danni pari al modificatore della caratteristica usata per l’attacco (dello stesso tipo dell’arma).',
    manualRuleId: 'sheet-mastery-graffio',
  },
  {
    id: 'incalzare',
    label: 'Incalzare',
    name: 'Incalzare',
    englishName: 'Cleave',
    aliases: ['incalzare', 'cleave'],
    shortEffect: 'Colpendo un nemico, fai 1 attacco extra contro un’altra creatura adiacente (solo dado arma).',
    shortDescription: 'Colpendo un nemico, fai 1 attacco extra contro un’altra creatura adiacente (solo dado arma).',
    description:
      'Se colpisci una creatura con un tiro per colpire in mischia usando quest’arma, puoi effettuare 1 tiro per colpire in mischia con la stessa arma contro una seconda creatura entro 1,5 m dalla prima e entro la tua portata. Se colpisci, tiri i dadi danno dell’arma senza sommare il modificatore di caratteristica (a meno che non sia negativo). Utilizzabile una volta per turno.',
    fullDescription:
      'Se colpisci una creatura con un tiro per colpire in mischia usando quest’arma, puoi effettuare 1 tiro per colpire in mischia con la stessa arma contro una seconda creatura entro 1,5 m dalla prima e entro la tua portata. Se colpisci, tiri i dadi danno dell’arma senza sommare il modificatore di caratteristica (a meno che non sia negativo). Utilizzabile una volta per turno.',
    manualRuleId: 'sheet-mastery-incalzare',
  },
  {
    id: 'lentezza',
    label: 'Lentezza',
    name: 'Lentezza',
    englishName: 'Slow',
    aliases: ['lentezza', 'slow', 'rallentare'],
    shortEffect: 'Riduce di 3 metri la Velocità del bersaglio colpito fino al tuo prossimo turno.',
    shortDescription: 'Riduce di 3 metri la Velocità del bersaglio colpito fino al tuo prossimo turno.',
    description:
      'Se colpisci una creatura con quest’arma e le infliggi danni, puoi ridurre la sua Velocità di 3 metri fino all’inizio del tuo prossimo turno (l’effetto non è cumulabile con se stesso).',
    fullDescription:
      'Se colpisci una creatura con quest’arma e le infliggi danni, puoi ridurre la sua Velocità di 3 metri fino all’inizio del tuo prossimo turno (l’effetto non è cumulabile con se stesso).',
    manualRuleId: 'sheet-mastery-lentezza',
  },
  {
    id: 'sbilanciare',
    label: 'Sbilanciare',
    name: 'Sbilanciare',
    englishName: 'Topple',
    aliases: ['sbilanciare', 'topple'],
    shortEffect: 'Il bersaglio colpito deve superare un TS su Costituzione o cadere Prono.',
    shortDescription: 'Il bersaglio colpito deve superare un TS su Costituzione o cadere Prono.',
    description:
      'Se colpisci una creatura con quest’arma, puoi costringerla a effettuare un Tiro Salvezza su Costituzione (CD 8 + modificatore di caratteristica usato per l’attacco + Bonus di Competenza). Se fallisce, la creatura cade Prona.',
    fullDescription:
      'Se colpisci una creatura con quest’arma, puoi costringerla a effettuare un Tiro Salvezza su Costituzione (CD 8 + modificatore di caratteristica usato per l’attacco + Bonus di Competenza). Se fallisce, la creatura cade Prona.',
    manualRuleId: 'sheet-mastery-sbilanciare',
  },
  {
    id: 'scalfire',
    label: 'Scalfire',
    name: 'Scalfire',
    englishName: 'Nick',
    aliases: ['scalfire', 'nick'],
    shortEffect: 'L’attacco extra dell’arma Leggera entra nell’azione di Attacco invece dell’Azione Bonus.',
    shortDescription: 'L’attacco extra dell’arma Leggera entra nell’azione di Attacco invece dell’Azione Bonus.',
    description:
      'Quando effettui l’attacco extra concesso dalla proprietà Leggera, puoi compierlo come parte della stessa Azione di Attacco anziché spendere la tua Azione Bonus. Puoi applicare questo effetto una sola volta per turno.',
    fullDescription:
      'Quando effettui l’attacco extra concesso dalla proprietà Leggera, puoi compierlo come parte della stessa Azione di Attacco anziché spendere la tua Azione Bonus. Puoi applicare questo effetto una sola volta per turno.',
    manualRuleId: 'sheet-mastery-scalfire',
  },
  {
    id: 'spinta',
    label: 'Spinta',
    name: 'Spinta',
    englishName: 'Push',
    aliases: ['spinta', 'push'],
    shortEffect: 'Spinge una creatura Grande o inferiore fino a 3 metri lontano da te.',
    shortDescription: 'Spinge una creatura Grande o inferiore fino a 3 metri lontano da te.',
    description:
      'Se colpisci una creatura con quest’arma, puoi spingerla fino a 3 metri in linea retta lontano da te, purché sia di taglia Grande o inferiore.',
    fullDescription:
      'Se colpisci una creatura con quest’arma, puoi spingerla fino a 3 metri in linea retta lontano da te, purché sia di taglia Grande o inferiore.',
    manualRuleId: 'sheet-mastery-spinta',
  },
  {
    id: 'vessazione',
    label: 'Vessazione',
    name: 'Vessazione',
    englishName: 'Vex',
    aliases: ['vessazione', 'vex'],
    shortEffect: 'Ottieni Vantaggio al tuo prossimo attacco contro lo stesso bersaglio.',
    shortDescription: 'Ottieni Vantaggio al tuo prossimo attacco contro lo stesso bersaglio.',
    description:
      'Se colpisci una creatura con quest’arma e le infliggi danni, hai Vantaggio al tuo prossimo tiro per colpire contro quella stessa creatura prima della fine del tuo prossimo turno.',
    fullDescription:
      'Se colpisci una creatura con quest’arma e le infliggi danni, hai Vantaggio al tuo prossimo tiro per colpire contro quella stessa creatura prima della fine del tuo prossimo turno.',
    manualRuleId: 'sheet-mastery-vessazione',
  },
];

export const WEAPON_MASTERY_OPTIONS: WeaponMasteryDefinition[] = WEAPON_MASTERIES;

export function normalizeWeaponMastery(raw?: string | null): string {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean || clean === '—' || clean === '-' || clean === 'nessuna') return '';
  for (const m of WEAPON_MASTERIES) {
    if (m.aliases.some((alias) => clean === alias || clean.includes(alias))) {
      return m.name;
    }
  }
  return String(raw || '').trim();
}

export function getWeaponMasteryInfo(raw?: string | null): WeaponMasteryDefinition | undefined {
  const canonical = normalizeWeaponMastery(raw);
  if (!canonical) return undefined;
  return WEAPON_MASTERIES.find((m) => m.name.toLowerCase() === canonical.toLowerCase());
}

export function inferMasteryFromWeaponNameOrType(name?: string | null, type?: string | null, allWeapons?: Weapon[]): string {
  const combined = `${name || ''} ${type || ''}`.toLowerCase();
  if (allWeapons && allWeapons.length > 0) {
    // Prova a estrarre il tipo tra parentesi, es: "Arma (spada lunga)"
    const parenMatch = String(type || '').match(/\(([^)]+)\)/);
    const subQuery = parenMatch ? parenMatch[1].trim() : '';
    if (subQuery) {
      const subClean = stripWeaponQualifiers(subQuery);
      const found = allWeapons.find(
        (w) =>
          normalizeCompendiumName(w.name) === normalizeCompendiumName(subQuery) ||
          stripWeaponQualifiers(w.name) === subClean
      );
      if (found?.mastery) return normalizeWeaponMastery(found.mastery);
    }
    const ordered = [...allWeapons].sort((a, b) => b.name.length - a.name.length);
    for (const w of ordered) {
      const wNorm = normalizeCompendiumName(w.name);
      if (wNorm && combined.includes(wNorm) && w.mastery) {
        return normalizeWeaponMastery(w.mastery);
      }
    }
  }
  return '';
}

const QUALIFIER_TOKENS = new Set([
  'semplice',
  'semplici',
  'comune',
  'comuni',
  'base',
  'normale',
  'normali',
  'standard',
  'mischia',
  'distanza',
  'lancio',
  'guerra',
  'marziale',
  'da',
  'a',
  'di',
  'con',
  'un',
  'una',
]);

export function stripWeaponQualifiers(raw?: string | null): string {
  const norm = normalizeCompendiumName(raw)
    .replace(/[()[\],.;:/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return '';
  const tokens = norm.split(' ').filter((t) => t && !QUALIFIER_TOKENS.has(t));
  return tokens.join(' ').trim();
}

export interface CompendiumSearchCatalog {
  allWeapons?: Weapon[];
  allArmor?: Armor[];
  magicWeapons?: MagicItem[];
  magicArmor?: MagicItem[];
  allItems?: MagicItem[];
}

export type MatchedEntityKind = 'weapon' | 'armor' | 'magicWeapon' | 'magicArmor' | 'item';

export interface CompendiumMatchResult {
  kind: MatchedEntityKind;
  item: Weapon | Armor | MagicItem;
  matchedBy: 'exact' | 'normalized' | 'partial';
}

export function findBestWeaponOrItemMatch(
  query: string,
  catalog: CompendiumSearchCatalog
): CompendiumMatchResult | null {
  const normQuery = normalizeCompendiumName(query);
  if (!normQuery) return null;
  const strippedQuery = stripWeaponQualifiers(query);

  const weapons = catalog.allWeapons || [];
  const armors = catalog.allArmor || [];
  const magicWeapons = catalog.magicWeapons || [];
  const magicArmor = catalog.magicArmor || [];
  const items = catalog.allItems || [];

  const createdItems = items.filter((i) => (i as any).source === 'created');
  const createdArmorItems = createdItems.filter((i) => (i.type || '').toLowerCase().includes('armatura'));
  const createdWeaponItems = createdItems.filter((i) => (i.type || '').toLowerCase().includes('arma'));
  const baseItemsOnly = items.filter((i) => (i as any).source !== 'created');

  const enrichIfNeeded = (entry: MagicItem): MagicItem => {
    if ((entry as any).properties) return entry;
    const baseW = weapons.find((w) => normalizeCompendiumName(w.name) === normalizeCompendiumName(entry.name));
    if (baseW) {
      return {
        ...entry,
        properties: baseW.properties,
      } as MagicItem & { properties?: string };
    }
    return entry;
  };

  // 1. Corrispondenza esatta prioritaria: DB personalizzati/modificati -> Armi/Armature base -> Oggetti base
  const exactMagicWeapon = magicWeapons.find((w) => normalizeCompendiumName(w.name) === normQuery);
  if (exactMagicWeapon) return { kind: 'magicWeapon', item: enrichIfNeeded(exactMagicWeapon), matchedBy: 'exact' };

  const exactCreatedWeapon = createdWeaponItems.find((w) => normalizeCompendiumName(w.name) === normQuery);
  if (exactCreatedWeapon) return { kind: 'magicWeapon', item: enrichIfNeeded(exactCreatedWeapon), matchedBy: 'exact' };

  const exactMagicArmor = magicArmor.find((a) => normalizeCompendiumName(a.name) === normQuery);
  if (exactMagicArmor) return { kind: 'magicArmor', item: exactMagicArmor, matchedBy: 'exact' };

  const exactCreatedArmor = createdArmorItems.find((a) => normalizeCompendiumName(a.name) === normQuery);
  if (exactCreatedArmor) return { kind: 'magicArmor', item: exactCreatedArmor, matchedBy: 'exact' };

  const exactCreatedItem = createdItems.find((i) => normalizeCompendiumName(i.name) === normQuery);
  if (exactCreatedItem) return { kind: 'item', item: enrichIfNeeded(exactCreatedItem), matchedBy: 'exact' };

  const exactWeapon = weapons.find((w) => normalizeCompendiumName(w.name) === normQuery);
  if (exactWeapon) return { kind: 'weapon', item: exactWeapon, matchedBy: 'exact' };

  const exactArmor = armors.find((a) => normalizeCompendiumName(a.name) === normQuery);
  if (exactArmor) return { kind: 'armor', item: exactArmor, matchedBy: 'exact' };

  const exactItem = baseItemsOnly.find((i) => normalizeCompendiumName(i.name) === normQuery);
  if (exactItem) return { kind: 'item', item: exactItem, matchedBy: 'exact' };

  // 2. Corrispondenza senza qualificatori generici (es. "Pugnale semplice" -> "Pugnale")
  if (strippedQuery) {
    const normMagicWeapon = magicWeapons.find(
      (w) =>
        normalizeCompendiumName(w.name) === strippedQuery ||
        stripWeaponQualifiers(w.name) === strippedQuery
    );
    if (normMagicWeapon) return { kind: 'magicWeapon', item: enrichIfNeeded(normMagicWeapon), matchedBy: 'normalized' };

    const normCreatedWeapon = createdWeaponItems.find(
      (w) =>
        normalizeCompendiumName(w.name) === strippedQuery ||
        stripWeaponQualifiers(w.name) === strippedQuery
    );
    if (normCreatedWeapon) return { kind: 'magicWeapon', item: enrichIfNeeded(normCreatedWeapon), matchedBy: 'normalized' };

    const normMagicArmor = magicArmor.find(
      (a) =>
        normalizeCompendiumName(a.name) === strippedQuery ||
        stripWeaponQualifiers(a.name) === strippedQuery
    );
    if (normMagicArmor) return { kind: 'magicArmor', item: normMagicArmor, matchedBy: 'normalized' };

    const normCreatedArmor = createdArmorItems.find(
      (a) =>
        normalizeCompendiumName(a.name) === strippedQuery ||
        stripWeaponQualifiers(a.name) === strippedQuery
    );
    if (normCreatedArmor) return { kind: 'magicArmor', item: normCreatedArmor, matchedBy: 'normalized' };

    const normCreatedItem = createdItems.find(
      (i) =>
        normalizeCompendiumName(i.name) === strippedQuery ||
        stripWeaponQualifiers(i.name) === strippedQuery
    );
    if (normCreatedItem) return { kind: 'item', item: enrichIfNeeded(normCreatedItem), matchedBy: 'normalized' };

    const normWeapon = weapons.find(
      (w) =>
        normalizeCompendiumName(w.name) === strippedQuery ||
        stripWeaponQualifiers(w.name) === strippedQuery
    );
    if (normWeapon) return { kind: 'weapon', item: normWeapon, matchedBy: 'normalized' };

    const normArmor = armors.find(
      (a) =>
        normalizeCompendiumName(a.name) === strippedQuery ||
        stripWeaponQualifiers(a.name) === strippedQuery
    );
    if (normArmor) return { kind: 'armor', item: normArmor, matchedBy: 'normalized' };

    const normItem = baseItemsOnly.find(
      (i) =>
        normalizeCompendiumName(i.name) === strippedQuery ||
        stripWeaponQualifiers(i.name) === strippedQuery
    );
    if (normItem) return { kind: 'item', item: normItem, matchedBy: 'normalized' };
  }

  // 3. Corrispondenza parziale intelligente (solo per query >= 3 caratteri, con punteggio di vicinanza)
  const searchKey = strippedQuery || normQuery;
  if (searchKey.length < 3) return null;

  const scoreCandidate = (candidateName: string, tierPriority: number): number => {
    const cNorm = normalizeCompendiumName(candidateName);
    const cStrip = stripWeaponQualifiers(candidateName);
    if (!cNorm) return -1;

    // La query contiene l'intera arma base (es. "Pugnale arrugginito" -> "Pugnale")
    if (cNorm === searchKey || cStrip === searchKey) return 1000 + tierPriority;
    if (cNorm.startsWith(searchKey)) return 750 - (cNorm.length - searchKey.length) + tierPriority;
    if (searchKey.startsWith(cNorm) && cNorm.length >= 4) return 700 - (searchKey.length - cNorm.length) + tierPriority;

    const queryTokens = searchKey.split(' ').filter((t) => t.length >= 3);
    const candTokens = cNorm.split(' ').filter((t) => t.length >= 3);
    const allQueryInCand = queryTokens.length > 0 && queryTokens.every((qt) => candTokens.some((ct) => ct.startsWith(qt)));
    if (allQueryInCand) return 600 - Math.abs(cNorm.length - searchKey.length) + tierPriority;

    if (cNorm.includes(searchKey)) return 450 - (cNorm.length - searchKey.length) + tierPriority;
    if (searchKey.includes(cNorm) && cNorm.length >= 4) return 400 - (searchKey.length - cNorm.length) + tierPriority;
    return -1;
  };

  let best: { result: CompendiumMatchResult; score: number } | null = null;
  const considerList = <T extends { name: string }>(
    list: T[],
    kind: MatchedEntityKind,
    tierPriority: number,
    isMagicItem = false
  ) => {
    for (const entry of list) {
      if (!entry?.name) continue;
      const sc = scoreCandidate(entry.name, tierPriority);
      if (sc > 0 && (!best || sc > best.score)) {
        best = {
          result: { kind, item: (isMagicItem ? enrichIfNeeded(entry as any) : entry) as any, matchedBy: 'partial' },
          score: sc,
        };
      }
    }
  };

  // DB personalizzati/modificati e armi/armature base hanno priorità alta sulle varianti magiche lunghe
  considerList(magicWeapons, 'magicWeapon', 85, true);
  considerList(createdWeaponItems, 'magicWeapon', 82, true);
  considerList(weapons, 'weapon', 80);
  considerList(magicArmor, 'magicArmor', 75, true);
  considerList(createdArmorItems, 'magicArmor', 72, true);
  considerList(armors, 'armor', 70);
  considerList(createdItems, 'item', 45, true);
  considerList(baseItemsOnly, 'item', 20);

  return best ? (best as { result: CompendiumMatchResult; score: number }).result : null;
}

export function searchWeaponSuggestions(
  query: string,
  catalog: CompendiumSearchCatalog,
  limit = 10
): CompendiumMatchResult[] {
  const normQuery = normalizeCompendiumName(query);
  const strippedQuery = stripWeaponQualifiers(query);
  const weapons = catalog.allWeapons || [];
  const magicWeapons = catalog.magicWeapons || [];
  const allItems = catalog.allItems || [];
  const createdWeaponItems = allItems.filter(
    (i) => (i as any).source === 'created' && (i.type || '').toLowerCase().includes('arma')
  );
  const baseWeaponItems = allItems.filter(
    (i) => (i as any).source !== 'created' && (i.type || '').toLowerCase().includes('arma')
  );

  const enrichWeapon = (entry: MagicItem): MagicItem => {
    if ((entry as any).properties) return entry;
    const baseW = weapons.find((w) => normalizeCompendiumName(w.name) === normalizeCompendiumName(entry.name));
    return baseW ? ({ ...entry, properties: baseW.properties } as MagicItem & { properties?: string }) : entry;
  };

  const seen = new Set<string>();
  const combined: Array<{ result: CompendiumMatchResult; score: number }> = [];

  const addEntry = (item: Weapon | MagicItem, kind: MatchedEntityKind, tierBonus: number) => {
    if (!item?.name) return;
    const key = normalizeCompendiumName(item.name);
    if (!key || seen.has(key)) return;
    seen.add(key);

    if (!normQuery) {
      combined.push({ result: { kind, item, matchedBy: 'partial' }, score: tierBonus });
      return;
    }

    const cStrip = stripWeaponQualifiers(item.name);
    let score = 0;
    if (key === normQuery || cStrip === strippedQuery) score = 1000 + tierBonus;
    else if (key.startsWith(normQuery) || (strippedQuery && cStrip.startsWith(strippedQuery))) score = 700 + tierBonus;
    else if (key.includes(normQuery) || (strippedQuery && cStrip.includes(strippedQuery))) score = 450 + tierBonus;
    else if (normQuery.includes(key) && key.length >= 3) score = 350 + tierBonus;

    if (score > 0) {
      combined.push({ result: { kind, item, matchedBy: score >= 1000 ? 'exact' : 'partial' }, score });
    }
  };

  magicWeapons.forEach((w) => addEntry(enrichWeapon(w), 'magicWeapon', 65));
  createdWeaponItems.forEach((w) => addEntry(enrichWeapon(w), 'magicWeapon', 62));
  weapons.forEach((w) => addEntry(w, 'weapon', 60));
  baseWeaponItems.forEach((w) => addEntry(w, 'magicWeapon', 20));

  combined.sort((a, b) => b.score - a.score || a.result.item.name.localeCompare(b.result.item.name));
  return combined.slice(0, limit).map((x) => x.result);
}

export interface AutoFilledAttackProfile {
  name: string;
  bonus: string;
  damage: string;
  type: string;
  notes: string;
  mastery: string;
  weight: string;
}

function abilityMod(score: number): number {
  return Math.floor(((Number(score) || 10) - 10) / 2);
}

function formatSigned(val: number): string {
  return val >= 0 ? `+${val}` : `${val}`;
}

function capitalizeDamageType(raw: string): string {
  const clean = raw.trim();
  if (!clean) return 'Perforante';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function computeWeaponAttackProfile(
  match: CompendiumMatchResult,
  sheetData: Pick<RangerSheetData, 'stats' | 'proficiencyBonus' | 'proficiencies'>,
  catalog?: CompendiumSearchCatalog
): AutoFilledAttackProfile {
  const item: any = match.item || {};
  const name = String(item.name || '').trim();
  const typeStr = String(item.type || '').toLowerCase();
  const propStr = String(item.properties || '').toLowerCase();
  const descStr = String(item.description || '').toLowerCase();
  const combined = `${name.toLowerCase()} ${typeStr} ${propStr} ${descStr}`;

  const strMod = abilityMod(sheetData?.stats?.strength ?? 10);
  const dexMod = abilityMod(sheetData?.stats?.dexterity ?? 10);
  const pb = Number(sheetData?.proficiencyBonus ?? 2) || 2;

  const isRanged =
    typeStr.includes('a distanza') ||
    propStr.includes('munizioni') ||
    /\b(arco|balestra|fionda|cerbottana|pistola|moschetto|fucile)\b/i.test(combined);
  const isFinesse = propStr.includes('accurata') || /\b(pugnale|stocco|scimitarra|spada corta|frusta|dardo)\b/i.test(combined);

  const chosenAbilityMod = isFinesse
    ? Math.max(strMod, dexMod)
    : isRanged
      ? dexMod
      : strMod;

  // Competenza arma
  const profSimple = sheetData?.proficiencies?.weapons?.simple ?? true;
  const profMartial = sheetData?.proficiencies?.weapons?.martial ?? true;
  let isProficient = true;
  if (typeStr.includes('semplice') && !profSimple) isProficient = false;
  if ((typeStr.includes('guerra') || typeStr.includes('marziale')) && !profMartial) isProficient = false;

  // Eventuale bonus magico +1/+2/+3
  let magicBonus = 0;
  const nameBonusMatch = name.match(/\+\s*(\d+)/);
  if (nameBonusMatch) {
    magicBonus = parseInt(nameBonusMatch[1], 10) || 0;
  } else {
    const descBonusMatch = descStr.match(/bonus\s+di\s+\+\s*(\d+)\s+ai\s+tiri\s+per\s+colpire/);
    if (descBonusMatch) magicBonus = parseInt(descBonusMatch[1], 10) || 0;
  }

  const totalAttackBonus = chosenAbilityMod + (isProficient ? pb : 0) + magicBonus;

  // Parsing danno & tipo danno
  const rawDamage = String(item.damage || '').trim();
  let formattedDamage = '1d6';
  let damageType = 'Tagliente';

  if (rawDamage && rawDamage !== '—') {
    const singleDiceMatch = rawDamage.match(/^(\d*d\d+|\d+)(?:\s*([+-]\s*\d+))?\s+([a-zàèéìòùA-ZÀÈÉÌÒÙ]+)$/i);
    if (singleDiceMatch) {
      const dicePart = singleDiceMatch[1];
      const existingFlat = singleDiceMatch[2] ? parseInt(singleDiceMatch[2].replace(/\s+/g, ''), 10) : 0;
      const totalMod = chosenAbilityMod + existingFlat;
      formattedDamage = totalMod === 0 ? dicePart : `${dicePart}${formatSigned(totalMod)}`;
      damageType = capitalizeDamageType(singleDiceMatch[3]);
    } else {
      const leadDiceMatch = rawDamage.match(/^(\d+d\d+)(\s*\+\s*\d+d\d+.*)$/i);
      if (leadDiceMatch) {
        const modSuffix = chosenAbilityMod !== 0 ? formatSigned(chosenAbilityMod) : '';
        formattedDamage = `${leadDiceMatch[1]}${modSuffix} ${leadDiceMatch[2].trim()}`.trim();
        const typeMatch = rawDamage.match(/\b(tagliente|perforante|contundente|fuoco|freddo|fulmine|acido|veleno|necrotico|radioso|psichico|forza|tuono)\b/i);
        damageType = typeMatch ? capitalizeDamageType(typeMatch[1]) : 'Speciale';
      } else {
        formattedDamage = rawDamage;
        const typeMatch = rawDamage.match(/\b(tagliente|perforante|contundente|fuoco|freddo|fulmine|acido|veleno|necrotico|radioso|psichico|forza|tuono)\b/i);
        damageType = typeMatch ? capitalizeDamageType(typeMatch[1]) : '';
      }
    }
  }

  // Note / Proprietà
  const noteParts: string[] = [];
  if (item.properties && String(item.properties).trim() !== '—') {
    noteParts.push(String(item.properties).trim());
  } else if (item.description) {
    const propLineMatch = String(item.description).match(/Propriet[àa]:\s*([^\n\r]+)/i);
    if (propLineMatch && propLineMatch[1].trim() && propLineMatch[1].trim() !== '—') {
      noteParts.push(propLineMatch[1].trim());
    }
  }
  if (item.attunement && String(item.attunement).toLowerCase().startsWith('s')) {
    noteParts.push('Richiede Sintonia');
  }

  // Padronanza 5e
  let mastery = normalizeWeaponMastery(item.mastery);
  if (!mastery && catalog?.allWeapons) {
    mastery = inferMasteryFromWeaponNameOrType(name, item.type, catalog.allWeapons);
  }

  // Peso in Kg (con fallback all'arma base se arma magica senza peso)
  let weight = String(item.weight || '').trim();
  if ((!weight || weight === '—') && catalog?.allWeapons) {
    const parenMatch = String(item.type || '').match(/\(([^)]+)\)/);
    const baseSub = parenMatch ? parenMatch[1].trim() : '';
    const baseRef = catalog.allWeapons.find(
      (w) =>
        (baseSub && normalizeCompendiumName(w.name) === normalizeCompendiumName(baseSub)) ||
        combined.includes(normalizeCompendiumName(w.name))
    );
    if (baseRef?.weight) weight = baseRef.weight;
  }

  return {
    name,
    bonus: formatSigned(totalAttackBonus),
    damage: formattedDamage,
    type: damageType,
    notes: noteParts.join(' • '),
    mastery,
    weight,
  };
}

// =========================================================================
// GESTIONE PESI (KG) E CAPACITÀ DI TRASPORTO 5E
// =========================================================================

export function parseWeightKg(raw?: string | number | null): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  }
  const str = String(raw ?? '').trim().toLowerCase();
  if (!str || str === '—' || str === '-' || str === 'n/d' || str === 'nessuno') return 0;
  const cleaned = str.replace(/kg/gi, '').replace(/\s+/g, '').replace(',', '.');
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function formatWeightKg(kg: number, includeUnit = true): string {
  const safe = Number.isFinite(kg) && kg > 0 ? kg : 0;
  const rounded = Math.round(safe * 100) / 100;
  const formatted = rounded.toLocaleString('it-IT', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return includeUnit ? `${formatted} kg` : formatted;
}

export function resolveItemWeightKg(
  name: string | undefined | null,
  explicitWeight: string | number | undefined | null,
  catalog?: CompendiumSearchCatalog
): number {
  const explicit = parseWeightKg(explicitWeight);
  if (explicit > 0) return explicit;
  if (!name || !String(name).trim() || !catalog) return 0;
  const matched = findBestWeaponOrItemMatch(String(name), catalog);
  if (!matched) return 0;
  const itemWeight = parseWeightKg((matched.item as any)?.weight);
  if (itemWeight > 0) return itemWeight;

  // Fallback peso base per armi/armature magiche senza campo esplicito
  if (matched.kind === 'magicWeapon' && catalog.allWeapons) {
    const parenMatch = String((matched.item as any)?.type || '').match(/\(([^)]+)\)/);
    const sub = parenMatch ? parenMatch[1].trim() : '';
    const ref = catalog.allWeapons.find(
      (w) =>
        (sub && normalizeCompendiumName(w.name) === normalizeCompendiumName(sub)) ||
        normalizeCompendiumName(matched.item.name).includes(normalizeCompendiumName(w.name))
    );
    if (ref) return parseWeightKg(ref.weight);
  }
  if (matched.kind === 'magicArmor' && catalog.allArmor) {
    const parenMatch = String((matched.item as any)?.type || '').match(/\(([^)]+)\)/);
    const sub = parenMatch ? parenMatch[1].trim() : '';
    const ref = catalog.allArmor.find(
      (a) =>
        (sub && normalizeCompendiumName(a.name).includes(normalizeCompendiumName(sub))) ||
        normalizeCompendiumName(matched.item.name).includes(normalizeCompendiumName(a.name))
    );
    if (ref) return parseWeightKg(ref.weight);
  }
  return 0;
}

export function computeCarryingCapacityKg(
  strengthScore: number,
  size?: string | null,
  bonusKg?: number | null
): number {
  const str = Math.max(1, Number(strengthScore) || 10);
  // Regola ufficiale PHB D&D 5e italiano: Forza × 7,5 kg
  let capacity = str * 7.5;
  const sizeLow = String(size || 'media').trim().toLowerCase();
  if (sizeLow.includes('minuscol') || sizeLow.includes('tiny')) capacity *= 0.5;
  else if (sizeLow.includes('grand') || sizeLow.includes('large')) capacity *= 2;
  else if (sizeLow.includes('enorm') || sizeLow.includes('huge')) capacity *= 4;
  else if (sizeLow.includes('mastodont') || sizeLow.includes('gargant')) capacity *= 8;

  const extra = Number(bonusKg) || 0;
  return Math.max(0, Math.round((capacity + extra) * 100) / 100);
}

export interface WeightBreakdownSummary {
  totalKg: number;
  capacityKg: number;
  ratio: number;
  isOverloaded: boolean;
  isHeavilyEncumbered: boolean;
  totalCoinsCount: number;
  categories: {
    weaponsKg: number;
    quiversKg: number;
    armorKg: number;
    wornKg: number;
    backpackKg: number;
    consumablesKg: number;
    coinsKg: number;
  };
}

export function computeSheetTotalWeightBreakdown(
  sheet: Pick<
    RangerSheetData,
    | 'stats'
    | 'header'
    | 'attacks'
    | 'weapons'
    | 'quivers'
    | 'armorDetails'
    | 'wornEquipment'
    | 'extraWornSlots'
    | 'backpack'
    | 'consumables'
    | 'treasure'
    | 'includeCoinsInWeight'
    | 'carryingCapacityBonusKg'
  >,
  catalog?: CompendiumSearchCatalog
): WeightBreakdownSummary {
  let weaponsKg = 0;
  const seenAttackNames = new Set<string>();
  for (const atk of sheet.attacks || []) {
    if (!atk?.name?.trim()) continue;
    seenAttackNames.add(normalizeCompendiumName(atk.name));
    weaponsKg += resolveItemWeightKg(atk.name, atk.weight, catalog);
  }
  for (const wp of sheet.weapons || []) {
    if (!wp?.name?.trim()) continue;
    if (seenAttackNames.has(normalizeCompendiumName(wp.name))) continue;
    weaponsKg += resolveItemWeightKg(wp.name, wp.weight, catalog);
  }

  let armorKg = 0;
  if (sheet.armorDetails?.name?.trim()) {
    armorKg += resolveItemWeightKg(sheet.armorDetails.name, sheet.armorDetails.weight, catalog);
  }

  let wornKg = 0;
  const worn = sheet.wornEquipment || ({} as any);
  const seenWornKeys = new Set<string>();
  for (const [key, slot] of Object.entries(worn)) {
    if (!slot || typeof slot !== 'object') continue;
    if (seenWornKeys.has(key)) continue;
    seenWornKeys.add(key);
    const sName = String((slot as any).name || '').trim();
    if (!sName) continue;
    wornKg += resolveItemWeightKg(sName, (slot as any).weight, catalog);
  }
  for (const extra of sheet.extraWornSlots || []) {
    const sName = String(extra?.name || '').trim();
    if (!sName) continue;
    wornKg += resolveItemWeightKg(sName, extra?.weight, catalog);
  }

  let backpackKg = 0;
  for (const bp of sheet.backpack || []) {
    if (!bp?.name?.trim()) continue;
    const qty = Math.max(0, Number(bp.quantity ?? bp.qty ?? 1) || 0);
    if (qty <= 0) continue;
    const unitKg = resolveItemWeightKg(bp.name, bp.weight, catalog);
    backpackKg += unitKg * qty;
  }

  let consumablesKg = 0;
  for (const cons of sheet.consumables || []) {
    if (!cons?.name?.trim()) continue;
    const qty = Math.max(0, Number(cons.quantity ?? cons.qty ?? 1) || 0);
    if (qty <= 0) continue;
    const unitKg = resolveItemWeightKg(cons.name, cons.weight, catalog);
    consumablesKg += unitKg * qty;
  }

  let quiversKg = 0;
  for (const qv of sheet.quivers || []) {
    if (!qv) continue;
    const baseKg = qv.countedInBackpack
      ? 0
      : resolveItemWeightKg(qv.name, qv.emptyWeight, catalog);
    let ammoKg = 0;
    if (!qv.isMagicWeightless) {
      for (const a of qv.ammo || []) {
        const qty = Math.max(0, Number(a.quantity) || 0);
        if (qty <= 0) continue;
        const explicitUnit = parseWeightKg(a.unitWeight);
        if (explicitUnit > 0) {
          ammoKg += explicitUnit * qty;
        } else if (a.name?.trim()) {
          const fallbackKg = resolveItemWeightKg(a.name, undefined, catalog);
          const packMatch = a.name.match(/\((\d+)\)/);
          const packSize = packMatch ? Math.max(1, parseInt(packMatch[1], 10)) : 1;
          ammoKg += (fallbackKg / packSize) * qty;
        }
      }
    }
    quiversKg += baseKg + ammoKg;
  }

  const tr = sheet.treasure || { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
  const totalCoinsCount =
    Math.max(0, Number(tr.cp) || 0) +
    Math.max(0, Number(tr.sp) || 0) +
    Math.max(0, Number(tr.ep) || 0) +
    Math.max(0, Number(tr.gp) || 0) +
    Math.max(0, Number(tr.pp) || 0);
  // 100 monete = 1 kg (regola PHB italiano)
  const rawCoinsKg = totalCoinsCount / 100;
  const coinsKg = sheet.includeCoinsInWeight !== false ? rawCoinsKg : 0;

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const wR = round2(weaponsKg);
  const qR = round2(quiversKg);
  const aR = round2(armorKg);
  const wrR = round2(wornKg);
  const bR = round2(backpackKg);
  const cR = round2(consumablesKg);
  const mR = round2(coinsKg);

  const totalKg = round2(wR + qR + aR + wrR + bR + cR + mR);
  const capacityKg = computeCarryingCapacityKg(
    sheet.stats?.strength ?? 10,
    sheet.header?.size,
    sheet.carryingCapacityBonusKg
  );
  const ratio = capacityKg > 0 ? totalKg / capacityKg : 0;

  return {
    totalKg,
    capacityKg,
    ratio,
    isOverloaded: capacityKg > 0 && totalKg > capacityKg,
    isHeavilyEncumbered: capacityKg > 0 && totalKg > capacityKg * 0.666,
    totalCoinsCount,
    categories: {
      weaponsKg: wR,
      quiversKg: qR,
      armorKg: aR,
      wornKg: wrR,
      backpackKg: bR,
      consumablesKg: cR,
      coinsKg: mR,
    },
  };
}
