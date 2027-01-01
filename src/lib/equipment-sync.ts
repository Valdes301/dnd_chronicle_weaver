import baseEquipment from '@/lib/dnd-data/equipment.json';
import { calcProficiencyBonus, type RangerSheetData } from '@/lib/character-sheet-types';
import {
  computeAmmoEntryFromArmory,
  computeArmorDetailsFromMatch,
  computeQuiverDefaultsFromArmory,
  computeWeaponEntryForSheet,
  formatItemForConsumable,
  formatItemForWorn,
  isAmmoItem,
  isQuiverItem,
} from '@/lib/compendium-search';
import type { Armor, CharacterBackpackItem, MagicItem, Weapon } from '@/lib/types';
import { normalizeCompendiumName } from '@/lib/utils';
import {
  computeWeaponAttackProfile,
  normalizeWeaponMastery,
  type CompendiumSearchCatalog,
} from '@/lib/weapon-utils';

export interface SyncableItemDetails {
  name: string;
  type: string;
  rarity: string;
  attunement: string;
  cost: string;
  damage: string;
  armorClass: string;
  properties: string;
  hasExplicitProperties: boolean;
  strength: string;
  stealth: string;
  weight: string;
  hasExplicitWeight: boolean;
  mastery: string;
  hasExplicitMastery: boolean;
  charges: string;
  hasExplicitCharges: boolean;
  description: string;
  techType: string;
  imageUrl?: string | null;
  category?: CharacterBackpackItem['category'];
}

function getDefaultBaseCatalog(): CompendiumSearchCatalog {
  return {
    allWeapons: ((baseEquipment as any)?.weapons || []) as Weapon[],
    allArmor: ((baseEquipment as any)?.armor || []) as Armor[],
    allItems: ((baseEquipment as any)?.items || []) as MagicItem[],
  };
}

function stripPackSuffix(raw?: string | null): string {
  return String(raw || '')
    .replace(/\s*\(\d+\)\s*$/, '')
    .trim();
}

function extractLineValue(desc: string, regex: RegExp): string {
  if (!desc) return '';
  const m = desc.match(regex);
  if (!m || !m[1]) return '';
  const v = m[1].trim();
  return v === '—' || v === '-' ? '' : v;
}

function buildMatchKeys(currentName?: string | null, previousName?: string | null): Set<string> {
  const keys = new Set<string>();
  const n1 = normalizeCompendiumName(currentName);
  const n2 = normalizeCompendiumName(previousName);
  if (n1) keys.add(n1);
  if (n2) keys.add(n2);
  return keys;
}

function buildAmmoMatchKeys(currentName?: string | null, previousName?: string | null): Set<string> {
  const keys = buildMatchKeys(currentName, previousName);
  const s1 = normalizeCompendiumName(stripPackSuffix(currentName));
  const s2 = normalizeCompendiumName(stripPackSuffix(previousName));
  if (s1) keys.add(s1);
  if (s2) keys.add(s2);
  return keys;
}

function matchesNameKey(candidate?: string | null, keys?: Set<string>): boolean {
  if (!candidate || !keys || keys.size === 0) return false;
  const norm = normalizeCompendiumName(candidate);
  return Boolean(norm && keys.has(norm));
}

function matchesAmmoNameKey(candidate?: string | null, keys?: Set<string>): boolean {
  if (!candidate || !keys || keys.size === 0) return false;
  const norm = normalizeCompendiumName(candidate);
  const stripped = normalizeCompendiumName(stripPackSuffix(candidate));
  return Boolean((norm && keys.has(norm)) || (stripped && keys.has(stripped)));
}

function parseAcSuggestionFromString(rawAc: string | undefined | null, dexMod: number): number | null {
  const clean = String(rawAc || '').trim();
  if (!clean) return null;
  const low = clean.toLowerCase();
  const baseMatch = clean.match(/(?:CA\s*)?(\d{2})/i);
  if (baseMatch) {
    const base = parseInt(baseMatch[1], 10);
    if (low.includes('max 2')) return base + Math.min(2, dexMod);
    if (low.includes('des')) return base + dexMod;
    return base;
  }
  const plusMatch = clean.match(/\+\s*(\d+)/);
  if (plusMatch) {
    return parseInt(plusMatch[1], 10) || null;
  }
  return null;
}

function inferWeaponTypeFallback(
  name: string,
  explicitType: string,
  properties: string,
  catalog?: CompendiumSearchCatalog
): string {
  if (explicitType) return explicitType;
  const allWeapons = catalog?.allWeapons || getDefaultBaseCatalog().allWeapons || [];
  const norm = normalizeCompendiumName(name);
  const base = allWeapons.find((w) => normalizeCompendiumName(w.name) === norm);
  if (base?.type) return base.type;
  const propLow = properties.toLowerCase();
  const nameLow = name.toLowerCase();
  if (
    propLow.includes('munizioni') ||
    /\b(arco|balestra|fionda|cerbottana|pistola|moschetto|fucile)\b/i.test(nameLow)
  ) {
    return 'Arma a Distanza';
  }
  return 'Arma';
}

export function extractSyncableItemDetails(
  rawItem: any,
  catalog?: CompendiumSearchCatalog,
  previousName?: string
): SyncableItemDetails {
  const effCatalog = catalog || getDefaultBaseCatalog();
  const name = String(rawItem?.name || '').trim();
  const description = String(rawItem?.description || '').trim();
  const explicitType = String(rawItem?.type || '').trim();
  const propFromDesc = extractLineValue(description, /(?:Propriet[àa]|Properties)\s*:\s*([^\n\r]+)/i);
  const hasExplicitProperties =
    rawItem?.properties !== undefined && rawItem?.properties !== null;
  let properties = hasExplicitProperties
    ? String(rawItem.properties || '').trim()
    : propFromDesc;

  if (!properties && !hasExplicitProperties) {
    const baseW = (effCatalog.allWeapons || []).find(
      (w) =>
        normalizeCompendiumName(w.name) === normalizeCompendiumName(name) ||
        (previousName && normalizeCompendiumName(w.name) === normalizeCompendiumName(previousName))
    );
    if (baseW?.properties && baseW.properties !== '—') {
      properties = String(baseW.properties).trim();
    }
  }
  if (properties === '—') properties = '';

  const categoryHint = String(rawItem?.category || '').trim().toLowerCase();
  const typeOrCategory =
    explicitType ||
    (categoryHint === 'weapon'
      ? inferWeaponTypeFallback(name, '', properties, effCatalog)
      : categoryHint === 'armor'
        ? 'Armatura'
        : categoryHint === 'consumable'
          ? 'Pozione / Consumabile'
          : categoryHint === 'magic'
            ? 'Oggetto Meraviglioso'
            : '');

  const typeLow = typeOrCategory.toLowerCase();
  const rawDamage = String(rawItem?.damage || '').trim();
  const rawArmorClass = String(rawItem?.armorClass || '').trim();
  const descAc = extractLineValue(
    description,
    /(?:Classe Armatura|CA)\s*:\s*([^\n\r]+)/i
  );
  const isArmorLike =
    typeLow.includes('armatur') ||
    typeLow.includes('scud') ||
    typeLow.includes('armor') ||
    typeLow.includes('shield') ||
    Boolean(rawArmorClass) ||
    rawItem?.techType === 'defense';

  const armorClass =
    rawArmorClass || (isArmorLike ? rawDamage || descAc : descAc);
  const damage =
    rawDamage && rawDamage !== '—'
      ? rawDamage
      : !isArmorLike
        ? extractLineValue(description, /(?:Danno|Damage)\s*:\s*([^\n\r]+)/i)
        : '';

  const hasExplicitWeight =
    rawItem?.weight !== undefined && rawItem?.weight !== null;
  const weightFromDesc = extractLineValue(description, /Peso\s*:\s*([^\n\r]+)/i);
  const weight = hasExplicitWeight
    ? String(rawItem.weight || '').trim()
    : weightFromDesc;

  const hasExplicitMastery =
    rawItem?.mastery !== undefined && rawItem?.mastery !== null;
  const masteryFromDesc = extractLineValue(
    description,
    /Padronanza(?:\s*5e)?\s*:\s*([^\n\r•(]+)/i
  );
  const mastery = hasExplicitMastery
    ? normalizeWeaponMastery(rawItem.mastery)
    : normalizeWeaponMastery(masteryFromDesc);

  const hasExplicitCharges =
    rawItem?.charges !== undefined && rawItem?.charges !== null;
  const charges = hasExplicitCharges ? String(rawItem.charges || '').trim() : '';

  const strength =
    String(rawItem?.strength || '').trim() ||
    extractLineValue(description, /Forza(?:\s*Richiesta)?\s*:\s*([^\n\r]+)/i);
  const stealth =
    String(rawItem?.stealth || '').trim() ||
    extractLineValue(description, /Furtivit[àa]\s*:\s*([^\n\r]+)/i);

  const attunement =
    typeof rawItem?.attunement === 'boolean'
      ? rawItem.attunement
        ? 'Sì'
        : 'No'
      : String(rawItem?.attunement || 'No').trim();

  return {
    name,
    type: typeOrCategory,
    rarity: String(rawItem?.rarity || 'Comune').trim(),
    attunement,
    cost: String(rawItem?.cost || '').trim(),
    damage: damage === '—' ? '' : damage,
    armorClass: armorClass === '—' ? '' : armorClass,
    properties,
    hasExplicitProperties: hasExplicitProperties || Boolean(propFromDesc),
    strength,
    stealth,
    weight: weight === '—' ? '' : weight,
    hasExplicitWeight,
    mastery,
    hasExplicitMastery: hasExplicitMastery || Boolean(masteryFromDesc),
    charges,
    hasExplicitCharges,
    description,
    techType: String(rawItem?.techType || 'none'),
    imageUrl: rawItem?.imageUrl ?? null,
    category: rawItem?.category,
  };
}

function classifyRole(details: SyncableItemDetails) {
  const typeLow = details.type.toLowerCase();
  const isQuiver = isQuiverItem(details);
  const isAmmo = !isQuiver && isAmmoItem(details);
  const isArmor =
    typeLow.includes('armatur') ||
    typeLow.includes('scud') ||
    typeLow.includes('armor') ||
    typeLow.includes('shield') ||
    Boolean(details.armorClass) ||
    (details.techType === 'defense' && !typeLow.includes('arma'));
  const isWeapon =
    !isArmor &&
    !isAmmo &&
    !isQuiver &&
    (/\barma\b|weapons?/i.test(typeLow) ||
      details.techType === 'damage' ||
      details.category === 'weapon' ||
      Boolean(details.damage));
  return { isQuiver, isAmmo, isArmor, isWeapon };
}

function inferBackpackCategory(details: SyncableItemDetails, currentCategory?: string): CharacterBackpackItem['category'] {
  const role = classifyRole(details);
  if (role.isWeapon) return 'weapon';
  if (role.isArmor) return 'armor';
  const typeLow = details.type.toLowerCase();
  if (/(pozion|pergam|consumabil|elixir|antidot|ration|torci|bomba)/i.test(typeLow)) {
    return 'consumable';
  }
  if (currentCategory === 'weapon' || currentCategory === 'armor' || currentCategory === 'consumable' || currentCategory === 'magic' || currentCategory === 'gear') {
    return currentCategory;
  }
  if (details.rarity && details.rarity.toLowerCase() !== 'comune') return 'magic';
  return 'gear';
}

/**
 * Propaga la modifica di un oggetto/arma/armatura del Compendio a una riga di CharacterBackpackItem.
 * Ritorna i campi aggiornati se ci sono differenze, altrimenti null.
 */
export function propagateItemEditToBackpackRow(
  row: CharacterBackpackItem,
  editedItem: any,
  previousName?: string,
  catalog?: CompendiumSearchCatalog
): CharacterBackpackItem | null {
  if (!row?.name) return null;
  const keys = buildMatchKeys(editedItem?.name, previousName);
  if (!matchesNameKey(row.name, keys)) return null;

  const details = extractSyncableItemDetails(editedItem, catalog, previousName);
  const nextName = details.name || row.name;
  const nextCategory = inferBackpackCategory(details, row.category);
  const nextRarity = details.rarity || row.rarity || null;
  const nextCost = details.cost && details.cost !== 'N/D' ? details.cost : (row.cost ?? null);
  const nextDamage = details.damage || details.armorClass || null;
  const nextProperties = details.hasExplicitProperties ? (details.properties || null) : (row.properties ?? null);
  const nextWeight = details.hasExplicitWeight ? (details.weight || null) : (details.weight || row.weight || null);
  const nextMastery = details.hasExplicitMastery ? (details.mastery || null) : (details.mastery || row.mastery || null);
  const nextDescription = details.description !== '' ? details.description : (row.description ?? null);
  const nextImageUrl =
    editedItem?.imageUrl !== undefined ? (editedItem.imageUrl || null) : (row.imageUrl ?? null);

  const updated: CharacterBackpackItem = {
    ...row,
    name: nextName,
    category: nextCategory,
    rarity: nextRarity,
    cost: nextCost,
    damage: nextDamage,
    properties: nextProperties,
    weight: nextWeight,
    mastery: nextMastery,
    description: nextDescription,
    imageUrl: nextImageUrl,
  };

  const changed =
    updated.name !== row.name ||
    updated.category !== row.category ||
    (updated.rarity ?? null) !== (row.rarity ?? null) ||
    (updated.cost ?? null) !== (row.cost ?? null) ||
    (updated.damage ?? null) !== (row.damage ?? null) ||
    (updated.properties ?? null) !== (row.properties ?? null) ||
    (updated.weight ?? null) !== (row.weight ?? null) ||
    (updated.mastery ?? null) !== (row.mastery ?? null) ||
    (updated.description ?? null) !== (row.description ?? null) ||
    (updated.imageUrl ?? null) !== (row.imageUrl ?? null);

  return changed ? updated : null;
}

function applyItemDetailsToSheetData(
  sheetData: RangerSheetData,
  details: SyncableItemDetails,
  options: {
    previousName?: string;
    backpackItemId?: string;
    syncBackpackQty?: number;
    catalog?: CompendiumSearchCatalog;
  } = {}
): RangerSheetData | null {
  if (!sheetData || !details.name) return null;

  const effCatalog = options.catalog || getDefaultBaseCatalog();
  const keys = buildMatchKeys(details.name, options.previousName);
  const ammoKeys = buildAmmoMatchKeys(details.name, options.previousName);
  const bpId = options.backpackItemId;
  const role = classifyRole(details);

  const matchesRow = (rowName?: string | null, rowBpId?: string | null) => {
    if (bpId && rowBpId === bpId) return true;
    if (bpId && rowBpId && rowBpId !== bpId) return false;
    return matchesNameKey(rowName, keys);
  };

  const dexMod = Math.floor(((Number(sheetData.stats?.dexterity) || 10) - 10) / 2);
  const pb =
    Number(sheetData.proficiencyBonus) ||
    calcProficiencyBonus(Number(sheetData.header?.level) || 1);
  const sheetStats = {
    stats: sheetData.stats || {
      strength: 10,
      dexterity: 10,
      constitution: 10,
      intelligence: 10,
      wisdom: 10,
      charisma: 10,
    },
    proficiencyBonus: pb,
    proficiencies: sheetData.proficiencies,
  };

  const weaponTypeForCalc = inferWeaponTypeFallback(
    details.name,
    details.type,
    details.properties,
    effCatalog
  );
  const synthWeaponItem = {
    name: details.name,
    type: weaponTypeForCalc,
    rarity: details.rarity,
    attunement: details.attunement,
    cost: details.cost,
    damage: details.damage,
    properties: details.properties,
    weight: details.weight,
    mastery: details.mastery,
    description: details.description,
  };
  const weaponMatchKind = role.isWeapon ? 'magicWeapon' : role.isArmor ? 'magicArmor' : 'item';
  const weaponProfile = computeWeaponAttackProfile(
    { kind: weaponMatchKind, item: synthWeaponItem as any, matchedBy: 'exact' },
    sheetStats,
    effCatalog
  );
  const weaponEntry = computeWeaponEntryForSheet(
    { kind: weaponMatchKind, item: synthWeaponItem as any, matchedBy: 'exact' },
    sheetStats,
    effCatalog
  );

  const armorMatchItem = {
    name: details.name,
    type: details.type || 'Armatura',
    rarity: details.rarity,
    cost: details.cost,
    armorClass: details.armorClass,
    strength: details.strength,
    stealth: details.stealth,
    weight: details.weight,
    description: details.description,
  };
  const armorCalc = computeArmorDetailsFromMatch(
    { kind: 'magicArmor', item: armorMatchItem as any, matchedBy: 'exact' },
    dexMod
  );

  const wornCalc = formatItemForWorn({
    kind: role.isArmor ? 'magicArmor' : role.isWeapon ? 'magicWeapon' : 'item',
    item: synthWeaponItem as any,
    matchedBy: 'exact',
  });
  const consCalc = formatItemForConsumable({
    kind: 'item',
    item: synthWeaponItem as any,
    matchedBy: 'exact',
  });
  const quiverCalc = role.isQuiver ? computeQuiverDefaultsFromArmory(synthWeaponItem) : null;
  const ammoCalc = role.isAmmo ? computeAmmoEntryFromArmory(synthWeaponItem) : null;

  let changed = false;

  // 1. Attacks
  const nextAttacks = (sheetData.attacks || []).map((atk) => {
    if (!matchesRow(atk.name, atk.backpackItemId)) return atk;
    const nextAtk = {
      ...atk,
      ...(bpId ? { backpackItemId: bpId } : {}),
      name: weaponProfile.name || details.name,
      bonus: weaponProfile.bonus,
      damage: details.damage ? weaponProfile.damage : atk.damage,
      type: details.damage ? weaponProfile.type : atk.type,
      notes:
        details.hasExplicitProperties || details.attunement
          ? weaponProfile.notes
          : weaponProfile.notes || atk.notes,
      mastery: details.hasExplicitMastery
        ? weaponProfile.mastery
        : weaponProfile.mastery || atk.mastery || '',
      weight: details.hasExplicitWeight
        ? details.weight || weaponProfile.weight
        : details.weight || weaponProfile.weight || atk.weight || '',
    };
    if (JSON.stringify(nextAtk) !== JSON.stringify(atk)) {
      changed = true;
      return nextAtk;
    }
    return atk;
  });

  // 2. Weapons
  const nextWeapons = (sheetData.weapons || []).map((wp) => {
    if (!matchesRow(wp.name, (wp as any).backpackItemId)) return wp;
    const nextWp = {
      ...wp,
      ...(bpId ? { backpackItemId: bpId } : {}),
      name: weaponEntry.name || details.name,
      bonus: weaponEntry.bonus,
      properties:
        details.hasExplicitProperties || details.attunement
          ? weaponEntry.properties
          : weaponEntry.properties || wp.properties,
      description: weaponEntry.description || wp.description,
      mastery: details.hasExplicitMastery
        ? weaponEntry.mastery
        : weaponEntry.mastery || wp.mastery || '',
      weight: details.hasExplicitWeight
        ? details.weight || weaponEntry.weight
        : details.weight || weaponEntry.weight || wp.weight || '',
    };
    if (JSON.stringify(nextWp) !== JSON.stringify(wp)) {
      changed = true;
      return nextWp;
    }
    return wp;
  });

  // 3. ArmorDetails + ArmorClass delta + Armors[]
  let nextArmorDetails = sheetData.armorDetails;
  let nextArmorClass = sheetData.armorClass;
  if (
    sheetData.armorDetails &&
    matchesRow(sheetData.armorDetails.name, sheetData.armorDetails.backpackItemId)
  ) {
    const prevSuggestedAc = parseAcSuggestionFromString(sheetData.armorDetails.bonus, dexMod);
    const updatedArmorDetails = {
      ...sheetData.armorDetails,
      ...(bpId ? { backpackItemId: bpId } : {}),
      name: armorCalc.name || details.name,
      bonus: armorCalc.bonus || sheetData.armorDetails.bonus || '',
      desc: armorCalc.desc || details.description || sheetData.armorDetails.desc || '',
      weight: details.hasExplicitWeight
        ? details.weight || armorCalc.weight
        : details.weight || armorCalc.weight || sheetData.armorDetails.weight || '',
    };
    if (JSON.stringify(updatedArmorDetails) !== JSON.stringify(sheetData.armorDetails)) {
      nextArmorDetails = updatedArmorDetails;
      changed = true;
    }
    if (
      prevSuggestedAc !== null &&
      armorCalc.suggestedAc !== null &&
      typeof sheetData.armorClass === 'number'
    ) {
      const delta = armorCalc.suggestedAc - prevSuggestedAc;
      if (delta !== 0) {
        nextArmorClass = Math.max(1, sheetData.armorClass + delta);
        changed = true;
      }
    }
  }

  const nextArmors = (sheetData.armors || []).map((ar) => {
    if (!matchesRow(ar.name, (ar as any).backpackItemId)) return ar;
    const nextAr = {
      ...ar,
      ...(bpId ? { backpackItemId: bpId } : {}),
      name: armorCalc.name || details.name,
      bonus: armorCalc.bonus || ar.bonus,
      description: armorCalc.desc || details.description || ar.description,
      weight: details.hasExplicitWeight
        ? details.weight || armorCalc.weight
        : details.weight || armorCalc.weight || ar.weight || '',
    };
    if (JSON.stringify(nextAr) !== JSON.stringify(ar)) {
      changed = true;
      return nextAr;
    }
    return ar;
  });

  // 4. WornEquipment
  let nextWorn = sheetData.wornEquipment;
  if (sheetData.wornEquipment && typeof sheetData.wornEquipment === 'object') {
    const wornCopy: any = { ...sheetData.wornEquipment };
    let wornChanged = false;
    for (const slotKey of Object.keys(wornCopy)) {
      const slot = wornCopy[slotKey];
      if (!slot || typeof slot !== 'object') continue;
      if (!matchesRow(slot.name, slot.backpackItemId)) continue;
      const nextSlot = {
        ...slot,
        ...(bpId ? { backpackItemId: bpId } : {}),
        name: wornCalc.name || details.name,
        desc: wornCalc.desc,
        description: wornCalc.desc,
        weight: details.hasExplicitWeight
          ? details.weight || wornCalc.weight
          : details.weight || wornCalc.weight || slot.weight || '',
      };
      if (JSON.stringify(nextSlot) !== JSON.stringify(slot)) {
        wornCopy[slotKey] = nextSlot;
        wornChanged = true;
      }
    }
    if (wornChanged) {
      nextWorn = wornCopy;
      changed = true;
    }
  }

  // 5. ExtraWornSlots (anelli & medaglioni extra)
  const nextExtraWornSlots = (sheetData.extraWornSlots || []).map((slot) => {
    if (!matchesRow(slot.name, slot.backpackItemId)) return slot;
    const nextSlot = {
      ...slot,
      ...(bpId ? { backpackItemId: bpId } : {}),
      name: wornCalc.name || details.name,
      desc: wornCalc.desc,
      description: wornCalc.desc,
      weight: details.hasExplicitWeight
        ? details.weight || wornCalc.weight
        : details.weight || wornCalc.weight || slot.weight || '',
    };
    if (JSON.stringify(nextSlot) !== JSON.stringify(slot)) {
      changed = true;
      return nextSlot;
    }
    return slot;
  });

  // 6. Consumables
  const nextConsumables = (sheetData.consumables || []).map((c) => {
    if (!matchesRow(c.name, c.backpackItemId)) return c;
    const nextQty =
      typeof options.syncBackpackQty === 'number'
        ? options.syncBackpackQty
        : c.quantity;
    const nextQtyStr =
      typeof options.syncBackpackQty === 'number'
        ? String(options.syncBackpackQty)
        : c.qty;
    const nextCharges = details.hasExplicitCharges
      ? details.charges
      : c.charges !== undefined && c.charges !== null && String(c.charges).trim() !== ''
        ? c.charges
        : consCalc.charges || c.charges || '';
    const nextC = {
      ...c,
      ...(bpId ? { backpackItemId: bpId } : {}),
      name: consCalc.name || details.name,
      desc: consCalc.desc,
      description: consCalc.desc,
      weight: details.hasExplicitWeight
        ? details.weight || consCalc.weight
        : details.weight || consCalc.weight || c.weight || '',
      charges: nextCharges,
      ...(nextQty !== undefined ? { quantity: nextQty } : {}),
      ...(nextQtyStr !== undefined ? { qty: nextQtyStr } : {}),
    };
    if (JSON.stringify(nextC) !== JSON.stringify(c)) {
      changed = true;
      return nextC;
    }
    return c;
  });

  // 7. Backpack in sheet
  const nextBackpack = (sheetData.backpack || []).map((row) => {
    if (!matchesRow(row.name, row.backpackItemId)) return row;
    const nextQty =
      typeof options.syncBackpackQty === 'number'
        ? options.syncBackpackQty
        : row.quantity;
    const nextRow = {
      ...row,
      ...(bpId ? { backpackItemId: bpId } : {}),
      name: details.name,
      weight: details.hasExplicitWeight
        ? details.weight
        : details.weight || row.weight || '',
      quantity: nextQty,
      ...(typeof options.syncBackpackQty === 'number' ? { qty: String(options.syncBackpackQty) } : {}),
    };
    if (JSON.stringify(nextRow) !== JSON.stringify(row)) {
      changed = true;
      return nextRow;
    }
    return row;
  });

  // 8. Quivers & Ammo
  let nextQuivers = sheetData.quivers;
  if (Array.isArray(sheetData.quivers) && (quiverCalc || ammoCalc)) {
    let quiversChanged = false;
    const mappedQuivers = sheetData.quivers.map((q) => {
      let updatedQ = q;
      if (quiverCalc && matchesRow(q.name, q.backpackItemId)) {
        const candidateQ = {
          ...updatedQ,
          ...(bpId ? { backpackItemId: bpId } : {}),
          name: quiverCalc.name,
          capacity: quiverCalc.capacity,
          emptyWeight: quiverCalc.emptyWeight,
          isMagicWeightless: quiverCalc.isMagicWeightless,
          notes: quiverCalc.notes || updatedQ.notes || '',
        };
        if (JSON.stringify(candidateQ) !== JSON.stringify(updatedQ)) {
          updatedQ = candidateQ;
          quiversChanged = true;
        }
      }
      if (ammoCalc && Array.isArray(updatedQ.ammo)) {
        let ammoChanged = false;
        const mappedAmmo = updatedQ.ammo.map((a) => {
          if (!matchesAmmoNameKey(a.name, ammoKeys)) return a;
          const candidateA = {
            ...a,
            name: ammoCalc.name,
            unitWeight: ammoCalc.unitWeight,
            damage: ammoCalc.damage,
            properties: ammoCalc.properties,
            description: ammoCalc.description,
            rarity: ammoCalc.rarity,
          };
          if (JSON.stringify(candidateA) !== JSON.stringify(a)) {
            ammoChanged = true;
            return candidateA;
          }
          return a;
        });
        if (ammoChanged) {
          updatedQ = { ...updatedQ, ammo: mappedAmmo };
          quiversChanged = true;
        }
      }
      return updatedQ;
    });
    if (quiversChanged) {
      nextQuivers = mappedQuivers;
      changed = true;
    }
  }

  if (!changed) return null;

  return {
    ...sheetData,
    armorClass: nextArmorClass,
    armorDetails: nextArmorDetails,
    attacks: nextAttacks,
    weapons: nextWeapons,
    armors: nextArmors,
    wornEquipment: nextWorn,
    extraWornSlots: nextExtraWornSlots,
    consumables: nextConsumables,
    backpack: nextBackpack,
    ...(nextQuivers ? { quivers: nextQuivers } : {}),
  };
}

/**
 * Propaga una modifica del Compendio (Armeria / Oggetti) a una scheda personaggio (RangerSheetData).
 * Ritorna la nuova scheda solo se almeno un campo è cambiato, altrimenti null.
 */
export function propagateItemEditToSheetData(
  sheetData: RangerSheetData,
  editedItem: any,
  previousName?: string,
  catalog?: CompendiumSearchCatalog
): RangerSheetData | null {
  const details = extractSyncableItemDetails(editedItem, catalog, previousName);
  return applyItemDetailsToSheetData(sheetData, details, {
    previousName,
    catalog,
  });
}

/**
 * Propaga una modifica fatta direttamente in Zaino & Casse (CharacterBackpackItem)
 * alla scheda del personaggio corrispondente (tramite backpackItemId o nome esatto).
 */
export function propagateBackpackItemToSheetData(
  sheetData: RangerSheetData,
  bpItem: CharacterBackpackItem,
  previousName?: string,
  catalog?: CompendiumSearchCatalog
): RangerSheetData | null {
  if (!bpItem?.name) return null;
  const details = extractSyncableItemDetails(bpItem, catalog, previousName);
  return applyItemDetailsToSheetData(sheetData, details, {
    previousName,
    backpackItemId: bpItem.id,
    syncBackpackQty:
      typeof bpItem.quantity === 'number' && Number.isFinite(bpItem.quantity)
        ? Math.max(0, bpItem.quantity)
        : undefined,
    catalog,
  });
}

/**
 * Riconcilia una scheda aperta con eventuali voci personalizzate/modificate nel compendio corrente.
 * Ritorna null se nulla è cambiato.
 */
export function reconcileSheetDataWithCompendia(
  sheetData: RangerSheetData,
  catalog: CompendiumSearchCatalog
): RangerSheetData | null {
  if (!sheetData) return null;

  const customMap = new Map<string, any>();
  const register = (item: any) => {
    if (!item?.name) return;
    if (item.source && item.source !== 'created') return;
    const key = normalizeCompendiumName(item.name);
    if (!key) return;
    if (!customMap.has(key)) customMap.set(key, item);
  };

  for (const w of catalog.magicWeapons || []) register(w);
  for (const a of catalog.magicArmor || []) register(a);
  for (const i of catalog.allItems || []) {
    if ((i as any).source === 'created') register(i);
  }

  if (customMap.size === 0) return null;

  let current = sheetData;
  let anyChanged = false;
  for (const item of customMap.values()) {
    const next = propagateItemEditToSheetData(current, item, undefined, catalog);
    if (next) {
      current = next;
      anyChanged = true;
    }
  }

  return anyChanged ? current : null;
}
