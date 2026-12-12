import { GoogleGenAI } from '@google/genai';
import { getAppSetting } from '@/lib/db';
import { log } from '@/lib/logger';
import { logApiUsage } from '@/lib/db';
import {
  AI_SERVICE_DEFINITIONS,
  GLOBAL_API_KEY_SLOT,
  type AiServiceId,
  type ApiKeySlotId,
  type ApiKeySlotStatus,
} from '@/lib/ai-services';

export const DISABLED_API_KEY_MARKER = '__DISABLED__';

const ENV_KEY_CANDIDATES_BY_SLOT: Record<ApiKeySlotId, string[]> = {
  GLOBAL: ['GEMINI_API_KEY', 'GOOGLE_GENAI_API_KEY', 'GOOGLE_API_KEY'],
  STORY: ['GEMINI_API_KEY_STORY'],
  SUMMARY: ['GEMINI_API_KEY_SUMMARY'],
  WORLD: ['GEMINI_API_KEY_WORLD'],
  SHOPS: ['GEMINI_API_KEY_SHOPS'],
  EXTRACTION: ['GEMINI_API_KEY_EXTRACTION'],
  IMPORT: ['GEMINI_API_KEY_IMPORT'],
};

const KNOWN_SERVICES = new Set<AiServiceId>([
  'STORY',
  'SUMMARY',
  'WORLD',
  'SHOPS',
  'EXTRACTION',
  'IMPORT',
]);

export function isValidGeminiKeyString(raw?: string | null): boolean {
  if (!raw) return false;
  const clean = raw.trim();
  if (!clean || clean === DISABLED_API_KEY_MARKER) return false;
  if (clean.length < 20 || /\s/.test(clean)) return false;

  const lower = clean.toLowerCase();
  const invalidValues = [
    '',
    'undefined',
    'null',
    'tua_chiave_qui',
    'your_key_here',
    '<your_key_here>',
    'insert_key_here',
    'aizasy_placeholder',
  ];
  if (invalidValues.includes(lower) || clean.startsWith('YOUR_')) {
    return false;
  }
  return true;
}

export function maskServerGeminiKey(key?: string | null): string {
  const clean = (key || '').trim();
  if (!clean || !isValidGeminiKeyString(clean)) return 'Non configurata';
  if (clean.length <= 10) return '••••••••';
  return `${clean.slice(0, 6)}••••••${clean.slice(-4)}`;
}

export function normalizeSlotId(serviceOrEnv?: string | null): ApiKeySlotId {
  const upper = (serviceOrEnv || '').trim().toUpperCase();
  if (!upper || upper === 'GLOBAL' || upper === 'GEMINI_API_KEY' || upper === 'GOOGLE_GENAI_API_KEY') {
    return 'GLOBAL';
  }
  if (upper.startsWith('GEMINI_API_KEY_')) {
    const suffix = upper.replace('GEMINI_API_KEY_', '') as AiServiceId;
    if (KNOWN_SERVICES.has(suffix)) return suffix;
  }
  if (KNOWN_SERVICES.has(upper as AiServiceId)) return upper as AiServiceId;
  return 'GLOBAL';
}

function readEnvKeyForSlot(slot: ApiKeySlotId): string | null {
  for (const envName of ENV_KEY_CANDIDATES_BY_SLOT[slot]) {
    const val = process.env[envName];
    if (isValidGeminiKeyString(val)) {
      return val!.trim();
    }
  }
  return null;
}

function readDbOverrideForSlot(slot: ApiKeySlotId): string | null {
  try {
    const explicit = getAppSetting(`api_key_override_${slot}`);
    if (explicit !== null && explicit !== undefined && explicit !== '') {
      return explicit.trim();
    }
    if (slot === 'GLOBAL') {
      const legacy = getAppSetting('gemini_api_key');
      if (legacy && isValidGeminiKeyString(legacy)) {
        return legacy.trim();
      }
    }
  } catch {}
  return null;
}

export function resolveServerSlotKey(slot: ApiKeySlotId): {
  activeKey: string | null;
  ownKey: string | null;
  source: ApiKeySlotStatus['source'];
  envKey: string | null;
} {
  const envKey = readEnvKeyForSlot(slot);
  const dbRaw = readDbOverrideForSlot(slot);

  if (dbRaw === DISABLED_API_KEY_MARKER) {
    return {
      activeKey: null,
      ownKey: null,
      source: 'disabled',
      envKey,
    };
  }

  if (dbRaw && isValidGeminiKeyString(dbRaw)) {
    return {
      activeKey: dbRaw,
      ownKey: dbRaw,
      source: 'database',
      envKey,
    };
  }

  if (envKey) {
    return {
      activeKey: envKey,
      ownKey: envKey,
      source: 'env',
      envKey,
    };
  }

  return {
    activeKey: null,
    ownKey: null,
    source: 'missing',
    envKey: null,
  };
}

/**
 * Trova la chiave API Gemini valida per un servizio specifico o per lo slot globale.
 * Nessun placeholder fittizio: se non configurata, ritorna null.
 */
export function getActiveGeminiApiKey(preferredEnvOrService?: string): string | null {
  const slot = normalizeSlotId(preferredEnvOrService);
  if (slot !== 'GLOBAL') {
    const dedicated = resolveServerSlotKey(slot);
    if (dedicated.activeKey) return dedicated.activeKey;
  }

  const globalResolved = resolveServerSlotKey('GLOBAL');
  if (globalResolved.activeKey) return globalResolved.activeKey;

  if (!preferredEnvOrService) {
    for (const svc of AI_SERVICE_DEFINITIONS) {
      const svcResolved = resolveServerSlotKey(svc.id);
      if (svcResolved.activeKey) return svcResolved.activeKey;
    }
  }

  return null;
}

export function getAllValidGeminiApiKeys(preferredEnvOrService?: string): string[] {
  const keys: string[] = [];
  const pushUnique = (k?: string | null) => {
    if (k && isValidGeminiKeyString(k) && !keys.includes(k.trim())) {
      keys.push(k.trim());
    }
  };

  const slot = normalizeSlotId(preferredEnvOrService);
  if (slot !== 'GLOBAL') {
    pushUnique(resolveServerSlotKey(slot).activeKey);
  }
  pushUnique(resolveServerSlotKey('GLOBAL').activeKey);

  for (const svc of AI_SERVICE_DEFINITIONS) {
    pushUnique(resolveServerSlotKey(svc.id).activeKey);
  }

  return keys;
}

export function getServerApiKeysOverview(): ApiKeySlotStatus[] {
  const globalRes = resolveServerSlotKey('GLOBAL');
  const globalModel = getActiveFlashModel();

  const slots: ApiKeySlotStatus[] = [
    {
      slot: 'GLOBAL',
      envVar: GLOBAL_API_KEY_SLOT.envVar,
      label: GLOBAL_API_KEY_SLOT.label,
      description: GLOBAL_API_KEY_SLOT.description,
      configured: Boolean(globalRes.activeKey),
      ownConfigured: Boolean(globalRes.ownKey),
      source: globalRes.source,
      maskedPreview: globalRes.activeKey
        ? maskServerGeminiKey(globalRes.activeKey)
        : globalRes.source === 'disabled' && globalRes.envKey
          ? `Disattivata (.env rilevata: ${maskServerGeminiKey(globalRes.envKey)})`
          : 'Non configurata',
      envDetected: Boolean(globalRes.envKey),
      envMaskedPreview: globalRes.envKey ? maskServerGeminiKey(globalRes.envKey) : null,
      activeModel: globalModel,
    },
  ];

  for (const svc of AI_SERVICE_DEFINITIONS) {
    const res = resolveServerSlotKey(svc.id);
    const activeModel = getActiveFlashModel(svc.id);
    const isUsingGlobalFallback = res.source === 'missing' && Boolean(globalRes.activeKey);
    const configured = Boolean(res.activeKey) || isUsingGlobalFallback;
    const source: ApiKeySlotStatus['source'] =
      res.ownKey
        ? res.source
        : isUsingGlobalFallback
          ? 'global_fallback'
          : res.source;

    const maskedPreview = res.activeKey
      ? maskServerGeminiKey(res.activeKey)
      : isUsingGlobalFallback
        ? `Fallback globale (${maskServerGeminiKey(globalRes.activeKey)})`
        : res.source === 'disabled' && res.envKey
          ? `Disattivata (.env rilevata: ${maskServerGeminiKey(res.envKey)})`
          : 'Non configurata';

    slots.push({
      slot: svc.id,
      envVar: svc.envVar,
      label: svc.label,
      description: svc.description,
      configured,
      ownConfigured: Boolean(res.ownKey),
      source,
      maskedPreview,
      envDetected: Boolean(res.envKey),
      envMaskedPreview: res.envKey ? maskServerGeminiKey(res.envKey) : null,
      activeModel,
    });
  }

  return slots;
}

let inMemoryFallbackModel: string | null = null;

export function sanitizeModelName(modelName: string): string {
  if (!modelName) return 'gemini-3.8-flash';
  const clean = modelName.trim().replace(/^googleai\//i, '');
  return clean || 'gemini-3.8-flash';
}

/**
 * Recupera dinamicamente il modello Flash attivo configurato dall'utente (da SQLite o da ENV).
 * Supporta la selezione del modello per singola sezione (es. STORY, WORLD, SHOPS, IMPORT, EXTRACTION).
 */
export function getActiveFlashModel(serviceName?: string): string {
  if (serviceName) {
    try {
      const sectionSaved = getAppSetting(`model_service_${serviceName}`);
      if (sectionSaved && sectionSaved.trim() && sectionSaved.trim().toLowerCase() !== 'default') {
        return sanitizeModelName(sectionSaved.trim());
      }
    } catch {}
  }
  if (inMemoryFallbackModel) {
    return sanitizeModelName(inMemoryFallbackModel);
  }
  try {
    const saved = getAppSetting('active_ai_model');
    if (saved && saved.trim()) {
      return sanitizeModelName(saved.trim());
    }
  } catch {}
  return sanitizeModelName(process.env.GEMINI_FLASH_MODEL || 'gemini-4-hydrogen');
}

export const DEFAULT_FLASH_MODEL = 'gemini-4-hydrogen';

let activeOperationsAbortFlag = false;

export function abortActiveAiOperations() {
  activeOperationsAbortFlag = true;
  log(`[GenAI] Ricevuto segnale di abort immediato da parte dell'utente.`);
  setTimeout(() => {
    activeOperationsAbortFlag = false;
  }, 4000);
}

export function isAiOperationAborted(): boolean {
  return activeOperationsAbortFlag;
}

/**
 * Esegue generateContent con fallback e retries intelligenti sui modelli attivi supportati.
 */
export async function safeGenerateContent(
  genAi: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  serviceName?: string
) {
  if (isAiOperationAborted()) {
    throw new Error("Operazione IA interrotta dall'utente.");
  }

  const activeModel = getActiveFlashModel(serviceName);
  const rawRequested = sanitizeModelName(params.model || activeModel);

  const baseOrder = [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
    'gemini-3.8-flash',
    'gemini-2.5-flash',
  ];

  let modelsToTry: string[];
  if (rawRequested && rawRequested !== 'gemini-2.5-flash') {
    modelsToTry = Array.from(new Set([rawRequested, ...baseOrder]));
  } else {
    modelsToTry = [...baseOrder];
  }

  const apiKeys = getAllValidGeminiApiKeys(serviceName);
  if (apiKeys.length === 0) {
    throw new Error(
      'Nessuna chiave API Gemini configurata. Vai in Sistema → IA & Chiavi API per inserirne almeno una.'
    );
  }

  let lastError: any = null;
  let totalAttempts = 0;
  const MAX_TOTAL_ATTEMPTS = 6;
  const startedAt = Date.now();
  const MAX_ELAPSED_MS = 48000;

  for (const model of modelsToTry) {
    if (isAiOperationAborted()) {
      throw new Error("Operazione IA interrotta dall'utente.");
    }
    if (totalAttempts >= MAX_TOTAL_ATTEMPTS || Date.now() - startedAt > MAX_ELAPSED_MS) {
      break;
    }

    for (let keyIdx = 0; keyIdx < apiKeys.length; keyIdx++) {
      if (isAiOperationAborted()) {
        throw new Error("Operazione IA interrotta dall'utente.");
      }
      if (totalAttempts >= MAX_TOTAL_ATTEMPTS || Date.now() - startedAt > MAX_ELAPSED_MS) {
        break;
      }

      totalAttempts++;
      const apiKey = apiKeys[keyIdx];
      const client = keyIdx === 0 ? genAi : new GoogleGenAI({ apiKey });

      log(`[GenAI] Tentativo ${totalAttempts}/${MAX_TOTAL_ATTEMPTS} con modello ${model}, chiave API #${keyIdx + 1}`);

      if (totalAttempts > 1) {
        for (let waited = 0; waited < 300; waited += 100) {
          if (isAiOperationAborted()) {
            throw new Error("Operazione IA interrotta dall'utente.");
          }
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }

      try {
        const generatePromise = client.models.generateContent({
          ...params,
          model: model,
        });

        let timerId: any = null;
        const timeoutPromise = new Promise((_, reject) => {
          timerId = setTimeout(() => {
            reject(new Error(`Timeout chiamata IA su modello ${model} superato (18s)`));
          }, 18000);
          if (timerId?.unref) timerId.unref();
        });

        const res = (await Promise.race([generatePromise, timeoutPromise])) as any;
        clearTimeout(timerId);

        log(`[GenAI] Successo con modello ${model}`);
        await logApiUsage(serviceName || 'IMPORT', 'success');
        return res;
      } catch (err: any) {
        lastError = err;
        await logApiUsage(serviceName || 'IMPORT', 'error');

        let msg = '';
        try {
          msg = err?.message || JSON.stringify(err);
        } catch {
          msg = String(err);
        }

        log(`[GenAI] Errore con modello ${model}, chiave API #${keyIdx + 1}: ${msg}`);

        const is503 =
          msg.includes('503') ||
          msg.toLowerCase().includes('high demand') ||
          msg.toLowerCase().includes('unavailable') ||
          msg.toLowerCase().includes('overloaded');
        const isTimeout = msg.toLowerCase().includes('timeout');
        const isQuotaError =
          msg.includes('429') ||
          msg.toLowerCase().includes('quota') ||
          msg.toLowerCase().includes('too many requests') ||
          msg.toLowerCase().includes('resource_exhausted') ||
          msg.toLowerCase().includes('resource exhausted') ||
          msg.toLowerCase().includes('exceeded') ||
          err?.status === 'RESOURCE_EXHAUSTED' ||
          err?.code === 429;

        if (isQuotaError) {
          log(`[GenAI] Quota esaurita sul modello ${model}. Failover immediato al modello successivo...`);
          break;
        } else if (is503 || isTimeout) {
          log(`[GenAI Failover Immediato] Modello ${model} sovraccarico o lento (${is503 ? '503 High Demand' : 'Timeout'}). Passaggio al modello successivo...`);
          break;
        }
      }
    }
  }

  const rawErrorMsg = lastError?.message || (typeof lastError === 'object' ? JSON.stringify(lastError) : String(lastError));
  log(`[GenAI Error] Tutti i tentativi esauriti (${totalAttempts}/${MAX_TOTAL_ATTEMPTS}): ${rawErrorMsg}`);

  const is503 =
    rawErrorMsg.includes('503') ||
    rawErrorMsg.toLowerCase().includes('service unavailable') ||
    rawErrorMsg.toLowerCase().includes('high demand') ||
    rawErrorMsg.toLowerCase().includes('overloaded');
  const isTimeout = rawErrorMsg.includes('524') || rawErrorMsg.toLowerCase().includes('timeout');
  const is429 =
    rawErrorMsg.includes('429') ||
    rawErrorMsg.toLowerCase().includes('quota') ||
    rawErrorMsg.toLowerCase().includes('resource_exhausted');

  if (isTimeout) {
    throw new Error("Servizio IA troppo lento (Timeout / 524). Riprova dopo aver ridotto la complessità dell'operazione.");
  } else if (is503) {
    throw new Error('Servizio IA temporaneamente occupato (Service Unavailable / 503). Riprova tra qualche secondo.');
  } else if (is429) {
    throw new Error('Quota IA momentaneamente esaurita (Rate Limit / 429). Riprova tra poco.');
  }

  throw new Error(rawErrorMsg || 'Tutti i tentativi con il modello IA sono falliti.');
}

/**
 * Testa la connettività e la latenza di un modello o di una specifica chiave API Gemini.
 */
export async function testGeminiModel(
  modelName: string,
  explicitKey?: string,
  preferredServiceOrEnv?: string
): Promise<{ success: boolean; latencyMs?: number; message?: string; error?: string }> {
  const startTime = Date.now();
  try {
    const cleanExplicit = explicitKey?.trim();
    const apiKey =
      cleanExplicit && isValidGeminiKeyString(cleanExplicit)
        ? cleanExplicit
        : getActiveGeminiApiKey(preferredServiceOrEnv);

    if (!apiKey) {
      throw new Error(
        'Nessuna chiave API Gemini configurata per questa sezione. Inserisci una chiave valida o imposta la chiave Globale.'
      );
    }

    const testClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 20000,
        retryOptions: { attempts: 1 },
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const cleanModel = modelName.trim().replace(/^googleai\//i, '');

    const callModel = async () => {
      const controller = new AbortController();
      let timerId: any = null;
      const timeoutPromise = new Promise((_, reject) => {
        timerId = setTimeout(() => {
          controller.abort();
          reject(new Error(`Timeout test connessione su "${cleanModel}" superato (22s).`));
        }, 22000);
        if (timerId?.unref) timerId.unref();
      });

      const req: Parameters<GoogleGenAI['models']['generateContent']>[0] = {
        model: cleanModel,
        contents: 'Rispondi esclusivamente con la parola "OK".',
        config: {
          abortSignal: controller.signal,
        },
      };

      const generatePromise = testClient.models.generateContent(req);
      try {
        return (await Promise.race([generatePromise, timeoutPromise])) as any;
      } finally {
        if (timerId) clearTimeout(timerId);
      }
    };

    const response = await callModel();
    const latencyMs = Date.now() - startTime;
    const text = response?.text || '';
    return {
      success: true,
      latencyMs,
      message: `Modello ${cleanModel} operativo! Risposta ricevuta in ${latencyMs}ms ("${text.trim().substring(0, 30) || 'OK'}")`,
    };
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    const rawMsg = err?.message || String(err);
    const lower = rawMsg.toLowerCase();
    let friendlyError = rawMsg;

    if (rawMsg.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
      if (lower.includes('limit: 0') || lower.includes('free_tier')) {
        friendlyError = `Modello "${modelName}" bloccato su Free Tier (quota gratuita = 0, codice 429). Questo modello richiede una API Key con fatturazione attiva (Paid Tier).`;
      } else {
        friendlyError = `Quota momentaneamente esaurita per "${modelName}" (429). Riprova tra qualche secondo.`;
      }
    } else if (rawMsg.includes('503') || lower.includes('unavailable') || lower.includes('overloaded') || lower.includes('high demand')) {
      friendlyError = `Modello "${modelName}" momentaneamente sovraccarico (503 High Demand). Riprova tra poco.`;
    } else if (rawMsg.includes('404') || lower.includes('not_found') || lower.includes('not found')) {
      friendlyError = `Modello "${modelName}" non trovato o non disponibile sull'API Gemini (404). Verifica l'identificativo esatto.`;
    } else if (rawMsg.includes('403') || rawMsg.includes('401') || lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
      friendlyError = `Chiave API non autorizzata o non valida per "${modelName}". Verifica la chiave configurata.`;
    }

    return {
      success: false,
      latencyMs,
      error: friendlyError,
    };
  }
}

/**
 * Ottiene un'istanza GoogleGenAI configurata con la chiave corretta (senza mutare process.env).
 */
export function getGenAI(preferredEnv?: string): GoogleGenAI {
  const key = getActiveGeminiApiKey(preferredEnv);
  if (!key) {
    throw new Error(
      'Nessuna chiave API Gemini configurata. Vai su Sistema → IA & Chiavi API per inserirne una valida.'
    );
  }

  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      retryOptions: { attempts: 1 },
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}
