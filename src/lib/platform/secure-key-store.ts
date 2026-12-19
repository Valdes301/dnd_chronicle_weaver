import {
  AI_SERVICE_DEFINITIONS,
  GLOBAL_API_KEY_SLOT,
  type AiServiceId,
  type ApiKeySlotId,
  type ApiKeySlotStatus,
} from '@/lib/ai-services';
import { getCapacitorPlugin, isCapacitorNative } from './runtime';

const BASE_STORAGE_KEY = 'tessitore_byok_gemini_key_v1';
export const BYOK_KEY_CHANGED_EVENT = 'tessitore-byok-key-changed';

interface SecureStorageLike {
  get(options: { key: string }): Promise<{ value: string }>;
  set(options: { key: string; value: string }): Promise<{ value: boolean }>;
  remove(options: { key: string }): Promise<{ value: boolean }>;
}

interface PreferencesLike {
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
}

const KNOWN_SERVICES = new Set<AiServiceId>([
  'STORY',
  'SUMMARY',
  'WORLD',
  'SHOPS',
  'EXTRACTION',
  'IMPORT',
]);

export function normalizeByokSlotId(serviceOrSlot?: string | null): ApiKeySlotId {
  const upper = (serviceOrSlot || '').trim().toUpperCase();
  if (!upper || upper === 'GLOBAL' || upper === 'GEMINI_API_KEY_MASTER' || upper === 'MASTER') return 'GLOBAL';
  if (upper.startsWith('GEMINI_API_KEY_')) {
    const suffix = upper.replace('GEMINI_API_KEY_', '') as AiServiceId;
    if (KNOWN_SERVICES.has(suffix)) return suffix;
  }
  if (KNOWN_SERVICES.has(upper as AiServiceId)) return upper as AiServiceId;
  return 'GLOBAL';
}

function getStorageKeyForSlot(slot: ApiKeySlotId): string {
  return slot === 'GLOBAL' ? BASE_STORAGE_KEY : `${BASE_STORAGE_KEY}_${slot}`;
}

export function validateGeminiApiKeyFormat(rawKey: string): { valid: boolean; cleanKey: string; error?: string } {
  const cleanKey = (rawKey || '').trim();
  if (!cleanKey) {
    return { valid: false, cleanKey: '', error: 'Inserisci una chiave API Gemini valida.' };
  }
  if (cleanKey.length < 20 || /\s/.test(cleanKey)) {
    return { valid: false, cleanKey, error: 'Formato chiave API non valido (lunghezza o spazi non validi).' };
  }
  const lower = cleanKey.toLowerCase();
  if (
    ['tua_chiave_qui', 'your_key_here', '<your_key_here>', 'insert_key_here', 'undefined', 'null'].includes(lower) ||
    cleanKey.startsWith('YOUR_') ||
    cleanKey === 'AIzaSy_placeholder'
  ) {
    return { valid: false, cleanKey, error: 'Valore segnaposto non valido.' };
  }
  return { valid: true, cleanKey };
}

export function maskGeminiApiKey(key?: string | null): string {
  const clean = (key || '').trim();
  if (!clean) return 'Non configurata';
  if (clean.length <= 10) return '••••••••';
  return `${clean.slice(0, 6)}••••••${clean.slice(-4)}`;
}

function notifyByokKeyChanged(slot: ApiKeySlotId, configured: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(BYOK_KEY_CHANGED_EVENT, { detail: { slot, configured } })
    );
  } catch {
    // Ignore event dispatch failures
  }
}

async function readRawStorageKey(storageKey: string): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  if (isCapacitorNative()) {
    const secureStorage = getCapacitorPlugin<SecureStorageLike>('SecureStoragePlugin');
    if (secureStorage?.get) {
      try {
        const res = await secureStorage.get({ key: storageKey });
        if (res?.value) return res.value.trim();
      } catch {
        // Key may not exist yet or plugin unavailable; continue to fallback
      }
    }

    const preferences = getCapacitorPlugin<PreferencesLike>('Preferences');
    if (preferences?.get) {
      try {
        const res = await preferences.get({ key: storageKey });
        if (res?.value) return res.value.trim();
      } catch {
        // Ignore and fallback
      }
    }
  }

  try {
    const raw = window.localStorage.getItem(storageKey);
    return raw ? raw.trim() : null;
  } catch {
    return null;
  }
}

export async function getExactSlotGeminiApiKey(slotOrService?: string | null): Promise<string | null> {
  const slot = normalizeByokSlotId(slotOrService);
  const key = await readRawStorageKey(getStorageKeyForSlot(slot));
  if (!key) return null;
  return validateGeminiApiKeyFormat(key).valid ? key : null;
}

export async function getUserGeminiApiKey(serviceName?: string | null): Promise<string | null> {
  const slot = normalizeByokSlotId(serviceName);
  if (slot !== 'GLOBAL') {
    const dedicated = await getExactSlotGeminiApiKey(slot);
    if (dedicated) return dedicated;
  }
  return getExactSlotGeminiApiKey('GLOBAL');
}

export async function setUserGeminiApiKey(
  rawKey: string,
  slotOrService: ApiKeySlotId | string = 'GLOBAL'
): Promise<{ success: boolean; maskedKey?: string; slot?: ApiKeySlotId; error?: string }> {
  const validation = validateGeminiApiKeyFormat(rawKey);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }
  if (typeof window === 'undefined') {
    return { success: false, error: 'Archiviazione chiave sul dispositivo disponibile solo lato client.' };
  }

  const slot = normalizeByokSlotId(slotOrService);
  const storageKey = getStorageKeyForSlot(slot);
  const cleanKey = validation.cleanKey;
  let storedInNative = false;

  if (isCapacitorNative()) {
    const secureStorage = getCapacitorPlugin<SecureStorageLike>('SecureStoragePlugin');
    if (secureStorage?.set) {
      try {
        await secureStorage.set({ key: storageKey, value: cleanKey });
        storedInNative = true;
      } catch {
        // Fallback below
      }
    }

    if (!storedInNative) {
      const preferences = getCapacitorPlugin<PreferencesLike>('Preferences');
      if (preferences?.set) {
        try {
          await preferences.set({ key: storageKey, value: cleanKey });
          storedInNative = true;
        } catch {
          // Fallback below
        }
      }
    }
  }

  try {
    window.localStorage.setItem(storageKey, cleanKey);
  } catch (e: any) {
    if (!storedInNative) {
      return { success: false, error: e?.message || 'Impossibile salvare la chiave API sul dispositivo.' };
    }
  }

  notifyByokKeyChanged(slot, true);
  return { success: true, slot, maskedKey: maskGeminiApiKey(cleanKey) };
}

export async function clearUserGeminiApiKey(slotOrService: ApiKeySlotId | string = 'GLOBAL'): Promise<void> {
  if (typeof window === 'undefined') return;
  const slot = normalizeByokSlotId(slotOrService);
  const storageKey = getStorageKeyForSlot(slot);

  if (isCapacitorNative()) {
    const secureStorage = getCapacitorPlugin<SecureStorageLike>('SecureStoragePlugin');
    if (secureStorage?.remove) {
      try {
        await secureStorage.remove({ key: storageKey });
      } catch {
        // Ignore if missing
      }
    }
    const preferences = getCapacitorPlugin<PreferencesLike>('Preferences');
    if (preferences?.remove) {
      try {
        await preferences.remove({ key: storageKey });
      } catch {
        // Ignore if missing
      }
    }
  }

  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // Ignore storage error
  }

  notifyByokKeyChanged(slot, false);
}

export async function hasUserGeminiApiKey(serviceName?: string | null): Promise<boolean> {
  const key = await getUserGeminiApiKey(serviceName);
  return Boolean(key && key.length >= 20);
}

export async function getMobileApiKeysOverview(
  resolveModel?: (serviceId?: string) => Promise<string>
): Promise<ApiKeySlotStatus[]> {
  const globalKey = await getExactSlotGeminiApiKey('GLOBAL');
  const globalModel = resolveModel ? await resolveModel() : 'gemini-4-hydrogen';

  const result: ApiKeySlotStatus[] = [
    {
      slot: 'GLOBAL',
      envVar: GLOBAL_API_KEY_SLOT.envVar,
      label: GLOBAL_API_KEY_SLOT.label,
      description: GLOBAL_API_KEY_SLOT.description,
      configured: Boolean(globalKey),
      ownConfigured: Boolean(globalKey),
      source: globalKey ? 'byok' : 'missing',
      maskedPreview: globalKey ? maskGeminiApiKey(globalKey) : 'Non configurata',
      envDetected: false,
      envMaskedPreview: null,
      activeModel: globalModel,
    },
  ];

  for (const svc of AI_SERVICE_DEFINITIONS) {
    const ownKey = await getExactSlotGeminiApiKey(svc.id);
    const activeKey = ownKey || globalKey;
    const activeModel = resolveModel ? await resolveModel(svc.id) : globalModel;

    result.push({
      slot: svc.id,
      envVar: svc.envVar,
      label: svc.label,
      description: svc.description,
      configured: Boolean(activeKey),
      ownConfigured: Boolean(ownKey),
      source: ownKey ? 'byok' : globalKey ? 'global_fallback' : 'missing',
      maskedPreview: ownKey
        ? maskGeminiApiKey(ownKey)
        : globalKey
          ? `Fallback globale (${maskGeminiApiKey(globalKey)})`
          : 'Non configurata',
      envDetected: false,
      envMaskedPreview: null,
      activeModel,
    });
  }

  return result;
}
