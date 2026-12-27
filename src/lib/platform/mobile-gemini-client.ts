'use client';

import { getUserGeminiApiKey } from './secure-key-store';
import { fetchGeminiModelsFromRest, type RawGeminiModel } from '@/lib/ai-model-discovery';

export interface MobileGeminiGenerateOptions {
  contents: any;
  model?: string;
  fallbackModels?: string[];
  systemInstruction?: string;
  responseMimeType?: string;
  responseSchema?: any;
  temperature?: number;
  serviceName?: string;
}

export interface MobileGeminiTestResult {
  success: boolean;
  latencyMs: number;
  model: string;
  message?: string;
  error?: string;
}

const DEFAULT_MOBILE_FALLBACK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
];

function sanitizeModelId(modelName?: string): string {
  if (!modelName) return 'gemini-4-hydrogen';
  return modelName.trim().replace(/^googleai\//i, '').replace(/^models\//i, '') || 'gemini-4-hydrogen';
}

function normalizeGeminiContents(contents: any): Array<{ role?: string; parts: any[] }> {
  if (typeof contents === 'string') {
    return [{ role: 'user', parts: [{ text: contents }] }];
  }
  if (Array.isArray(contents)) {
    if (contents.every((item) => item && typeof item === 'object' && Array.isArray(item.parts))) {
      return contents;
    }
    const parts = contents.map((item) => {
      if (typeof item === 'string') return { text: item };
      if (item && typeof item === 'object' && ('text' in item || 'inlineData' in item)) return item;
      return { text: JSON.stringify(item) };
    });
    return [{ role: 'user', parts }];
  }
  if (contents && typeof contents === 'object' && Array.isArray(contents.parts)) {
    return [contents];
  }
  return [{ role: 'user', parts: [{ text: String(contents ?? '') }] }];
}

function mapGeminiErrorMessage(err: any, modelName: string): string {
  const raw = err?.message || String(err || '');
  const lower = raw.toLowerCase();

  if (
    raw.includes('403') ||
    raw.includes('401') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('api key not valid')
  ) {
    return 'Chiave API Gemini non valida o non autorizzata. Verifica la chiave inserita nelle Impostazioni.';
  }
  if (raw.includes('429') || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return `Quota esaurita o limite richieste raggiunto su "${modelName}" (429). Riprova tra qualche secondo.`;
  }
  if (
    raw.includes('503') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    lower.includes('unavailable')
  ) {
    return `Modello "${modelName}" temporaneamente sovraccarico (503). Riprova tra poco.`;
  }
  if (raw.includes('404') || lower.includes('not found') || lower.includes('not_found')) {
    return `Modello "${modelName}" non disponibile sull'API Gemini (404).`;
  }
  if (lower.includes('timeout')) {
    return `Timeout della risposta IA su "${modelName}". Controlla la connessione Internet e riprova.`;
  }
  return raw || 'Errore sconosciuto durante la chiamata Gemini.';
}

async function callGeminiRest(
  apiKey: string,
  model: string,
  options: MobileGeminiGenerateOptions
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const generationConfig: Record<string, any> = {};
  if (options.responseMimeType) generationConfig.responseMimeType = options.responseMimeType;
  if (options.responseSchema) generationConfig.responseSchema = options.responseSchema;
  if (typeof options.temperature === 'number') generationConfig.temperature = options.temperature;

  const body: Record<string, any> = {
    contents: normalizeGeminiContents(options.contents),
  };

  if (options.systemInstruction) {
    body.systemInstruction = { parts: [{ text: options.systemInstruction }] };
  }
  if (Object.keys(generationConfig).length > 0) {
    body.generationConfig = generationConfig;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(`${res.status} ${errMsg}`);
  }

  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts
        .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
        .join('')
    : '';
  return text;
}

export async function testUserGeminiKey(
  explicitKey?: string,
  modelName = 'gemini-4-hydrogen',
  serviceName?: string
): Promise<MobileGeminiTestResult> {
  const start = Date.now();
  const cleanModel = sanitizeModelId(modelName);
  const apiKey = (explicitKey || (await getUserGeminiApiKey(serviceName)) || '').trim();

  if (!apiKey) {
    return {
      success: false,
      latencyMs: 0,
      model: cleanModel,
      error: 'Nessuna chiave API personale salvata sul dispositivo per questa sezione.',
    };
  }

  try {
    const rawText = await callGeminiRest(apiKey, cleanModel, {
      contents: 'Rispondi esclusivamente con la parola "OK".',
    });

    const latencyMs = Date.now() - start;
    const text = (rawText || '').trim().slice(0, 30) || 'OK';

    return {
      success: true,
      latencyMs,
      model: cleanModel,
      message: `Chiave valida! Modello ${cleanModel} operativo (${latencyMs}ms: "${text}").`,
    };
  } catch (err: any) {
    return {
      success: false,
      latencyMs: Date.now() - start,
      model: cleanModel,
      error: mapGeminiErrorMessage(err, cleanModel),
    };
  }
}

export async function generateWithUserGeminiKey(
  options: MobileGeminiGenerateOptions
): Promise<{ text: string; modelUsed: string }> {
  const apiKey = await getUserGeminiApiKey(options.serviceName);
  if (!apiKey) {
    throw new Error(
      'Nessuna chiave API Gemini personale configurata. Vai in Sistema → IA & Chiavi API per inserirla.'
    );
  }

  const primary = sanitizeModelId(options.model);
  const fallbacks = options.fallbackModels?.length
    ? options.fallbackModels.map(sanitizeModelId)
    : DEFAULT_MOBILE_FALLBACK_MODELS;
  const modelsToTry = Array.from(new Set([primary, ...fallbacks]));

  let lastError: any = null;

  for (const model of modelsToTry) {
    try {
      const text = await callGeminiRest(apiKey, model, options);
      if (!text.trim()) {
        throw new Error(`Risposta vuota dal modello ${model}.`);
      }

      return { text, modelUsed: model };
    } catch (err: any) {
      lastError = err;
      const msg = (err?.message || String(err)).toLowerCase();
      const isAuthError =
        msg.includes('401') ||
        msg.includes('403') ||
        msg.includes('api_key_invalid') ||
        msg.includes('api key not valid');

      if (isAuthError) {
        throw new Error(mapGeminiErrorMessage(err, model));
      }
    }
  }

  throw new Error(mapGeminiErrorMessage(lastError, primary));
}

export async function listAvailableGeminiModelsWithUserKey(serviceName?: string): Promise<RawGeminiModel[]> {
  const apiKey = (await getUserGeminiApiKey(serviceName))?.trim() || '';
  if (!apiKey) {
    throw new Error(
      'Nessuna chiave API Gemini personale configurata sul dispositivo. Inseriscila in Sistema → IA & Chiavi API.'
    );
  }
  return fetchGeminiModelsFromRest(apiKey, { isServer: false });
}

