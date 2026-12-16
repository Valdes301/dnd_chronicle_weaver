import db, { dbPath, getAppSetting, setAppSetting, logApiUsage, ensureSystemCampaignRow } from '@/lib/db';
import { testGeminiModel, getGenAI, safeGenerateContent, getActiveFlashModel } from '@/ai/genai-client';
import { updateGenkitActiveModel } from '@/ai/genkit';
import { formatNarrativeText, formatTitleOrTag, sanitizeMonsterType, cleanAiHallucinatoryLoops } from '@/lib/formatter';
import { extractBaseName, normalizeCompendiumName, actionResponse } from '@/lib/utils';
import { logAiError } from '@/lib/ai-logger';
import type { ApiStats } from '@/lib/types';
import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';

export function getAssetDir() {
    const baseDir = process.env.DATABASE_URL 
        ? path.dirname(process.env.DATABASE_URL.replace('file:', '')) 
        : path.join(process.cwd(), 'data');
    const assetPath = path.join(baseDir, 'assets');
    if (!fs.existsSync(assetPath)) {
        fs.mkdirSync(assetPath, { recursive: true });
    }
    return assetPath;
}

export function deleteAssetFile(imageUrl: string | null | undefined) {
    if (!imageUrl) return;
    try {
        if (imageUrl.startsWith('/api/assets/')) {
            const filename = imageUrl.replace('/api/assets/', '');
            const assetDir = getAssetDir();
            const filePath = path.join(assetDir, filename);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        } else if (imageUrl.startsWith('/uploads/')) {
            const filePath = path.join(process.cwd(), 'public', imageUrl);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }
    } catch (e) {
        console.warn("[deleteAssetFile] Errore eliminazione file:", e);
    }
}

export function saveBase64ImageDirectly(imageData?: string | null, entityName?: string): string | null {
    if (!imageData) return null;
    if (imageData.startsWith('/api/assets/') || imageData.startsWith('/uploads/') || imageData.startsWith('http')) {
        return imageData;
    }
    try {
        const matches = imageData.match(/^data:(.+);base64,(.+)$/);
        if (!matches || matches.length !== 3) return null;
        
        const extMatch = matches[1].match(/\/(png|jpg|jpeg|webp)/i);
        const ext = extMatch ? extMatch[1] : 'jpg';
        const buffer = Buffer.from(matches[2], 'base64');
        
        const sanitizeName = (entityName || 'img').toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 30);
        const filename = `${sanitizeName}_${Date.now()}_${Math.floor(Math.random() * 1000)}.${ext}`;
        
        const assetDir = getAssetDir();
        const filePath = path.join(assetDir, filename);
        fs.writeFileSync(filePath, buffer);
        
        return `/api/assets/${filename}`;
    } catch (e) {
        console.error("[saveBase64ImageDirectly] Errore salvataggio immagine:", e);
        return null;
    }
}

const exhaustedModelsCache = new Map<string, number>();

export function isModelExhausted(modelName: string): boolean {
    const expiresAt = exhaustedModelsCache.get(modelName);
    if (!expiresAt) return false;
    if (Date.now() > expiresAt) {
        exhaustedModelsCache.delete(modelName);
        return false;
    }
    return true;
}

export function markModelExhausted(modelName: string, durationMs = 2 * 60 * 1000) {
    exhaustedModelsCache.set(modelName, Date.now() + durationMs);
    console.warn(`[AI-ROUTER] Modello ${modelName} segnato come esausto per ${durationMs / 1000}s`);
}

export async function runAiWithRetry<T>(
    fn: (modelName: string) => Promise<T>,
    requestedModel?: string,
    sectionKey?: string
): Promise<T> {
    const knownSections = ['STORY', 'WORLD', 'SUMMARY', 'SHOPS', 'EXTRACTION', 'IMPORT'];
    let resolvedRequestedModel = requestedModel;
    let resolvedSectionKey = sectionKey;
    if (!resolvedSectionKey && resolvedRequestedModel && knownSections.includes(resolvedRequestedModel.trim().toUpperCase())) {
        resolvedSectionKey = resolvedRequestedModel.trim().toUpperCase();
        resolvedRequestedModel = undefined;
    }

    const candidateModels: string[] = [];
    
    // 1. Modello attivo specifico per la sezione (se presente)
    if (resolvedSectionKey) {
        const secModel = getActiveFlashModel(resolvedSectionKey);
        if (secModel && secModel.trim() && !candidateModels.includes(secModel.trim())) {
            candidateModels.push(secModel.trim());
        }
    }

    // 2. Modello globale attivo salvato nel sistema (es. Gemini 4 Hydrogen)
    const globalActive = getAppSetting('active_ai_model');
    if (globalActive && globalActive.trim() && !globalActive.toLowerCase().includes('default')) {
        const cleanGlobal = globalActive.trim().replace(/^googleai\//i, '');
        if (!candidateModels.includes(cleanGlobal)) {
            candidateModels.push(cleanGlobal);
        }
    }

    // 3. Modello richiesto (se esplicito e valido)
    if (resolvedRequestedModel && resolvedRequestedModel.trim()) {
        const cleanReq = resolvedRequestedModel.trim().replace(/^googleai\//i, '');
        if (!candidateModels.includes(cleanReq)) {
            candidateModels.push(cleanReq);
        }
    }

    // 4. Fallback rapidi e mirati (max 5 modelli top per evitare latenza eccessiva)
    const absoluteFallbacks = ["gemini-4-hydrogen", "gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash"];
    for (const fb of absoluteFallbacks) {
        if (!candidateModels.includes(fb) && candidateModels.length < 5) {
            candidateModels.push(fb);
        }
    }

    const orderedCandidates = [
        ...candidateModels.filter((m) => !isModelExhausted(m)),
        ...candidateModels.filter((m) => isModelExhausted(m)),
    ];

    let lastError: any = null;
    const startTime = Date.now();
    for (const model of orderedCandidates) {
        if (Date.now() - startTime > 110000) {
            console.warn(`[runAiWithRetry] Tempo limite totale quasi raggiunto, interrompo i tentativi.`);
            break;
        }

        try {
            console.log(`[runAiWithRetry] Tentativo con modello: ${model}`);
            const result = await fn(model);
            return result;
        } catch (err: any) {
            lastError = err;
            const errMsg = String(err?.message || err);
            console.warn(`[runAiWithRetry] Errore con modello ${model}:`, errMsg);

            if (errMsg.includes("429") || errMsg.includes("RESOURCE_EXHAUSTED") || errMsg.includes("Quota exceeded")) {
                markModelExhausted(model, 2 * 60 * 1000);
            } else if (errMsg.includes("503") || errMsg.includes("UNAVAILABLE") || errMsg.toLowerCase().includes("high demand")) {
                markModelExhausted(model, 45 * 1000);
            } else if (
                errMsg.includes("404") ||
                errMsg.includes("NOT_FOUND") ||
                errMsg.toLowerCase().includes("not found") ||
                errMsg.toLowerCase().includes("is not supported")
            ) {
                markModelExhausted(model, 10 * 60 * 1000);
            }
        }
    }
    throw lastError || new Error("Tutti i tentativi di esecuzione IA sono falliti su tutti i modelli e le chiavi disponibili.");
}

export async function getActiveHomebrewRulesString(campaignId: string): Promise<string> {
    try {
        const rules = db.prepare('SELECT title, content FROM HomebrewRule WHERE campaignId = ? AND isActive = 1').all(campaignId) as { title: string; content: string }[];
        if (!rules || rules.length === 0) return '';
        return rules.map(r => `- ${r.title}: ${r.content}`).join('\n');
    } catch {
        return '';
    }
}

export async function getSystemOverride(slug: string): Promise<string | undefined> {
    try {
        const row = db.prepare('SELECT content FROM SystemPrompt WHERE slug = ?').get(slug) as { content: string } | undefined;
        return row?.content;
    } catch {
        return undefined;
    }
}

export interface PresetModelItem {
  id: string;
  label: string;
  name?: string;
  provider?: string;
  category?: 'recommended' | 'current' | 'pointer' | 'legacy' | 'custom' | 'text' | 'vision' | 'fast' | 'pro';
  description: string;
  isCustom?: boolean;
  badge?: string;
  badgeVariant?: 'default' | 'secondary' | 'outline' | 'destructive';
}

export const SERVICE_ENV_MAP: Record<string, string> = {
    STORY: 'GEMINI_API_KEY_STORY',
    EXTRACTION: 'GEMINI_API_KEY_EXTRACTION',
    WORLD: 'GEMINI_API_KEY_WORLD',
    SHOPS: 'GEMINI_API_KEY_SHOPS',
    SUMMARY: 'GEMINI_API_KEY_SUMMARY',
    IMPORT: 'GEMINI_API_KEY_IMPORT',
};

export const DEFAULT_PRESET_MODELS: PresetModelItem[] = [
    {
        id: 'gemini-4-hydrogen',
        label: 'Gemini 4 Hydrogen',
        name: 'Gemini 4 Hydrogen',
        provider: 'Google',
        category: 'recommended',
        description: 'Modello principale Gemini 4 ad alte prestazioni (supporta Free Tier e Paid Tier).',
        badge: '4 Hydrogen',
        badgeVariant: 'secondary'
    },
    {
        id: 'gemini-3.8-flash',
        label: 'Gemini 3.8 Flash',
        name: 'Gemini 3.8 Flash',
        provider: 'Google',
        category: 'current',
        description: 'Modello serie 3.8 ad alte prestazioni.',
        badge: '3.8 Flash',
        badgeVariant: 'secondary'
    },
    {
        id: 'gemini-3.6-flash',
        label: 'Gemini 3.6 Flash',
        name: 'Gemini 3.6 Flash',
        provider: 'Google',
        category: 'current',
        description: 'Modello Flash 3.6 bilanciato e veloce.',
        badge: '3.6 Flash',
        badgeVariant: 'secondary'
    },
    {
        id: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash Lite',
        name: 'Gemini 3.5 Flash Lite',
        provider: 'Google',
        category: 'current',
        description: 'Versione ultra-veloce a bassa latenza.',
        badge: '3.5 Lite',
        badgeVariant: 'outline'
    },
    {
        id: 'gemini-3.1-flash-lite',
        label: 'Gemini 3.1 Flash Lite',
        name: 'Gemini 3.1 Flash Lite',
        provider: 'Google',
        category: 'current',
        description: 'Modello Flash 3.1 ottimizzato per efficienza e bassa latenza.',
        badge: '3.1 Lite',
        badgeVariant: 'outline'
    },
    {
        id: 'gemini-3-flash-preview',
        label: 'Gemini 3 Flash Preview',
        name: 'Gemini 3 Flash Preview',
        provider: 'Google',
        category: 'pointer',
        description: 'Anteprima tecnologica del modello di generazione 3.',
        badge: '3 Preview',
        badgeVariant: 'secondary'
    },
    {
        id: 'gemini-2.5-flash',
        label: 'Gemini 2.5 Flash',
        name: 'Gemini 2.5 Flash',
        provider: 'Google',
        category: 'legacy',
        description: 'Modello stabile e affidabile per generazione generale e supporto DM.',
        badge: '2.5 Flash',
        badgeVariant: 'outline'
    }
];

export const AI_MODELS_PRESET_VERSION = 'v2_all_models';

export function isDeprecatedGeminiModel(modelId?: string | null): boolean {
    if (!modelId) return false;
    const lower = modelId.trim().toLowerCase();
    return (
        lower.includes('gemini-1.0') ||
        lower.includes('gemini-1.5') ||
        lower.includes('gemini-2.0') ||
        lower === 'gemini-pro' ||
        lower === 'gemini-pro-vision'
    );
}

function normalizeModelItem(item: any): PresetModelItem {
    const id = String(item.id).trim();
    const label = String(item.label || item.name || id).trim();
    return {
        ...item,
        id,
        label,
        name: label,
        description: String(item.description || 'Modello Gemini configurato.').trim(),
        badge: item.badge || (id.includes('3.8') ? '3.8 Flash' : id.includes('2.5') ? '2.5 Flash' : id.includes('gemini-4') ? 'Gemini 4' : 'Personalizzato'),
        badgeVariant: item.badgeVariant || (id.includes('3.8') || id.includes('hydrogen') ? 'secondary' : 'outline'),
    };
}

export function getStoredModelsList(): PresetModelItem[] {
    try {
        const presetVersion = getAppSetting('ai_models_preset_version');
        const primaryJson = getAppSetting('ai_models_list');
        const legacyJson = getAppSetting('custom_ai_models_list');
        const json = primaryJson || legacyJson;

        let existingCleaned: PresetModelItem[] = [];
        if (json) {
            const parsed = JSON.parse(json);
            if (Array.isArray(parsed)) {
                existingCleaned = parsed
                    .filter((item: any) => item && typeof item.id === 'string' && item.id.trim() && !isDeprecatedGeminiModel(item.id))
                    .map(normalizeModelItem);
            }
        }

        // Migrazione una tantum per ripopolare tutti i modelli (4, 3.x, 2.5) lasciando poi all'utente la libertà di cancellare
        if (presetVersion !== AI_MODELS_PRESET_VERSION) {
            const merged = [...DEFAULT_PRESET_MODELS];
            for (const item of existingCleaned) {
                if (!merged.some((m) => m.id.toLowerCase() === item.id.toLowerCase())) {
                    merged.push(item);
                }
            }
            setAppSetting('ai_models_list', JSON.stringify(merged));
            setAppSetting('custom_ai_models_list', JSON.stringify(merged));
            setAppSetting('ai_models_preset_version', AI_MODELS_PRESET_VERSION);
            return merged;
        }

        if (existingCleaned.length > 0) {
            if (!primaryJson && legacyJson) {
                setAppSetting('ai_models_list', JSON.stringify(existingCleaned));
            }
            return existingCleaned;
        }
    } catch (e) {
        console.warn("[getStoredModelsList] Errore parsing modelli salvati:", e);
    }
    return DEFAULT_PRESET_MODELS;
}

export function getTableCols(tableName: string): string[] {
    try {
        const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as { name: string }[];
        return cols.map(c => c.name.toLowerCase());
    } catch {
        return [];
    }
}

export function ensureValidCampaignId(campaignId?: string): string {
    const trimmed = typeof campaignId === 'string' ? campaignId.trim() : '';
    if (trimmed) {
        if (trimmed === 'system') {
            ensureSystemCampaignRow();
            return 'system';
        }
        const exists = db.prepare("SELECT id FROM Campaign WHERE id = ?").get(trimmed) as { id: string } | undefined;
        if (exists) return exists.id;
    }
    const first = db.prepare("SELECT id FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC LIMIT 1").get() as { id: string } | undefined;
    if (first) return first.id;
    const newId = randomUUID();
    db.prepare("INSERT INTO Campaign (id, name, setting, description, createdAt, updatedAt) VALUES (?, 'Nuova Avventura', 'Forgotten Realms', 'Campagna creata automaticamente', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)").run(newId);
    return newId;
}

export function getSystemJsonPath(fileName: string): string {
    const baseDir = process.env.DATABASE_URL 
        ? path.dirname(process.env.DATABASE_URL.replace('file:', '')) 
        : path.join(process.cwd(), 'data');
    
    const persistentPath = path.join(baseDir, 'system', fileName);
    if (fs.existsSync(persistentPath)) return persistentPath;

    const dataPath = path.join(process.cwd(), 'data', 'system', fileName);
    if (fs.existsSync(dataPath)) return dataPath;

    return path.join(process.cwd(), 'src', 'lib', 'dnd-data', fileName);
}

export function readSystemJsonFile<T>(fileName: string, key: string): T[] {
    try {
        const filePath = getSystemJsonPath(fileName);
        if (!fs.existsSync(filePath)) return [];
        const content = fs.readFileSync(filePath, 'utf8');
        if (!content || !content.trim()) return [];
        const json = JSON.parse(content);
        return Array.isArray(json[key]) ? json[key] : [];
    } catch {
        return [];
    }
}

export function writeSystemJsonFile<T>(fileName: string, key: string, data: T[]) {
    try {
        const baseDir = process.env.DATABASE_URL 
            ? path.dirname(process.env.DATABASE_URL.replace('file:', '')) 
            : path.join(process.cwd(), 'data');
        
        const systemDir = path.join(baseDir, 'system');
        if (!fs.existsSync(systemDir)) {
            fs.mkdirSync(systemDir, { recursive: true });
        }

        const filePath = path.join(systemDir, fileName);
        let obj: any = {};
        if (fs.existsSync(filePath)) {
            try {
                obj = JSON.parse(fs.readFileSync(filePath, 'utf8'));
            } catch {
                obj = {};
            }
        }
        obj[key] = data;
        fs.writeFileSync(filePath, JSON.stringify(obj, null, 2), 'utf8');
        console.log(`[writeSystemJsonFile] Scritto ${fileName} in ${filePath}`);
    } catch (err) {
        console.error(`[writeSystemJsonFile] Errore scrittura ${fileName}:`, err);
    }
}
