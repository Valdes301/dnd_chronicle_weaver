'use client';

import equipmentData from '@/lib/dnd-data/equipment.json';
import magicItemData from '@/lib/dnd-data/magic-items.json';
import commonItemData from '@/lib/dnd-data/common-items.json';
import monsterData from '@/lib/dnd-data/monsters.json';
import spellData from '@/lib/dnd-data/spells.json';
import skillsData from '@/lib/dnd-data/skills.json';
import type { MagicItem, Monster, Spell, Weapon, Armor, Skill } from '@/lib/types';
import { normalizeCompendiumName } from '@/lib/utils';

export type MobileSystemJsonFileName =
  | 'custom-rules.json'
  | 'custom-items.json'
  | 'custom-monsters.json'
  | 'custom-spells.json'
  | 'custom-skills.json'
  | 'deleted-items.json'
  | 'deleted-monsters.json'
  | 'deleted-spells.json'
  | 'deleted-skills.json';

export interface MobileSystemJsonOverrides {
  customItems?: MagicItem[];
  customMonsters?: Monster[];
  customSpells?: Spell[];
  customSkills?: Skill[];
  customRules?: any[];
  deletedItems?: string[];
  deletedMonsters?: string[];
  deletedSpells?: string[];
  deletedSkills?: string[];
}

function uniqueByName<T extends { name: string; source?: 'base' | 'created' }>(
  baseItems: T[],
  createdItems: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of createdItems) {
    if (item && item.name) {
      map.set(item.name.toLowerCase().trim(), { ...item, source: 'created' as const });
    }
  }
  for (const item of baseItems) {
    if (item && item.name) {
      const key = item.name.toLowerCase().trim();
      if (!map.has(key)) {
        map.set(key, { ...item, source: 'base' as const });
      }
    }
  }
  return Array.from(map.values());
}

export function getMobileBaseArmor(deletedItems: string[] = []): Armor[] {
  const deleted = deletedItems.map((s) => normalizeCompendiumName(s)).filter(Boolean);
  return (equipmentData.armor as Armor[]).filter(
    (a) => a?.name && !deleted.includes(normalizeCompendiumName(a.name))
  );
}

export function getMobileBaseWeapons(deletedItems: string[] = []): Weapon[] {
  const deleted = deletedItems.map((s) => normalizeCompendiumName(s)).filter(Boolean);
  return (equipmentData.weapons as Weapon[]).filter(
    (w) => w?.name && !deleted.includes(normalizeCompendiumName(w.name))
  );
}

export function getMobileBaseItems(overrides?: MobileSystemJsonOverrides): MagicItem[] {
  const deleted = (overrides?.deletedItems || []).map((s) => normalizeCompendiumName(s)).filter(Boolean);
  const map = new Map<string, MagicItem>();
  const rawBase: MagicItem[] = [
    ...((commonItemData as any).commonItems || []),
    ...((magicItemData as any).magicItems || []),
    ...((equipmentData as any).magicArmor || []),
    ...((equipmentData as any).magicWeapons || []),
    ...(overrides?.customItems || []),
  ];

  for (const item of rawBase) {
    if (item?.name) {
      map.set(normalizeCompendiumName(item.name), { ...item, source: 'base' as const });
    }
  }

  return Array.from(map.values()).filter(
    (i) => i?.name && !deleted.includes(normalizeCompendiumName(i.name))
  );
}

export function getMobileBaseMonsters(overrides?: MobileSystemJsonOverrides): Monster[] {
  const deleted = (overrides?.deletedMonsters || [])
    .map((s) => normalizeCompendiumName(s))
    .filter(Boolean);
  const map = new Map<string, Monster>();
  const rawBase: Monster[] = [
    ...((monsterData as any).monsters || []),
    ...(overrides?.customMonsters || []),
  ];

  for (const m of rawBase) {
    if (m?.name) {
      map.set(normalizeCompendiumName(m.name), { ...m, source: 'base' as const });
    }
  }

  return Array.from(map.values()).filter(
    (m) => m?.name && !deleted.includes(normalizeCompendiumName(m.name))
  );
}

export function getMobileBaseSpells(overrides?: MobileSystemJsonOverrides): Spell[] {
  const deleted = (overrides?.deletedSpells || [])
    .map((s) => normalizeCompendiumName(s))
    .filter(Boolean);
  const map = new Map<string, Spell>();
  const rawBase: Spell[] = [
    ...((spellData as any).spells || []),
    ...(overrides?.customSpells || []),
  ];

  for (const s of rawBase) {
    if (s?.name) {
      map.set(normalizeCompendiumName(s.name), { ...s, source: 'base' as const });
    }
  }

  return Array.from(map.values()).filter(
    (s) => s?.name && !deleted.includes(normalizeCompendiumName(s.name))
  );
}

export function getMobileBaseSkills(overrides?: MobileSystemJsonOverrides): Skill[] {
  const deleted = (overrides?.deletedSkills || [])
    .map((s) => normalizeCompendiumName(s))
    .filter(Boolean);
  const map = new Map<string, Skill>();
  const rawBase: Skill[] = [
    ...((skillsData as any).skills || []),
    ...(overrides?.customSkills || []),
  ];

  for (const s of rawBase) {
    if (s?.name) {
      map.set(normalizeCompendiumName(s.name), { ...s, source: 'base' as const });
    }
  }

  return Array.from(map.values()).filter(
    (s) => s?.name && !deleted.includes(normalizeCompendiumName(s.name))
  );
}

export function getMobileAllRawItemNames(overrides?: MobileSystemJsonOverrides): string[] {
  const raw: any[] = [
    ...((magicItemData as any).magicItems || []),
    ...((commonItemData as any).commonItems || []),
    ...(overrides?.customItems || []),
    ...((equipmentData as any).armor || []),
    ...((equipmentData as any).weapons || []),
    ...((equipmentData as any).magicArmor || []),
    ...((equipmentData as any).magicWeapons || []),
  ];
  return raw.map((i) => (i?.name ? normalizeCompendiumName(i.name) : '')).filter(Boolean);
}

export function getMobileAllRawMonsterNames(overrides?: MobileSystemJsonOverrides): string[] {
  const raw: any[] = [...((monsterData as any).monsters || []), ...(overrides?.customMonsters || [])];
  return raw.map((m) => (m?.name ? normalizeCompendiumName(m.name) : '')).filter(Boolean);
}

export function getMobileAllRawSpellNames(overrides?: MobileSystemJsonOverrides): string[] {
  const raw: any[] = [...((spellData as any).spells || []), ...(overrides?.customSpells || [])];
  return raw.map((s) => (s?.name ? normalizeCompendiumName(s.name) : '')).filter(Boolean);
}

export function getMobileAllRawSkillNames(overrides?: MobileSystemJsonOverrides): string[] {
  const raw: any[] = [...((skillsData as any).skills || []), ...(overrides?.customSkills || [])];
  return raw.map((s) => (s?.name ? normalizeCompendiumName(s.name) : '')).filter(Boolean);
}

export function getMobileResolvedCompendia(params: {
  createdItems?: MagicItem[];
  createdMonsters?: Monster[];
  customSpells?: Spell[];
  customSkills?: Skill[];
  overrides?: MobileSystemJsonOverrides;
}) {
  const overrides = params.overrides || {};
  const deletedMonsters = (overrides.deletedMonsters || [])
    .map((s) => normalizeCompendiumName(s))
    .filter(Boolean);

  const liveBaseItems = getMobileBaseItems(overrides);
  const liveBaseMonsters = getMobileBaseMonsters(overrides);
  const liveBaseSpells = getMobileBaseSpells(overrides);
  const liveBaseSkills = getMobileBaseSkills(overrides);

  const mappedCreatedItems = (params.createdItems || []).map((i) => ({
    ...i,
    type: i.type ?? 'Oggetto meraviglioso',
    rarity: i.rarity ?? 'Comune',
    attunement: i.attunement ?? 'No',
    description: i.description ?? '',
    cost: i.cost ?? 'N/D',
    damage: i.damage ?? '',
    weight: i.weight ?? '',
    mastery: i.mastery ?? '',
    techType: i.techType ?? 'damage',
    imageUrl: i.imageUrl || '',
    source: 'created' as const,
  }));

  const allItems = uniqueByName(liveBaseItems, mappedCreatedItems);
  const allMonsters = uniqueByName(
    liveBaseMonsters,
    (params.createdMonsters || []).map((m) => ({
      ...m,
      type: m.type ?? '',
      armorClass: m.armorClass ?? '',
      hitPoints: m.hitPoints ?? '',
      challenge: m.challenge ?? '',
      description: m.description ?? '',
      imageUrl: m.imageUrl || '',
      thumbnailUrl: (m as any).thumbnailUrl || (m as any).thumbnailurl || m.imageUrl || '',
      source: 'created' as const,
    }))
  ).filter((m) => m?.name && !deletedMonsters.includes(normalizeCompendiumName(m.name)));

  const allSpells = uniqueByName(
    liveBaseSpells,
    (params.customSpells || []).map((s) => ({
      ...s,
      level: s.level ?? '',
      school: s.school ?? '',
      casting_time: s.casting_time ?? '',
      range: s.range ?? '',
      components: s.components ?? '',
      duration: s.duration ?? '',
      description: s.description ?? '',
      classes: s.classes ?? '',
      source: 'created' as const,
    }))
  );

  const allSkills = uniqueByName(
    liveBaseSkills,
    (params.customSkills || []).map((s) => ({
      ...s,
      ability: s.ability ?? '',
      description: s.description ?? '',
      source: 'created' as const,
    }))
  );

  const itemsForDb = allItems.filter(
    (i) => !['Armatura', 'Arma', 'Scudo'].some((type) => (i.type || '').toLowerCase().includes(type.toLowerCase()))
  );
  const magicArmor = allItems.filter(
    (i) =>
      (i.type || '').toLowerCase().includes('armatura') ||
      (i.type || '').toLowerCase().includes('scudo')
  );
  const magicWeapons = allItems.filter((i) => (i.type || '').toLowerCase().includes('arma'));

  const armor = getMobileBaseArmor(overrides.deletedItems || []);
  const weapons = getMobileBaseWeapons(overrides.deletedItems || []);

  return {
    allItems,
    dbMagicItems: itemsForDb,
    dbMonsters: allMonsters,
    dbSpells: allSpells,
    allArmor: armor,
    allWeapons: weapons,
    magicArmor,
    magicWeapons,
    skills: allSkills,
  };
}
