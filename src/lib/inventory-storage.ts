import type { CharacterBackpackItem } from './types';

export const DEFAULT_STORAGE_LOCATION = 'zaino';

export interface StoragePreset {
  id: string;
  label: string;
  shortLabel: string;
  isCarried: boolean;
}

export const STORAGE_LOCATION_PRESETS: StoragePreset[] = [
  { id: 'zaino', label: 'Zaino (Addosso)', shortLabel: 'Zaino', isCarried: true },
  { id: 'cassa_casa', label: 'Cassa di Casa', shortLabel: 'Cassa di Casa', isCarried: false },
  { id: 'bastione', label: 'Bastione', shortLabel: 'Bastione', isCarried: false },
  { id: 'gilda', label: 'Gilda / Taverna', shortLabel: 'Gilda', isCarried: false },
  { id: 'cavallo_carro', label: 'Cavallo / Carro', shortLabel: 'Cavallo / Carro', isCarried: false },
  { id: 'banca', label: 'Banca / Forziere', shortLabel: 'Banca', isCarried: false },
];

const PRESET_BY_ID = new Map(STORAGE_LOCATION_PRESETS.map((p) => [p.id, p]));

export function normalizeStorageLocation(raw?: string | null): string {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return DEFAULT_STORAGE_LOCATION;
  const low = trimmed.toLowerCase();
  if (low === 'zaino' || low === 'backpack' || low === 'addosso' || low === 'inventario') {
    return DEFAULT_STORAGE_LOCATION;
  }
  if (PRESET_BY_ID.has(low)) return low;
  const matchedPreset = STORAGE_LOCATION_PRESETS.find(
    (p) => p.label.toLowerCase() === low || p.shortLabel.toLowerCase() === low
  );
  if (matchedPreset) return matchedPreset.id;
  return trimmed;
}

export function isCarriedLocation(raw?: string | null): boolean {
  return normalizeStorageLocation(raw) === DEFAULT_STORAGE_LOCATION;
}

export function getStorageLocationLabel(raw?: string | null, short = false): string {
  const norm = normalizeStorageLocation(raw);
  const preset = PRESET_BY_ID.get(norm);
  if (preset) return short ? preset.shortLabel : preset.label;
  return norm;
}

export function getStorageLocationKey(raw?: string | null): string {
  return normalizeStorageLocation(raw).toLowerCase();
}

export function getUniqueStorageLocations(
  items: Array<Pick<CharacterBackpackItem, 'storageLocation'>>,
  extraLocations: string[] = [],
  includePresets = false
): string[] {
  const seen = new Map<string, string>();
  seen.set(DEFAULT_STORAGE_LOCATION, DEFAULT_STORAGE_LOCATION);

  if (includePresets) {
    for (const preset of STORAGE_LOCATION_PRESETS) {
      seen.set(preset.id.toLowerCase(), preset.id);
    }
  }

  for (const item of items || []) {
    const norm = normalizeStorageLocation(item?.storageLocation);
    const key = norm.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, norm);
    }
  }

  for (const extra of extraLocations || []) {
    const norm = normalizeStorageLocation(extra);
    const key = norm.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, norm);
    }
  }

  return Array.from(seen.values());
}
