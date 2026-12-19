import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { getAppSetting } from '@/lib/db';
import { getActiveGeminiApiKey, getGenAI, safeGenerateContent } from './genai-client';

export { z };

/**
 * @fileOverview Configurazione centralizzata Genkit e Google GenAI con Multi-Key Pooling.
 * Distribuisce il carico su diverse chiavi API per massimizzare le quote gratuite.
 */

export const getValidKey = (specificKeyEnv?: string): string | undefined => {
  return getActiveGeminiApiKey(specificKeyEnv) || undefined;
};

/**
 * Risolve dinamicamente il modello configurato dall'utente per Genkit.
 */
export const getActiveGenkitModel = (serviceName?: string): string => {
  let modelName = 'gemini-4-hydrogen';
  if (serviceName) {
    try {
      const sectionSaved = getAppSetting(`model_service_${serviceName}`);
      if (sectionSaved && sectionSaved.trim() && sectionSaved.trim() !== 'default') {
        modelName = sectionSaved.trim();
        return modelName.startsWith('googleai/') ? modelName : `googleai/${modelName}`;
      }
    } catch {}
  }
  try {
    const saved = getAppSetting('active_ai_model');
    if (saved && saved.trim() && !saved.toLowerCase().includes('default')) {
      modelName = saved.trim();
    } else if (process.env.GEMINI_FLASH_MODEL) {
      modelName = process.env.GEMINI_FLASH_MODEL;
    }
  } catch {}
  return modelName.startsWith('googleai/') ? modelName : `googleai/${modelName}`;
};

export const DEFAULT_GENKIT_FLASH_MODEL = getActiveGenkitModel();

function getNestedValue(obj: any, path: string): any {
  if (!obj) return undefined;
  const parts = path.split('.');
  let curr = obj;
  for (const p of parts) {
    if (curr === null || curr === undefined) return undefined;
    curr = curr[p];
  }
  return curr;
}

function renderTemplate(template: string, data: Record<string, any>): string {
  if (!template) return '';
  let result = template;

  // Handle {{#if key}}thenBlock{{else}}elseBlock{{/if}}
  result = result.replace(
    /\{\{#if\s+([\w\.]+)\}\}([\s\S]*?)(?:\{\{else\}\}([\s\S]*?))?\{\{\/if\}\}/g,
    (_, key, thenBlock, elseBlock) => {
      const val = getNestedValue(data, key);
      const isTruthy = Array.isArray(val) ? val.length > 0 : Boolean(val);
      return isTruthy ? thenBlock : (elseBlock || '');
    }
  );

  // Handle {{{key}}} or {{key}}
  result = result.replace(/\{\{\{?([\w\.]+)\}?\}\}/g, (_, key) => {
    const val = getNestedValue(data, key);
    if (val === undefined || val === null) return '';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  });

  return result;
}

function unwrapZodType(schema: any): { inner: any; isOptional: boolean; description?: string } {
  let curr = schema;
  let isOptional = false;
  let description: string | undefined = schema?.description || schema?._def?.description;

  for (let i = 0; i < 10 && curr?._def; i++) {
    if (!description && curr._def.description) {
      description = curr._def.description;
    }
    const typeName = curr._def.typeName;
    if (
      typeName === 'ZodOptional' ||
      typeName === 'ZodNullable' ||
      typeName === 'ZodDefault' ||
      typeName === 'ZodCatch' ||
      typeName === 'ZodReadonly'
    ) {
      if (typeName === 'ZodOptional' || typeName === 'ZodNullable' || typeName === 'ZodDefault') {
        isOptional = true;
      }
      curr = curr._def.innerType;
      continue;
    }
    if (typeName === 'ZodEffects') {
      curr = curr._def.schema;
      continue;
    }
    break;
  }

  return { inner: curr, isOptional, description };
}

function zodToGeminiSchema(schema: any): any | undefined {
  if (!schema || !schema._def) return undefined;
  const { inner, description } = unwrapZodType(schema);
  if (!inner?._def) return undefined;

  const typeName = inner._def.typeName;
  const withDesc = (obj: Record<string, any>) =>
    description ? { ...obj, description } : obj;

  switch (typeName) {
    case 'ZodString':
      return withDesc({ type: Type.STRING });

    case 'ZodNumber': {
      const isInt = Array.isArray(inner._def.checks) && inner._def.checks.some((c: any) => c.kind === 'int');
      return withDesc({ type: isInt ? Type.INTEGER : Type.NUMBER });
    }

    case 'ZodBoolean':
      return withDesc({ type: Type.BOOLEAN });

    case 'ZodEnum':
      return withDesc({
        type: Type.STRING,
        enum: Array.isArray(inner._def.values) ? inner._def.values : undefined,
      });

    case 'ZodNativeEnum': {
      const vals = Object.values(inner._def.values || {}).filter((v) => typeof v === 'string');
      return withDesc({
        type: Type.STRING,
        ...(vals.length > 0 ? { enum: vals } : {}),
      });
    }

    case 'ZodLiteral': {
      const val = inner._def.value;
      const t =
        typeof val === 'number'
          ? Type.NUMBER
          : typeof val === 'boolean'
            ? Type.BOOLEAN
            : Type.STRING;
      return withDesc({ type: t });
    }

    case 'ZodArray': {
      const itemSchema = zodToGeminiSchema(inner._def.type) || { type: Type.STRING };
      return withDesc({
        type: Type.ARRAY,
        items: itemSchema,
      });
    }

    case 'ZodObject': {
      const shape = typeof inner._def.shape === 'function' ? inner._def.shape() : inner._def.shape || {};
      const properties: Record<string, any> = {};
      const required: string[] = [];

      for (const [key, fieldSchema] of Object.entries(shape)) {
        const converted = zodToGeminiSchema(fieldSchema);
        if (converted) {
          properties[key] = converted;
          const unwrapped = unwrapZodType(fieldSchema);
          if (!unwrapped.isOptional) {
            required.push(key);
          }
        }
      }

      if (Object.keys(properties).length === 0) return undefined;
      return withDesc({
        type: Type.OBJECT,
        properties,
        ...(required.length > 0 ? { required } : {}),
      });
    }

    case 'ZodRecord':
      return withDesc({ type: Type.OBJECT });

    case 'ZodUnion':
    case 'ZodDiscriminatedUnion': {
      const options = Array.isArray(inner._def.options) ? inner._def.options : [];
      for (const opt of options) {
        const unwrapped = unwrapZodType(opt);
        if (unwrapped.inner?._def?.typeName !== 'ZodNull' && unwrapped.inner?._def?.typeName !== 'ZodUndefined') {
          return zodToGeminiSchema(opt);
        }
      }
      return withDesc({ type: Type.STRING });
    }

    default:
      return withDesc({ type: Type.STRING });
  }
}

function stripNulls(val: any): any {
  if (val === null) return undefined;
  if (Array.isArray(val)) return val.map(stripNulls).filter((v) => v !== undefined);
  if (val && typeof val === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== null && v !== undefined) {
        out[k] = stripNulls(v);
      }
    }
    return out;
  }
  return val;
}

function extractJsonPayload(rawText: string): any {
  const cleaned = rawText
    .replace(/^\s*```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {}

  const objStart = cleaned.indexOf('{');
  const arrStart = cleaned.indexOf('[');
  const start =
    objStart === -1 ? arrStart : arrStart === -1 ? objStart : Math.min(objStart, arrStart);

  if (start !== -1) {
    const openChar = cleaned[start];
    const closeChar = openChar === '[' ? ']' : '}';
    const end = cleaned.lastIndexOf(closeChar);
    if (end > start) {
      const slice = cleaned.slice(start, end + 1);
      try {
        return JSON.parse(slice);
      } catch {}
    }
  }

  return undefined;
}

function parseWithSchema(schema: z.ZodTypeAny, responseText: string): any {
  let rawJson = extractJsonPayload(responseText);
  if (rawJson === undefined) {
    throw new Error('La risposta del modello non contiene un blocco JSON valido.');
  }

  const unwrapped = unwrapZodType(schema);
  if (unwrapped.inner?._def?.typeName === 'ZodObject' && Array.isArray(rawJson) && rawJson.length > 0) {
    rawJson = rawJson[0];
  }

  const sanitized = stripNulls(rawJson);
  const parsed = schema.safeParse(sanitized);
  if (parsed.success) {
    return parsed.data;
  }

  // Tentativo secondario con JSON grezzo prima di arrendersi
  const rawParsed = schema.safeParse(rawJson);
  if (rawParsed.success) {
    return rawParsed.data;
  }

  console.warn('[GenkitAdapter] Schema mismatch:', (parsed as any)?.error?.issues?.slice(0, 3));
  if (sanitized && typeof sanitized === 'object') {
    return sanitized;
  }
  throw new Error('Struttura JSON generata non compatibile con lo schema richiesto.');
}

export class GenkitAdapter {
  private serviceName: string;
  private envVar: string;
  public options: any;

  constructor(serviceNameOrConfig?: any, envVar?: string) {
    if (typeof serviceNameOrConfig === 'string') {
      this.serviceName = serviceNameOrConfig;
      this.envVar = envVar || 'GEMINI_API_KEY_MASTER';
    } else {
      this.serviceName = 'DEFAULT';
      this.envVar = 'GEMINI_API_KEY_MASTER';
    }
    this.options = { model: getActiveGenkitModel(this.serviceName) };
  }

  definePrompt(options: {
    name?: string;
    input?: { schema?: z.ZodTypeAny };
    output?: { schema?: z.ZodTypeAny };
    config?: any;
    prompt: string | ((input: any) => string);
  }) {
    const self = this;
    return async function promptCallable(input: any) {
      let ai: GoogleGenAI;
      try {
        ai = getGenAI(self.envVar);
      } catch {
        const apiKey = getValidKey(self.envVar);
        ai = new GoogleGenAI({ apiKey });
      }

      const rawModel =
        (input && input.selectedModel) ||
        getActiveGenkitModel(self.serviceName) ||
        self.options?.model;
      const model = rawModel.replace(/^googleai\//, '') || 'gemini-4-hydrogen';

      const promptText =
        typeof options.prompt === 'function'
          ? options.prompt(input)
          : renderTemplate(options.prompt, input || {});

      const reqConfig: any = {
        model,
        contents: promptText,
      };

      const outputSchema = options.output?.schema;
      if (outputSchema) {
        const responseSchema = zodToGeminiSchema(outputSchema);
        reqConfig.config = {
          responseMimeType: 'application/json',
          ...(responseSchema ? { responseSchema } : {}),
        };
      }

      let res: any;
      try {
        res = await safeGenerateContent(ai, reqConfig, self.serviceName);
      } catch (err: any) {
        const msg = String(err?.message || err).toLowerCase();
        // Se il modello/API rifiuta responseSchema specifico, riprova con solo responseMimeType JSON
        if (reqConfig.config?.responseSchema && (msg.includes('schema') || msg.includes('400') || msg.includes('invalid'))) {
          const fallbackConfig = {
            ...reqConfig,
            config: { responseMimeType: 'application/json' },
          };
          res = await safeGenerateContent(ai, fallbackConfig, self.serviceName);
        } else {
          throw err;
        }
      }

      const responseText = res.text || '';
      const parsedOutput = outputSchema ? parseWithSchema(outputSchema, responseText) : responseText;

      return {
        text: responseText,
        output: parsedOutput,
      };
    };
  }

  defineFlow(
    config: { name: string; inputSchema?: z.ZodTypeAny; outputSchema?: z.ZodTypeAny },
    fn: (input: any) => Promise<any>
  ) {
    return async function flowCallable(input: any) {
      if (config.inputSchema) {
        try {
          input = config.inputSchema.parse(input);
        } catch {
          // Keep raw input if schema parse fails
        }
      }
      const result = await fn(input);
      if (config.outputSchema && result) {
        try {
          return config.outputSchema.parse(result);
        } catch {
          return result;
        }
      }
      return result;
    };
  }

  async generate(options: {
    prompt: string | any[];
    model?: string;
    config?: any;
  }) {
    let ai: GoogleGenAI;
    try {
      ai = getGenAI(this.envVar);
    } catch {
      const apiKey = getValidKey(this.envVar);
      ai = new GoogleGenAI({ apiKey });
    }
    let model = options.model || getActiveGenkitModel(this.serviceName) || this.options?.model;
    model = model.replace(/^googleai\//, '') || 'gemini-4-hydrogen';

    const reqConfig: any = {
      model,
      contents: Array.isArray(options.prompt) ? options.prompt : [{ text: options.prompt }],
    };

    if (options.config) {
      reqConfig.config = options.config;
    }

    const res = await safeGenerateContent(ai, reqConfig, this.serviceName);
    return {
      text: res.text || '',
    };
  }
}

export function googleAI(config?: any) {
  return config;
}

export function genkit(config?: any) {
  return new GenkitAdapter(config);
}

const createAiInstance = (serviceName: string, envVar: string) => {
  return new GenkitAdapter(serviceName, envVar);
};

// Istanze separate per pooling di quote (RPM/RPD)
export const storyAi = createAiInstance('STORY', 'GEMINI_API_KEY_STORY');
export const summaryAi = createAiInstance('SUMMARY', 'GEMINI_API_KEY_SUMMARY');
export const shopAi = createAiInstance('SHOPS', 'GEMINI_API_KEY_SHOPS');
export const worldAi = createAiInstance('WORLD', 'GEMINI_API_KEY_WORLD');
export const extractionAi = createAiInstance('EXTRACTION', 'GEMINI_API_KEY_EXTRACTION');
export const catalogAi = createAiInstance('IMPORT', 'GEMINI_API_KEY_IMPORT');

export function updateGenkitActiveModel(modelName: string) {
  const formatted = modelName.startsWith('googleai/') ? modelName : `googleai/${modelName}`;
  const instances = [storyAi, summaryAi, shopAi, worldAi, extractionAi, catalogAi];
  for (const inst of instances) {
    if (inst && (inst as any).options) {
      (inst as any).options.model = formatted;
    }
  }
}

// Istanza predefinita per compatibilità
export const ai = storyAi;
