import { GoogleGenAI } from '@google/genai';
import { getAppSetting } from '@/lib/db';
import {
  AI_SERVICE_DEFINITIONS,
  AI_SERVICE_ENV_MAP,
  GLOBAL_API_KEY_SLOT,
  type AiServiceId,
  type ApiKeySlotId,
  type ApiKeySlotStatus,
  type ApiKeySource,
} from '@/lib/ai-services';

export const DEFAULT_FLASH_MODEL = 'gemini-4-hydrogen';
export const DISABLED_API_KEY_MARKER = '__DISABLED__';

const VALID_SERVICE_SLOTS = new Set<AiServiceId>([
  'STORY',
  'SUMMARY',
  'WORLD',
  'SHOPS',
  'EXTRACTION',
  'IMPORT',
]);

let activeAbortController: AbortController | null = null;

export function normalizeSlotId(slot?: string | null): ApiKeySlotId {
  if (!slot) return 'GLOBAL';
  const upper = String(slot).trim().toUpperCase();
  if (upper === 'GLOBAL' || upper === 'GEMINI_API_KEY') return 'GLOBAL';

  for (const [serviceId, envVar] of Object.entries(AI_SERVICE_ENV_MAP)) {
    if (upper === serviceId || upper === envVar.toUpperCase()) {
      return serviceId as AiServiceId;
    }
  }
  if (VALID_SERVICE_SLOTS.has(upper as AiServiceId)) {
    return upper as AiServiceId;
  }
  return 'GLOBAL';
}

export function isValidGeminiKeyString(key?: string | null): boolean {
  if (!key || typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (!trimmed || trimmed === DISABLED_API_KEY_MARKER) return false;
  if (/\s/.test(trimmed)) return false;
  if (trimmed.length < 20) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('your_') ||
    lower.includes('placeholder') ||
    lower.includes('example') ||
    lower === 'undefined' ||
    lower === 'null'
  ) {
    return false;
  }
  return true;
}

export function maskServerGeminiKey(key?: string | null): string {
  if (!key || !isValidGeminiKeyString(key)) return '';
  const trimmed = key.trim();
  if (trimmed.length <= 10) return `${trimmed.slice(0, 3)}...`;
  return `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`;
}

function readEnvKeyForSlot(slot: ApiKeySlotId): string | null {
  if (slot === 'GLOBAL') {
    const candidates = [
      process.env.GEMINI_API_KEY,
      process.env.GOOGLE_GENAI_API_KEY,
      process.env.GOOGLE_API_KEY,
    ];
    for (const c of candidates) {
      if (isValidGeminiKeyString(c)) return c!.trim();
    }
    return null;
  }
  const envVar = AI_SERVICE_ENV_MAP[slot];
  const val = process.env[envVar];
  return isValidGeminiKeyString(val) ? val!.trim() : null;
}

function readDbOverrideRaw(slot: ApiKeySlotId): string | null {
  try {
    const direct = getAppSetting(`api_key_override_${slot}`);
    if (direct && direct.trim()) return direct.trim();
    if (slot === 'GLOBAL') {
      const legacy = getAppSetting('gemini_api_key');
      if (legacy && legacy.trim()) return legacy.trim();
    }
  } catch {
    // Ignore DB errors during early boot
  }
  return null;
}

export function resolveServerSlotKey(slotInput: string): {
  slot: ApiKeySlotId;
  envVar: string;
  key: string | null;
  envKey: string | null;
  overrideKey: string | null;
  source: ApiKeySource;
  configured: boolean;
  ownConfigured: boolean;
} {
  const slot = normalizeSlotId(slotInput);
  const envVar = slot === 'GLOBAL' ? GLOBAL_API_KEY_SLOT.envVar : AI_SERVICE_ENV_MAP[slot];
  const envKey = readEnvKeyForSlot(slot);
  const rawOverride = readDbOverrideRaw(slot);

  let ownKey: string | null = null;
  let source: ApiKeySource = 'missing';
  let ownDisabled = false;

  if (rawOverride === DISABLED_API_KEY_MARKER) {
    ownDisabled = true;
    source = 'disabled';
  } else if (isValidGeminiKeyString(rawOverride)) {
    ownKey = rawOverride!.trim();
    source = 'database';
  } else if (envKey) {
    ownKey = envKey;
    source = 'env';
  }

  let effectiveKey: string | null = ownKey;
  if (!effectiveKey && slot !== 'GLOBAL' && !ownDisabled) {
    const globalResolved = resolveServerSlotKey('GLOBAL');
    if (globalResolved.key) {
      effectiveKey = globalResolved.key;
      source = 'global_fallback';
    }
  }

  return {
    slot,
    envVar,
    key: effectiveKey,
    envKey,
    overrideKey: rawOverride && rawOverride !== DISABLED_API_KEY_MARKER ? rawOverride : null,
    source,
    configured: Boolean(effectiveKey),
    ownConfigured: Boolean(ownKey),
  };
}

export function getActiveFlashModel(serviceName?: string): string {
  const cleanModel = (raw?: string | null) =>
    raw ? raw.trim().replace(/^googleai\//i, '') : '';

  if (serviceName) {
    try {
      const slot = normalizeSlotId(serviceName);
      if (slot !== 'GLOBAL') {
        const sectionSaved = cleanModel(getAppSetting(`model_service_${slot}`));
        if (sectionSaved && sectionSaved.toLowerCase() !== 'default') {
          return sectionSaved;
        }
      }
    } catch {}
  }

  try {
    const saved = cleanModel(getAppSetting('active_ai_model'));
    if (saved && !saved.toLowerCase().includes('default')) {
      return saved;
    }
  } catch {}

  const envModel = cleanModel(process.env.GEMINI_FLASH_MODEL);
  return envModel || DEFAULT_FLASH_MODEL;
}

export function getServerApiKeysOverview(): ApiKeySlotStatus[] {
  const globalResolved = resolveServerSlotKey('GLOBAL');
  const globalStatus: ApiKeySlotStatus = {
    slot: 'GLOBAL',
    envVar: GLOBAL_API_KEY_SLOT.envVar,
    label: GLOBAL_API_KEY_SLOT.label,
    description: GLOBAL_API_KEY_SLOT.description,
    configured: globalResolved.configured,
    ownConfigured: globalResolved.ownConfigured,
    source: globalResolved.source,
    maskedPreview: globalResolved.key ? maskServerGeminiKey(globalResolved.key) : '',
    envDetected: Boolean(globalResolved.envKey),
    envMaskedPreview: globalResolved.envKey ? maskServerGeminiKey(globalResolved.envKey) : null,
    activeModel: getActiveFlashModel(),
  };

  const serviceStatuses: ApiKeySlotStatus[] = AI_SERVICE_DEFINITIONS.map((def) => {
    const res = resolveServerSlotKey(def.id);
    return {
      slot: def.id,
      envVar: def.envVar,
      label: def.label,
      description: def.description,
      configured: res.configured,
      ownConfigured: res.ownConfigured,
      source: res.source,
      maskedPreview: res.key ? maskServerGeminiKey(res.key) : '',
      envDetected: Boolean(res.envKey),
      envMaskedPreview: res.envKey ? maskServerGeminiKey(res.envKey) : null,
      activeModel: getActiveFlashModel(def.id),
    };
  });

  return [globalStatus, ...serviceStatuses];
}

export function getActiveGeminiApiKey(preferredEnvOrService?: string): string | null {
  if (preferredEnvOrService) {
    const resolved = resolveServerSlotKey(preferredEnvOrService);
    if (resolved.key) return resolved.key;
  }
  return resolveServerSlotKey('GLOBAL').key;
}

export function abortActiveAiOperations() {
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {}
    activeAbortController = null;
  }
}

export function getGenAI(preferredEnv?: string, explicitKey?: string): GoogleGenAI {
  const apiKey =
    (explicitKey && isValidGeminiKeyString(explicitKey) ? explicitKey.trim() : null) ||
    getActiveGeminiApiKey(preferredEnv);
  if (!apiKey) {
    throw new Error(
      'Nessuna chiave API Gemini configurata. Aggiungine una nelle Impostazioni API.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isTransientGeminiError(err: unknown): boolean {
  const raw = String((err as any)?.message || err || '').toLowerCase();
  return (
    raw.includes('503') ||
    raw.includes('unavailable') ||
    raw.includes('high demand') ||
    raw.includes('overloaded') ||
    raw.includes('429') ||
    raw.includes('resource_exhausted') ||
    raw.includes('quota exceeded') ||
    raw.includes('temporarily') ||
    raw.includes('econnreset') ||
    raw.includes('etimedout') ||
    raw.includes('fetch failed')
  );
}

export function formatGeminiErrorMessage(err: unknown): string {
  const raw = String((err as any)?.message || err || '').trim();
  if (!raw) return 'Errore imprevisto durante la chiamata al modello IA.';

  let parsedCode: number | undefined;
  let parsedStatus = '';
  let parsedMessage = raw;

  try {
    const jsonStart = raw.indexOf('{');
    if (jsonStart !== -1) {
      const parsed = JSON.parse(raw.slice(jsonStart));
      if (parsed?.error) {
        parsedCode = Number(parsed.error.code) || undefined;
        parsedStatus = String(parsed.error.status || '');
        if (parsed.error.message) parsedMessage = String(parsed.error.message);
      }
    }
  } catch {
    // Non JSON: mantieni raw
  }

  const lower = `${parsedStatus} ${parsedMessage} ${raw}`.toLowerCase();
  if (
    parsedCode === 503 ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded')
  ) {
    return 'Il modello IA è temporaneamente sovraccarico (503). Riprova tra qualche secondo oppure seleziona un altro modello in Sistema → Modelli IA.';
  }
  if (parsedCode === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return 'Limite temporaneo di richieste Gemini raggiunto (429). Attendi qualche secondo e riprova.';
  }
  if (parsedCode === 401 || parsedCode === 403 || lower.includes('api_key_invalid') || lower.includes('permission_denied')) {
    return 'Chiave API Gemini non valida o non autorizzata. Verifica la chiave nelle Impostazioni API.';
  }

  return parsedMessage;
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function safeGenerateContent(
  genAi: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  _serviceName?: string
) {
  const controller = new AbortController();
  activeAbortController = controller;
  const externalSignal = (params.config as any)?.abortSignal as AbortSignal | undefined;
  const cleanModel = typeof params.model === 'string' ? params.model.trim().replace(/^googleai\//i, '') : params.model;
  const maxAttempts = 2;

  try {
    let lastErr: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (controller.signal.aborted || externalSignal?.aborted) {
        throw new Error('Operazione IA annullata dall’utente.');
      }
      try {
        const response = await genAi.models.generateContent({
          ...params,
          model: cleanModel,
          config: {
            ...(params.config || {}),
            abortSignal: externalSignal || controller.signal,
          },
        });
        return response;
      } catch (err) {
        lastErr = err;
        if (
          attempt < maxAttempts - 1 &&
          isTransientGeminiError(err) &&
          !controller.signal.aborted &&
          !externalSignal?.aborted
        ) {
          await sleepMs(1000 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  } finally {
    if (activeAbortController === controller) {
      activeAbortController = null;
    }
  }
}

export async function testGeminiModel(
  modelName: string,
  explicitKey?: string,
  preferredServiceOrEnv?: string
): Promise<{ success: boolean; latencyMs?: number; message?: string; error?: string }> {
  const startTime = Date.now();
  try {
    const ai = getGenAI(preferredServiceOrEnv, explicitKey);
    const cleanModel =
      modelName.trim().replace(/^googleai\//i, '') || getActiveFlashModel(preferredServiceOrEnv);
    await ai.models.generateContent({
      model: cleanModel,
      contents: 'Rispondi esclusivamente con la parola "OK".',
    });
    const latencyMs = Date.now() - startTime;
    return {
      success: true,
      latencyMs,
      message: `Modello ${cleanModel} operativo in ${latencyMs}ms`,
    };
  } catch (err: any) {
    return {
      success: false,
      latencyMs: Date.now() - startTime,
      error: err?.message || String(err),
    };
  }
}
