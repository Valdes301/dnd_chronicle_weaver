import equipmentData from '@/lib/dnd-data/equipment.json';
import magicItemData from '@/lib/dnd-data/magic-items.json';
import commonItemData from '@/lib/dnd-data/common-items.json';
import monstersData from '@/lib/dnd-data/monsters.json';
import spellsData from '@/lib/dnd-data/spells.json';
import skillsData from '@/lib/dnd-data/skills.json';
import type { MagicItem, Weapon, Armor, Monster, Spell, Skill } from '@/lib/types';
import { normalizeCompendiumName } from '@/lib/utils';

export const getAllArmor = (): Armor[] => {
  return (equipmentData.armor as Armor[]);
};

export const getAllWeapons = (): Weapon[] => {
  return (equipmentData.weapons as Weapon[]);
};

let cachedBaseItems: MagicItem[] | null = null;
let cachedBaseMonsters: Monster[] | null = null;
let cachedBaseSpells: Spell[] | null = null;
let cachedBaseSkills: Skill[] | null = null;

export const getBaseItems = (): MagicItem[] => {
  if (cachedBaseItems) return cachedBaseItems;
  const map = new Map<string, MagicItem>();
  const rawBase: MagicItem[] = [
    ...(commonItemData.commonItems as MagicItem[]),
    ...(magicItemData.magicItems as MagicItem[]),
  ];
  for (const i of rawBase) {
    if (i && i.name) {
      map.set(normalizeCompendiumName(i.name), { ...i, source: 'base' as const });
    }
  }
  cachedBaseItems = Array.from(map.values());
  return cachedBaseItems;
};

export const getBaseMonsters = (): Monster[] => {
  if (cachedBaseMonsters) return cachedBaseMonsters;
  const map = new Map<string, Monster>();
  const rawBase = (monstersData as { monsters?: Monster[] })?.monsters || [];
  for (const m of rawBase) {
    if (m && m.name) {
      map.set(normalizeCompendiumName(m.name), { ...m, source: 'base' as const });
    }
  }
  cachedBaseMonsters = Array.from(map.values());
  return cachedBaseMonsters;
};

export const getBaseSpells = (): Spell[] => {
  if (cachedBaseSpells) return cachedBaseSpells;
  const map = new Map<string, Spell>();
  const rawBase = (spellsData as { spells?: Spell[] })?.spells || [];
  for (const s of rawBase) {
    if (s && s.name) {
      map.set(normalizeCompendiumName(s.name), { ...s, source: 'base' as const });
    }
  }
  cachedBaseSpells = Array.from(map.values());
  return cachedBaseSpells;
};

export const getBaseSkills = (): Skill[] => {
  if (cachedBaseSkills) return cachedBaseSkills;
  const map = new Map<string, Skill>();
  const rawBase = (skillsData as { skills?: Skill[] })?.skills || [];
  for (const s of rawBase) {
    if (s && s.name) {
      map.set(normalizeCompendiumName(s.name), { ...s, source: 'base' as const });
    }
  }
  cachedBaseSkills = Array.from(map.values());
  return cachedBaseSkills;
};

export const uniqueByName = <T extends { name: string; source?: 'base' | 'created' }>(baseItems: T[], createdItems: T[]): T[] => {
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
};

export function getResolvedCompendia(params: {
  createdItems?: MagicItem[];
  createdMonsters?: Monster[];
  customSpells?: Spell[];
  customSkills?: Skill[];
}) {
  const liveBaseItems = getBaseItems();
  const armor = getAllArmor();
  const weapons = getAllWeapons();

  const baseFallbackMap = new Map<string, Partial<MagicItem>>();
  for (const b of liveBaseItems) {
    baseFallbackMap.set(normalizeCompendiumName(b.name), b);
  }
  for (const w of weapons) {
    const key = normalizeCompendiumName(w.name);
    if (!baseFallbackMap.has(key)) {
      baseFallbackMap.set(key, {
        type: w.type,
        rarity: w.rarity,
        cost: w.cost,
        damage: w.damage,
        weight: w.weight,
        mastery: w.mastery,
      });
    }
  }
  for (const a of armor) {
    const key = normalizeCompendiumName(a.name);
    if (!baseFallbackMap.has(key)) {
      baseFallbackMap.set(key, {
        type: a.type,
        rarity: a.rarity,
        cost: a.cost,
        damage: a.armorClass,
        weight: a.weight,
      });
    }
  }

  const pickNonBlank = (primary?: string | null, fallback?: string | null, defaultVal = '') => {
    const p = (primary || '').trim();
    if (p && p !== 'N/D' && p !== '—') return p;
    const f = (fallback || '').trim();
    if (f && f !== 'N/D' && f !== '—') return f;
    return p || defaultVal;
  };

  const mappedCreatedItems = (params.createdItems || []).map(i => {
    const fb = baseFallbackMap.get(normalizeCompendiumName(i.name));
    return {
      ...i,
      type: pickNonBlank(i.type, fb?.type, 'Oggetto meraviglioso'),
      rarity: pickNonBlank(i.rarity, fb?.rarity, 'Comune'),
      attunement: pickNonBlank(i.attunement, fb?.attunement, 'No'),
      description: pickNonBlank(i.description, fb?.description, ''),
      cost: pickNonBlank(i.cost, fb?.cost, 'N/D'),
      damage: pickNonBlank(i.damage, fb?.damage, ''),
      weight: pickNonBlank(i.weight, fb?.weight, ''),
      mastery: pickNonBlank(i.mastery, fb?.mastery, ''),
      techType: i.techType ?? fb?.techType ?? 'damage',
      imageUrl: i.imageUrl || fb?.imageUrl || '',
      source: 'created' as const,
    };
  });

  const allItems = uniqueByName(liveBaseItems, mappedCreatedItems);
  const allMonsters = uniqueByName(getBaseMonsters(), params.createdMonsters || []);
  const allSpells = uniqueByName(getBaseSpells(), params.customSpells || []);
  const allSkills = uniqueByName(getBaseSkills(), params.customSkills || []);

  return {
    allItems,
    dbMagicItems: allItems,
    dbMonsters: allMonsters,
    dbSpells: allSpells,
    allArmor: armor,
    allWeapons: weapons,
    magicArmor: [],
    magicWeapons: [],
    skills: allSkills,
  };
}
