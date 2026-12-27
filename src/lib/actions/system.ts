'use server';

import db, { dbPath, getAppSetting, setAppSetting, logApiUsage, ensureEquipmentSchema, ensureSystemCampaignRow } from '@/lib/db';
import {
  getOrCreateSyncSecret,
  getServerEndpointConfig,
  regenerateSyncSecret,
  saveServerEndpointConfig,
} from '@/lib/sync/server-sync';
import {
  DISABLED_API_KEY_MARKER,
  getActiveFlashModel,
  getActiveGeminiApiKey,
  getGenAI,
  getServerApiKeysOverview,
  isValidGeminiKeyString,
  maskServerGeminiKey,
  normalizeSlotId,
  resolveServerSlotKey,
  safeGenerateContent,
  testGeminiModel,
} from '@/ai/genai-client';
import { updateGenkitActiveModel } from '@/ai/genkit';
import { initializeCampaign as initializeCampaignFlow } from '@/ai/flows/initialize-campaign';
import { extractEntities as extractEntitiesFlow } from '@/ai/flows/extract-entities';
import { generateNextSession as generateNextSessionFlow } from '@/ai/flows/generate-next-session';
import { summarizeCampaign as summarizeCampaignFlow } from '@/ai/flows/summarize-campaign';
import { summarizeArc as summarizeArcFlow } from '@/ai/flows/summarize-arc-flow';
import { generateMap as generateMapFlow, type GenerateMapInput } from '@/ai/flows/generate-map';
import { routeAndCatalogContent } from '@/ai/flows/extractors/catalog-router';
import { generateShop as generateShopFlow } from '@/ai/flows/generate-shop';
import { generateLocation as generateLocationFlow } from '@/ai/flows/generate-location';
import { generateNpc as generateNpcFlow } from '@/ai/flows/generate-npc';
import { generateCombat as generateCombatFlow } from '@/ai/flows/generate-combat';
import { generateTreasure as generateTreasureFlow } from '@/ai/flows/generate-treasure';
import { quickImprov as quickImprovFlow } from '@/ai/flows/quick-improv';
import { updateNpcIdentity as updateNpcIdentityFlow } from '@/ai/flows/update-npc-identity';
import { deepNpcElaboration as deepNpcElaborationFlow } from '@/ai/flows/deep-npc-elaboration';
import { extractLore } from '@/ai/flows/extract-lore';
import { expandLore, refineLoreDraft } from '@/ai/flows/expand-lore';
import { consolidateAndDeduplicateLore, synthesizeInboxNotes } from '@/ai/flows/consolidate-lore';
import { formatNarrativeText, formatTitleOrTag, sanitizeMonsterType, cleanAiHallucinatoryLoops } from '@/lib/formatter';
import { extractBaseName, normalizeCompendiumName, actionResponse, safeJsonParse } from '@/lib/utils';
import { logAiError } from '@/lib/ai-logger';
import type { Session, CampaignWithRelations, Campaign, MagicItem, Monster, PlayerCharacter, Spell, Skill, LetterPreset, Shop, WorldLocation, Npc, NpcDetails, Combat, CombatDetails, GenerateCombatInput, GenerateNpcInput, GenerateShopInput, GenerateLocationInput, Reward, GenerateTreasureInput, CharacterEvent, StoryArc, HomebrewRule, ApiStats, LoreEntry, LoreVersion, GranularQuestConfig, PcXpAward, ExistenceConflictResult, BulkImportPayload } from '@/lib/types';
import { getLevelFromXp } from '@/lib/dnd5e-xp';
import { randomUUID } from 'crypto';
import { getBaseMonsters, getBaseItems, getBaseSpells, getBaseSkills } from '@/lib/compendium-data';
import fs from 'fs';
import path from 'path';
import {
  getAssetDir,
  deleteAssetFile,
  saveBase64ImageDirectly,
  isModelExhausted,
  markModelExhausted,
  runAiWithRetry,
  getActiveHomebrewRulesString,
  getSystemOverride,
  getStoredModelsList,
  isDeprecatedGeminiModel,
  getTableCols,
  ensureValidCampaignId,
  getSystemJsonPath,
  readSystemJsonFile,
  writeSystemJsonFile,
  SERVICE_ENV_MAP,
  DEFAULT_PRESET_MODELS,
  type PresetModelItem
} from './utils';
import {
  buildDiscoveredModelsList,
  cleanGeminiModelId,
  fetchGeminiModelsFromRest,
  isDeprecatedOrExcludedGeminiId,
  normalizeIntegratedModel,
  parseDismissedModelIds,
  type AiModelIntegrationInput,
  type ModelDiscoveryOptions,
} from '@/lib/ai-model-discovery';

export async function getApiUsageStats(): Promise<{ success: boolean; data: ApiStats[] | null; error: string | null }> {
    try {
        const services = ['MASTER', 'STORY', 'EXTRACTION', 'WORLD', 'SHOPS', 'SUMMARY', 'IMPORT'];
        const rows = db.prepare("SELECT id, service, status, timestamp FROM ApiUsage ORDER BY timestamp DESC, id DESC LIMIT 2000").all() as Array<{
            id: number;
            service: string;
            status: string;
            timestamp: string;
        }>;

        const now = Date.now();
        const oneMinAgo = now - 60_000;
        const oneDayAgo = now - 86_400_000;

        const parseSqliteTimestamp = (ts?: string | null): number => {
            if (!ts) return 0;
            const trimmed = String(ts).trim();
            if (!trimmed) return 0;
            const normalized = trimmed.includes('T')
                ? trimmed
                : `${trimmed.replace(' ', 'T')}Z`;
            const t = new Date(normalized).getTime();
            return Number.isNaN(t) ? 0 : t;
        };

        const stats: ApiStats[] = services.map((service) => {
            const hasServiceKey = service === 'MASTER'
                ? Boolean(resolveServerSlotKey('GLOBAL').ownConfigured)
                : Boolean(getActiveGeminiApiKey(service));
            const matching = rows.filter((r) => {
                const rowService = String(r.service || '').trim().toUpperCase();
                if (service === 'MASTER') return rowService === 'MASTER' || rowService === 'GLOBAL';
                return rowService === service;
            });
            const rpm = matching.filter((r) => parseSqliteTimestamp(r.timestamp) >= oneMinAgo).length;
            const rpd = matching.filter((r) => parseSqliteTimestamp(r.timestamp) >= oneDayAgo).length;
            const latest = matching[0];

            let status: 'success' | 'error' | 'missing' | 'ready' = 'ready';
            if (!hasServiceKey) {
                status = 'missing';
            } else if (latest) {
                const st = String(latest.status || '').trim().toLowerCase();
                status = (st === 'success' || st === 'ok') ? 'success' : 'error';
            }

            return { service, rpm, rpd, status };
        });

        return { success: true, data: stats, error: null };
    } catch (e: any) {
        return { success: false, data: null, error: e?.message || "Errore recupero statistiche API" };
    }
}

export async function clearApiUsageErrorsAction(serviceName?: string): Promise<{ success: boolean; data: { success: boolean } | null; error: string | null }> {
    try {
        if (serviceName) {
            db.prepare("DELETE FROM ApiUsage WHERE service = ? AND status != 'ok' AND status != 'success'").run(serviceName);
        } else {
            db.prepare("DELETE FROM ApiUsage WHERE status != 'ok' AND status != 'success'").run();
        }
        return { success: true, data: { success: true }, error: null };
    } catch (e: any) {
        return { success: false, data: null, error: e?.message || "Errore pulizia log API" };
    }
}

export async function getSectionAiModelsConfigAction() {
    'use server';
    try {
        const services = ['STORY', 'WORLD', 'SHOPS', 'IMPORT', 'EXTRACTION'];
        const globalSaved = getAppSetting('active_ai_model');
        const cleanGlobal = globalSaved ? globalSaved.trim() : '';
        const isValidGlobal = cleanGlobal && cleanGlobal.toLowerCase() !== 'default' && !cleanGlobal.toLowerCase().includes('globale') && !cleanGlobal.toLowerCase().includes('global') && !isDeprecatedGeminiModel(cleanGlobal);
        const globalActiveModel = isValidGlobal ? cleanGlobal : 'gemini-4-hydrogen';

        const sectionModels: Record<string, string> = {};
        for (const s of services) {
            const saved = getAppSetting(`model_service_${s}`);
            const clean = saved ? saved.trim() : '';
            const isValidSaved = clean && clean.toLowerCase() !== 'default' && !clean.toLowerCase().includes('globale') && !clean.toLowerCase().includes('global') && !isDeprecatedGeminiModel(clean);
            sectionModels[s] = isValidSaved ? clean : globalActiveModel;
        }

        const models = getStoredModelsList();

        return actionResponse({
            sectionModels,
            globalActiveModel,
            models
        });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function saveSectionAiModelsConfigAction(sectionModels: Record<string, string>) {
    'use server';
    try {
        const services = ['STORY', 'WORLD', 'SHOPS', 'IMPORT', 'EXTRACTION'];
        const globalSaved = getAppSetting('active_ai_model');
        const cleanGlobal = globalSaved ? globalSaved.trim() : '';
        const activeFallback = cleanGlobal && !isDeprecatedGeminiModel(cleanGlobal) ? cleanGlobal : 'gemini-4-hydrogen';

        const savedSections: Record<string, string> = {};
        for (const s of services) {
            const rawVal = sectionModels[s] ? sectionModels[s].trim() : activeFallback;
            const val = !rawVal || isDeprecatedGeminiModel(rawVal) ? activeFallback : rawVal;
            setAppSetting(`model_service_${s}`, val);
            savedSections[s] = val;
        }
        return actionResponse({ success: true, sectionModels: savedSections });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function getAiModelConfigAction() {
    'use server';
    try {
        const saved = getAppSetting('active_ai_model');
        const cleanSaved = saved ? saved.trim() : '';
        const isValidSaved = cleanSaved && cleanSaved.toLowerCase() !== 'default' && !cleanSaved.toLowerCase().includes('globale') && !cleanSaved.toLowerCase().includes('global') && !isDeprecatedGeminiModel(cleanSaved);
        const activeModel = isValidSaved ? cleanSaved : 'gemini-4-hydrogen';
        const models = getStoredModelsList();

        return actionResponse({
            activeModel,
            isCustom: !models.some(m => m.id === activeModel),
            source: isValidSaved ? 'database' : 'default',
            models
        });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function saveAiModelConfigAction(modelName: string) {
    'use server';
    try {
        if (!modelName || !modelName.trim()) {
            return actionResponse(null, "Il nome del modello non può essere vuoto.");
        }
        const cleanName = modelName.trim().replace(/^googleai\//i, '');
        if (isDeprecatedGeminiModel(cleanName)) {
            return actionResponse(null, `Il modello "${cleanName}" è deprecato e non più supportato.`);
        }
        // Salva nel database SQLite in modo permanente
        setAppSetting('active_ai_model', cleanName);
        // Sincronizza variabile d'ambiente per il processo corrente
        process.env.GEMINI_FLASH_MODEL = cleanName;
        // Aggiorna a caldo tutte le istanze Genkit in memoria
        updateGenkitActiveModel(cleanName);

        // Propaga il modello attivo anche a tutte le sezioni
        const services = ['STORY', 'WORLD', 'SHOPS', 'IMPORT', 'EXTRACTION'];
        const sectionModels: Record<string, string> = {};
        for (const s of services) {
            setAppSetting(`model_service_${s}`, cleanName);
            sectionModels[s] = cleanName;
        }

        // Se il modello non è ancora presente nella lista, aggiungilo automaticamente
        let models = getStoredModelsList();
        if (!models.some(m => m.id.toLowerCase() === cleanName.toLowerCase())) {
            const newModel: PresetModelItem = {
                id: cleanName,
                label: cleanName,
                name: cleanName,
                category: 'custom',
                description: 'Modello personalizzato aggiunto manualmente.',
                badge: cleanName.includes('gemini-4') ? 'Gemini 4' : 'Personalizzato',
                badgeVariant: 'outline'
            };
            models = [...models, newModel];
            setAppSetting('ai_models_list', JSON.stringify(models));
            setAppSetting('custom_ai_models_list', JSON.stringify(models));
        }

        return actionResponse({ success: true, activeModel: cleanName, sectionModels, models });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function setAppSettingAction(key: string, value: string) {
    'use server';
    try {
        setAppSetting(key, value);
        return actionResponse({ success: true });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function getAppSettingAction(key: string, defaultValue: string = '') {
    'use server';
    try {
        return actionResponse(getAppSetting(key, defaultValue));
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function addCustomAiModelAction(modelId: string, label?: string, description?: string) {
    'use server';
    try {
        if (!modelId || !modelId.trim()) {
            return actionResponse(null, "Specificare un identificativo di modello valido.");
        }
        const cleanId = modelId.trim().replace(/^googleai\//i, '');
        if (isDeprecatedGeminiModel(cleanId)) {
            return actionResponse(null, `Il modello "${cleanId}" è deprecato e non può essere aggiunto.`);
        }
        let models = getStoredModelsList();

        const existing = models.find(m => m.id.toLowerCase() === cleanId.toLowerCase());
        if (existing) {
            return actionResponse({ success: true, models, model: existing, alreadyExisted: true });
        }

        const resolvedLabel = label?.trim() || cleanId;
        const newModel: PresetModelItem = {
            id: cleanId,
            label: resolvedLabel,
            name: resolvedLabel,
            category: 'custom',
            description: description?.trim() || 'Modello personalizzato aggiunto manualmente.',
            badge: cleanId.includes('gemini-4') ? 'Gemini 4' : 'Personalizzato',
            badgeVariant: 'outline'
        };

        models = [...models, newModel];
        setAppSetting('ai_models_list', JSON.stringify(models));
        setAppSetting('custom_ai_models_list', JSON.stringify(models));

        return actionResponse({ success: true, models, model: newModel, alreadyExisted: false });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function deleteAiModelAction(modelId: string) {
    'use server';
    try {
        if (!modelId || !modelId.trim()) {
            return actionResponse(null, "Identificativo modello non valido.");
        }
        const cleanId = modelId.trim();
        let models = getStoredModelsList();

        const filtered = models.filter(m => m.id.toLowerCase() !== cleanId.toLowerCase());
        if (filtered.length === 0) {
            return actionResponse(null, "Impossibile eliminare tutti i modelli. Deve rimanere almeno un modello nella lista.");
        }

        setAppSetting('ai_models_list', JSON.stringify(filtered));
        setAppSetting('custom_ai_models_list', JSON.stringify(filtered));

        // Se era il modello attivo, imposta come attivo il primo rimasto
        const currentActive = getAppSetting('active_ai_model') || filtered[0].id;
        let newActive = currentActive;
        if (currentActive.toLowerCase() === cleanId.toLowerCase()) {
            newActive = filtered[0].id;
            setAppSetting('active_ai_model', newActive);
            process.env.GEMINI_FLASH_MODEL = newActive;
            updateGenkitActiveModel(newActive);
        }

        const services = ['STORY', 'WORLD', 'SHOPS', 'IMPORT', 'EXTRACTION'];
        const sectionModels: Record<string, string> = {};
        for (const s of services) {
            const currentSec = getAppSetting(`model_service_${s}`);
            if (currentSec && currentSec.trim().toLowerCase() === cleanId.toLowerCase()) {
                setAppSetting(`model_service_${s}`, newActive);
                sectionModels[s] = newActive;
            } else {
                sectionModels[s] = currentSec && !isDeprecatedGeminiModel(currentSec) ? currentSec.trim() : newActive;
            }
        }

        return actionResponse({ success: true, models: filtered, activeModel: newActive, sectionModels });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function resetAiModelsListAction() {
    'use server';
    try {
        setAppSetting('ai_models_list', JSON.stringify(DEFAULT_PRESET_MODELS));
        setAppSetting('custom_ai_models_list', JSON.stringify(DEFAULT_PRESET_MODELS));
        setAppSetting('ai_models_preset_version', 'v2_all_models');
        return actionResponse({ success: true, models: DEFAULT_PRESET_MODELS });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function testAiModelAction(modelName: string) {
    'use server';
    try {
        if (!modelName || !modelName.trim()) {
            return actionResponse(null, "Nome del modello non valido.");
        }
        const res = await testGeminiModel(modelName.trim());
        if (!res.success) {
            return actionResponse(null, res.error || "Errore sconosciuto durante il test del modello.");
        }
        return actionResponse(res);
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function getAiModelsDiscoveryStateAction() {
    'use server';
    try {
        const autoRaw = getAppSetting('ai_models_auto_check');
        const autoCheckEnabled = autoRaw === '' || autoRaw === undefined ? true : autoRaw !== 'false';
        const lastCheckedAt = getAppSetting('ai_models_last_check_at') || null;
        const dismissedIds = parseDismissedModelIds(getAppSetting('dismissed_discovered_ai_models'));
        const lastDetectedRaw = parseInt(getAppSetting('ai_models_last_detected_count') || '0', 10);
        return actionResponse({
            autoCheckEnabled,
            lastCheckedAt,
            dismissedCount: dismissedIds.length,
            lastDetectedCount: Number.isFinite(lastDetectedRaw) ? Math.max(0, lastDetectedRaw) : 0,
        });
    } catch (e: any) {
        return actionResponse(null, e?.message || 'Errore lettura stato aggiornamenti AI.');
    }
}

export async function setAiModelsAutoCheckAction(enabled: boolean) {
    'use server';
    try {
        const normalized = Boolean(enabled);
        setAppSetting('ai_models_auto_check', normalized ? 'true' : 'false');
        return actionResponse({ success: true, autoCheckEnabled: normalized });
    } catch (e: any) {
        return actionResponse(null, e?.message || 'Errore salvataggio preferenza controllo automatico AI.');
    }
}

export async function checkNewAiModelsAction(options?: ModelDiscoveryOptions) {
    'use server';
    try {
        const apiKey = getActiveGeminiApiKey();
        if (!apiKey) {
            return actionResponse(
                null,
                'Nessuna chiave API Gemini configurata sul server. Inseriscine una in Sistema → IA & Chiavi API per rilevare le nuove versioni.'
            );
        }

        const rawModels = await fetchGeminiModelsFromRest(apiKey, { isServer: true });
        const existingModels = getStoredModelsList();
        const dismissedIds = parseDismissedModelIds(getAppSetting('dismissed_discovered_ai_models'));
        const discovery = buildDiscoveredModelsList(
            rawModels,
            existingModels.map((m) => m.id),
            dismissedIds,
            options
        );

        const checkedAt = new Date().toISOString();
        setAppSetting('ai_models_last_check_at', checkedAt);
        if (!options?.includeDismissed) {
            const visibleCount = discovery.newModels.filter((m) => !m.isDismissed).length;
            setAppSetting('ai_models_last_detected_count', String(visibleCount));
        }

        const autoRaw = getAppSetting('ai_models_auto_check');
        const autoCheckEnabled = autoRaw === '' || autoRaw === undefined ? true : autoRaw !== 'false';

        return actionResponse({
            ...discovery,
            checkedAt,
            autoCheckEnabled,
            source: 'server-api',
        });
    } catch (e: any) {
        return actionResponse(null, e?.message || 'Errore durante la ricerca di nuovi modelli Gemini.');
    }
}

export async function integrateDiscoveredAiModelsAction(selectedModels: AiModelIntegrationInput[]) {
    'use server';
    try {
        if (!Array.isArray(selectedModels) || selectedModels.length === 0) {
            return actionResponse(null, 'Seleziona almeno un modello AI da integrare.');
        }

        const current = getStoredModelsList();
        const existingLower = new Set(current.map((m) => m.id.toLowerCase()));
        const addedItems: PresetModelItem[] = [];

        for (const item of selectedModels) {
            const cleanId = cleanGeminiModelId(item?.id);
            if (!cleanId) continue;
            if (isDeprecatedGeminiModel(cleanId) || isDeprecatedOrExcludedGeminiId(cleanId)) continue;
            if (existingLower.has(cleanId.toLowerCase())) continue;

            const normalized = normalizeIntegratedModel({ ...item, id: cleanId }) as PresetModelItem;
            addedItems.push(normalized);
            existingLower.add(cleanId.toLowerCase());
        }

        if (addedItems.length === 0) {
            return actionResponse({
                success: true,
                addedCount: 0,
                addedIds: [],
                models: current,
            });
        }

        const updatedModels = [...addedItems, ...current];
        setAppSetting('ai_models_list', JSON.stringify(updatedModels));
        setAppSetting('custom_ai_models_list', JSON.stringify(updatedModels));

        // Rimuovi eventuali ID integrati dall'elenco degli ignorati
        const addedLowerSet = new Set(addedItems.map((m) => m.id.toLowerCase()));
        const currentDismissed = parseDismissedModelIds(getAppSetting('dismissed_discovered_ai_models'));
        const nextDismissed = currentDismissed.filter((id) => !addedLowerSet.has(id));
        if (nextDismissed.length !== currentDismissed.length) {
            setAppSetting('dismissed_discovered_ai_models', JSON.stringify(nextDismissed));
        }

        const prevDetected = parseInt(getAppSetting('ai_models_last_detected_count') || '0', 10);
        if (Number.isFinite(prevDetected) && prevDetected > 0) {
            setAppSetting('ai_models_last_detected_count', String(Math.max(0, prevDetected - addedItems.length)));
        }

        return actionResponse({
            success: true,
            addedCount: addedItems.length,
            addedIds: addedItems.map((m) => m.id),
            models: updatedModels,
            dismissedCount: nextDismissed.length,
        });
    } catch (e: any) {
        return actionResponse(null, e?.message || 'Errore integrazione nuovi modelli AI.');
    }
}

export async function dismissDiscoveredAiModelsAction(
    modelIds: string[],
    mode: 'dismiss' | 'restore_all' = 'dismiss'
) {
    'use server';
    try {
        if (mode === 'restore_all') {
            setAppSetting('dismissed_discovered_ai_models', '[]');
            return actionResponse({ success: true, dismissedIds: [], dismissedCount: 0 });
        }

        const currentDismissed = parseDismissedModelIds(getAppSetting('dismissed_discovered_ai_models'));
        const nextSet = new Set(currentDismissed);
        const incoming = Array.isArray(modelIds) ? modelIds : [];
        let newlyDismissed = 0;

        for (const rawId of incoming) {
            const cleanLower = cleanGeminiModelId(rawId).toLowerCase();
            if (!cleanLower) continue;
            if (!nextSet.has(cleanLower)) {
                nextSet.add(cleanLower);
                newlyDismissed++;
            }
        }

        const nextList = Array.from(nextSet);
        setAppSetting('dismissed_discovered_ai_models', JSON.stringify(nextList));

        const prevDetected = parseInt(getAppSetting('ai_models_last_detected_count') || '0', 10);
        if (Number.isFinite(prevDetected) && prevDetected > 0 && newlyDismissed > 0) {
            setAppSetting('ai_models_last_detected_count', String(Math.max(0, prevDetected - newlyDismissed)));
        }

        return actionResponse({
            success: true,
            dismissedIds: nextList,
            dismissedCount: nextList.length,
        });
    } catch (e: any) {
        return actionResponse(null, e?.message || 'Errore aggiornamento modelli ignorati.');
    }
}

export async function getAllSystemPrompts() {
    try {
        const data = db.prepare("SELECT * FROM SystemPrompt ORDER BY title ASC").all();
        return actionResponse(data);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function updateSystemPrompt(slug: string, content: string) {
    try {
        db.prepare("UPDATE SystemPrompt SET content = ?, updatedAt = ? WHERE slug = ?").run(content, new Date().toISOString(), slug);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function resetSystemPrompt(slug: string) {
    try {
        const p = db.prepare("SELECT defaultContent FROM SystemPrompt WHERE slug = ?").get(slug) as any;
        db.prepare("UPDATE SystemPrompt SET content = ?, updatedAt = ? WHERE slug = ?").run(p.defaultContent, new Date().toISOString(), slug);
        return actionResponse({ success: true });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function formatAllSavedTextsAction(campaignId?: string) {
    try {
        let loreUpdated = 0;
        let sessionsUpdated = 0;
        let arcsUpdated = 0;
        let rulesUpdated = 0;
        let campaignsUpdated = 0;
        let locationsUpdated = 0;
        let totalScanned = 0;

        const now = new Date().toISOString();

        db.transaction(() => {
            // 1. Dossier Lore
            const loreQuery = campaignId 
                ? db.prepare("SELECT * FROM LoreEntry WHERE campaignId = ?").all(campaignId) as LoreEntry[]
                : db.prepare("SELECT * FROM LoreEntry").all() as LoreEntry[];
            
            for (const item of loreQuery) {
                totalScanned++;
                const formattedContent = formatNarrativeText(item.content);
                const formattedTitle = formatTitleOrTag(item.title);
                const formattedSubtitle = formatTitleOrTag(item.subtitle);
                const formattedTags = formatTitleOrTag(item.tags);

                if (
                    formattedContent !== item.content ||
                    formattedTitle !== item.title ||
                    (formattedSubtitle || '') !== (item.subtitle || '') ||
                    (formattedTags || '') !== (item.tags || '')
                ) {
                    db.prepare(`
                        UPDATE LoreEntry 
                        SET title = ?, subtitle = ?, content = ?, tags = ?, updatedAt = ? 
                        WHERE id = ?
                    `).run(formattedTitle, formattedSubtitle || null, formattedContent, formattedTags || null, now, item.id);
                    loreUpdated++;
                }
            }

            // 2. Sessioni e Storie
            const sessionQuery = campaignId
                ? db.prepare("SELECT * FROM Session WHERE campaignId = ?").all(campaignId) as Session[]
                : db.prepare("SELECT * FROM Session").all() as Session[];

            for (const sess of sessionQuery) {
                totalScanned++;
                const formattedNotes = sess.notes ? formatNarrativeText(sess.notes) : null;
                const formattedTitle = formatTitleOrTag(sess.title);

                if (
                    (formattedNotes || '') !== (sess.notes || '') ||
                    formattedTitle !== sess.title
                ) {
                    db.prepare("UPDATE Session SET title = ?, notes = ?, updatedAt = ? WHERE id = ?")
                      .run(formattedTitle, formattedNotes, now, sess.id);
                    sessionsUpdated++;
                }
            }

            // 3. Archi Narrativi (Story Arcs)
            const arcQuery = campaignId
                ? db.prepare("SELECT * FROM StoryArc WHERE campaignId = ?").all(campaignId) as StoryArc[]
                : db.prepare("SELECT * FROM StoryArc").all() as StoryArc[];

            for (const arc of arcQuery) {
                totalScanned++;
                const formattedTitle = formatTitleOrTag(arc.title);
                const formattedSummary = arc.summary ? formatNarrativeText(arc.summary) : null;
                const formattedImpact = arc.world_impact ? formatNarrativeText(arc.world_impact) : null;

                if (
                    formattedTitle !== arc.title ||
                    (formattedSummary || '') !== (arc.summary || '') ||
                    (formattedImpact || '') !== (arc.world_impact || '')
                ) {
                    db.prepare("UPDATE StoryArc SET title = ?, summary = ?, world_impact = ?, updatedAt = ? WHERE id = ?")
                      .run(formattedTitle, formattedSummary, formattedImpact, now, arc.id);
                    arcsUpdated++;
                }
            }

            // 4. Regole Homebrew
            const rulesQuery = campaignId
                ? db.prepare("SELECT * FROM HomebrewRule WHERE campaignId = ?").all(campaignId) as HomebrewRule[]
                : db.prepare("SELECT * FROM HomebrewRule").all() as HomebrewRule[];

            for (const rule of rulesQuery) {
                totalScanned++;
                const formattedTitle = formatTitleOrTag(rule.title);
                const formattedContent = formatNarrativeText(rule.content);

                if (
                    formattedTitle !== rule.title ||
                    formattedContent !== rule.content
                ) {
                    db.prepare("UPDATE HomebrewRule SET title = ?, content = ?, updatedAt = ? WHERE id = ?")
                      .run(formattedTitle, formattedContent, now, rule.id);
                    rulesUpdated++;
                }
            }

            // 5. Campagna (Sinossi globale, compendio, ambientazione)
            const campQuery = campaignId
                ? db.prepare("SELECT * FROM Campaign WHERE id = ?").all(campaignId) as Campaign[]
                : db.prepare("SELECT * FROM Campaign").all() as Campaign[];

            for (const camp of campQuery) {
                totalScanned++;
                const formattedSummary = camp.summary ? formatNarrativeText(camp.summary) : null;
                const formattedCompendium = camp.global_compendium ? formatNarrativeText(camp.global_compendium) : null;
                const formattedDesc = camp.description ? formatNarrativeText(camp.description) : null;

                if (
                    (formattedSummary || '') !== (camp.summary || '') ||
                    (formattedCompendium || '') !== (camp.global_compendium || '') ||
                    (formattedDesc || '') !== (camp.description || '')
                ) {
                    db.prepare("UPDATE Campaign SET summary = ?, global_compendium = ?, description = ?, updatedAt = ? WHERE id = ?")
                      .run(formattedSummary, formattedCompendium, formattedDesc, now, camp.id);
                    campaignsUpdated++;
                }
            }

            // 6. Luoghi del Mondo (World Locations)
            const locQuery = campaignId
                ? db.prepare("SELECT * FROM WorldLocation WHERE campaignId = ?").all(campaignId) as WorldLocation[]
                : db.prepare("SELECT * FROM WorldLocation").all() as WorldLocation[];

            for (const loc of locQuery) {
                totalScanned++;
                const formattedDetails = loc.details ? formatNarrativeText(loc.details) : null;
                const formattedAtmosphere = loc.atmosphere ? formatNarrativeText(loc.atmosphere) : null;

                if (
                    (formattedDetails || '') !== (loc.details || '') ||
                    (formattedAtmosphere || '') !== (loc.atmosphere || '')
                ) {
                    db.prepare("UPDATE WorldLocation SET details = ?, atmosphere = ?, updatedAt = ? WHERE id = ?")
                      .run(formattedDetails, formattedAtmosphere, now, loc.id);
                    locationsUpdated++;
                }
            }
        })();

        const totalUpdated = loreUpdated + sessionsUpdated + arcsUpdated + rulesUpdated + campaignsUpdated + locationsUpdated;

        return actionResponse({
            success: true,
            loreUpdated,
            sessionsUpdated,
            arcsUpdated,
            rulesUpdated,
            campaignsUpdated,
            locationsUpdated,
            totalUpdated,
            totalScanned
        });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function getSystemSettings(): Promise<Record<string, string>> {
    try {
        const rows = db.prepare('SELECT key, value FROM SystemSetting').all() as { key: string, value: string }[];
        const settings: Record<string, string> = {};
        for (const row of rows) {
            settings[row.key] = row.value;
        }
        return settings;
    } catch (e) {
        console.error("Errore nel recupero dei SystemSetting:", e);
        return {};
    }
}

export async function saveSystemSetting(key: string, value: string) {
    'use server';
    try {
        db.prepare('INSERT INTO SystemSetting (key, value, updatedAt) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = CURRENT_TIMESTAMP').run(key, value);
        return actionResponse({ success: true });
    } catch (e: any) {
        console.error(`Errore nel salvataggio di SystemSetting ${key}:`, e);
        return actionResponse(null, e.message);
    }
}

export async function getSystemSettingAction(key: string) {
    'use server';
    try {
        const row = db.prepare("SELECT value FROM SystemSetting WHERE key = ?").get(key) as { value: string } | undefined;
        if (!row || !row.value) return actionResponse(null);
        return actionResponse(safeJsonParse(row.value, row.value));
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function saveSystemSettingAction(key: string, value: any) {
    'use server';
    try {
        const strVal = JSON.stringify(value);
        db.prepare(`
            INSERT INTO SystemSetting (key, value, updatedAt) 
            VALUES (?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = CURRENT_TIMESTAMP
        `).run(key, strVal);
        return actionResponse({ success: true });
    } catch (e: any) {
        logAiError('system', e, 'system', { action: 'saveSystemSettingAction', details: `Key: ${key}` });
        return actionResponse(null, e.message);
    }
}

export async function getChatMessagesAction() {
    'use server';
    try {
        const messages = db.prepare("SELECT * FROM MasterChatMessage ORDER BY timestamp ASC").all();
        return actionResponse(messages);
    } catch (e: any) {
        console.error("Errore in getChatMessagesAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function saveChatMessageAction(content: string, sender: string) {
    'use server';
    try {
        const id = randomUUID();
        db.prepare("INSERT INTO MasterChatMessage (id, content, sender) VALUES (?, ?, ?)").run(id, content, sender);
        return actionResponse({ id });
    } catch (e: any) {
        console.error("Errore in saveChatMessageAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function askOracoloAi(prompt: string, history: { role: 'user' | 'model'; text: any }[], campaignId?: string) {
    try {
        const activeModel = getActiveFlashModel('STORY') || getAppSetting('active_ai_model') || 'gemini-4-hydrogen';
        const genAI = getGenAI();
        const systemInstruction = "Sei l'Oracolo del Dungeon Master per D&D 5e. Fornisci risposte precise, utili, regolamentari o narrative per guidare la sessione.";
        
        const sanitizeText = (t: any): string => {
            if (typeof t === 'string') return t;
            if (t && typeof t === 'object') return JSON.stringify(t);
            return String(t || '');
        };

        const safeHistory = Array.isArray(history) ? history : [];
        const contents = [
            { role: 'user', parts: [{ text: systemInstruction }] },
            { role: 'model', parts: [{ text: "Comprendo il mio ruolo. Sono pronto a supportare il Dungeon Master." }] },
            ...safeHistory.map(h => ({
                role: h.role === 'model' ? 'model' : 'user',
                parts: [{ text: sanitizeText(h.text) }]
            })),
            { role: 'user', parts: [{ text: sanitizeText(prompt) }] }
        ];

        let resultText = '';
        let usedModel = activeModel;

        const res = await runAiWithRetry(async (modelName) => {
            usedModel = modelName;
            const r = await genAI.models.generateContent({
                model: modelName,
                contents: contents as any
            });
            return r;
        }, activeModel, 'STORY');

        resultText = res?.text || '';
        if (resultText && !resultText.includes('Modello IA:')) {
            resultText += `\n\n*(Modello IA: ${usedModel})*`;
        }

        return actionResponse({ text: resultText, modelUsed: usedModel });
    } catch (e: any) {
        return actionResponse(null, e?.message || "Errore Oracolo AI");
    }
}

export async function registerDeviceAction(
    id: string,
    name: string,
    campaignId?: string,
    clientIp?: string,
    clientNetwork?: string,
    mode?: 'master' | 'player',
    characterName?: string,
    assignedPcId?: string
) {
    'use server';
    try {
        let ip = clientIp || '';
        let ua = '';
        try {
            const { headers } = await import('next/headers');
            const headerList = await headers();
            const forwarded = headerList.get('x-forwarded-for');
            if (forwarded) {
                ip = forwarded.split(',')[0].trim();
            } else {
                ip = headerList.get('x-real-ip') || clientIp || '';
            }
            ua = headerList.get('user-agent') || '';
        } catch (eh) {
            // Fallback se headers() non è disponibile in determinati contesti di caricamento
        }

        let validCampaignId = campaignId || null;
        if (validCampaignId) {
            const camp = db.prepare("SELECT id FROM Campaign WHERE id = ?").get(validCampaignId);
            if (!camp) {
                validCampaignId = null;
            }
        }

        const cleanCharName = typeof characterName === 'string' ? characterName.trim() : '';
        const cleanAssignedPcId = typeof assignedPcId === 'string' ? assignedPcId.trim() : '';

        const existing = db.prepare("SELECT * FROM Device WHERE id = ?").get(id) as any;
        const now = new Date().toISOString();
        if (existing) {
            db.prepare(`
                UPDATE Device 
                SET name = ?, last_active = ?, campaignId = COALESCE(?, campaignId), 
                    ip_address = COALESCE(NULLIF(?, ''), ip_address), 
                    network_name = COALESCE(NULLIF(?, ''), network_name), 
                    userAgent = COALESCE(NULLIF(?, ''), userAgent), 
                    mode = COALESCE(?, mode),
                    character_name = COALESCE(NULLIF(?, ''), character_name),
                    assigned_pc_id = COALESCE(NULLIF(?, ''), assigned_pc_id)
                WHERE id = ?
            `).run(
                name,
                now,
                validCampaignId,
                ip || null,
                clientNetwork || null,
                ua || null,
                mode || null,
                cleanCharName || null,
                cleanAssignedPcId || null,
                id
            );
        } else {
            db.prepare(`
                INSERT INTO Device (id, name, mode, blocked_views, blocked_npcs, blocked_locations, is_blocked, last_active, campaignId, ip_address, network_name, userAgent, use_custom_views, character_name, assigned_pc_id)
                VALUES (?, ?, COALESCE(?, 'player'), '[]', '[]', '[]', 0, ?, ?, ?, ?, ?, 0, ?, ?)
            `).run(
                id,
                name,
                mode || null,
                now,
                validCampaignId,
                ip || null,
                clientNetwork || null,
                ua || null,
                cleanCharName || null,
                cleanAssignedPcId || null
            );
        }

        let device = db.prepare("SELECT * FROM Device WHERE id = ?").get(id) as any;
        let targetCampId = validCampaignId || null;
        if (!targetCampId && device?.campaignId) {
            const devCamp = db.prepare("SELECT id FROM Campaign WHERE id = ? AND id != 'system'").get(device.campaignId) as { id: string } | undefined;
            if (devCamp?.id) {
                targetCampId = devCamp.id;
            }
        }
        if (!targetCampId) {
            const latestCamp = db.prepare("SELECT id FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC LIMIT 1").get() as { id: string } | undefined;
            if (latestCamp?.id) {
                targetCampId = latestCamp.id;
            }
        }
        if (targetCampId && device && device.campaignId !== targetCampId) {
            try {
                db.prepare("UPDATE Device SET campaignId = ? WHERE id = ?").run(targetCampId, id);
                device = db.prepare("SELECT * FROM Device WHERE id = ?").get(id) as any;
            } catch {}
        }

        // Auto-collega il PG esistente se corrispondente per ownerDeviceId o per nome PG
        if (device && device.mode !== 'master' && targetCampId && !device.assigned_pc_id) {
            try {
                let matchedPc = db.prepare("SELECT id, name FROM PlayerCharacter WHERE campaignId = ? AND ownerDeviceId = ? LIMIT 1").get(targetCampId, id) as { id: string; name: string } | undefined;
                if (!matchedPc && device.character_name) {
                    const lowerTarget = String(device.character_name).trim().toLowerCase();
                    const pcs = db.prepare("SELECT id, name, ownerDeviceId FROM PlayerCharacter WHERE campaignId = ?").all(targetCampId) as any[];
                    matchedPc = pcs.find(p => (!p.ownerDeviceId || p.ownerDeviceId === id) && String(p.name || '').trim().toLowerCase() === lowerTarget);
                }
                if (matchedPc?.id) {
                    db.prepare("UPDATE Device SET assigned_pc_id = ? WHERE id = ?").run(matchedPc.id, id);
                    device = db.prepare("SELECT * FROM Device WHERE id = ?").get(id) as any;
                }
            } catch {}
        }

        const systemSettings = await getSystemSettings();

        // Calcolo sezioni bloccate effettive per questo dispositivo
        let effectiveBlockedViews: string[] = [];
        if (device.mode === 'master') {
            effectiveBlockedViews = [];
        } else if (Boolean(device.use_custom_views)) {
            try {
                effectiveBlockedViews = JSON.parse(device.blocked_views || '[]');
            } catch {
                effectiveBlockedViews = [];
            }
        } else {
            try {
                const globalViews = systemSettings.blocked_views;
                if (globalViews) {
                    effectiveBlockedViews = JSON.parse(globalViews);
                } else {
                    effectiveBlockedViews = ['storia', 'quest-creator', 'party-xp', 'combattimenti', 'anagrafe', 'tesori', 'manuale-importa', 'bestiario', 'impostazioni', 'sistema'];
                }
            } catch {
                effectiveBlockedViews = [];
            }
        }

        let latestPcStamp = `${targetCampId || 'none'}|0|`;
        if (targetCampId) {
            try {
                const pcStats = db.prepare("SELECT COUNT(*) as cnt, MAX(COALESCE(updatedAt, createdAt, '')) as maxTs FROM PlayerCharacter WHERE campaignId = ?").get(targetCampId) as { cnt: number; maxTs: string } | undefined;
                latestPcStamp = `${targetCampId}|${pcStats?.cnt || 0}|${pcStats?.maxTs || ''}`;
            } catch {}
        }

        const commsPermissions = {
            allowPlayerToMaster: systemSettings.comms_allow_player_to_master !== 'false',
            allowPlayerToPlayer: systemSettings.comms_allow_player_to_player === 'true',
        };

        let tableRoster: Array<{
            deviceId: string;
            deviceName: string;
            characterName?: string | null;
            assignedPcId?: string | null;
            isOnline?: boolean;
        }> = [];
        if (device?.mode === 'master' || commsPermissions.allowPlayerToPlayer) {
            try {
                const rosterRows = db.prepare(`
                    SELECT id, name, character_name, assigned_pc_id, last_active
                    FROM Device
                    WHERE COALESCE(is_blocked, 0) = 0
                      AND COALESCE(mode, 'player') != 'master'
                      AND (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
                    ORDER BY last_active DESC
                `).all(targetCampId || '', targetCampId || '') as any[];
                const nowMs = Date.now();
                tableRoster = rosterRows.map((r) => {
                    const lastMs = r.last_active ? new Date(r.last_active).getTime() : 0;
                    return {
                        deviceId: r.id,
                        deviceName: r.name || 'Giocatore',
                        characterName: r.character_name || null,
                        assignedPcId: r.assigned_pc_id || null,
                        isOnline: Number.isFinite(lastMs) && (nowMs - lastMs) < 90000,
                    };
                });
            } catch {}
        }

        let whispers: any[] = [];
        try {
            if (device?.mode === 'master') {
                whispers = db.prepare(`
                    SELECT * FROM PlayerMessage
                    WHERE (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
                      AND (
                        senderRole = 'master'
                        OR senderRole IS NULL
                        OR targetDeviceId = 'MASTER'
                        OR targetDeviceId = 'ALL'
                        OR senderDeviceId = ?
                        OR targetDeviceId = ?
                      )
                    ORDER BY createdAt DESC
                    LIMIT 150
                `).all(targetCampId || '', targetCampId || '', id, id) as any[];
            } else {
                whispers = db.prepare(`
                    SELECT * FROM PlayerMessage
                    WHERE (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
                      AND (
                        targetDeviceId = ?
                        OR targetDeviceId IS NULL
                        OR targetDeviceId = 'ALL'
                        OR senderDeviceId = ?
                      )
                    ORDER BY createdAt DESC
                    LIMIT 100
                `).all(targetCampId || '', targetCampId || '', id, id) as any[];
            }
        } catch {}

        return actionResponse({
            device,
            systemSettings,
            effective_blocked_views: effectiveBlockedViews,
            latest_pc_stamp: latestPcStamp,
            whispers,
            commsPermissions,
            tableRoster,
        });
    } catch (e: any) {
        console.error("Errore in registerDeviceAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function getDevicesAction() {
    'use server';
    try {
        const devices = db.prepare("SELECT * FROM Device ORDER BY last_active DESC").all();
        return actionResponse(devices);
    } catch (e: any) {
        console.error("Errore in getDevicesAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function updateDeviceConfigAction(
    deviceId: string,
    data: {
        name?: string;
        mode?: 'master' | 'player';
        blocked_views?: string[] | string;
        blocked_npcs?: string[] | string;
        blocked_locations?: string[] | string;
        use_custom_views?: number | boolean;
        is_blocked?: number | boolean;
        character_name?: string | null;
        assigned_pc_id?: string | null;
        campaignId?: string | null;
    }
) {
    try {
        const cols = getTableCols('Device');
        const now = new Date().toISOString();
        const setClauses: string[] = [];
        const params: any[] = [];

        if (data.name !== undefined && cols.includes('name')) { setClauses.push('name = ?'); params.push(data.name); }
        if (data.mode !== undefined && cols.includes('mode')) { setClauses.push('mode = ?'); params.push(data.mode); }
        if (data.blocked_views !== undefined && cols.includes('blocked_views')) {
            setClauses.push('blocked_views = ?');
            params.push(typeof data.blocked_views === 'string' ? data.blocked_views : JSON.stringify(data.blocked_views));
        }
        if (data.blocked_npcs !== undefined && cols.includes('blocked_npcs')) {
            setClauses.push('blocked_npcs = ?');
            params.push(typeof data.blocked_npcs === 'string' ? data.blocked_npcs : JSON.stringify(data.blocked_npcs));
        }
        if (data.blocked_locations !== undefined && cols.includes('blocked_locations')) {
            setClauses.push('blocked_locations = ?');
            params.push(typeof data.blocked_locations === 'string' ? data.blocked_locations : JSON.stringify(data.blocked_locations));
        }
        if (data.use_custom_views !== undefined && cols.includes('use_custom_views')) {
            setClauses.push('use_custom_views = ?');
            params.push(data.use_custom_views ? 1 : 0);
        }
        if (data.is_blocked !== undefined && cols.includes('is_blocked')) {
            setClauses.push('is_blocked = ?');
            params.push(data.is_blocked ? 1 : 0);
        }
        if (data.character_name !== undefined && cols.includes('character_name')) {
            setClauses.push('character_name = ?');
            params.push(data.character_name);
        }
        if (data.assigned_pc_id !== undefined && cols.includes('assigned_pc_id')) {
            setClauses.push('assigned_pc_id = ?');
            params.push(data.assigned_pc_id);
        }
        if (data.campaignId !== undefined && cols.includes('campaignid')) {
            setClauses.push('campaignId = ?');
            params.push(data.campaignId);
        }

        if (setClauses.length === 0) return actionResponse(true, { deviceId });
        if (cols.includes('updatedat')) { setClauses.push('updatedAt = ?'); params.push(now); }
        params.push(deviceId);

        db.prepare(`UPDATE Device SET ${setClauses.join(', ')} WHERE id = ?`).run(...params);

        if (data.assigned_pc_id) {
            try {
                db.prepare("UPDATE PlayerCharacter SET ownerDeviceId = ? WHERE id = ?").run(deviceId, data.assigned_pc_id);
            } catch {}
        }

        return actionResponse(true, { deviceId });
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore aggiornamento configurazione dispositivo");
    }
}

export async function sendWhisperAction(params: {
    id?: string;
    campaignId?: string | null;
    targetDeviceId?: string | null;
    targetDeviceIds?: string[];
    targetPcName?: string | null;
    senderDeviceId?: string | null;
    senderRole?: 'master' | 'player';
    senderName?: string;
    content: string;
}) {
    'use server';
    try {
        const cleanContent = (params?.content || '').trim();
        if (!cleanContent) {
            return actionResponse(null, "Il messaggio del sussurro non può essere vuoto.");
        }
        const now = new Date().toISOString();
        const senderRole: 'master' | 'player' = params.senderRole === 'player' ? 'player' : 'master';
        const senderDeviceId = params.senderDeviceId || null;
        const campaignId = params.campaignId || null;
        let sender = (params.senderName || (senderRole === 'master' ? 'Dungeon Master' : 'Giocatore')).trim();

        if (senderRole === 'player') {
            if (!senderDeviceId) {
                return actionResponse(null, "Identificativo dispositivo mittente mancante.");
            }
            const senderDev = db.prepare("SELECT is_blocked, name, character_name FROM Device WHERE id = ?").get(senderDeviceId) as any;
            if (senderDev?.is_blocked) {
                return actionResponse(null, "Il tuo dispositivo è attualmente isolato dal Master.");
            }
            if (!params.senderName && senderDev) {
                sender = (senderDev.character_name || senderDev.name || 'Giocatore').trim();
            }

            const sys = await getSystemSettings();
            const allowP2M = sys.comms_allow_player_to_master !== 'false';
            const allowP2P = sys.comms_allow_player_to_player === 'true';

            const targetId = (params.targetDeviceId || '').trim();
            if (!targetId || targetId === 'ALL') {
                return actionResponse(null, "I giocatori non possono inviare annunci a tutto il tavolo.");
            }
            if (targetId === 'MASTER') {
                if (!allowP2M) {
                    return actionResponse(null, "Il Dungeon Master ha disabilitato i messaggi dai giocatori.");
                }
            } else {
                if (!allowP2P) {
                    return actionResponse(null, "Il Dungeon Master ha disabilitato i messaggi tra giocatori.");
                }
                if (targetId === senderDeviceId) {
                    return actionResponse(null, "Non puoi inviare un messaggio a te stesso.");
                }
            }
        }

        const targets: Array<{ deviceId: string | null; pcName: string | null }> =
            senderRole === 'master' && Array.isArray(params.targetDeviceIds) && params.targetDeviceIds.length > 0
                ? params.targetDeviceIds.map((did) => {
                      const dev = db.prepare("SELECT character_name, name FROM Device WHERE id = ?").get(did) as any;
                      return { deviceId: did, pcName: dev?.character_name || dev?.name || params.targetPcName || null };
                  })
                : (() => {
                      const resolvedId = params.targetDeviceId || 'ALL';
                      let pcName = params.targetPcName || null;
                      if (!pcName) {
                          if (resolvedId === 'MASTER') {
                              pcName = 'Dungeon Master';
                          } else if (resolvedId !== 'ALL') {
                              const dev = db.prepare("SELECT character_name, name FROM Device WHERE id = ?").get(resolvedId) as any;
                              pcName = dev?.character_name || dev?.name || null;
                          }
                      }
                      return [{ deviceId: resolvedId, pcName }];
                  })();

        const inserted: any[] = [];
        const stmt = db.prepare(`
            INSERT OR IGNORE INTO PlayerMessage (id, campaignId, targetDeviceId, targetPcName, senderDeviceId, senderRole, senderName, content, isRead, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        `);

        for (const t of targets) {
            const msgId = (targets.length === 1 && params.id) ? params.id : randomUUID();
            stmt.run(msgId, campaignId, t.deviceId, t.pcName, senderDeviceId, senderRole, sender, cleanContent, now);
            inserted.push({
                id: msgId,
                campaignId,
                targetDeviceId: t.deviceId,
                targetPcName: t.pcName,
                senderDeviceId,
                senderRole,
                senderName: sender,
                content: cleanContent,
                isRead: false,
                createdAt: now,
            });
        }

        return actionResponse(inserted.length === 1 ? inserted[0] : inserted);
    } catch (e: any) {
        return actionResponse(null, e?.message || "Errore invio sussurro.");
    }
}

export async function getWhispersAction(deviceId: string, campaignId?: string, role?: 'master' | 'player') {
    'use server';
    try {
        let effectiveRole = role;
        if (!effectiveRole && deviceId) {
            const dev = db.prepare("SELECT mode FROM Device WHERE id = ?").get(deviceId) as { mode?: string } | undefined;
            if (dev?.mode === 'master') effectiveRole = 'master';
        }
        const camp = campaignId || '';
        const rows = effectiveRole === 'master'
            ? (db.prepare(`
                SELECT * FROM PlayerMessage
                WHERE (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
                  AND (
                    senderRole = 'master'
                    OR senderRole IS NULL
                    OR targetDeviceId = 'MASTER'
                    OR targetDeviceId = 'ALL'
                    OR senderDeviceId = ?
                    OR targetDeviceId = ?
                  )
                ORDER BY createdAt DESC
                LIMIT 200
              `).all(camp, camp, deviceId, deviceId) as any[])
            : (db.prepare(`
                SELECT * FROM PlayerMessage
                WHERE (? = '' OR campaignId = ? OR campaignId IS NULL OR campaignId = '')
                  AND (
                    targetDeviceId = ?
                    OR targetDeviceId IS NULL
                    OR targetDeviceId = 'ALL'
                    OR senderDeviceId = ?
                  )
                ORDER BY createdAt DESC
                LIMIT 100
              `).all(camp, camp, deviceId, deviceId) as any[]);
        return actionResponse(rows);
    } catch (e: any) {
        return actionResponse([], e?.message);
    }
}

export async function markWhispersReadAction(deviceId: string, messageIds?: string[], peerDeviceId?: string) {
    'use server';
    try {
        if (Array.isArray(messageIds) && messageIds.length > 0) {
            const placeholders = messageIds.map(() => '?').join(',');
            db.prepare(`UPDATE PlayerMessage SET isRead = 1 WHERE id IN (${placeholders}) AND (targetDeviceId = ? OR targetDeviceId = 'MASTER')`).run(...messageIds, deviceId);
        } else if (peerDeviceId) {
            db.prepare(`UPDATE PlayerMessage SET isRead = 1 WHERE targetDeviceId = 'MASTER' AND senderDeviceId = ?`).run(peerDeviceId);
        } else {
            db.prepare(`UPDATE PlayerMessage SET isRead = 1 WHERE targetDeviceId = ?`).run(deviceId);
        }
        return actionResponse({ success: true });
    } catch (e: any) {
        return actionResponse(null, e?.message);
    }
}

export async function setDeviceRoleAction(deviceId: string, role: 'master' | 'player' | 'isola') {
    'use server';
    try {
        const now = new Date().toISOString();
        if (role === 'master') {
            db.prepare("UPDATE Device SET mode = 'master', is_blocked = 0, last_active = ? WHERE id = ?").run(now, deviceId);
        } else if (role === 'player') {
            db.prepare("UPDATE Device SET mode = 'player', is_blocked = 0, last_active = ? WHERE id = ?").run(now, deviceId);
        } else if (role === 'isola') {
            db.prepare("UPDATE Device SET is_blocked = 1, last_active = ? WHERE id = ?").run(now, deviceId);
        }
        return actionResponse({ success: true });
    } catch (e: any) {
        console.error("Errore in setDeviceRoleAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function unlockDeviceToMasterAction(deviceId: string, secret?: string) {
    'use server';
    try {
        const pinRow = db.prepare("SELECT value FROM SystemSetting WHERE key = 'master_pin_hash'").get() as { value: string } | undefined;
        const pwdRow = db.prepare("SELECT value FROM SystemSetting WHERE key = 'master_password_hash'").get() as { value: string } | undefined;

        if (secret) {
            const normalized = secret.trim();
            let h1 = 0x811c9dc5;
            for (let i = 0; i < normalized.length; i++) {
                h1 ^= normalized.charCodeAt(i);
                h1 += (h1 << 1) + (h1 << 4) + (h1 << 7) + (h1 << 8) + (h1 << 24);
            }
            const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
            let h2 = 0x55555555;
            for (let i = normalized.length - 1; i >= 0; i--) {
                h2 ^= (normalized.charCodeAt(i) * 37);
                h2 = (h2 << 5) - h2;
            }
            const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
            const computedHash = `sigil_${part1}_${part2}`;

            const isPinValid = Boolean(pinRow?.value && computedHash === pinRow.value);
            const isPwdValid = Boolean(pwdRow?.value && computedHash === pwdRow.value);

            // Se il DB ha PIN/pwd registrati ma non corrispondono
            if ((pinRow?.value || pwdRow?.value) && !isPinValid && !isPwdValid) {
                return actionResponse(null, "PIN o Password errati. Accesso negato.");
            }
        }

        const now = new Date().toISOString();
        const existingDev = db.prepare("SELECT id FROM Device WHERE id = ?").get(deviceId) as { id: string } | undefined;
        if (existingDev) {
            db.prepare("UPDATE Device SET mode = 'master', is_blocked = 0, last_active = ? WHERE id = ?").run(now, deviceId);
        } else {
            const latestCamp = db.prepare("SELECT id FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC LIMIT 1").get() as { id: string } | undefined;
            db.prepare(`
                INSERT INTO Device (id, name, mode, blocked_views, blocked_npcs, blocked_locations, is_blocked, last_active, campaignId, use_custom_views)
                VALUES (?, 'Master', 'master', '[]', '[]', '[]', 0, ?, ?, 0)
            `).run(deviceId, now, latestCamp?.id || null);
        }
        return actionResponse({ success: true });
    } catch (e: any) {
        console.error("Errore in unlockDeviceToMasterAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function deleteDeviceAction(deviceId: string) {
    'use server';
    try {
        db.prepare("DELETE FROM Device WHERE id = ?").run(deviceId);
        return actionResponse({ success: true });
    } catch (e: any) {
        console.error("Errore in deleteDeviceAction:", e);
        return actionResponse(null, e.message);
    }
}

export async function runVacuumAction() {
    'use server';
    try {
        if (!fs.existsSync(dbPath)) {
            return actionResponse(null, "File database non trovato sul disco.");
        }

        const beforeStats = fs.statSync(dbPath);
        const sizeBefore = beforeStats.size;

        // Esegue il VACUUM e l'ANALYZE per ottimizzare gli indici e liberare lo spazio inutilizzato
        db.prepare('VACUUM').run();
        db.prepare('ANALYZE').run();

        const afterStats = fs.statSync(dbPath);
        const sizeAfter = afterStats.size;

        return actionResponse({
            success: true,
            sizeBefore,
            sizeAfter,
            spaceSaved: Math.max(0, sizeBefore - sizeAfter),
            optimizedAt: new Date().toISOString()
        });
    } catch (e: any) {
        console.error("Errore durante l'ottimizzazione VACUUM del database:", e);
        return actionResponse(null, e.message);
    }
}

export async function getAiLogsAction() {
    'use server';
    try {
        const { readAiLogs, getAiLogStats } = await import('@/lib/ai-logger');
        const logs = readAiLogs(200);
        const stats = getAiLogStats();
        return actionResponse({ logs, stats });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function clearAiLogsAction() {
    'use server';
    try {
        const { clearAiLogs, getAiLogStats } = await import('@/lib/ai-logger');
        const success = clearAiLogs();
        const stats = getAiLogStats();
        return actionResponse({ success, stats });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

export async function consolidateAllDataToDbAction() {
    'use server';
    const logs: string[] = [];
    const log = (msg: string) => logs.push(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);

    try {
        log("=== INIZIO DIAGNOSTICA E CONSOLIDAMENTO DATABASE ===");
        log(`Percorso DB: ${dbPath}`);
        log(`Node Environment: ${process.env.NODE_ENV || 'development'} | Platform: ${process.platform} (${process.arch})`);

        if (fs.existsSync(dbPath)) {
            const stats = fs.statSync(dbPath);
            log(`Stato file DB: Esistente (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
        } else {
            log(`Stato file DB: File non trovato al percorso indicato! Sarà creato.`);
        }

        // Verifica PRAGMA SQLite
        try {
            const fkStatus = db.prepare("PRAGMA foreign_keys").get() as any;
            const journalMode = db.prepare("PRAGMA journal_mode").get() as any;
            log(`PRAGMA foreign_keys: ${JSON.stringify(fkStatus)}`);
            log(`PRAGMA journal_mode: ${JSON.stringify(journalMode)}`);
        } catch (pragmaErr: any) {
            log(`[AVVISO] Lettura PRAGMA fallita: ${pragmaErr.message}`);
        }

        log("Disattivazione temporanea vincoli FK per la procedura di consolidamento...");
        db.exec("PRAGMA foreign_keys = OFF");

        try {
            // Garanzia Campagna System
            log("Controllo presenza campagna 'system'...");
            ensureSystemCampaignRow();
            const sysCamp = db.prepare("SELECT id, name FROM Campaign WHERE id = 'system'").get() as any;
            if (sysCamp) {
                log(`Campagna 'system' verificata: ${JSON.stringify(sysCamp)}`);
            } else {
                log(`[AVVISO] Forzatura inserimento campagna 'system'...`);
                ensureSystemCampaignRow();
            }

            // Bonifica automatica record orfani
            log("Bonifica preventiva record orfani senza campagna...");
            const delMonsters = db.prepare("DELETE FROM Monster WHERE campaignId NOT IN (SELECT id FROM Campaign)").run();
            const delItems = db.prepare("DELETE FROM MagicItem WHERE campaignId NOT IN (SELECT id FROM Campaign)").run();
            const delSpells = db.prepare("DELETE FROM CustomSpell WHERE campaignId NOT IN (SELECT id FROM Campaign)").run();
            const delSkills = db.prepare("DELETE FROM CustomSkill WHERE campaignId NOT IN (SELECT id FROM Campaign)").run();
            log(`Record orfani rimossi - Mostri: ${delMonsters.changes}, Oggetti: ${delItems.changes}, Magie: ${delSpells.changes}, Abilità: ${delSkills.changes}`);

            // Ispezione tabelle e colonne
            const colsMonsters = getTableCols('Monster');
            const colsItems = getTableCols('MagicItem');
            const colsSpells = getTableCols('CustomSpell');
            const colsSkills = getTableCols('CustomSkill');

            log(`Colonne 'Monster': ${colsMonsters.join(', ')}`);
            log(`Colonne 'MagicItem': ${colsItems.join(', ')}`);
            log(`Colonne 'CustomSpell': ${colsSpells.join(', ')}`);
            log(`Colonne 'CustomSkill': ${colsSkills.join(', ')}`);

            // Caricamento Dati JSON Base
            const baseMonsters = getBaseMonsters();
            const baseItems = getBaseItems();
            const baseSpells = getBaseSpells();
            const baseSkills = getBaseSkills();

            log(`Elementi da migrare - Mostri: ${baseMonsters.length}, Oggetti: ${baseItems.length}, Incantesimi: ${baseSpells.length}, Abilità: ${baseSkills.length}`);

            const now = new Date().toISOString();
            const campaignId = 'system';

            log("Avvio popolamento batch...");
            let countMonsters = 0;
            let countItems = 0;
            let countSpells = 0;
            let countSkills = 0;

            db.transaction(() => {
                ensureSystemCampaignRow();

                // 1. Mostri
                log("1/4 Inserimento Mostri...");
                const insertMonster = db.prepare(`INSERT OR IGNORE INTO Monster (${colsMonsters.join(',')}) VALUES (${colsMonsters.map(() => '?').join(',')})`);
                for (const m of baseMonsters) {
                    const data: Record<string, any> = {
                        id: m.id || randomUUID(),
                        name: formatTitleOrTag(m.name),
                        type: sanitizeMonsterType(m.type),
                        armorclass: m.armorClass || '10',
                        hitpoints: m.hitPoints || '10',
                        challenge: m.challenge || '0',
                        description: cleanAiHallucinatoryLoops(m.description) || '',
                        imageurl: m.imageUrl || null,
                        thumbnailurl: m.thumbnailUrl || (m as any).thumbnailurl || m.imageUrl || null,
                        campaignid: campaignId,
                        createdat: now,
                        updatedat: now
                    };
                    const values = colsMonsters.map(c => data[c.toLowerCase()] ?? null);
                    insertMonster.run(...values);
                    countMonsters++;
                }
                log(`1/4 Mostri inseriti/verificati: ${countMonsters}`);

                // 2. Oggetti
                log("2/4 Inserimento Oggetti...");
                const insertItem = db.prepare(`INSERT OR IGNORE INTO MagicItem (${colsItems.join(',')}) VALUES (${colsItems.map(() => '?').join(',')})`);
                for (const i of baseItems) {
                    const data: Record<string, any> = {
                        id: i.id || randomUUID(),
                        name: formatTitleOrTag(i.name),
                        type: i.type || 'Oggetto',
                        rarity: i.rarity || 'Comune',
                        attunement: i.attunement || 'No',
                        description: i.description || '',
                        cost: i.cost || 'N/D',
                        damage: i.damage || '',
                        weight: i.weight || '',
                        mastery: i.mastery || '',
                        techtype: i.techType || 'none',
                        imageurl: i.imageUrl || null,
                        campaignid: campaignId,
                        createdat: now,
                        updatedat: now
                    };
                    const values = colsItems.map(c => data[c.toLowerCase()] ?? null);
                    insertItem.run(...values);
                    countItems++;
                }
                log(`2/4 Oggetti inseriti/verificati: ${countItems}`);

                // 3. Incantesimi
                log("3/4 Inserimento Incantesimi...");
                const insertSpell = db.prepare(`INSERT OR IGNORE INTO CustomSpell (${colsSpells.join(',')}) VALUES (${colsSpells.map(() => '?').join(',')})`);
                for (const s of baseSpells) {
                    const data: Record<string, any> = {
                        id: s.id || randomUUID(),
                        name: formatTitleOrTag(s.name),
                        level: s.level || '0',
                        school: s.school || 'Invocazione',
                        casting_time: s.casting_time || '1 azione',
                        range: s.range || 'Contatto',
                        components: s.components || 'V, S',
                        duration: s.duration || 'Istantanea',
                        description: s.description || '',
                        classes: s.classes || '',
                        campaignid: campaignId,
                        createdat: now,
                        updatedat: now
                    };
                    const values = colsSpells.map(c => data[c.toLowerCase()] ?? null);
                    insertSpell.run(...values);
                    countSpells++;
                }
                log(`3/4 Incantesimi inseriti/verificati: ${countSpells}`);

                // 4. Abilità
                log("4/4 Inserimento Abilità...");
                const insertSkill = db.prepare(`INSERT OR IGNORE INTO CustomSkill (${colsSkills.join(',')}) VALUES (${colsSkills.map(() => '?').join(',')})`);
                for (const s of baseSkills) {
                    const data: Record<string, any> = {
                        id: s.id || randomUUID(),
                        name: formatTitleOrTag(s.name),
                        ability: s.ability || 'FOR',
                        description: s.description || '',
                        campaignid: campaignId,
                        createdat: now,
                        updatedat: now
                    };
                    const values = colsSkills.map(c => data[c.toLowerCase()] ?? null);
                    insertSkill.run(...values);
                    countSkills++;
                }
                log(`4/4 Abilità inserite/verificate: ${countSkills}`);
            })();

            log("Popolamento batch completato con SUCCESSO!");

            // Verifica FK finale
            try {
                const fkViolations = db.prepare("PRAGMA foreign_key_check").all() as any[];
                if (fkViolations.length > 0) {
                    log(`[AVVISO] Trovate ${fkViolations.length} violazioni FK residue nel DB: ${JSON.stringify(fkViolations.slice(0, 3))}`);
                } else {
                    log("Verifica integrità PRAGMA foreign_key_check: 0 violazioni.");
                }
            } catch {}

            log("=== CONSOLIDAMENTO COMPLETATO CORRETTAMENTE ===");

            return actionResponse({
                success: true,
                message: `Migrazione e bonifica completate con successo! (${countMonsters} mostri, ${countItems} oggetti, ${countSpells} magie, ${countSkills} abilità)`,
                logOutput: logs.join('\n')
            });
        } finally {
            db.exec("PRAGMA foreign_keys = ON");
            log("Riattivazione vincoli FK (PRAGMA foreign_keys = ON).");
        }

    } catch (e: any) {
        log(`[ERRORE FATALE MIGRAZIONE]: ${e.message || e}`);
        if (e.code) log(`Codice Errore SQLite: ${e.code}`);
        if (e.stack) log(`Stack Trace:\n${e.stack}`);
        log("=== CONSOLIDAMENTO FALLITO ===");

        return actionResponse({
            success: false,
            message: `Errore migrazione: ${e.message || e}`,
            logOutput: logs.join('\n')
        }, e.message || "Errore sconosciuto durante la migrazione.");
    }
}

export async function getBackupData() {
    'use server';
    try {
        const tables = ['Campaign', 'StoryArc', 'Session', 'MagicItem', 'Monster', 'SessionLoot', 'Reward', 'CharacterEvent', 'PlayerCharacter', 'CharacterBackpackItem', 'CustomSpell', 'CustomSkill', 'PossessedItems', 'LetterPreset', 'Shop', 'WorldLocation', 'Bastion', 'CampaignMap', 'Npc', 'Combat', 'HomebrewRule', 'LoreEntry', 'LoreVersion', 'SystemPrompt', 'ApiUsage', 'Device', 'PlayerMessage', 'AppSetting', 'SystemSetting'];
        const backup: Record<string, any[]> = {};
        for (const table of tables) {
            try {
                if (table === 'AppSetting') {
                    backup[table] = db.prepare(`SELECT * FROM AppSetting WHERE key != 'gemini_api_key' AND key NOT LIKE 'api_key_override_%'`).all();
                } else {
                    backup[table] = db.prepare(`SELECT * FROM ${table}`).all();
                }
            } catch {
                backup[table] = [];
            }
        }
        return actionResponse(backup);
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function getAssetsBackup() {
    'use server';
    try {
        const assets: any[] = [];
        const dir = getAssetDir();
        if (fs.existsSync(dir)) {
            const files = fs.readdirSync(dir);
            for (const file of files) {
                const filePath = path.join(dir, file);
                const content = fs.readFileSync(filePath, { encoding: 'base64' });
                assets.push({ name: file, content });
            }
        }
        return actionResponse({ Assets: assets });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function restoreBackupData(jsonString: string) {
    'use server';
    try {
        const data = JSON.parse(jsonString);
        if (!data || typeof data !== 'object') throw new Error("Formato backup non valido.");
        
        const tableMapping: Record<string, string> = { 
            'campaigns': 'Campaign', 'campaign': 'Campaign', 
            'story_arcs': 'StoryArc', 'storyarc': 'StoryArc', 
            'sessions': 'Session', 'session': 'Session', 
            'magic_items': 'MagicItem', 'magicitem': 'MagicItem', 
            'monsters': 'Monster', 'monster': 'Monster', 
            'rewards': 'Reward', 'reward': 'Reward', 
            'character_events': 'CharacterEvent', 'characterevent': 'CharacterEvent', 
            'player_characters': 'PlayerCharacter', 'playercharacter': 'PlayerCharacter', 'characters': 'PlayerCharacter', 
            'custom_spells': 'CustomSpell', 'customspell': 'CustomSpell', 'spells': 'CustomSpell', 
            'custom_skills': 'CustomSkill', 'customskill': 'CustomSkill', 'skills': 'CustomSkill', 
            'possessed_items': 'PossessedItems', 'possesseditems': 'PossessedItems', 
            'letter_presets': 'LetterPreset', 'letterpreset': 'LetterPreset', 
            'shops': 'Shop', 'shop': 'Shop', 
            'world_locations': 'WorldLocation', 'worldlocation': 'WorldLocation', 
            'bastions': 'Bastion', 'bastion': 'Bastion',
            'campaign_maps': 'CampaignMap', 'campaignmap': 'CampaignMap', 'maps': 'CampaignMap',
            'npcs': 'Npc', 'npc': 'Npc', 
            'combats': 'Combat', 'combat': 'Combat', 
            'homebrew_rules': 'HomebrewRule', 'homebrewrule': 'HomebrewRule', 'rules': 'HomebrewRule', 
            'lore_entries': 'LoreEntry', 'lore_entry': 'LoreEntry', 'loreentries': 'LoreEntry', 'loreentry': 'LoreEntry', 'lore': 'LoreEntry', 'loreentrys': 'LoreEntry',
            'lore_versions': 'LoreVersion', 'loreversion': 'LoreVersion',
            'devices': 'Device', 'device': 'Device',
            'app_settings': 'AppSetting', 'appsetting': 'AppSetting',
            'system_settings': 'SystemSetting', 'systemsetting': 'SystemSetting',
            'system_prompts': 'SystemPrompt', 'systemprompt': 'SystemPrompt', 
            'session_loot': 'SessionLoot', 'sessionloot': 'SessionLoot' 
        };
        const columnMapping: Record<string, string> = { 
            'isArchived': 'is_archived', 'isSummarized': 'is_summarized', 'sessionNumber': 'session_number', 
            'xpAward': 'xp_award', 'lootScanned': 'loot_scanned', 'isRead': 'is_read', 
            'activeArcLabel': 'active_arc_label', 'globalCompendium': 'global_compendium', 
            'imageUrl': 'imageUrl', 'image_url': 'imageUrl', 'orderIndex': 'order_index',
            'sourceUrl': 'sourceUrl', 'source_url': 'sourceUrl'
        };
        db.exec("PRAGMA foreign_keys = OFF");
        try {
            db.transaction(() => {
                const existingTables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((t: any) => t.name);
                const preservedAppSettings = existingTables.includes('AppSetting')
                    ? (db.prepare(`SELECT key FROM AppSetting WHERE key = 'gemini_api_key' OR key LIKE 'api_key_override_%' OR key IN ('sync_master_secret', 'server_local_url', 'server_external_url', 'server_last_container_port')`).all() as Array<{ key: string }>)
                    : [];
                const preservedKeyNames = new Set(preservedAppSettings.map((r) => r.key));
                for (const table of existingTables) {
                    if (table === 'sqlite_sequence' || table.startsWith('sqlite_')) continue;
                    if (table === 'AppSetting') {
                        db.prepare(`DELETE FROM AppSetting WHERE key != 'gemini_api_key' AND key NOT LIKE 'api_key_override_%' AND key NOT IN ('sync_master_secret', 'server_local_url', 'server_external_url', 'server_last_container_port')`).run();
                    } else {
                        db.prepare(`DELETE FROM ${table}`).run();
                    }
                }
                for (const [key, rows] of Object.entries(data)) {
                    if (key === 'Assets') continue;
                    const targetTable = tableMapping[key.toLowerCase()] || key;
                    if (!existingTables.includes(targetTable) || !Array.isArray(rows)) continue;
                    const tableInfo = db.prepare(`PRAGMA table_info(${targetTable})`).all() as any[];
                    const validColumns = tableInfo.map(c => c.name);
                    for (const row of rows) {
                        if (!row || typeof row !== 'object') continue;
                        if (targetTable === 'AppSetting') {
                            const rowKey = String((row as any).key || '');
                            if (
                                (rowKey === 'gemini_api_key' ||
                                    rowKey.startsWith('api_key_override_') ||
                                    rowKey === 'sync_master_secret' ||
                                    rowKey === 'server_local_url' ||
                                    rowKey === 'server_external_url' ||
                                    rowKey === 'server_last_container_port') &&
                                preservedKeyNames.has(rowKey)
                            ) {
                                continue;
                            }
                        }
                        const mappedRow: Record<string, any> = {};
                        for (const [colName, colVal] of Object.entries(row)) {
                            const targetCol = columnMapping[colName] || colName;
                            if (validColumns.includes(targetCol)) mappedRow[targetCol] = (colVal !== null && typeof colVal === 'object') ? (typeof colVal === 'string' ? colVal : JSON.stringify(colVal)) : colVal;
                        }
                        if (Object.keys(mappedRow).length === 0) continue;
                        const cols = Object.keys(mappedRow);
                        const placeholders = cols.map(() => '?').join(',');
                        db.prepare(`INSERT OR REPLACE INTO ${targetTable} (${cols.join(',')}) VALUES (${placeholders})`).run(...Object.values(mappedRow));
                    }
                }
            })();
        } finally { db.exec("PRAGMA foreign_keys = ON"); }
        ensureSystemCampaignRow();
        ensureEquipmentSchema();
        const restoredCamp = db.prepare("SELECT id FROM Campaign ORDER BY updatedAt DESC LIMIT 1").get() as { id: string } | undefined;
        return actionResponse({ success: true, mode: 'data', campaignId: restoredCamp?.id });
    } catch (e: any) { return actionResponse(null, e.message); }
}

export async function testServiceApiKeyAction(
    serviceName: string,
    candidateKey?: string
): Promise<{ success: boolean; data: { service: string; latencyMs: number; model: string; message?: string } | null; error: string | null }> {
    try {
        const start = Date.now();
        const slot = normalizeSlotId(serviceName);
        const model = getActiveFlashModel(slot === 'GLOBAL' ? undefined : slot);
        const cleanCandidate = typeof candidateKey === 'string' && candidateKey.trim() ? candidateKey.trim() : undefined;
        const res = await testGeminiModel(model, cleanCandidate, slot);
        const latencyMs = Date.now() - start;
        const usageService = slot === 'GLOBAL' ? 'MASTER' : slot;
        await logApiUsage(usageService, res.success ? 'success' : 'error');
        return {
            success: res.success,
            data: {
                service: slot,
                latencyMs,
                model,
                message: res.message || (res.success ? "Connessione stabilita con successo." : "Errore test connessione."),
            },
            error: res.error || null,
        };
    } catch (e: any) {
        return { success: false, data: null, error: e?.message || "Errore test API Key" };
    }
}

export async function getApiKeysOverviewAction() {
    'use server';
    try {
        return actionResponse(getServerApiKeysOverview());
    } catch (e: any) {
        return actionResponse(null, e?.message || "Errore recupero configurazione API Key.");
    }
}

export async function saveServiceApiKeyAction(slot: string, apiKey: string) {
    'use server';
    try {
        const normalizedSlot = normalizeSlotId(slot);
        const cleanKey = (apiKey || '').trim();
        if (!isValidGeminiKeyString(cleanKey)) {
            return actionResponse(null, "Formato chiave API Gemini non valido (controlla lunghezza, spazi o valori segnaposto).");
        }
        setAppSetting(`api_key_override_${normalizedSlot}`, cleanKey);
        return actionResponse({
            success: true,
            slot: normalizedSlot,
            maskedKey: maskServerGeminiKey(cleanKey),
        });
    } catch (e: any) {
        return actionResponse(null, e?.message || "Impossibile salvare la chiave API.");
    }
}

export async function deleteServiceApiKeyAction(slot: string) {
    'use server';
    try {
        const normalizedSlot = normalizeSlotId(slot);
        const resolved = resolveServerSlotKey(normalizedSlot);
        if (normalizedSlot === 'GLOBAL') {
            db.prepare("DELETE FROM AppSetting WHERE key IN ('api_key_override_GLOBAL', 'gemini_api_key')").run();
        } else {
            db.prepare("DELETE FROM AppSetting WHERE key = ?").run(`api_key_override_${normalizedSlot}`);
        }

        if (resolved.envKey) {
            setAppSetting(`api_key_override_${normalizedSlot}`, DISABLED_API_KEY_MARKER);
        }

        return actionResponse({ success: true, slot: normalizedSlot, hadEnvKey: Boolean(resolved.envKey) });
    } catch (e: any) {
        return actionResponse(null, e?.message || "Impossibile rimuovere la chiave API.");
    }
}

export async function restoreEnvApiKeyAction(slot: string) {
    'use server';
    try {
        const normalizedSlot = normalizeSlotId(slot);
        if (normalizedSlot === 'GLOBAL') {
            db.prepare("DELETE FROM AppSetting WHERE key IN ('api_key_override_GLOBAL', 'gemini_api_key')").run();
        } else {
            db.prepare("DELETE FROM AppSetting WHERE key = ?").run(`api_key_override_${normalizedSlot}`);
        }
        return actionResponse({ success: true, slot: normalizedSlot });
    } catch (e: any) {
        return actionResponse(null, e?.message || "Impossibile ripristinare la chiave da environment / YAML.");
    }
}

export async function getSystemStatus() {
    try {
        const overview = getServerApiKeysOverview();
        const status = overview.map((item) => ({
            name: item.slot === 'GLOBAL' ? `${item.envVar} (Globale)` : item.envVar,
            configured: item.configured,
            preview: item.maskedPreview,
        }));

        return actionResponse(status);
    } catch (e: any) {
        return actionResponse(false, null, e?.message || "Errore stato sistema");
    }
}

export async function reorderModelsAction(orderedIds: string[]) {
    'use server';
    try {
        if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
            return actionResponse(null, 'Ordine modelli non valido.');
        }

        const currentModels = getStoredModelsList();
        const byIdLower = new Map<string, PresetModelItem>();
        for (const m of currentModels) {
            byIdLower.set(m.id.toLowerCase(), m);
        }

        const reordered: PresetModelItem[] = [];
        const seen = new Set<string>();
        for (const id of orderedIds) {
            const lower = id.toLowerCase();
            const found = byIdLower.get(lower);
            if (found && !seen.has(lower)) {
                reordered.push(found);
                seen.add(lower);
            }
        }
        for (const m of currentModels) {
            const lower = m.id.toLowerCase();
            if (!seen.has(lower)) {
                reordered.push(m);
                seen.add(lower);
            }
        }

        setAppSetting('ai_models_list', JSON.stringify(reordered));
        setAppSetting('custom_ai_models_list', JSON.stringify(reordered));

        return actionResponse({ success: true, models: reordered });
    } catch (e: any) {
        return actionResponse(null, e.message);
    }
}

async function resolveRequestOriginForNetwork(): Promise<string> {
    try {
        const { headers } = await import('next/headers');
        const hdrs = await headers();
        const host = (hdrs.get('x-forwarded-host') || hdrs.get('host') || '').split(',')[0].trim();
        if (!host) return '';
        const protoRaw = (hdrs.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
        const proto = protoRaw === 'https' || protoRaw === 'http'
            ? protoRaw
            : (/^(\d{1,3}\.|localhost|127\.|.*\.local)/i.test(host) ? 'http' : 'https');
        return `${proto}://${host}`;
    } catch {
        return '';
    }
}

export async function getSyncPairingInfoAction() {
    'use server';
    try {
        const token = getOrCreateSyncSecret();
        const requestOrigin = await resolveRequestOriginForNetwork();
        const endpoints = getServerEndpointConfig(requestOrigin, { persistDetectedPort: true });
        return actionResponse({
            token,
            syncToken: token,
            ...endpoints,
        });
    } catch (e: any) {
        return actionResponse(null, e?.message || 'Errore lettura token di sincronizzazione.');
    }
}

export async function regenerateSyncTokenAction() {
    'use server';
    try {
        const token = regenerateSyncSecret();
        return actionResponse({ token, syncToken: token });
    } catch (e: any) {
        return actionResponse(null, e?.message || 'Errore rigenerazione token di sincronizzazione.');
    }
}

export async function getServerNetworkConfigAction() {
    'use server';
    try {
        const requestOrigin = await resolveRequestOriginForNetwork();
        return actionResponse(getServerEndpointConfig(requestOrigin, { persistDetectedPort: true }));
    } catch (e: any) {
        return actionResponse(null, e?.message || 'Errore lettura configurazione rete server.');
    }
}

export async function saveServerNetworkConfigAction(localUrl: string, externalUrl: string) {
    'use server';
    try {
        const requestOrigin = await resolveRequestOriginForNetwork();
        const updated = saveServerEndpointConfig(localUrl, externalUrl, requestOrigin);
        return actionResponse(updated);
    } catch (e: any) {
        return actionResponse(null, e?.message || 'Errore salvataggio indirizzi server.');
    }
}


