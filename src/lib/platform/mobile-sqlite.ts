'use client';

import { CORE_SQLITE_SCHEMA, SYSTEM_CAMPAIGN_SEED_SQL } from './sqlite-schema';
import { getCapacitorPlugin, isCapacitorNative } from './runtime';
import {
  getMobileAllRawItemNames,
  getMobileAllRawMonsterNames,
  getMobileAllRawSkillNames,
  getMobileAllRawSpellNames,
  getMobileBaseItems,
  getMobileBaseMonsters,
  getMobileBaseSkills,
  getMobileBaseSpells,
  getMobileResolvedCompendia,
  type MobileSystemJsonOverrides,
} from './mobile-compendium';
import {
  mobileCanonicalizeAssetUrl,
  mobileDeleteAssetByUrlOrName,
  mobileListAssetsAction,
  resolveCachedMobileAsset,
  saveMobileBase64Asset,
  warmMobileAssetCache,
} from './mobile-assets';
import {
  clearUserGeminiApiKey,
  getMobileApiKeysOverview,
  hasUserGeminiApiKey,
  maskGeminiApiKey,
  normalizeByokSlotId,
  setUserGeminiApiKey,
} from './secure-key-store';
import {
  actionResponse,
  normalizeCompendiumName,
  safeJsonParse,
} from '@/lib/utils';
import {
  cleanAiHallucinatoryLoops,
  formatNarrativeText,
  formatTitleOrTag,
  sanitizeMonsterType,
} from '@/lib/formatter';
import { DND5E_LEVEL_XP, getLevelFromXp, resolvePcLevelAndXp } from '@/lib/dnd5e-xp';
import { calcProficiencyBonus } from '@/lib/character-sheet-types';
import {
  propagateBackpackItemToSheetData,
  propagateItemEditToBackpackRow,
  propagateItemEditToSheetData,
} from '@/lib/equipment-sync';
import {
  BASTION_TURN_DAYS,
  getBastionEventForRoll,
  getDefaultStarterBasicFacilities,
  getSpecialFacilityById,
  rollAttackEvent,
} from '@/lib/bastion-rules';
import type {
  Bastion,
  BastionBasicFacilityInstance,
  BastionCompletedReward,
  BastionFacilityInstance,
  BastionLogEntry,
  BastionOrder,
  BastionProductionTask,
  BastionStatus,
  Campaign,
  CampaignWithRelations,
  CharacterBackpackItem,
  Combat,
  ExistenceConflictResult,
  HomebrewRule,
  LetterPreset,
  LoreEntry,
  LoreVersion,
  MagicItem,
  Monster,
  Npc,
  NpcDetails,
  PcXpAward,
  PlayerCharacter,
  Reward,
  Session,
  Shop,
  Skill,
  Spell,
  StoryArc,
  WorldLocation,
} from '@/lib/types';

export type MobileTableName =
  | 'Campaign'
  | 'StoryArc'
  | 'Session'
  | 'MagicItem'
  | 'Monster'
  | 'SessionLoot'
  | 'Reward'
  | 'CharacterEvent'
  | 'PlayerCharacter'
  | 'CharacterBackpackItem'
  | 'Bastion'
  | 'CustomSpell'
  | 'CustomSkill'
  | 'PossessedItems'
  | 'LetterPreset'
  | 'AppSetting'
  | 'Shop'
  | 'WorldLocation'
  | 'CampaignMap'
  | 'Npc'
  | 'Combat'
  | 'MasterChatMessage'
  | 'HomebrewRule'
  | 'LoreEntry'
  | 'LoreVersion'
  | 'SystemPrompt'
  | 'ApiUsage'
  | 'SystemSetting'
  | 'Device'
  | 'PlayerMessage';

export const ALL_TABLES: MobileTableName[] = [
  'Campaign',
  'StoryArc',
  'Session',
  'MagicItem',
  'Monster',
  'SessionLoot',
  'Reward',
  'CharacterEvent',
  'PlayerCharacter',
  'CharacterBackpackItem',
  'Bastion',
  'CustomSpell',
  'CustomSkill',
  'PossessedItems',
  'LetterPreset',
  'AppSetting',
  'Shop',
  'WorldLocation',
  'CampaignMap',
  'Npc',
  'Combat',
  'MasterChatMessage',
  'HomebrewRule',
  'LoreEntry',
  'LoreVersion',
  'SystemPrompt',
  'ApiUsage',
  'SystemSetting',
  'Device',
  'PlayerMessage',
];

const IDB_NAME = 'tessitore_cronache_sqlite_store';
const IDB_STORE = 'tables';
const NATIVE_DB_NAME = 'tessitore_cronache';

export const MOBILE_DEFAULT_PRESET_MODELS = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    name: 'Gemini 4 Hydrogen',
    provider: 'Google',
    category: 'recommended',
    description: 'Modello principale Gemini 4 ad alte prestazioni (supporta Free Tier e Paid Tier).',
    badge: '4 Hydrogen',
    badgeVariant: 'secondary',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    name: 'Gemini 3.8 Flash',
    provider: 'Google',
    category: 'current',
    description: 'Modello serie 3.8 ad alte prestazioni.',
    badge: '3.8 Flash',
    badgeVariant: 'secondary',
  },
  {
    id: 'gemini-3.6-flash',
    label: 'Gemini 3.6 Flash',
    name: 'Gemini 3.6 Flash',
    provider: 'Google',
    category: 'current',
    description: 'Modello Flash 3.6 bilanciato e veloce.',
    badge: '3.6 Flash',
    badgeVariant: 'secondary',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    name: 'Gemini 3.5 Flash Lite',
    provider: 'Google',
    category: 'current',
    description: 'Versione ultra-veloce a bassa latenza.',
    badge: '3.5 Lite',
    badgeVariant: 'outline',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    name: 'Gemini 3.1 Flash Lite',
    provider: 'Google',
    category: 'current',
    description: 'Modello Flash 3.1 ottimizzato per efficienza e bassa latenza.',
    badge: '3.1 Lite',
    badgeVariant: 'outline',
  },
  {
    id: 'gemini-3-flash-preview',
    label: 'Gemini 3 Flash Preview',
    name: 'Gemini 3 Flash Preview',
    provider: 'Google',
    category: 'pointer',
    description: 'Anteprima tecnologica del modello di generazione 3.',
    badge: '3 Preview',
    badgeVariant: 'secondary',
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    name: 'Gemini 2.5 Flash',
    provider: 'Google',
    category: 'legacy',
    description: 'Modello stabile e affidabile per generazione generale e supporto DM.',
    badge: '2.5 Flash',
    badgeVariant: 'outline',
  },
];

const DEFAULT_SYSTEM_PROMPTS = [
  {
    slug: 'story-gen',
    title: 'Generatore di Storie',
    content:
      'Sei un Dungeon Master esperto per Dungeons & Dragons 5e. Devi scrivere bozze di sessioni epiche calcolando gli XP. È MANDATORIO usare i dati delle schede dei PG (Ideali, Legami, Difetti, Abilità e Magie) per creare ganci narrativi personalizzati e sfide che mettano alla prova i loro valori e le loro debolezze specifiche.',
  },
  {
    slug: 'npc-gen',
    title: 'Anagrafe PNG',
    content:
      'Sei un Maestro delle Relazioni e dei PNG per D&D 5e. Devi generare un personaggio non giocante vibrante e utile per una sessione.',
  },
  {
    slug: 'world-gen',
    title: 'Architetto di Mondi',
    content:
      'Sei un Architetto di Mondi esperto per D&D 5e. Devi generare una scheda dettagliata per un luogo (vista, udito, olfatto) e una planimetria SVG minimale.',
  },
  {
    slug: 'combat-gen',
    title: 'Arena del Destino',
    content:
      'Sei un Maestro della Strategia per D&D 5e. Devi generare un incontro di combattimento bilanciato fornendo schede rapide per i nemici (CA, PF, Danni).',
  },
  {
    slug: 'shop-gen',
    title: 'Emporio Magico',
    content:
      'Sei un Dungeon Master esperto e creativo per D&D 5e. Devi generare una bottega fantastica e il suo inventario speciale, inclusi oggetti unici e potenzialmente maledetti.',
  },
  {
    slug: 'treasure-gen',
    title: 'Generatore di Tesori',
    content:
      'Sei un Maestro dei Tesori per D&D 5e. Devi generare un bottino memorabile e coerente con il luogo del ritrovamento.',
  },
  {
    slug: 'catalog-gen',
    title: 'Grande Bibliotecario',
    content:
      'Sei il Grande Bibliotecario di Candlekeep. Il tuo compito è catalogare i dati di D&D 5e (oggetti, mostri, magie) con precisione chirurgica partendo da testi o immagini.',
  },
  {
    slug: 'summary-campaign',
    title: 'Grande Cronista (Campagna)',
    content:
      'Sei un cronista esperto con il compito di distillare una lunga saga di Dungeons & Dragons in un riassunto efficiente e denso di informazioni per mantenere la coerenza.',
  },
  {
    slug: 'summary-arc',
    title: 'Grande Cronista (Arco Narrativo)',
    content:
      'Sei il Grande Cronista delle ere perdute. Il tuo compito è integrare nuove sessioni in un arco narrativo esistente, mantenendo uno stile solenne ed epico.',
  },
  {
    slug: 'improv-gen',
    title: 'Oste della Taverna',
    content:
      "Sei l'Oste della Taverna, un assistente DM istantaneo esperto in D&D 5e. Fornisci dicerie, risposte e spunti basati sulla trama e sul mondo.",
  },
  {
    slug: 'extract-gen',
    title: 'Analista di Sessione',
    content:
      'Sei un esperto analista di sessioni di D&D 5e. Il tuo compito è estrarre ogni elemento tangibile (oggetti, mostri) e analizzare le gesta dei personaggi.',
  },
  {
    slug: 'lore-gen',
    title: 'Grande Archivista (Lore & Ambientazione)',
    content:
      'Sei il Grande Archivista di Candlekeep e il massimo esperto del canone ufficiale di D&D 5e e dei Forgotten Realms. Il tuo compito è estrarre, strutturare ed espandere dossier di ambientazione (città, cronologia, personaggi storici, fazioni). Non inventare MAI informazioni o dettagli non documentati nel canone ufficiale di D&D 5e e mantieni una formattazione Markdown enciclopedica, ricca e rigorosa.',
  },
];

type TableStoreMap = Record<MobileTableName, any[]>;

let memoryDb: TableStoreMap | null = null;
let initPromise: Promise<TableStoreMap> | null = null;
let nativeSqliteReady = false;

export function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 11);
}

export function isDeprecatedModel(modelId?: string | null): boolean {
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

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB non disponibile.'));
      return;
    }
    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Timeout apertura IndexedDB.'));
      }
    }, 6000);

    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'name' });
      }
    };
    req.onblocked = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error('IndexedDB bloccato da un altra sessione.'));
      }
    };
    req.onsuccess = () => {
      if (settled) {
        try {
          req.result.close();
        } catch {}
        return;
      }
      settled = true;
      clearTimeout(timeout);
      resolve(req.result);
    };
    req.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(req.error || new Error('Errore IndexedDB'));
      }
    };
  });
}

async function idbLoadAllTables(): Promise<Partial<TableStoreMap>> {
  let db: IDBDatabase | null = null;
  try {
    db = await openIdb();
    const database = db;
    const rows = await new Promise<{ name: MobileTableName; rows: any[] }[]>((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve((req.result as any[]) || []);
      req.onerror = () => reject(req.error);
      tx.onabort = () => reject(tx.error || new Error('Transazione IndexedDB annullata'));
    });
    const out: Partial<TableStoreMap> = {};
    for (const item of rows) {
      if (item?.name && Array.isArray(item.rows)) {
        out[item.name] = item.rows;
      }
    }
    return out;
  } catch {
    // Fallback to localStorage if IndexedDB fails in restricted WebView
    const out: Partial<TableStoreMap> = {};
    if (typeof localStorage !== 'undefined') {
      for (const t of ALL_TABLES) {
        try {
          const raw = localStorage.getItem(`dnd_mobile_tbl_${t}`);
          if (raw) out[t] = JSON.parse(raw);
        } catch {}
      }
    }
    return out;
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
}

async function idbSaveTables(names: MobileTableName[], store: TableStoreMap): Promise<void> {
  const uniqueNames = Array.from(new Set(names));
  let db: IDBDatabase | null = null;
  try {
    db = await openIdb();
    const database = db;
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, 'readwrite');
      const objStore = tx.objectStore(IDB_STORE);
      for (const name of uniqueNames) {
        objStore.put({ name, rows: store[name] || [] });
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('Transazione salvataggio IndexedDB annullata'));
    });
  } catch {
    if (typeof localStorage !== 'undefined') {
      for (const name of uniqueNames) {
        try {
          localStorage.setItem(`dnd_mobile_tbl_${name}`, JSON.stringify(store[name] || []));
        } catch {}
      }
    }
  } finally {
    if (db) {
      try {
        db.close();
      } catch {}
    }
  }
}

async function initNativeCapacitorSqliteIfPresent(): Promise<void> {
  if (!isCapacitorNative() || nativeSqliteReady) return;
  const sqlitePlugin = getCapacitorPlugin<any>('CapacitorSQLite');
  if (!sqlitePlugin) return;
  try {
    await sqlitePlugin.createConnection({
      database: NATIVE_DB_NAME,
      encrypted: false,
      mode: 'no-encryption',
      version: 1,
      readonly: false,
    });
    await sqlitePlugin.open({ database: NATIVE_DB_NAME, readonly: false });
    await sqlitePlugin.execute({
      database: NATIVE_DB_NAME,
      statements: `${CORE_SQLITE_SCHEMA}\n${SYSTEM_CAMPAIGN_SEED_SQL}`,
    });
    nativeSqliteReady = true;
  } catch {
    // Native plugin may report connection already exists or not yet bundled; IndexedDB remains authoritative fallback
    nativeSqliteReady = false;
  }
}

function createEmptyStore(): TableStoreMap {
  const map = {} as TableStoreMap;
  for (const t of ALL_TABLES) {
    map[t] = [];
  }
  return map;
}

export function ensureSystemSeeds(store: TableStoreMap): MobileTableName[] {
  const dirty: MobileTableName[] = [];
  const now = new Date().toISOString();

  if (!store.Campaign.some((c) => c.id === 'system')) {
    store.Campaign.push({
      id: 'system',
      name: 'Sistema',
      setting: 'Compendio Globale',
      description: 'Campagna tecnica per i dati condivisi',
      summary: 'Archivio globale dei dati di gioco.',
      active_arc_label: 'Arco Narrativo Attivo',
      createdAt: now,
      updatedAt: now,
    });
    dirty.push('Campaign');
  }

  let promptsDirty = false;
  for (const p of DEFAULT_SYSTEM_PROMPTS) {
    if (!store.SystemPrompt.some((sp) => sp.slug === p.slug)) {
      store.SystemPrompt.push({
        slug: p.slug,
        title: p.title,
        content: p.content,
        defaultContent: p.content,
        updatedAt: now,
      });
      promptsDirty = true;
    }
  }
  if (promptsDirty) dirty.push('SystemPrompt');

  return dirty;
}

export async function getMobileDb(): Promise<TableStoreMap> {
  if (memoryDb) return memoryDb;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      await warmMobileAssetCache();
      await initNativeCapacitorSqliteIfPresent();
      const loaded = await idbLoadAllTables();
      const store = createEmptyStore();
      for (const t of ALL_TABLES) {
        if (Array.isArray(loaded[t])) {
          store[t] = loaded[t]!;
        }
      }
      const dirty = ensureSystemSeeds(store);
      if (dirty.length > 0) {
        await idbSaveTables(dirty, store);
      }
      memoryDb = store;
      return store;
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

export async function persistMobileTables(tables: MobileTableName | MobileTableName[]): Promise<void> {
  return persist(tables);
}

async function persist(tables: MobileTableName | MobileTableName[]): Promise<void> {
  const store = await getMobileDb();
  const list = Array.isArray(tables) ? tables : [tables];
  await idbSaveTables(list, store);
}

// --- Settings & System JSON Helpers ---
export async function mobileGetAppSetting(key: string, defaultValue = ''): Promise<string> {
  const db = await getMobileDb();
  const appRow = db.AppSetting.find((r) => r.key === key);
  if (appRow?.value !== undefined && appRow.value !== '') return String(appRow.value);
  const sysRow = db.SystemSetting.find((r) => r.key === key);
  return sysRow?.value !== undefined ? String(sysRow.value) : defaultValue;
}

export async function mobileSetAppSetting(key: string, value: string): Promise<void> {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const upsert = (arr: any[]) => {
    const idx = arr.findIndex((r) => r.key === key);
    const entry = { key, value, updatedAt: now };
    if (idx > -1) arr[idx] = entry;
    else arr.push(entry);
  };
  upsert(db.AppSetting);
  upsert(db.SystemSetting);
  await persist(['AppSetting', 'SystemSetting']);
}

async function readMobileSystemJson<T = any>(fileName: string, rootKey: string): Promise<T[]> {
  const raw = await mobileGetAppSetting(`__sys_json:${fileName}`, '');
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.[rootKey])) return parsed[rootKey];
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  return [];
}

async function writeMobileSystemJson<T = any>(fileName: string, rootKey: string, items: T[]): Promise<void> {
  await mobileSetAppSetting(`__sys_json:${fileName}`, JSON.stringify({ [rootKey]: items }));
}

export async function getMobileSystemOverrides(): Promise<MobileSystemJsonOverrides> {
  const [
    customItems,
    customMonsters,
    customSpells,
    customSkills,
    customRules,
    deletedItems,
    deletedMonsters,
    deletedSpells,
    deletedSkills,
  ] = await Promise.all([
    readMobileSystemJson<MagicItem>('custom-items.json', 'items'),
    readMobileSystemJson<Monster>('custom-monsters.json', 'monsters'),
    readMobileSystemJson<Spell>('custom-spells.json', 'spells'),
    readMobileSystemJson<Skill>('custom-skills.json', 'skills'),
    readMobileSystemJson<any>('custom-rules.json', 'rules'),
    readMobileSystemJson<string>('deleted-items.json', 'deletedItems'),
    readMobileSystemJson<string>('deleted-monsters.json', 'deletedMonsters'),
    readMobileSystemJson<string>('deleted-spells.json', 'deletedSpells'),
    readMobileSystemJson<string>('deleted-skills.json', 'deletedSkills'),
  ]);
  return {
    customItems,
    customMonsters,
    customSpells,
    customSkills,
    customRules,
    deletedItems,
    deletedMonsters,
    deletedSpells,
    deletedSkills,
  };
}

export async function getMobileStoredModelsList(): Promise<any[]> {
  const json =
    (await mobileGetAppSetting('ai_models_list')) ||
    (await mobileGetAppSetting('custom_ai_models_list'));
  if (json) {
    try {
      const parsed = JSON.parse(json);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter((m) => m?.id && !isDeprecatedModel(m.id));
      }
    } catch {}
  }
  return [...MOBILE_DEFAULT_PRESET_MODELS];
}

export async function getMobileActiveModel(sectionKey?: string): Promise<string> {
  const globalSaved = (await mobileGetAppSetting('active_ai_model')).trim();
  const cleanGlobal =
    globalSaved &&
    globalSaved.toLowerCase() !== 'default' &&
    !globalSaved.toLowerCase().includes('global') &&
    !isDeprecatedModel(globalSaved)
      ? globalSaved.replace(/^googleai\//i, '')
      : 'gemini-4-hydrogen';

  if (sectionKey) {
    const secSaved = (await mobileGetAppSetting(`model_service_${sectionKey.toUpperCase()}`)).trim();
    if (
      secSaved &&
      secSaved.toLowerCase() !== 'default' &&
      !secSaved.toLowerCase().includes('global') &&
      !isDeprecatedModel(secSaved)
    ) {
      return secSaved.replace(/^googleai\//i, '');
    }
  }
  return cleanGlobal;
}

export async function getMobileSystemOverridePrompt(slug: string): Promise<string | undefined> {
  const db = await getMobileDb();
  const row = db.SystemPrompt.find((p) => p.slug === slug);
  return row?.content?.trim() || undefined;
}

export async function getMobileActiveHomebrewRulesString(campaignId?: string): Promise<string> {
  if (!campaignId) return '';
  const db = await getMobileDb();
  const active = db.HomebrewRule.filter(
    (r) => r.campaignId === campaignId && (r.isActive === 1 || r.isActive === true)
  );
  if (!active.length) return '';
  return active.map((r) => `- ${r.title}: ${r.content}`).join('\n');
}

export async function logMobileApiUsage(service: string, status: 'success' | 'error') {
  try {
    const db = await getMobileDb();
    const now = new Date().toISOString();
    db.ApiUsage.unshift({
      id: Date.now() + Math.floor(Math.random() * 1000),
      service,
      serviceName: service,
      status: status === 'success' ? 'ok' : 'error',
      timestamp: now,
      createdAt: now,
    });
    if (db.ApiUsage.length > 200) db.ApiUsage.length = 200;
    await persist('ApiUsage');
  } catch {}
}

function ensureValidCampId(db: TableStoreMap, rawId?: string | null): string {
  const trimmed = (rawId || '').trim();
  if (trimmed && db.Campaign.some((c) => c.id === trimmed)) return trimmed;
  return 'system';
}

function resolveEntityImages<T extends { imageUrl?: string | null; thumbnailUrl?: string | null }>(row: T): T {
  const imageUrl = resolveCachedMobileAsset(row.imageUrl);
  const thumbnailUrl = resolveCachedMobileAsset(row.thumbnailUrl || row.imageUrl);
  return {
    ...row,
    ...(imageUrl ? { imageUrl } : {}),
    ...(thumbnailUrl ? { thumbnailUrl } : {}),
  };
}

// ============================================================
// BOOTSTRAP PAYLOAD (100% Parity with /api/bootstrap)
// ============================================================
export async function fetchMobileBootstrapData(activeCampaignId?: string) {
  try {
    const db = await getMobileDb();
    const campaigns = [...db.Campaign]
      .filter((c) => c.id !== 'system')
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))) as Campaign[];

    const letterPresets = [...db.LetterPreset].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    ) as LetterPreset[];

    const dbSettings = await getMobileSystemSettingsObject();
    const overrides = await getMobileSystemOverrides();

    if (campaigns.length === 0) {
      const compendia = getMobileResolvedCompendia({ overrides });
      return actionResponse({
        campaigns: [],
        activeCampaign: null,
        sessions: [],
        backpackItems: [],
        possessedItems: [],
        letterPresets,
        shops: [],
        worldLocations: [],
        npcs: [],
        combats: [],
        customSpells: [],
        customSkills: [],
        dbSettings,
        ...compendia,
      });
    }

    const activeCampaignData =
      (activeCampaignId && campaigns.find((c) => c.id === activeCampaignId)) || campaigns[0];
    const cid = activeCampaignData.id;

    let activeArc: StoryArc | null =
      (db.StoryArc.find((a) => a.campaignId === cid && a.status === 'active') as StoryArc) || null;
    if (!activeArc) {
      activeArc =
        ([...db.StoryArc]
          .filter((a) => a.campaignId === cid)
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0] as StoryArc) ||
        null;
    }

    let sessions: Session[] = [];
    if (activeArc) {
      sessions = db.Session.filter(
        (s) => s.campaignId === cid && s.arcId === activeArc!.id && !s.is_archived
      ).sort((a, b) => (a.session_number || 0) - (b.session_number || 0));
    }
    if (sessions.length === 0) {
      sessions = db.Session.filter((s) => s.campaignId === cid && !s.is_archived).sort(
        (a, b) => (a.session_number || 0) - (b.session_number || 0)
      );
    }

    const magicItems = db.MagicItem.filter(
      (i) => i.campaignId === cid || i.campaignId === 'system' || !i.campaignId
    )
      .sort((a, b) => {
        const aSys = !a.campaignId || a.campaignId === 'system' ? 0 : 1;
        const bSys = !b.campaignId || b.campaignId === 'system' ? 0 : 1;
        if (aSys !== bSys) return aSys - bSys;
        return String(a.updatedAt || '').localeCompare(String(b.updatedAt || ''));
      })
      .map(resolveEntityImages) as MagicItem[];

    const monsters = db.Monster.filter(
      (m) => m.campaignId === cid || m.campaignId === 'system' || !m.campaignId
    ).map(resolveEntityImages) as Monster[];

    const playerCharacters = db.PlayerCharacter.filter((p) => p.campaignId === cid)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
      .map((rawPc) => {
        const resolvedPc = resolveEntityImages(rawPc);
        if (resolvedPc.sheetData && typeof resolvedPc.sheetData === 'string') {
          try {
            const parsed = JSON.parse(resolvedPc.sheetData);
            if (parsed && typeof parsed === 'object' && parsed.appearance?.portraitUrl) {
              const resolvedPortrait = resolveCachedMobileAsset(parsed.appearance.portraitUrl);
              if (resolvedPortrait && resolvedPortrait !== parsed.appearance.portraitUrl) {
                parsed.appearance.portraitUrl = resolvedPortrait;
                resolvedPc.sheetData = JSON.stringify(parsed);
              }
            }
          } catch {}
        }
        return resolvedPc;
      }) as PlayerCharacter[];

    const visiblePcIds = new Set(playerCharacters.map((p) => p.id));
    const backpackItems = (db.CharacterBackpackItem || [])
      .filter((b: any) => b.campaignId === cid && visiblePcIds.has(b.characterId) && (Number(b.quantity) || 0) > 0)
      .sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))) as CharacterBackpackItem[];

    const customSpells = db.CustomSpell.filter(
      (s) => s.campaignId === cid || s.campaignId === 'system' || !s.campaignId
    ) as Spell[];

    const customSkills = db.CustomSkill.filter(
      (s) => s.campaignId === cid || s.campaignId === 'system' || !s.campaignId
    ) as Skill[];

    const possessedItems = db.PossessedItems.filter((p) => p.campaignId === cid).map((p) => p.itemName);

    const shops = db.Shop.filter((s) => s.campaignId === cid).sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    ) as Shop[];

    const worldLocations = db.WorldLocation.filter((l) => l.campaignId === cid).sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    ) as WorldLocation[];

    const npcs = db.Npc.filter((n) => n.campaignId === cid)
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
      .map((n) => {
        try {
          const parsed = typeof n.details === 'string' ? JSON.parse(n.details) : n.details;
          if (parsed && typeof parsed === 'object' && parsed.imageUrl) {
            parsed.imageUrl = resolveCachedMobileAsset(parsed.imageUrl);
            return { ...n, details: typeof n.details === 'string' ? JSON.stringify(parsed) : parsed };
          }
        } catch {}
        return n;
      }) as Npc[];

    const combats = db.Combat.filter((c) => c.campaignId === cid).sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    ) as Combat[];

    const loreEntries = db.LoreEntry.filter((l) => l.campaignId === cid).sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    ) as LoreEntry[];

    const homebrewRules = db.HomebrewRule.filter((h) => h.campaignId === cid).sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    ) as HomebrewRule[];

    const compendia = getMobileResolvedCompendia({
      createdItems: magicItems,
      createdMonsters: monsters,
      customSpells,
      customSkills,
      overrides,
    });

    const activeCampaign: CampaignWithRelations = {
      ...activeCampaignData,
      activeArc,
      sessions,
      magicItems,
      monsters,
      playerCharacters,
      worldLocations,
      npcs,
      combats,
      loreEntries,
      homebrewRules,
    };

    return actionResponse({
      campaigns,
      activeCampaign,
      sessions,
      backpackItems,
      possessedItems,
      letterPresets,
      shops,
      worldLocations,
      npcs,
      combats,
      customSpells,
      customSkills,
      dbSettings,
      dbMagicItems: compendia.dbMagicItems,
      dbMonsters: compendia.dbMonsters,
      dbSpells: compendia.dbSpells,
      allArmor: compendia.allArmor,
      allWeapons: compendia.allWeapons,
      magicArmor: compendia.magicArmor,
      magicWeapons: compendia.magicWeapons,
      skills: compendia.skills,
      allItems: compendia.allItems,
    });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore caricamento database locale.');
  }
}

export async function getMobileSystemSettingsObject(): Promise<Record<string, string>> {
  const db = await getMobileDb();
  const out: Record<string, string> = {};
  for (const r of db.SystemSetting) {
    if (!String(r.key).startsWith('__sys_json:')) out[r.key] = r.value;
  }
  for (const r of db.AppSetting) {
    if (!String(r.key).startsWith('__sys_json:') && !(r.key in out)) out[r.key] = r.value;
  }
  return out;
}

// ============================================================
// CAMPAIGN & SESSION CRUD
// ============================================================
export async function mobileCreateCampaign(data: { name: string; setting: string; description?: string | null }) {
  const db = await getMobileDb();
  const id = makeUuid();
  const now = new Date().toISOString();
  const row = {
    id,
    name: data.name,
    setting: data.setting,
    description: data.description || '',
    summary: '',
    global_compendium: null,
    active_arc_label: 'Arco Narrativo Attivo',
    createdAt: now,
    updatedAt: now,
  };
  db.Campaign.push(row);
  db.StoryArc.push({
    id: makeUuid(),
    campaignId: id,
    title: 'Atto I',
    summary: null,
    world_impact: null,
    status: 'active',
    order_index: 0,
    createdAt: now,
    updatedAt: now,
  });
  await persist(['Campaign', 'StoryArc']);
  return actionResponse(true, { id, ...data });
}

export async function mobileUpdateCampaignInfo(campaignId: string, name: string, setting: string) {
  const db = await getMobileDb();
  const row = db.Campaign.find((c) => c.id === campaignId);
  if (!row) return actionResponse(null, 'Campagna non trovata.');
  row.name = name;
  row.setting = setting;
  row.updatedAt = new Date().toISOString();
  await persist('Campaign');
  return actionResponse({ success: true });
}

export async function mobileDeleteCampaign(campaignId: string) {
  const db = await getMobileDb();
  if (campaignId === 'system') return actionResponse(null, 'Impossibile eliminare la campagna di sistema.');

  for (const pc of db.PlayerCharacter.filter((p) => p.campaignId === campaignId)) {
    await mobileDeleteAssetByUrlOrName(pc.imageUrl);
  }
  for (const n of db.Npc.filter((npc) => npc.campaignId === campaignId)) {
    const d = typeof n.details === 'string' ? safeJsonParse(n.details, {} as any) : n.details;
    await mobileDeleteAssetByUrlOrName(d?.imageUrl);
  }
  for (const it of db.MagicItem.filter((i) => i.campaignId === campaignId)) {
    await mobileDeleteAssetByUrlOrName(it.imageUrl);
  }
  for (const m of db.Monster.filter((mo) => mo.campaignId === campaignId)) {
    await mobileDeleteAssetByUrlOrName(m.imageUrl);
  }

  const removedSessionIds = new Set(db.Session.filter((s) => s.campaignId === campaignId).map((s) => s.id));
  db.Campaign = db.Campaign.filter((c) => c.id !== campaignId);
  db.StoryArc = db.StoryArc.filter((a) => a.campaignId !== campaignId);
  db.Session = db.Session.filter((s) => s.campaignId !== campaignId);
  db.SessionLoot = db.SessionLoot.filter((l) => !removedSessionIds.has(l.sessionId));
  db.Reward = db.Reward.filter((r) => r.campaignId !== campaignId);
  db.CharacterEvent = db.CharacterEvent.filter((e) => e.campaignId !== campaignId);
  db.PlayerCharacter = db.PlayerCharacter.filter((p) => p.campaignId !== campaignId);
  db.CharacterBackpackItem = (db.CharacterBackpackItem || []).filter((b: any) => b.campaignId !== campaignId);
  db.Bastion = (db.Bastion || []).filter((b: any) => b.campaignId !== campaignId);
  db.MagicItem = db.MagicItem.filter((i) => i.campaignId !== campaignId);
  db.Monster = db.Monster.filter((m) => m.campaignId !== campaignId);
  db.CustomSpell = db.CustomSpell.filter((s) => s.campaignId !== campaignId);
  db.CustomSkill = db.CustomSkill.filter((s) => s.campaignId !== campaignId);
  db.PossessedItems = db.PossessedItems.filter((p) => p.campaignId !== campaignId);
  db.Shop = db.Shop.filter((s) => s.campaignId !== campaignId);
  db.WorldLocation = db.WorldLocation.filter((l) => l.campaignId !== campaignId);
  db.CampaignMap = (db.CampaignMap || []).filter((m: any) => m.campaignId !== campaignId);
  db.Npc = db.Npc.filter((n) => n.campaignId !== campaignId);
  db.Combat = db.Combat.filter((c) => c.campaignId !== campaignId);
  db.HomebrewRule = db.HomebrewRule.filter((h) => h.campaignId !== campaignId);
  db.LoreEntry = db.LoreEntry.filter((l) => l.campaignId !== campaignId);
  db.LoreVersion = db.LoreVersion.filter((v) => v.campaignId !== campaignId);

  await persist(ALL_TABLES);
  return actionResponse({ success: true });
}

export async function mobileGetStoryArcs(campaignId: string) {
  const db = await getMobileDb();
  const arcs = db.StoryArc.filter((a) => a.campaignId === campaignId).sort(
    (a, b) => (a.order_index || 0) - (b.order_index || 0) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
  );
  return actionResponse(arcs);
}

export async function mobileUpdateStoryArc(arcId: string, title: string, summary: string, worldImpact: string) {
  const db = await getMobileDb();
  const arc = db.StoryArc.find((a) => a.id === arcId);
  if (!arc) return actionResponse(null, 'Arco non trovato.');
  arc.title = title;
  arc.summary = summary;
  arc.world_impact = worldImpact;
  arc.updatedAt = new Date().toISOString();
  await persist('StoryArc');
  return actionResponse({ success: true });
}

export async function mobileDeleteStoryArc(arcId: string) {
  const db = await getMobileDb();
  const arc = db.StoryArc.find((a) => a.id === arcId);
  if (!arc) return actionResponse(null, 'Arco non trovato.');
  const now = new Date().toISOString();
  const camp = db.Campaign.find((c) => c.id === arc.campaignId);

  if (arc.status === 'active') {
    arc.summary = null;
    arc.world_impact = null;
    arc.updatedAt = now;
    db.Session.forEach((s) => {
      if (s.arcId === arcId) {
        s.is_summarized = 0;
        s.updatedAt = now;
      }
    });
    if (camp) {
      camp.summary = null;
      camp.updatedAt = now;
    }
  } else {
    const activeArc = db.StoryArc.find((a) => a.campaignId === arc.campaignId && a.status === 'active');
    if (activeArc) {
      db.Session.forEach((s) => {
        if (s.arcId === arcId) {
          s.arcId = activeArc.id;
          s.is_archived = 0;
          s.is_summarized = 0;
          s.updatedAt = now;
        }
      });
    }
    db.StoryArc = db.StoryArc.filter((a) => a.id !== arcId);
  }

  const remainingArchived = db.StoryArc.filter(
    (a) => a.campaignId === arc.campaignId && a.status === 'archived' && a.summary
  ).sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
  if (camp) {
    camp.global_compendium =
      remainingArchived.length > 0
        ? remainingArchived
            .map((a) => `### ${a.title}\n${a.summary}\n\n**Impatto:**\n${a.world_impact || 'Nessuna nota.'}`)
            .join('\n\n---\n\n')
        : null;
    camp.updatedAt = now;
  }

  await persist(['StoryArc', 'Session', 'Campaign']);
  return actionResponse({ success: true });
}

export async function mobileUpdateActiveArcInfo(campaignId: string, arcId: string, title: string, label: string) {
  const db = await getMobileDb();
  const arc = db.StoryArc.find((a) => a.id === arcId);
  if (arc) {
    arc.title = title;
    arc.updatedAt = new Date().toISOString();
  }
  const camp = db.Campaign.find((c) => c.id === campaignId);
  if (camp) {
    camp.active_arc_label = label;
    camp.updatedAt = new Date().toISOString();
  }
  await persist(['StoryArc', 'Campaign']);
  return actionResponse({ success: true });
}

export async function mobileArchiveActiveArc(campaignId: string, arcId: string) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const camp = db.Campaign.find((c) => c.id === campaignId);
  const arc = db.StoryArc.find((a) => a.id === arcId);
  if (arc) {
    arc.status = 'archived';
    arc.summary = camp?.summary || arc.summary;
    arc.updatedAt = now;
  }
  db.Session.forEach((s) => {
    if (s.arcId === arcId) {
      s.is_archived = 1;
      s.updatedAt = now;
    }
  });
  db.StoryArc.push({
    id: makeUuid(),
    campaignId,
    title: 'Nuovo Capitolo',
    summary: null,
    world_impact: null,
    status: 'active',
    order_index: db.StoryArc.filter((a) => a.campaignId === campaignId).length + 1,
    createdAt: now,
    updatedAt: now,
  });
  if (camp) {
    camp.summary = null;
    const archived = db.StoryArc.filter((a) => a.campaignId === campaignId && a.status === 'archived' && a.summary).sort(
      (a, b) => (a.order_index || 0) - (b.order_index || 0)
    );
    camp.global_compendium =
      archived.length > 0
        ? archived
            .map((a) => `### ${a.title}\n${a.summary}\n\n**Impatto:**\n${a.world_impact || 'Nessuna nota.'}`)
            .join('\n\n---\n\n')
        : null;
    camp.updatedAt = now;
  }
  await persist(['StoryArc', 'Session', 'Campaign']);
  return actionResponse({ success: true });
}

export async function mobileGetArchiveSessions(arcId: string) {
  const db = await getMobileDb();
  const sessions = db.Session.filter((s) => s.arcId === arcId).sort(
    (a, b) => (a.session_number || 0) - (b.session_number || 0)
  );
  return actionResponse(sessions);
}

export async function mobileLinkExistingQuestsToEntities(campaignId: string, sessionId?: string) {
  const db = await getMobileDb();
  const sessions = sessionId
    ? db.Session.filter((s) => s.id === sessionId)
    : db.Session.filter((s) => s.campaignId === campaignId);

  const pcNameSet = new Set<string>();
  for (const pc of db.PlayerCharacter.filter((p) => p.campaignId === campaignId)) {
    if (pc?.name && pc.name.trim()) pcNameSet.add(pc.name.trim().toLowerCase());
    if (pc?.sheetData) {
      try {
        const parsed = JSON.parse(pc.sheetData);
        const sheetName = parsed?.header?.characterName;
        if (typeof sheetName === 'string' && sheetName.trim()) {
          pcNameSet.add(sheetName.trim().toLowerCase());
        }
      } catch {}
    }
  }

  const npcs = db.Npc.filter((n) => n.campaignId === campaignId && !pcNameSet.has((n.name || '').trim().toLowerCase()));
  const monsters = db.Monster.filter((m) => m.campaignId === campaignId);
  const items = db.MagicItem.filter((i) => i.campaignId === campaignId);

  const entitiesToLink = [
    ...npcs.map((n) => ({ id: n.id, name: n.name, type: 'Npc' })),
    ...monsters.map((m) => ({ id: m.id, name: m.name, type: 'Monster' })),
    ...items.map((i) => ({ id: i.id, name: i.name, type: 'MagicItem' })),
  ];

  let linkedCount = 0;
  for (const session of sessions) {
    if (!session.notes) continue;
    db.SessionLoot = db.SessionLoot.filter((l) => l.sessionId !== session.id);
    for (const entity of entitiesToLink) {
      if (!entity.name) continue;
      const escaped = entity.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`\\b${escaped}\\b`, 'i');
      if (regex.test(session.notes)) {
        db.SessionLoot.push({ sessionId: session.id, entityId: entity.id, entityType: entity.type });
        linkedCount++;
      }
    }
    session.loot_scanned = 1;
  }

  await persist(['SessionLoot', 'Session']);
  return actionResponse({
    success: true,
    message: `Scansione completata. Collegati ${linkedCount} riferimenti alle entità.`,
  });
}

export async function mobileConfirmSession(sessionData: any, campaignId: string) {
  const db = await getMobileDb();
  const activeArc = db.StoryArc.find((a) => a.campaignId === campaignId && a.status === 'active');
  const id = makeUuid();
  const now = new Date().toISOString();
  const row: Session = {
    id,
    session_number: Number(sessionData.session_number) || 1,
    title: formatTitleOrTag(sessionData.title) || `Sessione ${sessionData.session_number || 1}`,
    notes: formatNarrativeText(sessionData.notes || ''),
    xp_award: Number(sessionData.xp_award) || 0,
    source: sessionData.source || 'generated',
    is_archived: 0 as any,
    is_summarized: 0 as any,
    createdAt: now,
    updatedAt: now,
    campaignId,
    arcId: activeArc?.id || null,
    is_read: 0 as any,
    loot_scanned: 0 as any,
  };
  db.Session.push(row);
  await persist('Session');
  if (row.notes) {
    await mobileLinkExistingQuestsToEntities(campaignId, id);
  }
  return actionResponse(row);
}

export async function mobileCreateSession(sessionData: any) {
  if (!sessionData?.campaignId) return actionResponse(null, 'campaignId mancante.');
  return mobileConfirmSession(sessionData, sessionData.campaignId);
}

export async function mobileImportSession(
  notes: string,
  title: string,
  campaignId: string,
  session_number: number
) {
  const res = await mobileConfirmSession(
    { notes, title, session_number, source: 'imported', xp_award: 0 },
    campaignId
  );
  if (!res.success || !res.data) return res;
  return actionResponse({ success: true, ...(res.data as any) });
}

export async function mobileUpdateSessionTitle(sessionId: string, title: string) {
  const db = await getMobileDb();
  const s = db.Session.find((x) => x.id === sessionId);
  if (!s) return actionResponse(null, 'Sessione non trovata.');
  s.title = title;
  s.updatedAt = new Date().toISOString();
  await persist('Session');
  return actionResponse({ success: true });
}

export async function mobileUpdateSessionNumber(sessionId: string, num: number) {
  const db = await getMobileDb();
  const s = db.Session.find((x) => x.id === sessionId);
  if (!s) return actionResponse(null, 'Sessione non trovata.');
  s.session_number = num;
  s.updatedAt = new Date().toISOString();
  await persist('Session');
  return actionResponse({ success: true });
}

export async function mobileUpdateSessionMetadata(sessionId: string, title: string, num: number) {
  const db = await getMobileDb();
  const s = db.Session.find((x) => x.id === sessionId);
  if (!s) return actionResponse(null, 'Sessione non trovata.');
  s.title = title;
  s.session_number = num;
  s.updatedAt = new Date().toISOString();
  await persist('Session');
  return actionResponse({ success: true });
}

export async function mobileUpdateSessionNotes(sessionId: string, newNotes: string) {
  const db = await getMobileDb();
  const s = db.Session.find((x) => x.id === sessionId);
  if (!s) return actionResponse(null, 'Sessione non trovata.');
  s.notes = formatNarrativeText(newNotes);
  s.updatedAt = new Date().toISOString();
  await persist('Session');
  return actionResponse({ success: true });
}

export async function mobileUpdateSessionXp(sessionId: string, xp: number) {
  const db = await getMobileDb();
  const s = db.Session.find((x) => x.id === sessionId);
  if (!s) return actionResponse(null, 'Sessione non trovata.');
  s.xp_award = xp;
  s.updatedAt = new Date().toISOString();
  await persist('Session');
  return actionResponse({ success: true });
}

export async function mobileToggleSessionReadStatus(sessionId: string) {
  const db = await getMobileDb();
  const s = db.Session.find((x) => x.id === sessionId);
  if (!s) return actionResponse(null, 'Sessione non trovata.');
  s.is_read = s.is_read ? 0 : 1;
  s.updatedAt = new Date().toISOString();
  await persist('Session');
  return actionResponse({ success: true, is_read: Boolean(s.is_read) });
}

export async function mobileDeleteSession(sessionId: string) {
  const db = await getMobileDb();
  db.Session = db.Session.filter((s) => s.id !== sessionId);
  db.SessionLoot = db.SessionLoot.filter((l) => l.sessionId !== sessionId);
  db.Reward = db.Reward.filter((r) => r.sessionId !== sessionId);
  db.CharacterEvent = db.CharacterEvent.filter((e) => e.sessionId !== sessionId);
  await persist(['Session', 'SessionLoot', 'Reward', 'CharacterEvent']);
  return actionResponse({ success: true });
}

export async function mobileReorderSessions(orderedIds: string[]) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  orderedIds.forEach((id, idx) => {
    const s = db.Session.find((x) => x.id === id);
    if (s) {
      s.session_number = idx + 1;
      s.updatedAt = now;
    }
  });
  await persist('Session');
  return actionResponse({ success: true });
}

export async function mobileResyncSessionNumbers(campaignId: string) {
  const db = await getMobileDb();
  const active = db.Session.filter((s) => s.campaignId === campaignId && !s.is_archived).sort(
    (a, b) => (a.session_number || 0) - (b.session_number || 0) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
  );
  const now = new Date().toISOString();
  active.forEach((s, idx) => {
    s.session_number = idx + 1;
    s.updatedAt = now;
  });
  await persist('Session');
  return actionResponse({ success: true });
}

export async function mobileArchiveSingleSession(sessionId: string) {
  const db = await getMobileDb();
  const s = db.Session.find((x) => x.id === sessionId);
  if (!s) return actionResponse(null, 'Sessione non trovata.');
  s.is_archived = 1;
  s.updatedAt = new Date().toISOString();
  await persist('Session');
  return actionResponse({ success: true });
}


export async function mobileGetSessionLoot(sessionId: string) {
  const db = await getMobileDb();
  const links = db.SessionLoot.filter((l) => l.sessionId === sessionId);
  const itemIds = new Set(links.filter((l) => l.entityType === 'item' || l.entityType === 'MagicItem').map((l) => l.entityId));
  const monsterIds = new Set(links.filter((l) => l.entityType === 'monster' || l.entityType === 'Monster').map((l) => l.entityId));

  const items = db.MagicItem.filter((i) => itemIds.has(i.id)).map(resolveEntityImages);
  const monsters = db.Monster.filter((m) => monsterIds.has(m.id)).map(resolveEntityImages);
  const rewards = db.Reward.filter((r) => r.sessionId === sessionId);
  const sessionRow = db.Session.find((s) => s.id === sessionId);
  const pcNameSet = new Set<string>();
  for (const pc of db.PlayerCharacter.filter((p) => !sessionRow?.campaignId || p.campaignId === sessionRow.campaignId)) {
    if (pc?.name && pc.name.trim()) pcNameSet.add(pc.name.trim().toLowerCase());
    if (pc?.sheetData) {
      try {
        const parsed = JSON.parse(pc.sheetData);
        const sheetName = parsed?.header?.characterName;
        if (typeof sheetName === 'string' && sheetName.trim()) {
          pcNameSet.add(sheetName.trim().toLowerCase());
        }
      } catch {}
    }
  }

  const characterEvents = db.CharacterEvent.filter((e) => e.sessionId === sessionId && e.characterType !== 'pc')
    .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
    .map((e) => {
      const charObj = db.Npc.find((n) => n.id === e.characterId);
      return { ...e, characterName: charObj?.name || 'Sconosciuto' };
    })
    .filter((e) => !pcNameSet.has((e.characterName || '').trim().toLowerCase()));

  return actionResponse({ items, monsters, rewards, characterEvents });
}

export async function mobileClearSessionLoot(sessionId: string) {
  const db = await getMobileDb();
  db.SessionLoot = db.SessionLoot.filter((l) => l.sessionId !== sessionId);
  db.Reward = db.Reward.filter((r) => r.sessionId !== sessionId);
  db.CharacterEvent = db.CharacterEvent.filter((e) => e.sessionId !== sessionId);
  const s = db.Session.find((x) => x.id === sessionId);
  if (s) s.loot_scanned = 0;
  await persist(['SessionLoot', 'Reward', 'CharacterEvent', 'Session']);
  return actionResponse({ success: true });
}

export async function mobileQuickSaveReward(campaignId: string, name: string, description: string) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  db.Reward.push({
    id: makeUuid(),
    campaignId,
    sessionId: 'manual',
    name,
    description,
    createdAt: now,
    updatedAt: now,
  });
  await persist('Reward');
  return actionResponse({ success: true });
}

export async function mobileUpdateReward(rewardOrId: any, name?: string, description?: string) {
  const db = await getMobileDb();
  const id = typeof rewardOrId === 'string' ? rewardOrId : rewardOrId?.id;
  const targetName = typeof rewardOrId === 'string' ? name : rewardOrId?.name;
  const targetDesc = typeof rewardOrId === 'string' ? description : rewardOrId?.description;
  const r = db.Reward.find((x) => x.id === id);
  if (!r) return actionResponse(null, 'Ricompensa non trovata.');
  if (targetName !== undefined) r.name = targetName;
  if (targetDesc !== undefined) r.description = targetDesc;
  r.updatedAt = new Date().toISOString();
  await persist('Reward');
  return actionResponse({ success: true });
}

export async function mobileDeleteReward(id: string) {
  const db = await getMobileDb();
  db.Reward = db.Reward.filter((r) => r.id !== id);
  await persist('Reward');
  return actionResponse({ success: true });
}

// ============================================================
// CHARACTERS & EVENTS CRUD
// ============================================================
export async function mobileSavePlayerCharacter(pc: any) {
  const db = await getMobileDb();
  const id = pc.id || makeUuid();
  const now = new Date().toISOString();
  const formattedName = formatTitleOrTag(pc.name || 'Personaggio');

  let finalImageUrl = pc.imageUrl || null;
  if (finalImageUrl && finalImageUrl.startsWith('data:image/')) {
    const saved = await saveMobileBase64Asset(finalImageUrl, formattedName);
    if (saved) finalImageUrl = saved.url;
  }

  const existingIdx = db.PlayerCharacter.findIndex((p) => p.id === id);
  const existingRow = existingIdx > -1 ? db.PlayerCharacter[existingIdx] : null;
  if (existingRow) {
    const prevImg = existingRow.imageUrl;
    if (prevImg && prevImg !== finalImageUrl) {
      await mobileDeleteAssetByUrlOrName(prevImg);
    }
  }

  const resolvedLevel = Math.max(1, Math.min(20, Number(pc.level ?? existingRow?.level ?? 1) || 1));
  const rawIncomingXp =
    pc.experiencePoints !== undefined && pc.experiencePoints !== null
      ? Number(pc.experiencePoints)
      : Number(existingRow?.experiencePoints ?? 0);
  const resolvedXp = Math.max(
    Number.isFinite(rawIncomingXp) ? rawIncomingXp : 0,
    DND5E_LEVEL_XP[resolvedLevel] ?? 0
  );
  const syncedLevel = Math.max(resolvedLevel, getLevelFromXp(resolvedXp));

  let sheetDataStr: string | null = null;
  if (pc.sheetData !== undefined) {
    if (typeof pc.sheetData === 'object' && pc.sheetData !== null) {
      const obj = { ...pc.sheetData };
      if (obj.header) {
        obj.header = { ...obj.header, level: syncedLevel, xp: String(resolvedXp) };
      }
      sheetDataStr = JSON.stringify(obj);
    } else if (typeof pc.sheetData === 'string' && pc.sheetData.trim()) {
      try {
        const obj = JSON.parse(pc.sheetData);
        if (obj && typeof obj === 'object') {
          if (!obj.header) obj.header = {};
          obj.header.level = syncedLevel;
          obj.header.xp = String(resolvedXp);
          sheetDataStr = JSON.stringify(obj);
        } else {
          sheetDataStr = pc.sheetData;
        }
      } catch {
        sheetDataStr = pc.sheetData;
      }
    } else {
      sheetDataStr = pc.sheetData ?? null;
    }
  } else if (existingRow?.sheetData) {
    try {
      const parsed = JSON.parse(existingRow.sheetData);
      if (parsed && typeof parsed === 'object') {
        if (!parsed.header) parsed.header = {};
        parsed.header.characterName = formattedName;
        if (pc.race !== undefined) parsed.header.species = pc.race ?? '';
        if (pc.class !== undefined && pc.class) parsed.header.className = String(pc.class).toUpperCase();
        if (pc.archetype !== undefined) parsed.header.specialization = pc.archetype ?? '';
        if (pc.background !== undefined) parsed.header.background = pc.background ?? '';
        parsed.header.level = syncedLevel;
        parsed.header.xp = String(resolvedXp);
        parsed.proficiencyBonus = calcProficiencyBonus(syncedLevel);
        if (pc.hitPoints !== undefined && pc.hitPoints !== null) {
          if (!parsed.hp) parsed.hp = { max: pc.hitPoints, current: pc.hitPoints, temp: 0, conditions: '' };
          else parsed.hp.max = pc.hitPoints;
        }
        if (pc.armorClass !== undefined && pc.armorClass !== null) {
          parsed.armorClass = pc.armorClass;
        }
        if (parsed.stats) {
          if (pc.strength !== undefined && pc.strength !== null) parsed.stats.strength = pc.strength;
          if (pc.dexterity !== undefined && pc.dexterity !== null) parsed.stats.dexterity = pc.dexterity;
          if (pc.constitution !== undefined && pc.constitution !== null) parsed.stats.constitution = pc.constitution;
          if (pc.intelligence !== undefined && pc.intelligence !== null) parsed.stats.intelligence = pc.intelligence;
          if (pc.wisdom !== undefined && pc.wisdom !== null) parsed.stats.wisdom = pc.wisdom;
          if (pc.charisma !== undefined && pc.charisma !== null) parsed.stats.charisma = pc.charisma;
        }
        if (finalImageUrl && parsed.appearance) {
          parsed.appearance.portraitUrl = finalImageUrl;
        }
        const prevLevel = Number(existingRow.level ?? 1) || 1;
        if (syncedLevel > prevLevel) {
          parsed.pendingLevelUp = {
            fromLevel: parsed.pendingLevelUp?.fromLevel ?? prevLevel,
            toLevel: syncedLevel,
            updatedAt: now,
          };
        }
        sheetDataStr = JSON.stringify(parsed);
      } else {
        sheetDataStr = existingRow.sheetData ?? null;
      }
    } catch {
      sheetDataStr = existingRow.sheetData ?? null;
    }
  }

  const resolvedOwnerDeviceId =
    pc.ownerDeviceId !== undefined
      ? pc.ownerDeviceId || null
      : existingRow?.ownerDeviceId ?? null;

  const row = {
    ...(existingRow || {}),
    id,
    campaignId: pc.campaignId,
    name: formattedName,
    race: pc.race ?? null,
    class: pc.class ?? null,
    archetype: pc.archetype ?? null,
    level: syncedLevel,
    hitPoints: pc.hitPoints ?? null,
    armorClass: pc.armorClass ?? null,
    strength: pc.strength ?? null,
    dexterity: pc.dexterity ?? null,
    constitution: pc.constitution ?? null,
    intelligence: pc.intelligence ?? null,
    wisdom: pc.wisdom ?? null,
    charisma: pc.charisma ?? null,
    background: pc.background ?? null,
    imageUrl: finalImageUrl,
    spells: pc.spells ?? null,
    traits: pc.traits ?? null,
    ideals: pc.ideals ?? null,
    bonds: pc.bonds ?? null,
    flaws: pc.flaws ?? null,
    experiencePoints: resolvedXp,
    sheetData: sheetDataStr,
    ownerDeviceId: resolvedOwnerDeviceId,
    createdAt: pc.createdAt || existingRow?.createdAt || now,
    updatedAt: now,
  };

  if (existingIdx > -1) db.PlayerCharacter[existingIdx] = row;
  else db.PlayerCharacter.push(row);

  if (resolvedOwnerDeviceId) {
    const dev = db.Device.find((d) => d.id === resolvedOwnerDeviceId);
    if (dev) {
      dev.assigned_pc_id = id;
      dev.character_name = formattedName;
      dev.last_active = now;
      await persist(['PlayerCharacter', 'Device']);
      return actionResponse({ id, imageUrl: finalImageUrl, ownerDeviceId: resolvedOwnerDeviceId, level: syncedLevel, experiencePoints: resolvedXp });
    }
  }

  await persist('PlayerCharacter');
  return actionResponse({ id, imageUrl: finalImageUrl, ownerDeviceId: resolvedOwnerDeviceId, level: syncedLevel, experiencePoints: resolvedXp });
}

export async function mobileDeletePlayerCharacter(id: string) {
  const db = await getMobileDb();
  const pc = db.PlayerCharacter.find((p) => p.id === id);
  if (pc?.imageUrl) await mobileDeleteAssetByUrlOrName(pc.imageUrl);
  db.PlayerCharacter = db.PlayerCharacter.filter((p) => p.id !== id);
  db.CharacterBackpackItem = (db.CharacterBackpackItem || []).filter((b: any) => b.characterId !== id);
  await persist(['PlayerCharacter', 'CharacterBackpackItem']);
  return actionResponse({ success: true });
}

export async function mobileGetCharacterHistory(charId: string) {
  const db = await getMobileDb();
  const events = db.CharacterEvent.filter((e) => e.characterId === charId)
    .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
    .map((e) => {
      const s = db.Session.find((sess) => sess.id === e.sessionId);
      return { ...e, sessionNumber: s?.session_number ?? 0, sessionTitle: s?.title ?? 'Sessione' };
    });
  return actionResponse(events);
}

export async function mobileUpdateCharacterEvent(eventId: string, description: string) {
  const db = await getMobileDb();
  const ev = db.CharacterEvent.find((e) => e.id === eventId);
  if (!ev) return actionResponse(null, 'Evento non trovato.');
  ev.eventDescription = description;
  await persist('CharacterEvent');
  return actionResponse({ success: true });
}

export async function mobileDeleteCharacterEvent(eventId: string) {
  const db = await getMobileDb();
  db.CharacterEvent = db.CharacterEvent.filter((e) => e.id !== eventId);
  await persist('CharacterEvent');
  return actionResponse({ success: true });
}

export async function mobileReorderCharacterEvents(orderedIds: string[]) {
  const db = await getMobileDb();
  orderedIds.forEach((id, idx) => {
    const ev = db.CharacterEvent.find((e) => e.id === id);
    if (ev) ev.order_index = idx;
  });
  await persist('CharacterEvent');
  return actionResponse({ success: true });
}

export async function mobileMigrateOldCharacters(campaignId: string, oldData: string) {
  try {
    const chars = JSON.parse(oldData);
    const db = await getMobileDb();
    const now = new Date().toISOString();
    for (const c of chars || []) {
      if (!db.PlayerCharacter.some((p) => p.id === c.id)) {
        db.PlayerCharacter.push({
          ...c,
          id: c.id || makeUuid(),
          campaignId,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    await persist('PlayerCharacter');
    return actionResponse({ success: true });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore migrazione personaggi.');
  }
}

// ============================================================
// COMPENDIUM CRUD
// ============================================================
export async function mobileSaveMagicItem(item: any) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const campaignId = item.target === 'system' ? 'system' : ensureValidCampId(db, item.campaignId);
  const formattedName = formatTitleOrTag(item.name) || 'Oggetto Magico';
  const existingById = item.id ? db.MagicItem.find((i) => i.id === item.id) : undefined;
  const existingByName = db.MagicItem.find(
    (i) => (i.name || '').toLowerCase().trim() === formattedName.toLowerCase().trim() && i.campaignId === campaignId
  );
  const existing =
    existingById && existingById.campaignId === campaignId
      ? (existingByName && existingByName.id !== existingById.id ? existingByName : existingById)
      : existingByName;
  const id = existing?.id || (existingById ? makeUuid() : item.id) || makeUuid();

  let savedImageUrl = item.imageUrl || null;
  if (!savedImageUrl && item.imageData) {
    const saved = await saveMobileBase64Asset(item.imageData, formattedName);
    savedImageUrl = saved?.url || null;
  } else if (savedImageUrl && savedImageUrl.startsWith('data:image/')) {
    const saved = await saveMobileBase64Asset(savedImageUrl, formattedName);
    savedImageUrl = saved?.url || savedImageUrl;
  }

  let thumbnailUrl = item.thumbnailUrl || savedImageUrl || null;
  if (thumbnailUrl && thumbnailUrl.startsWith('data:image/')) {
    const savedThumb = await saveMobileBase64Asset(thumbnailUrl, `${formattedName}_thumb`);
    thumbnailUrl = savedThumb?.url || thumbnailUrl;
  }

  const attunementVal =
    typeof item.attunement === 'boolean'
      ? item.attunement
        ? 'Sì'
        : 'No'
      : item.attunement
        ? String(item.attunement).trim()
        : 'No';

  const previousName =
    (item.previousName && String(item.previousName).trim()) ||
    existing?.name ||
    undefined;

  const row = {
    ...(existing || {}),
    id,
    campaignId,
    name: formattedName,
    type: item.type || 'Oggetto Magico',
    rarity: item.rarity || 'Comune',
    attunement: attunementVal,
    description: item.description || '',
    cost: item.cost || 'N/D',
    damage: item.damage || '',
    weight: item.weight || '',
    mastery: item.mastery || '',
    techType: item.techType || 'none',
    imageUrl: savedImageUrl,
    thumbnailUrl,
    source: item.source || 'created',
    createdAt: item.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };

  if (existing) Object.assign(existing, row);
  else db.MagicItem.push(row);

  const editedForPropagation = {
    ...row,
    ...(item.properties !== undefined ? { properties: item.properties } : {}),
    ...(item.armorClass !== undefined ? { armorClass: item.armorClass } : {}),
    ...(item.strength !== undefined ? { strength: item.strength } : {}),
    ...(item.stealth !== undefined ? { stealth: item.stealth } : {}),
  };
  const isGlobalScope = !campaignId || campaignId === 'system';
  const tablesToPersist: string[] = ['MagicItem'];

  let bpChanged = false;
  if (Array.isArray(db.CharacterBackpackItem)) {
    for (let i = 0; i < db.CharacterBackpackItem.length; i++) {
      const bp = db.CharacterBackpackItem[i];
      if (!isGlobalScope && bp.campaignId !== campaignId) continue;
      const updatedBp = propagateItemEditToBackpackRow(bp, editedForPropagation, previousName);
      if (updatedBp) {
        db.CharacterBackpackItem[i] = updatedBp;
        bpChanged = true;
      }
    }
  }
  if (bpChanged) tablesToPersist.push('CharacterBackpackItem');

  let pcChanged = false;
  if (Array.isArray(db.PlayerCharacter)) {
    for (const pc of db.PlayerCharacter) {
      if (!isGlobalScope && pc.campaignId !== campaignId) continue;
      if (!pc.sheetData) continue;
      try {
        const parsed = JSON.parse(pc.sheetData);
        if (!parsed || typeof parsed !== 'object') continue;
        const updatedSheet = propagateItemEditToSheetData(parsed, editedForPropagation, previousName);
        if (!updatedSheet) continue;
        pc.sheetData = JSON.stringify(updatedSheet);
        if (typeof updatedSheet.armorClass === 'number' && Number.isFinite(updatedSheet.armorClass)) {
          pc.armorClass = String(updatedSheet.armorClass);
        }
        pc.updatedAt = now;
        pcChanged = true;
      } catch {}
    }
  }
  if (pcChanged) tablesToPersist.push('PlayerCharacter');

  await persist(tablesToPersist.length === 1 ? tablesToPersist[0] : tablesToPersist);
  if (item.sessionId) {
    if (!Array.isArray(db.SessionLoot)) db.SessionLoot = [];
    if (!db.SessionLoot.some((l) => l.sessionId === item.sessionId && l.entityId === id)) {
      db.SessionLoot.push({ sessionId: item.sessionId, entityId: id, entityType: 'item' });
      await persist('SessionLoot');
    }
  }
  return actionResponse({ id });
}

export async function mobileDeleteMagicItem(id: string) {
  const db = await getMobileDb();
  const item = db.MagicItem.find((i) => i.id === id);
  if (item?.imageUrl) await mobileDeleteAssetByUrlOrName(item.imageUrl);
  db.MagicItem = db.MagicItem.filter((i) => i.id !== id);
  await persist('MagicItem');
  return actionResponse({ success: true });
}

export async function mobileSaveMonster(monster: any) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const campaignId = monster.target === 'system' ? 'system' : ensureValidCampId(db, monster.campaignId);
  const formattedName = formatTitleOrTag(monster.name) || 'Creatura';
  const existing = monster.id
    ? db.Monster.find((m) => m.id === monster.id)
    : db.Monster.find(
        (m) => (m.name || '').toLowerCase().trim() === formattedName.toLowerCase().trim() && m.campaignId === campaignId
      );
  const id = existing?.id || monster.id || makeUuid();

  let savedImageUrl = monster.imageUrl || null;
  if (!savedImageUrl && monster.imageData) {
    const saved = await saveMobileBase64Asset(monster.imageData, formattedName);
    savedImageUrl = saved?.url || null;
  } else if (savedImageUrl && savedImageUrl.startsWith('data:image/')) {
    const saved = await saveMobileBase64Asset(savedImageUrl, formattedName);
    savedImageUrl = saved?.url || savedImageUrl;
  }

  let thumbnailUrl = monster.thumbnailUrl || savedImageUrl || null;
  if (thumbnailUrl && thumbnailUrl.startsWith('data:image/')) {
    const savedThumb = await saveMobileBase64Asset(thumbnailUrl, `${formattedName}_thumb`);
    thumbnailUrl = savedThumb?.url || thumbnailUrl;
  }

  const challengeVal = String(monster.challenge ?? monster.challengeRating ?? '1');
  const row = {
    ...(existing || {}),
    id,
    campaignId,
    name: formattedName,
    type: sanitizeMonsterType(monster.type) || 'Umanoide',
    armorClass: String(monster.armorClass || '10'),
    hitPoints: String(monster.hitPoints || '10'),
    challenge: challengeVal,
    description: cleanAiHallucinatoryLoops(monster.description) || '',
    imageUrl: savedImageUrl,
    thumbnailUrl,
    source: monster.source || 'created',
    createdAt: monster.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };

  if (existing) Object.assign(existing, row);
  else db.Monster.push(row);

  await persist('Monster');
  return actionResponse({ id });
}

export async function mobileDeleteMonster(idOrName: string, monsterName?: string) {
  const db = await getMobileDb();
  const targetName = (monsterName || idOrName || '').trim();
  const norm = normalizeCompendiumName(targetName);

  if (idOrName && idOrName.length > 10) {
    const m = db.Monster.find((x) => x.id === idOrName);
    if (m?.imageUrl) await mobileDeleteAssetByUrlOrName(m.imageUrl);
    db.Monster = db.Monster.filter((x) => x.id !== idOrName);
  }
  if (targetName) {
    for (const m of db.Monster.filter((x) => normalizeCompendiumName(x.name) === norm)) {
      if (m.imageUrl) await mobileDeleteAssetByUrlOrName(m.imageUrl);
    }
    db.Monster = db.Monster.filter((x) => normalizeCompendiumName(x.name) !== norm);

    const existingSys = await readMobileSystemJson<any>('custom-monsters.json', 'monsters');
    const filteredSys = existingSys.filter((m) => normalizeCompendiumName(m?.name || '') !== norm);
    if (filteredSys.length !== existingSys.length) {
      await writeMobileSystemJson('custom-monsters.json', 'monsters', filteredSys);
    }

    const deletedList = await readMobileSystemJson<string>('deleted-monsters.json', 'deletedMonsters');
    if (!deletedList.some((d) => normalizeCompendiumName(d) === norm)) {
      deletedList.push(norm);
      await writeMobileSystemJson('deleted-monsters.json', 'deletedMonsters', deletedList);
    }
  }
  await persist('Monster');
  return actionResponse({ success: true });
}

export async function mobileCheckIfMonsterExists(name: string, campaignId: string) {
  const db = await getMobileDb();
  const normTarget = normalizeCompendiumName(formatTitleOrTag(name));
  const candidate = db.Monster.find(
    (m) => (m.campaignId === campaignId || m.campaignId === 'system') && normalizeCompendiumName(m.name) === normTarget
  );
  if (candidate) {
    return actionResponse<ExistenceConflictResult>({
      conflict: true,
      existingId: candidate.id,
      existingName: candidate.name,
      existingCampaignId: candidate.campaignId,
    });
  }
  const overrides = await getMobileSystemOverrides();
  const srd = getMobileBaseMonsters(overrides).find((m) => normalizeCompendiumName(m.name) === normTarget);
  if (srd) {
    return actionResponse<ExistenceConflictResult>({
      conflict: true,
      existingId: srd.id,
      existingName: srd.name,
      existingCampaignId: 'system',
    });
  }
  return actionResponse<ExistenceConflictResult>({ conflict: false });
}

export async function mobileCheckIfItemExists(name: string, campaignId: string) {
  const db = await getMobileDb();
  const normTarget = normalizeCompendiumName(name);
  const candidate = db.MagicItem.find(
    (i) => (i.campaignId === campaignId || i.campaignId === 'system') && normalizeCompendiumName(i.name) === normTarget
  );
  if (candidate) {
    return actionResponse<ExistenceConflictResult>({
      conflict: true,
      existingId: candidate.id,
      existingName: candidate.name,
      existingCampaignId: candidate.campaignId,
    });
  }
  const overrides = await getMobileSystemOverrides();
  const srd = getMobileBaseItems(overrides).find((i) => normalizeCompendiumName(i.name) === normTarget);
  if (srd) {
    return actionResponse<ExistenceConflictResult>({
      conflict: true,
      existingId: srd.id,
      existingName: srd.name,
      existingCampaignId: 'system',
    });
  }
  return actionResponse<ExistenceConflictResult>({ conflict: false });
}

export async function mobileCheckIfSpellExists(name: string, campaignId: string) {
  const db = await getMobileDb();
  const normTarget = normalizeCompendiumName(name);
  const candidate = db.CustomSpell.find(
    (s) => (s.campaignId === campaignId || s.campaignId === 'system') && normalizeCompendiumName(s.name) === normTarget
  );
  if (candidate) {
    return actionResponse<ExistenceConflictResult>({
      conflict: true,
      existingId: candidate.id,
      existingName: candidate.name,
      existingCampaignId: candidate.campaignId,
    });
  }
  const overrides = await getMobileSystemOverrides();
  const srd = getMobileBaseSpells(overrides).find((s) => normalizeCompendiumName(s.name) === normTarget);
  if (srd) {
    return actionResponse<ExistenceConflictResult>({
      conflict: true,
      existingId: srd.id,
      existingName: srd.name,
      existingCampaignId: 'system',
    });
  }
  return actionResponse<ExistenceConflictResult>({ conflict: false });
}

export async function mobileCheckIfSkillExists(name: string, campaignId: string) {
  const db = await getMobileDb();
  const normTarget = normalizeCompendiumName(name);
  const candidate = db.CustomSkill.find(
    (s) => (s.campaignId === campaignId || s.campaignId === 'system') && normalizeCompendiumName(s.name) === normTarget
  );
  if (candidate) {
    return actionResponse<ExistenceConflictResult>({
      conflict: true,
      existingId: candidate.id,
      existingName: candidate.name,
      existingCampaignId: candidate.campaignId,
    });
  }
  const overrides = await getMobileSystemOverrides();
  const srd = getMobileBaseSkills(overrides).find((s) => normalizeCompendiumName(s.name) === normTarget);
  if (srd) {
    return actionResponse<ExistenceConflictResult>({
      conflict: true,
      existingId: srd.id,
      existingName: srd.name,
      existingCampaignId: 'system',
    });
  }
  return actionResponse<ExistenceConflictResult>({ conflict: false });
}

export async function mobileSaveSpell(spell: any) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const campaignId = spell.target === 'system' ? 'system' : ensureValidCampId(db, spell.campaignId);
  const formattedName = formatTitleOrTag(spell.name) || 'Incantesimo';
  const existing = spell.id
    ? db.CustomSpell.find((s) => s.id === spell.id)
    : db.CustomSpell.find(
        (s) => (s.name || '').toLowerCase().trim() === formattedName.toLowerCase().trim() && s.campaignId === campaignId
      );
  const id = existing?.id || spell.id || makeUuid();
  const row = {
    ...(existing || {}),
    id,
    campaignId,
    name: formattedName,
    level: spell.level || '0',
    school: spell.school || 'Invocazione',
    casting_time: spell.casting_time || spell.castingTime || '1 azione',
    range: spell.range || 'Contatto',
    components: spell.components || 'V, S',
    duration: spell.duration || 'Istantanea',
    description: spell.description || '',
    classes: spell.classes || '',
    createdAt: spell.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };
  if (existing) Object.assign(existing, row);
  else db.CustomSpell.push(row);
  await persist('CustomSpell');
  return actionResponse({ id });
}

export async function mobileDeleteSpell(id: string) {
  const db = await getMobileDb();
  db.CustomSpell = db.CustomSpell.filter((s) => s.id !== id);
  await persist('CustomSpell');
  return actionResponse({ success: true });
}

export async function mobileSaveSkill(skill: any) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const campaignId = skill.target === 'system' ? 'system' : ensureValidCampId(db, skill.campaignId);
  const formattedName = formatTitleOrTag(skill.name) || 'Abilità';
  const existing = skill.id
    ? db.CustomSkill.find((s) => s.id === skill.id)
    : db.CustomSkill.find(
        (s) => (s.name || '').toLowerCase().trim() === formattedName.toLowerCase().trim() && s.campaignId === campaignId
      );
  const id = existing?.id || skill.id || makeUuid();
  const row = {
    ...(existing || {}),
    id,
    campaignId,
    name: formattedName,
    ability: skill.ability || 'Varia',
    description: skill.description || '',
    createdAt: skill.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };
  if (existing) Object.assign(existing, row);
  else db.CustomSkill.push(row);
  await persist('CustomSkill');
  return actionResponse({ id });
}

export async function mobileDeleteSkill(id: string) {
  const db = await getMobileDb();
  db.CustomSkill = db.CustomSkill.filter((s) => s.id !== id);
  await persist('CustomSkill');
  return actionResponse({ success: true });
}

export async function mobileGetHomebrewRules(campaignId: string) {
  const db = await getMobileDb();
  const rules = db.HomebrewRule.filter((r) => r.campaignId === campaignId).sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  );
  return actionResponse(rules);
}

export async function mobileSaveHomebrewRule(rule: any) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const id = rule.id || makeUuid();
  const existing = db.HomebrewRule.find((r) => r.id === id);
  const row = {
    ...(existing || {}),
    id,
    campaignId: ensureValidCampId(db, rule.campaignId),
    title: formatTitleOrTag(rule.title) || 'Regola Homebrew',
    content: formatNarrativeText(rule.content || ''),
    category: rule.category || 'Generale',
    isActive: rule.isActive === undefined ? 1 : rule.isActive ? 1 : 0,
    createdAt: rule.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };
  if (existing) Object.assign(existing, row);
  else db.HomebrewRule.push(row);
  await persist('HomebrewRule');
  return actionResponse({ id });
}

export async function mobileDeleteHomebrewRule(id: string) {
  const db = await getMobileDb();
  db.HomebrewRule = db.HomebrewRule.filter((r) => r.id !== id);
  await persist('HomebrewRule');
  return actionResponse({ success: true });
}

export async function mobileToggleHomebrewRule(id: string, isActive?: boolean) {
  const db = await getMobileDb();
  const rule = db.HomebrewRule.find((r) => r.id === id);
  if (!rule) return actionResponse(null, 'Regola non trovata.');
  rule.isActive = isActive === undefined ? (rule.isActive ? 0 : 1) : isActive ? 1 : 0;
  rule.updatedAt = new Date().toISOString();
  await persist('HomebrewRule');
  return actionResponse({ success: true });
}

export async function mobileGetSystemRulesAction(sourceBook?: 'phb' | 'dmg' | 'custom' | 'all') {
  const rules = await readMobileSystemJson<any>('custom-rules.json', 'rules');
  if (!sourceBook || sourceBook === 'all') return actionResponse(rules);
  return actionResponse(rules.filter((r) => (r.sourceBook || 'phb') === sourceBook));
}

export async function mobileImportSystemRuleAction(rule: any) {
  const rules = await readMobileSystemJson<any>('custom-rules.json', 'rules');
  const now = new Date().toISOString();
  const id = rule.id || `custom-rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const idx = rules.findIndex(
    (r) => r.id === id || (r.title && rule.title && r.title.toLowerCase().trim() === rule.title.toLowerCase().trim())
  );
  const updated = {
    ...rule,
    id,
    title: formatTitleOrTag(rule.title) || 'Regola di Sistema',
    content: rule.content || '',
    sourceBook: rule.sourceBook || 'phb',
    chapterTitle: rule.chapterTitle || 'Regole Generali',
    tags: Array.isArray(rule.tags) ? rule.tags : [],
    updatedAt: now,
  };
  if (idx > -1) rules[idx] = updated;
  else rules.push(updated);
  await writeMobileSystemJson('custom-rules.json', 'rules', rules);
  return actionResponse({ id });
}

export async function mobileImportSystemRulesAction(list: any[]) {
  for (const r of list || []) {
    await mobileImportSystemRuleAction(r);
  }
  return actionResponse({ count: (list || []).length });
}

export async function mobileDeleteSystemRuleAction(id: string) {
  const rules = await readMobileSystemJson<any>('custom-rules.json', 'rules');
  await writeMobileSystemJson('custom-rules.json', 'rules', rules.filter((r) => r.id !== id));
  return actionResponse({ success: true });
}

export async function mobileDeleteSystemChapterAction(sourceBook: string, chapterTitle: string) {
  const rules = await readMobileSystemJson<any>('custom-rules.json', 'rules');
  const filtered = rules.filter(
    (r) => !(r.sourceBook === sourceBook && (r.chapterTitle === chapterTitle || r.chapterId === chapterTitle))
  );
  await writeMobileSystemJson('custom-rules.json', 'rules', filtered);
  return actionResponse({ success: true, count: rules.length - filtered.length });
}

export async function mobileClearSystemRulesAction(sourceBook?: 'phb' | 'dmg' | 'all') {
  if (!sourceBook || sourceBook === 'all') {
    await writeMobileSystemJson('custom-rules.json', 'rules', []);
  } else {
    const rules = await readMobileSystemJson<any>('custom-rules.json', 'rules');
    await writeMobileSystemJson('custom-rules.json', 'rules', rules.filter((r) => r.sourceBook !== sourceBook));
  }
  return actionResponse({ success: true });
}

export async function mobileBulkSaveImportedContent(payload: {
  campaignId: string;
  items?: any[];
  monsters?: any[];
  spells?: any[];
  skills?: any[];
  rules?: any[];
}) {
  const campaignId = payload.campaignId;
  let importedCount = 0;

  for (const entry of payload.items || []) {
    const it = entry.item || entry;
    if (entry.target === 'system') {
      const existing = await readMobileSystemJson<any>('custom-items.json', 'items');
      const idx = existing.findIndex(
        (x) => (x.name || '').toLowerCase().trim() === (it.name || '').toLowerCase().trim()
      );
      const updated = { ...it, name: formatTitleOrTag(it.name), updatedAt: new Date().toISOString() };
      if (idx > -1) existing[idx] = updated;
      else existing.push(updated);
      await writeMobileSystemJson('custom-items.json', 'items', existing);
    } else {
      await mobileSaveMagicItem({ ...it, campaignId, target: 'campaign' });
    }
    importedCount++;
  }

  for (const entry of payload.monsters || []) {
    const m = entry.monster || entry;
    await mobileSaveMonster({ ...m, campaignId, target: entry.target === 'system' ? 'system' : 'campaign' });
    if (entry.target === 'system') {
      const existing = await readMobileSystemJson<any>('custom-monsters.json', 'monsters');
      const idx = existing.findIndex(
        (x) => (x.name || '').toLowerCase().trim() === (m.name || '').toLowerCase().trim()
      );
      const updated = { ...m, name: formatTitleOrTag(m.name), updatedAt: new Date().toISOString() };
      if (idx > -1) existing[idx] = updated;
      else existing.push(updated);
      await writeMobileSystemJson('custom-monsters.json', 'monsters', existing);
    }
    importedCount++;
  }

  for (const entry of payload.spells || []) {
    const s = entry.spell || entry;
    if (entry.target === 'system') {
      const existing = await readMobileSystemJson<any>('custom-spells.json', 'spells');
      const idx = existing.findIndex(
        (x) => (x.name || '').toLowerCase().trim() === (s.name || '').toLowerCase().trim()
      );
      const updated = { ...s, name: formatTitleOrTag(s.name), updatedAt: new Date().toISOString() };
      if (idx > -1) existing[idx] = updated;
      else existing.push(updated);
      await writeMobileSystemJson('custom-spells.json', 'spells', existing);
    } else {
      await mobileSaveSpell({ ...s, campaignId, target: 'campaign' });
    }
    importedCount++;
  }

  for (const entry of payload.skills || []) {
    const sk = entry.skill || entry;
    await mobileSaveSkill({ ...sk, campaignId });
    importedCount++;
  }

  for (const entry of payload.rules || []) {
    const r = entry.rule || entry;
    if (entry.target === 'campaign') {
      await mobileSaveHomebrewRule({
        ...r,
        campaignId,
        category: r.chapterTitle || r.category || 'Generale',
      });
    } else {
      await mobileImportSystemRuleAction(r);
    }
    importedCount++;
  }

  return actionResponse({ count: importedCount });
}

export async function mobileResetCampaignSystem(campaignId: string, targets: Record<string, boolean>) {
  const db = await getMobileDb();
  const counts: Record<string, number> = {};
  const overrides = await getMobileSystemOverrides();

  if (targets.npcs) {
    const before = db.Npc.length;
    db.Npc = db.Npc.filter((n) => n.campaignId !== campaignId && n.campaignId !== 'system');
    counts.npcs = before - db.Npc.length;
  }
  if (targets.magicItems) {
    const before = db.MagicItem.length;
    db.MagicItem = db.MagicItem.filter((i) => i.campaignId !== campaignId && i.campaignId !== 'system');
    const beforePos = db.PossessedItems.length;
    db.PossessedItems = db.PossessedItems.filter((p) => p.campaignId !== campaignId);
    counts.magicItems = before - db.MagicItem.length + (beforePos - db.PossessedItems.length);
    const allNames = Array.from(
      new Set([...(overrides.deletedItems || []), ...getMobileAllRawItemNames(overrides)])
    );
    await writeMobileSystemJson('deleted-items.json', 'deletedItems', allNames);
  }
  if (targets.monsters) {
    const before = db.Monster.length;
    db.Monster = db.Monster.filter((m) => m.campaignId !== campaignId && m.campaignId !== 'system');
    counts.monsters = before - db.Monster.length;
    const allNames = Array.from(
      new Set([...(overrides.deletedMonsters || []), ...getMobileAllRawMonsterNames(overrides)])
    );
    await writeMobileSystemJson('deleted-monsters.json', 'deletedMonsters', allNames);
  }
  if (targets.spells) {
    const before = db.CustomSpell.length;
    db.CustomSpell = db.CustomSpell.filter((s) => s.campaignId !== campaignId && s.campaignId !== 'system');
    counts.spells = before - db.CustomSpell.length;
    const allNames = Array.from(
      new Set([...(overrides.deletedSpells || []), ...getMobileAllRawSpellNames(overrides)])
    );
    await writeMobileSystemJson('deleted-spells.json', 'deletedSpells', allNames);
  }
  if (targets.skills) {
    const before = db.CustomSkill.length;
    db.CustomSkill = db.CustomSkill.filter((s) => s.campaignId !== campaignId && s.campaignId !== 'system');
    counts.skills = before - db.CustomSkill.length;
    const allNames = Array.from(
      new Set([...(overrides.deletedSkills || []), ...getMobileAllRawSkillNames(overrides)])
    );
    await writeMobileSystemJson('deleted-skills.json', 'deletedSkills', allNames);
  }
  if (targets.shops) {
    const before = db.Shop.length;
    db.Shop = db.Shop.filter((s) => s.campaignId !== campaignId && s.campaignId !== 'system');
    counts.shops = before - db.Shop.length;
  }
  if (targets.locations) {
    const before = db.WorldLocation.length;
    db.WorldLocation = db.WorldLocation.filter((l) => l.campaignId !== campaignId && l.campaignId !== 'system');
    counts.locations = before - db.WorldLocation.length;
  }
  if (targets.combats) {
    const before = db.Combat.length;
    db.Combat = db.Combat.filter((c) => c.campaignId !== campaignId && c.campaignId !== 'system');
    counts.combats = before - db.Combat.length;
  }
  if (targets.lore) {
    const b1 = db.LoreEntry.length;
    const b2 = db.LoreVersion.length;
    db.LoreEntry = db.LoreEntry.filter((l) => l.campaignId !== campaignId && l.campaignId !== 'system');
    db.LoreVersion = db.LoreVersion.filter((v) => v.campaignId !== campaignId && v.campaignId !== 'system');
    counts.lore = b1 - db.LoreEntry.length + (b2 - db.LoreVersion.length);
  }
  if (targets.rules) {
    const before = db.HomebrewRule.length;
    db.HomebrewRule = db.HomebrewRule.filter((h) => h.campaignId !== campaignId && h.campaignId !== 'system');
    counts.rules = before - db.HomebrewRule.length;
    await writeMobileSystemJson('custom-rules.json', 'rules', []);
  }
  if (targets.sessions) {
    const b1 = db.Session.length;
    db.Session = db.Session.filter((s) => s.campaignId !== campaignId && s.campaignId !== 'system');
    db.StoryArc = db.StoryArc.filter((a) => a.campaignId !== campaignId && a.campaignId !== 'system');
    db.CharacterEvent = db.CharacterEvent.filter((e) => e.campaignId !== campaignId && e.campaignId !== 'system');
    db.Reward = db.Reward.filter((r) => r.campaignId !== campaignId && r.campaignId !== 'system');
    counts.sessions = b1 - db.Session.length;
  }
  if (targets.players) {
    const before = db.PlayerCharacter.length;
    db.PlayerCharacter = db.PlayerCharacter.filter((p) => p.campaignId !== campaignId && p.campaignId !== 'system');
    db.Bastion = (db.Bastion || []).filter((b: any) => b.campaignId !== campaignId && b.campaignId !== 'system');
    counts.players = before - db.PlayerCharacter.length;
  }

  await persist(ALL_TABLES);
  return actionResponse({ success: true, counts });
}

// ============================================================
// WORLD, NPC, SHOPS, COMBATS, LETTERS, LORE
// ============================================================
export async function mobileGetAllWorldLocations() {
  const db = await getMobileDb();
  return actionResponse(
    [...db.WorldLocation].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
  );
}

export async function mobileGetWorldLocations(campaignId: string) {
  const db = await getMobileDb();
  return actionResponse(
    db.WorldLocation.filter((l) => l.campaignId === campaignId).sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''))
    )
  );
}

export async function mobileSaveWorldLocation(data: any) {
  const db = await getMobileDb();
  const id = data.id || makeUuid();
  const now = new Date().toISOString();
  const detailsObj =
    typeof data.details === 'string'
      ? safeJsonParse(data.details, {
          title: data.name || 'Luogo',
          sight: data.details || '',
          sound: '',
          smell: '',
          pointsOfInterest: [],
          secret: '',
        })
      : data.details || {
          title: data.name || 'Luogo',
          sight: data.atmosphere || '',
          sound: '',
          smell: '',
          pointsOfInterest: [],
          secret: '',
        };
  const existing = db.WorldLocation.find((l) => l.id === id);
  const row = {
    ...(existing || {}),
    id,
    campaignId: ensureValidCampId(db, data.campaignId),
    name: (data.name || 'Nuovo Luogo').trim(),
    scale: data.scale || 'Locale',
    style: data.style || 'Fantasy',
    atmosphere: data.atmosphere || 'Misteriosa',
    details: JSON.stringify(detailsObj),
    createdAt: data.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };
  if (existing) Object.assign(existing, row);
  else db.WorldLocation.push(row);
  await persist('WorldLocation');
  return actionResponse({ id });
}

export async function mobileDeleteWorldLocation(id: string) {
  const db = await getMobileDb();
  db.WorldLocation = db.WorldLocation.filter((l) => l.id !== id);
  await persist('WorldLocation');
  return actionResponse({ success: true });
}

export async function mobileGetNpcSummary(campaignId: string) {
  const db = await getMobileDb();
  const npcs = db.Npc.filter((n) => n.campaignId === campaignId).sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''))
  );
  const enriched = npcs.map((n) => {
    const details = typeof n.details === 'string' ? safeJsonParse(n.details, {} as any) : { ...(n.details || {}) };
    if (details?.imageUrl) details.imageUrl = resolveCachedMobileAsset(details.imageUrl);
    const events = db.CharacterEvent.filter((e) => e.characterId === n.id && e.characterType === 'npc')
      .map((e) => {
        const s = db.Session.find((sess) => sess.id === e.sessionId);
        return { ...e, num: s?.session_number || 0, title: s?.title || '' };
      })
      .sort((a, b) => b.num - a.num || (b.order_index || 0) - (a.order_index || 0));
    const last = events[0];
    return {
      ...n,
      details,
      lastEvent: last
        ? { sessionNumber: last.num, sessionTitle: last.title, eventDescription: last.eventDescription }
        : null,
    };
  });
  return actionResponse(enriched);
}

export async function mobileGetCampaignNpcs(campaignId: string) {
  const db = await getMobileDb();
  return actionResponse(
    db.Npc.filter((n) => n.campaignId === campaignId).sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''))
    )
  );
}

export async function mobileSaveNpc(data: any) {
  const db = await getMobileDb();
  const id = data.id || makeUuid();
  const now = new Date().toISOString();
  const formattedName = formatTitleOrTag(data.name) || 'Nuovo PNG';

  let parsedDetails =
    typeof data.details === 'string' ? safeJsonParse(data.details, {} as any) : { ...(data.details || {}) };
  if (parsedDetails.imageUrl && String(parsedDetails.imageUrl).startsWith('data:image/')) {
    const saved = await saveMobileBase64Asset(parsedDetails.imageUrl, formattedName);
    if (saved) parsedDetails.imageUrl = saved.url;
  }

  const existing = db.Npc.find((n) => n.id === id);
  const row = {
    ...(existing || {}),
    id,
    campaignId: ensureValidCampId(db, data.campaignId),
    name: formattedName,
    race: data.race || 'Umano',
    gender: data.gender || 'Indefinito',
    age: data.age || 'Adulto',
    status: data.status || 'Attivo',
    alignment: data.alignment || 'Neutrale',
    details: JSON.stringify(parsedDetails),
    createdAt: data.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };
  if (existing) Object.assign(existing, row);
  else db.Npc.push(row);
  await persist('Npc');
  return actionResponse({ id });
}

export async function mobileDeleteNpc(id: string) {
  const db = await getMobileDb();
  const existing = db.Npc.find((n) => n.id === id);
  if (existing) {
    const d = typeof existing.details === 'string' ? safeJsonParse(existing.details, {} as any) : existing.details;
    if (d?.imageUrl) await mobileDeleteAssetByUrlOrName(d.imageUrl);
  }
  db.Npc = db.Npc.filter((n) => n.id !== id);
  await persist('Npc');
  return actionResponse({ success: true });
}

export async function mobileSaveShop(data: any) {
  const db = await getMobileDb();
  const id = data.id || makeUuid();
  const now = new Date().toISOString();
  const existing = db.Shop.find((s) => s.id === id);
  const row = {
    ...(existing || {}),
    id,
    campaignId: ensureValidCampId(db, data.campaignId),
    name: data.name || 'Bottega',
    owner: data.owner || '',
    description: data.description || '',
    inventory: typeof data.inventory === 'string' ? data.inventory : JSON.stringify(data.inventory || []),
    createdAt: data.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };
  if (existing) Object.assign(existing, row);
  else db.Shop.push(row);
  await persist('Shop');
  return actionResponse({ id });
}

export async function mobileDeleteShop(id: string) {
  const db = await getMobileDb();
  db.Shop = db.Shop.filter((s) => s.id !== id);
  await persist('Shop');
  return actionResponse({ success: true });
}

export async function mobileSaveCombat(data: any) {
  const db = await getMobileDb();
  const id = data.id || makeUuid();
  const now = new Date().toISOString();
  const existing = db.Combat.find((c) => c.id === id);
  const row = {
    ...(existing || {}),
    id,
    campaignId: ensureValidCampId(db, data.campaignId),
    name: data.name || 'Scontro',
    difficulty: data.difficulty || 'Medio',
    details: typeof data.details === 'string' ? data.details : JSON.stringify(data.details || {}),
    createdAt: data.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };
  if (existing) Object.assign(existing, row);
  else db.Combat.push(row);
  await persist('Combat');
  return actionResponse({ id });
}

export async function mobileDeleteCombat(id: string) {
  const db = await getMobileDb();
  db.Combat = db.Combat.filter((c) => c.id !== id);
  await persist('Combat');
  return actionResponse({ success: true });
}

export async function mobileSaveLetterPreset(name: string, settings: any, existingId?: string) {
  const db = await getMobileDb();
  const id = existingId || makeUuid();
  const now = new Date().toISOString();
  const existing = db.LetterPreset.find((p) => p.id === id);
  const row = {
    id,
    name: formatTitleOrTag(name) || 'Lettera',
    settings: typeof settings === 'string' ? settings : JSON.stringify(settings),
    createdAt: existing?.createdAt || now,
  };
  if (existing) Object.assign(existing, row);
  else db.LetterPreset.push(row);
  await persist('LetterPreset');
  return actionResponse({ id });
}

export async function mobileDeleteLetterPreset(id: string) {
  const db = await getMobileDb();
  db.LetterPreset = db.LetterPreset.filter((p) => p.id !== id);
  await persist('LetterPreset');
  return actionResponse({ success: true });
}

export async function mobileRecordLoreVersion(entryId: string, changeSummary = 'Modifica') {
  const db = await getMobileDb();
  const entry = db.LoreEntry.find((l) => l.id === entryId);
  if (!entry) return null;
  const maxVer = db.LoreVersion.filter((v) => v.entryId === entryId).reduce(
    (acc, v) => Math.max(acc, v.versionNumber || 0),
    0
  );
  const verId = makeUuid();
  db.LoreVersion.push({
    id: verId,
    entryId: entry.id,
    campaignId: entry.campaignId,
    versionNumber: maxVer + 1,
    title: entry.title,
    subtitle: entry.subtitle || null,
    category: entry.category,
    content: entry.content,
    tags: entry.tags || null,
    era: entry.era || null,
    year_dr: entry.year_dr || null,
    changeSummary,
    createdAt: new Date().toISOString(),
  });
  await persist('LoreVersion');
  return verId;
}

export async function mobileGetLoreVersions(entryId: string) {
  const db = await getMobileDb();
  const rows = db.LoreVersion.filter((v) => v.entryId === entryId).sort(
    (a, b) => (b.versionNumber || 0) - (a.versionNumber || 0)
  );
  return actionResponse(rows as LoreVersion[]);
}

export async function mobileRollbackLoreVersion(versionId: string) {
  const db = await getMobileDb();
  const ver = db.LoreVersion.find((v) => v.id === versionId);
  if (!ver) return actionResponse(null, 'Versione storica non trovata.');
  const entry = db.LoreEntry.find((l) => l.id === ver.entryId);
  if (!entry) return actionResponse(null, 'Dossier correlato non trovato.');

  await mobileRecordLoreVersion(ver.entryId, `Backup prima del ripristino alla v${ver.versionNumber}`);
  entry.title = ver.title;
  entry.subtitle = ver.subtitle || null;
  entry.category = ver.category;
  entry.content = ver.content;
  entry.tags = ver.tags || null;
  entry.era = ver.era || null;
  entry.year_dr = ver.year_dr || null;
  entry.updatedAt = new Date().toISOString();
  await persist('LoreEntry');
  return actionResponse({ success: true, entryId: ver.entryId, restoredVersionNumber: ver.versionNumber });
}

export async function mobileCreateLoreNote(campaignId: string, content: string, title?: string) {
  if (!content.trim()) return actionResponse(null, 'Il testo della nota non può essere vuoto.');
  const db = await getMobileDb();
  const id = makeUuid();
  const now = new Date().toISOString();
  const safeTitle =
    formatTitleOrTag(title) || `Nota #${new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`;
  const formattedContent = formatNarrativeText(content);
  db.LoreEntry.push({
    id,
    campaignId,
    title: safeTitle,
    category: 'generale',
    content: formattedContent,
    status: 'inbox',
    createdAt: now,
    updatedAt: now,
  });
  await persist('LoreEntry');
  return actionResponse({ id, title: safeTitle, content: formattedContent });
}

export async function mobileDeleteLoreNote(id: string) {
  return mobileDeleteLoreEntry(id);
}

export async function mobileSaveLoreEntry(data: any) {
  const db = await getMobileDb();
  const id = data.id || makeUuid();
  const now = new Date().toISOString();
  if (data.id) {
    await mobileRecordLoreVersion(data.id, data.changeSummary || 'Modifica manuale del DM');
  }
  const existing = db.LoreEntry.find((l) => l.id === id);
  const row = {
    ...(existing || {}),
    id,
    campaignId: data.campaignId,
    title: formatTitleOrTag(data.title),
    category: data.category || 'generale',
    subtitle: formatTitleOrTag(data.subtitle) || '',
    content: formatNarrativeText(data.content) || '',
    tags: formatTitleOrTag(data.tags) || '',
    sourceUrl: data.sourceUrl || '',
    era: data.era || null,
    year_dr: data.year_dr || null,
    chronology_order: data.chronology_order ?? 0,
    status: data.status || 'canonical',
    createdAt: data.createdAt || existing?.createdAt || now,
    updatedAt: now,
  };
  if (existing) Object.assign(existing, row);
  else db.LoreEntry.push(row);
  await persist('LoreEntry');
  if (!data.id) {
    await mobileRecordLoreVersion(id, 'Creazione iniziale del dossier');
  }
  return actionResponse({ id });
}

export async function mobileDeleteLoreEntry(id: string) {
  const db = await getMobileDb();
  db.LoreEntry = db.LoreEntry.filter((l) => l.id !== id);
  db.LoreVersion = db.LoreVersion.filter((v) => v.entryId !== id);
  await persist(['LoreEntry', 'LoreVersion']);
  return actionResponse({ success: true });
}

export async function mobileToggleItemPossession(campaignId: string, itemName: string) {
  const db = await getMobileDb();
  const idx = db.PossessedItems.findIndex((p) => p.campaignId === campaignId && p.itemName === itemName);
  if (idx > -1) db.PossessedItems.splice(idx, 1);
  else db.PossessedItems.push({ campaignId, itemName });
  await persist('PossessedItems');
  return actionResponse({ success: true });
}

// ============================================================
// SYSTEM SETTINGS, MODELS, PROMPTS, DEVICES, CHAT, BACKUP
// ============================================================
export async function mobileGetApiUsageStats() {
  const db = await getMobileDb();
  const now = Date.now();
  const oneMinAgo = now - 60_000;
  const oneDayAgo = now - 86_400_000;
  const services = ['STORY', 'EXTRACTION', 'WORLD', 'SHOPS', 'SUMMARY', 'IMPORT'];

  const stats = await Promise.all(
    services.map(async (service) => {
      const hasKey = await hasUserGeminiApiKey(service);
      const matching = db.ApiUsage
        .filter((u) => String(u.serviceName || u.service || '').trim().toUpperCase() === service)
        .sort((a, b) => new Date(b.createdAt || b.timestamp || 0).getTime() - new Date(a.createdAt || a.timestamp || 0).getTime());
      const rpm = matching.filter((u) => new Date(u.createdAt || u.timestamp || 0).getTime() >= oneMinAgo).length;
      const rpd = matching.filter((u) => new Date(u.createdAt || u.timestamp || 0).getTime() >= oneDayAgo).length;
      const latest = matching[0];
      let status: 'success' | 'error' | 'missing' | 'ready' = 'ready';
      if (!hasKey) {
        status = 'missing';
      } else if (latest) {
        const st = String(latest.status || '').trim().toLowerCase();
        status = (st === 'ok' || st === 'success') ? 'success' : 'error';
      }
      return { service, rpm, rpd, status };
    })
  );

  return { success: true, data: stats, error: null };
}

export async function mobileClearApiUsageErrors(serviceName?: string) {
  const db = await getMobileDb();
  const isOk = (s?: string) => {
    const st = String(s || '').trim().toLowerCase();
    return st === 'ok' || st === 'success';
  };
  if (serviceName) {
    db.ApiUsage = db.ApiUsage.filter(
      (u) => !(String(u.serviceName || u.service || '').trim().toUpperCase() === serviceName.trim().toUpperCase() && !isOk(u.status))
    );
  } else {
    db.ApiUsage = db.ApiUsage.filter((u) => isOk(u.status));
  }
  await persist('ApiUsage');
  return { success: true, data: { success: true }, error: null };
}

export async function mobileGetSectionAiModelsConfig() {
  const services = ['STORY', 'WORLD', 'SHOPS', 'IMPORT', 'EXTRACTION'];
  const globalActiveModel = await getMobileActiveModel();
  const sectionModels: Record<string, string> = {};
  for (const s of services) {
    sectionModels[s] = await getMobileActiveModel(s);
  }
  const models = await getMobileStoredModelsList();
  return actionResponse({ sectionModels, globalActiveModel, models });
}

export async function mobileSaveSectionAiModelsConfig(sectionModels: Record<string, string>) {
  const services = ['STORY', 'WORLD', 'SHOPS', 'IMPORT', 'EXTRACTION'];
  const fallback = await getMobileActiveModel();
  const savedSections: Record<string, string> = {};
  for (const s of services) {
    const raw = (sectionModels?.[s] || '').trim();
    const val = !raw || isDeprecatedModel(raw) ? fallback : raw.replace(/^googleai\//i, '');
    await mobileSetAppSetting(`model_service_${s}`, val);
    savedSections[s] = val;
  }
  return actionResponse({ success: true, sectionModels: savedSections });
}

export async function mobileGetAiModelConfig() {
  const activeModel = await getMobileActiveModel();
  const models = await getMobileStoredModelsList();
  return actionResponse({
    activeModel,
    isCustom: !models.some((m) => m.id === activeModel),
    source: 'device-byok',
    models,
  });
}

export async function mobileSaveAiModelConfig(modelName: string) {
  const cleanName = (modelName || '').trim().replace(/^googleai\//i, '');
  if (!cleanName) return actionResponse(null, 'Il nome del modello non può essere vuoto.');
  if (isDeprecatedModel(cleanName)) {
    return actionResponse(null, `Il modello "${cleanName}" è deprecato e non più supportato.`);
  }
  await mobileSetAppSetting('active_ai_model', cleanName);
  const services = ['STORY', 'WORLD', 'SHOPS', 'IMPORT', 'EXTRACTION'];
  const sectionModels: Record<string, string> = {};
  for (const s of services) {
    await mobileSetAppSetting(`model_service_${s}`, cleanName);
    sectionModels[s] = cleanName;
  }
  let models = await getMobileStoredModelsList();
  if (!models.some((m) => m.id.toLowerCase() === cleanName.toLowerCase())) {
    models = [
      ...models,
      {
        id: cleanName,
        label: cleanName,
        name: cleanName,
        category: 'custom',
        description: 'Modello personalizzato aggiunto manualmente.',
        badge: cleanName.includes('gemini-4') ? 'Gemini 4' : 'Personalizzato',
        badgeVariant: 'outline',
      },
    ];
    await mobileSetAppSetting('ai_models_list', JSON.stringify(models));
    await mobileSetAppSetting('custom_ai_models_list', JSON.stringify(models));
  }
  return actionResponse({ success: true, activeModel: cleanName, sectionModels, models });
}

export async function mobileAddCustomAiModel(modelId: string, label?: string, description?: string) {
  const cleanId = (modelId || '').trim().replace(/^googleai\//i, '');
  if (!cleanId) return actionResponse(null, 'Specificare un identificativo di modello valido.');
  if (isDeprecatedModel(cleanId)) return actionResponse(null, `Il modello "${cleanId}" è deprecato.`);
  let models = await getMobileStoredModelsList();
  const existing = models.find((m) => m.id.toLowerCase() === cleanId.toLowerCase());
  if (existing) return actionResponse({ success: true, models, model: existing, alreadyExisted: true });
  const newModel = {
    id: cleanId,
    label: label?.trim() || cleanId,
    name: label?.trim() || cleanId,
    category: 'custom',
    description: description?.trim() || 'Modello personalizzato aggiunto manualmente.',
    badge: cleanId.includes('gemini-4') ? 'Gemini 4' : 'Personalizzato',
    badgeVariant: 'outline',
  };
  models = [...models, newModel];
  await mobileSetAppSetting('ai_models_list', JSON.stringify(models));
  await mobileSetAppSetting('custom_ai_models_list', JSON.stringify(models));
  return actionResponse({ success: true, models, model: newModel, alreadyExisted: false });
}

export async function mobileDeleteAiModel(modelId: string) {
  const cleanId = (modelId || '').trim();
  const models = await getMobileStoredModelsList();
  const filtered = models.filter((m) => m.id.toLowerCase() !== cleanId.toLowerCase());
  if (filtered.length === 0) {
    return actionResponse(null, 'Impossibile eliminare tutti i modelli. Deve rimanere almeno un modello.');
  }
  await mobileSetAppSetting('ai_models_list', JSON.stringify(filtered));
  await mobileSetAppSetting('custom_ai_models_list', JSON.stringify(filtered));
  const currentActive = await getMobileActiveModel();
  let newActive = currentActive;
  if (currentActive.toLowerCase() === cleanId.toLowerCase()) {
    newActive = filtered[0].id;
    await mobileSetAppSetting('active_ai_model', newActive);
  }
  const services = ['STORY', 'WORLD', 'SHOPS', 'IMPORT', 'EXTRACTION'];
  const sectionModels: Record<string, string> = {};
  for (const s of services) {
    const sec = await getMobileActiveModel(s);
    if (sec.toLowerCase() === cleanId.toLowerCase()) {
      await mobileSetAppSetting(`model_service_${s}`, newActive);
      sectionModels[s] = newActive;
    } else {
      sectionModels[s] = sec;
    }
  }
  return actionResponse({ success: true, models: filtered, activeModel: newActive, sectionModels });
}

export async function mobileResetAiModelsList() {
  await mobileSetAppSetting('ai_models_list', JSON.stringify(MOBILE_DEFAULT_PRESET_MODELS));
  await mobileSetAppSetting('custom_ai_models_list', JSON.stringify(MOBILE_DEFAULT_PRESET_MODELS));
  await mobileSetAppSetting('active_ai_model', 'gemini-4-hydrogen');
  return actionResponse({
    success: true,
    models: MOBILE_DEFAULT_PRESET_MODELS,
    activeModel: 'gemini-4-hydrogen',
  });
}

export async function mobileGetAllSystemPrompts() {
  const db = await getMobileDb();
  return actionResponse([...db.SystemPrompt]);
}

export async function mobileUpdateSystemPrompt(slug: string, content: string) {
  const db = await getMobileDb();
  const p = db.SystemPrompt.find((x) => x.slug === slug);
  if (!p) return actionResponse(null, 'Prompt di sistema non trovato.');
  p.content = content;
  p.updatedAt = new Date().toISOString();
  await persist('SystemPrompt');
  return actionResponse({ success: true });
}

export async function mobileResetSystemPrompt(slug: string) {
  const db = await getMobileDb();
  const p = db.SystemPrompt.find((x) => x.slug === slug);
  if (!p) return actionResponse(null, 'Prompt di sistema non trovato.');
  p.content = p.defaultContent;
  p.updatedAt = new Date().toISOString();
  await persist('SystemPrompt');
  return actionResponse({ success: true, defaultContent: p.defaultContent });
}

export async function mobileGetChatMessages() {
  const db = await getMobileDb();
  return actionResponse([...db.MasterChatMessage]);
}

export async function mobileSaveChatMessage(content: string, sender: string) {
  const db = await getMobileDb();
  const msg = { id: makeUuid(), content, sender, timestamp: new Date().toISOString() };
  db.MasterChatMessage.push(msg);
  await persist('MasterChatMessage');
  return actionResponse(msg);
}

export async function mobileRegisterDevice(
  id: string,
  name: string,
  campaignId?: string,
  clientIp?: string,
  clientNetwork?: string,
  mode?: 'master' | 'player' | 'isola',
  characterName?: string,
  assignedPcId?: string
) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const validCampaignId =
    campaignId && db.Campaign.some((c) => c.id === campaignId) ? campaignId : null;
  const existing = db.Device.find((d) => d.id === id);
  const cleanCharName = typeof characterName === 'string' && characterName.trim() ? characterName.trim() : undefined;
  const cleanAssignedPcId = typeof assignedPcId === 'string' && assignedPcId.trim() ? assignedPcId.trim() : undefined;

  const row = {
    id,
    name: name || existing?.name || 'Dispositivo Mobile',
    mode: mode || existing?.mode || 'master',
    blocked_views: existing?.blocked_views || '[]',
    blocked_npcs: existing?.blocked_npcs || '[]',
    blocked_locations: existing?.blocked_locations || '[]',
    is_blocked: existing?.is_blocked || 0,
    last_active: now,
    campaignId: validCampaignId || existing?.campaignId || null,
    ip_address: clientIp || existing?.ip_address || 'locale',
    network_name: clientNetwork || existing?.network_name || 'Dispositivo Standalone',
    userAgent:
      existing?.userAgent ||
      (typeof navigator !== 'undefined' ? navigator.userAgent : 'Capacitor'),
    use_custom_views: existing?.use_custom_views || 0,
    character_name: cleanCharName || existing?.character_name || null,
    assigned_pc_id: cleanAssignedPcId || existing?.assigned_pc_id || null,
  };

  const targetCampId = row.campaignId;
  if (row.mode !== 'master' && targetCampId && !row.assigned_pc_id) {
    const byOwner = db.PlayerCharacter.find((p) => p.campaignId === targetCampId && p.ownerDeviceId === id);
    if (byOwner) {
      row.assigned_pc_id = byOwner.id;
    } else if (row.character_name) {
      const lowerChar = String(row.character_name).trim().toLowerCase();
      const byName = db.PlayerCharacter.find(
        (p) => p.campaignId === targetCampId && !p.ownerDeviceId && String(p.name || '').trim().toLowerCase() === lowerChar
      );
      if (byName) row.assigned_pc_id = byName.id;
    }
  }

  if (existing) Object.assign(existing, row);
  else db.Device.push(row);
  await persist('Device');

  const systemSettings = await mobileGetSystemSettings();
  let effective_blocked_views: string[] = [];
  if (row.mode === 'master') {
    effective_blocked_views = [];
  } else if (Boolean(row.use_custom_views)) {
    effective_blocked_views = safeJsonParse<string[]>(row.blocked_views, []);
  } else if (systemSettings.blocked_views) {
    effective_blocked_views = safeJsonParse<string[]>(systemSettings.blocked_views, []);
  } else {
    effective_blocked_views = [
      'storia',
      'quest-creator',
      'party-xp',
      'combattimenti',
      'anagrafe',
      'tesori',
      'manuale-importa',
      'bestiario',
      'impostazioni',
      'sistema',
    ];
  }

  const campPcs = targetCampId ? db.PlayerCharacter.filter((p) => p.campaignId === targetCampId) : [];
  const maxTs = campPcs.reduce((acc, p) => {
    const t = String(p.updatedAt || p.createdAt || '');
    return t > acc ? t : acc;
  }, '');
  const latest_pc_stamp = `${campPcs.length}|${maxTs}`;

  const commsPermissions = {
    allowPlayerToMaster: systemSettings.comms_allow_player_to_master !== 'false',
    allowPlayerToPlayer: systemSettings.comms_allow_player_to_player === 'true',
  };

  const nowMs = Date.now();
  const tableRoster =
    row.mode === 'master' || commsPermissions.allowPlayerToPlayer
      ? db.Device.filter(
          (d) =>
            !d.is_blocked &&
            d.mode !== 'master' &&
            (!targetCampId || !d.campaignId || d.campaignId === targetCampId)
        ).map((d) => {
          const lastMs = d.last_active ? new Date(d.last_active).getTime() : 0;
          return {
            deviceId: d.id,
            deviceName: d.name || 'Giocatore',
            characterName: d.character_name || null,
            assignedPcId: d.assigned_pc_id || null,
            isOnline: Number.isFinite(lastMs) && nowMs - lastMs < 90000,
          };
        })
      : [];

  const whispers = (
    row.mode === 'master'
      ? db.PlayerMessage.filter(
          (m) =>
            (!m.campaignId || !targetCampId || m.campaignId === targetCampId) &&
            (m.senderRole === 'master' ||
              !m.senderRole ||
              m.targetDeviceId === 'MASTER' ||
              m.targetDeviceId === 'ALL' ||
              m.senderDeviceId === id ||
              m.targetDeviceId === id)
        )
      : db.PlayerMessage.filter(
          (m) =>
            (!m.campaignId || !targetCampId || m.campaignId === targetCampId) &&
            (m.targetDeviceId === id || !m.targetDeviceId || m.targetDeviceId === 'ALL' || m.senderDeviceId === id)
        )
  ).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  return actionResponse({
    device: row,
    systemSettings,
    effective_blocked_views,
    latest_pc_stamp,
    whispers,
    commsPermissions,
    tableRoster,
  });
}

export async function mobileGetDevices() {
  const db = await getMobileDb();
  return actionResponse([...db.Device]);
}

export async function mobileUpdateDeviceConfig(id: string, config: any) {
  const db = await getMobileDb();
  const dev = db.Device.find((d) => d.id === id);
  if (!dev) return actionResponse(null, 'Dispositivo non trovato.');
  Object.assign(dev, {
    ...(config.name !== undefined ? { name: config.name } : {}),
    ...(config.mode !== undefined ? { mode: config.mode } : {}),
    ...(config.blocked_views !== undefined
      ? { blocked_views: typeof config.blocked_views === 'string' ? config.blocked_views : JSON.stringify(config.blocked_views) }
      : {}),
    ...(config.blocked_npcs !== undefined
      ? { blocked_npcs: typeof config.blocked_npcs === 'string' ? config.blocked_npcs : JSON.stringify(config.blocked_npcs) }
      : {}),
    ...(config.blocked_locations !== undefined
      ? { blocked_locations: typeof config.blocked_locations === 'string' ? config.blocked_locations : JSON.stringify(config.blocked_locations) }
      : {}),
    ...(config.is_blocked !== undefined ? { is_blocked: config.is_blocked ? 1 : 0 } : {}),
    ...(config.use_custom_views !== undefined ? { use_custom_views: config.use_custom_views ? 1 : 0 } : {}),
    ...(config.character_name !== undefined ? { character_name: config.character_name } : {}),
    ...(config.assigned_pc_id !== undefined ? { assigned_pc_id: config.assigned_pc_id } : {}),
    ...(config.campaignId !== undefined ? { campaignId: config.campaignId } : {}),
    last_active: new Date().toISOString(),
  });
  if (config.assigned_pc_id) {
    const pc = db.PlayerCharacter.find((p) => p.id === config.assigned_pc_id);
    if (pc) {
      pc.ownerDeviceId = id;
      await persist('PlayerCharacter');
    }
  }
  await persist('Device');
  return actionResponse({ success: true });
}

export async function mobileSendWhisper(params: {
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
  const cleanContent = (params?.content || '').trim();
  if (!cleanContent) return actionResponse(null, 'Il messaggio del sussurro non può essere vuoto.');
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const senderRole: 'master' | 'player' = params.senderRole === 'player' ? 'player' : 'master';
  const senderDeviceId = params.senderDeviceId || null;
  let sender = (params.senderName || (senderRole === 'master' ? 'Dungeon Master' : 'Giocatore')).trim();
  const campaignId = params.campaignId || null;

  if (senderRole === 'player') {
    if (!senderDeviceId) return actionResponse(null, 'Identificativo dispositivo mittente mancante.');
    const senderDev = db.Device.find((d) => d.id === senderDeviceId);
    if (senderDev?.is_blocked) {
      return actionResponse(null, 'Il tuo dispositivo è attualmente isolato dal Master.');
    }
    if (!params.senderName && senderDev) {
      sender = (senderDev.character_name || senderDev.name || 'Giocatore').trim();
    }
    const sys = await mobileGetSystemSettings();
    const allowP2M = sys.comms_allow_player_to_master !== 'false';
    const allowP2P = sys.comms_allow_player_to_player === 'true';
    const targetId = (params.targetDeviceId || '').trim();
    if (!targetId || targetId === 'ALL') {
      return actionResponse(null, 'I giocatori non possono inviare annunci a tutto il tavolo.');
    }
    if (targetId === 'MASTER') {
      if (!allowP2M) return actionResponse(null, 'Il Dungeon Master ha disabilitato i messaggi dai giocatori.');
    } else {
      if (!allowP2P) return actionResponse(null, 'Il Dungeon Master ha disabilitato i messaggi tra giocatori.');
      if (targetId === senderDeviceId) return actionResponse(null, 'Non puoi inviare un messaggio a te stesso.');
    }
  }

  const targets: Array<{ deviceId: string | null; pcName: string | null }> =
    senderRole === 'master' && Array.isArray(params.targetDeviceIds) && params.targetDeviceIds.length > 0
      ? params.targetDeviceIds.map((did) => {
          const dev = db.Device.find((d) => d.id === did);
          return { deviceId: did, pcName: dev?.character_name || dev?.name || params.targetPcName || null };
        })
      : (() => {
          const resolvedId = params.targetDeviceId || 'ALL';
          let pcName = params.targetPcName || null;
          if (!pcName) {
            if (resolvedId === 'MASTER') {
              pcName = 'Dungeon Master';
            } else if (resolvedId !== 'ALL') {
              const dev = db.Device.find((d) => d.id === resolvedId);
              pcName = dev?.character_name || dev?.name || null;
            }
          }
          return [{ deviceId: resolvedId, pcName }];
        })();

  const inserted: any[] = [];
  for (const t of targets) {
    const msgId = targets.length === 1 && params.id ? params.id : makeUuid();
    const existing = db.PlayerMessage.find((m) => m.id === msgId);
    if (existing) {
      inserted.push(existing);
      continue;
    }
    const row = {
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
    };
    db.PlayerMessage.unshift(row);
    inserted.push(row);
  }
  await persist('PlayerMessage');
  return actionResponse(inserted.length === 1 ? inserted[0] : inserted);
}

export async function mobileGetWhispers(deviceId: string, campaignId?: string, role?: 'master' | 'player') {
  const db = await getMobileDb();
  let effectiveRole = role;
  if (!effectiveRole && deviceId) {
    const dev = db.Device.find((d) => d.id === deviceId);
    if (dev?.mode === 'master') effectiveRole = 'master';
  }
  const rows = (
    effectiveRole === 'master'
      ? db.PlayerMessage.filter(
          (m) =>
            (!m.campaignId || !campaignId || m.campaignId === campaignId) &&
            (m.senderRole === 'master' ||
              !m.senderRole ||
              m.targetDeviceId === 'MASTER' ||
              m.targetDeviceId === 'ALL' ||
              m.senderDeviceId === deviceId ||
              m.targetDeviceId === deviceId)
        )
      : db.PlayerMessage.filter(
          (m) =>
            (!m.campaignId || !campaignId || m.campaignId === campaignId) &&
            (m.targetDeviceId === deviceId || !m.targetDeviceId || m.targetDeviceId === 'ALL' || m.senderDeviceId === deviceId)
        )
  ).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return actionResponse(rows);
}

export async function mobileMarkWhispersRead(deviceId: string, messageIds?: string[], peerDeviceId?: string) {
  const db = await getMobileDb();
  const idSet = Array.isArray(messageIds) && messageIds.length > 0 ? new Set(messageIds) : null;
  let dirty = false;
  for (const m of db.PlayerMessage) {
    if (idSet) {
      if (idSet.has(m.id) && (m.targetDeviceId === deviceId || m.targetDeviceId === 'MASTER')) {
        m.isRead = true;
        dirty = true;
      }
    } else if (peerDeviceId) {
      if (m.targetDeviceId === 'MASTER' && m.senderDeviceId === peerDeviceId) {
        m.isRead = true;
        dirty = true;
      }
    } else if (m.targetDeviceId === deviceId) {
      m.isRead = true;
      dirty = true;
    }
  }
  if (dirty) await persist('PlayerMessage');
  return actionResponse({ success: true });
}

export async function mobileSetDeviceRole(id: string, role: 'master' | 'player' | 'isola') {
  return mobileUpdateDeviceConfig(id, { mode: role });
}

export async function mobileUnlockDeviceToMaster(id: string, secret?: string) {
  const db = await getMobileDb();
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
      h2 ^= normalized.charCodeAt(i) * 37;
      h2 = (h2 << 5) - h2;
    }
    const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
    const computedHash = `sigil_${part1}_${part2}`;

    const pinRow = db.SystemSetting.find((s) => s.key === 'master_pin_hash');
    const pwdRow = db.SystemSetting.find((s) => s.key === 'master_password_hash');
    const isPinValid = Boolean(pinRow?.value && computedHash === pinRow.value);
    const isPwdValid = Boolean(pwdRow?.value && computedHash === pwdRow.value);

    if ((pinRow?.value || pwdRow?.value) && !isPinValid && !isPwdValid) {
      return actionResponse(null, 'PIN o Password errati. Accesso negato.');
    }
  }
  return mobileUpdateDeviceConfig(id, { mode: 'master', is_blocked: 0 });
}

export async function mobileDeleteDevice(id: string) {
  const db = await getMobileDb();
  db.Device = db.Device.filter((d) => d.id !== id);
  await persist('Device');
  return actionResponse({ success: true });
}

export async function mobileGetBackupData() {
  const db = await getMobileDb();
  const out: Record<string, any[]> = {};
  for (const t of ALL_TABLES) {
    out[t] = [...(db[t] || [])];
  }
  return actionResponse(out);
}

export async function mobileRestoreBackupData(jsonInput: any) {
  try {
    const data = typeof jsonInput === 'string' ? JSON.parse(jsonInput) : jsonInput;
    if (!data || typeof data !== 'object') return actionResponse(null, 'Formato backup non valido.');

    const tableMapping: Record<string, MobileTableName> = {
      campaigns: 'Campaign',
      campaign: 'Campaign',
      story_arcs: 'StoryArc',
      storyarc: 'StoryArc',
      sessions: 'Session',
      session: 'Session',
      magic_items: 'MagicItem',
      magicitem: 'MagicItem',
      monsters: 'Monster',
      monster: 'Monster',
      rewards: 'Reward',
      reward: 'Reward',
      character_events: 'CharacterEvent',
      characterevent: 'CharacterEvent',
      player_characters: 'PlayerCharacter',
      playercharacter: 'PlayerCharacter',
      characters: 'PlayerCharacter',
      character_backpack_items: 'CharacterBackpackItem',
      characterbackpackitem: 'CharacterBackpackItem',
      bastions: 'Bastion',
      bastion: 'Bastion',
      custom_spells: 'CustomSpell',
      customspell: 'CustomSpell',
      spells: 'CustomSpell',
      custom_skills: 'CustomSkill',
      customskill: 'CustomSkill',
      skills: 'CustomSkill',
      possessed_items: 'PossessedItems',
      possesseditems: 'PossessedItems',
      letter_presets: 'LetterPreset',
      letterpreset: 'LetterPreset',
      shops: 'Shop',
      shop: 'Shop',
      world_locations: 'WorldLocation',
      worldlocation: 'WorldLocation',
      campaign_maps: 'CampaignMap',
      campaignmaps: 'CampaignMap',
      campaignmap: 'CampaignMap',
      npcs: 'Npc',
      npc: 'Npc',
      combats: 'Combat',
      combat: 'Combat',
      homebrew_rules: 'HomebrewRule',
      homebrewrule: 'HomebrewRule',
      rules: 'HomebrewRule',
      lore_entries: 'LoreEntry',
      lore_entry: 'LoreEntry',
      loreentries: 'LoreEntry',
      loreentry: 'LoreEntry',
      lore: 'LoreEntry',
      lore_versions: 'LoreVersion',
      loreversion: 'LoreVersion',
      devices: 'Device',
      device: 'Device',
      app_settings: 'AppSetting',
      appsetting: 'AppSetting',
      system_settings: 'SystemSetting',
      systemsetting: 'SystemSetting',
      system_prompts: 'SystemPrompt',
      systemprompt: 'SystemPrompt',
      session_loot: 'SessionLoot',
      sessionloot: 'SessionLoot',
      masterchatmessage: 'MasterChatMessage',
      apiusage: 'ApiUsage',
      playermessage: 'PlayerMessage',
      player_messages: 'PlayerMessage',
    };

    const db = await getMobileDb();
    // Ripristina eventuali asset inclusi nel backup JSON unificato
    const bundledAssets = Array.isArray(data.Assets)
      ? data.Assets
      : Array.isArray(data.assets)
        ? data.assets
        : [];
    if (bundledAssets.length > 0) {
      for (const a of bundledAssets) {
        const rawName = a?.name ?? a?.filename ?? a?.Name;
        const rawContent = a?.content ?? a?.dataUrl ?? a?.data ?? a?.Content;
        if (rawName && rawContent) {
          await saveMobileBase64Asset(rawContent, undefined, rawName);
        }
      }
    }

    for (const t of ALL_TABLES) {
      db[t] = [];
    }

    for (const [key, rows] of Object.entries(data)) {
      if (key.toLowerCase() === 'assets' || !Array.isArray(rows)) continue;
      const targetTable =
        (ALL_TABLES.includes(key as MobileTableName) ? (key as MobileTableName) : undefined) ||
        tableMapping[key.toLowerCase()];
      if (!targetTable) continue;
      db[targetTable] = rows.filter((r) => r && typeof r === 'object');
    }

    ensureSystemSeeds(db);

    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const devId = localStorage.getItem('dnd_device_id');
      const devName = localStorage.getItem('dnd_device_name') || 'Dispositivo Mobile';
      const localWasPlayer = localStorage.getItem('dnd_master_is_player_mode') === 'true';
      const hasPin = Boolean(localStorage.getItem('dnd_master_pin_hash'));
      const preserveMaster = !localWasPlayer || !hasPin || db.Device.every((d) => d.mode !== 'master');

      if (devId && preserveMaster) {
        const now = new Date().toISOString();
        const existingDev = db.Device.find((d) => d.id === devId);
        if (existingDev) {
          existingDev.mode = 'master';
          existingDev.is_blocked = 0;
          existingDev.last_active = now;
        } else {
          db.Device.push({
            id: devId,
            name: devName,
            mode: 'master',
            blocked_views: '[]',
            blocked_npcs: '[]',
            blocked_locations: '[]',
            is_blocked: 0,
            last_active: now,
            campaignId: db.Campaign.find((c) => c.id !== 'system')?.id || null,
            ip_address: 'locale',
            network_name: 'Dispositivo Standalone',
            userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Capacitor',
            use_custom_views: 0,
          });
        }
        localStorage.setItem('dnd_master_is_player_mode', 'false');
        localStorage.setItem('dnd_device_last_mode', 'master');
      }
    }

    await persist(ALL_TABLES);
    if (bundledAssets.length > 0) {
      await mobileRelinkImages();
    }
    const firstCamp = db.Campaign.find((c) => c.id !== 'system');
    return actionResponse({ success: true, mode: 'data', campaignId: firstCamp?.id });
  } catch (e: any) {
    return actionResponse(null, e?.message || 'Errore ripristino backup locale.');
  }
}

export async function mobileCollectReferencedAssetUrls(): Promise<string[]> {
  const db = await getMobileDb();
  const urls: string[] = [];
  for (const m of db.Monster) if (m.imageUrl) urls.push(m.imageUrl);
  for (const i of db.MagicItem) if (i.imageUrl) urls.push(i.imageUrl);
  for (const p of db.PlayerCharacter) if (p.imageUrl) urls.push(p.imageUrl);
  for (const n of db.Npc) {
    const d = typeof n.details === 'string' ? safeJsonParse(n.details, {} as any) : n.details;
    if (d?.imageUrl) urls.push(d.imageUrl);
  }
  return urls;
}

// ============================================================
// ADDITIONAL PARITY HELPERS (SYSTEM, COMPENDIUM, MAINTENANCE)
// ============================================================
export async function mobileGetSystemSettings(): Promise<Record<string, string>> {
  const db = await getMobileDb();
  const out: Record<string, string> = {};
  for (const row of db.SystemSetting) {
    if (row?.key) out[row.key] = String(row.value ?? '');
  }
  return out;
}

export async function mobileSaveSystemSetting(key: string, value: string) {
  await mobileSetAppSetting(key, value);
  return actionResponse({ success: true });
}

export async function mobileGetSystemSettingAction(key: string) {
  const db = await getMobileDb();
  const row = db.SystemSetting.find((s) => s.key === key);
  if (!row || !row.value) return actionResponse(null);
  return actionResponse(safeJsonParse(row.value, row.value));
}

export async function mobileSaveSystemSettingAction(key: string, value: any) {
  await mobileSetAppSetting(key, JSON.stringify(value));
  return actionResponse({ success: true });
}

export async function mobileGetApiKeysOverviewAction() {
  const overview = await getMobileApiKeysOverview((svcId) => getMobileActiveModel(svcId));
  return actionResponse(overview);
}

export async function mobileSaveServiceApiKeyAction(slot: string, apiKey: string) {
  const normalizedSlot = normalizeByokSlotId(slot);
  const res = await setUserGeminiApiKey(apiKey, normalizedSlot);
  if (!res.success) {
    return actionResponse(null, res.error || 'Chiave API Gemini non valida.');
  }
  return actionResponse({
    success: true,
    slot: normalizedSlot,
    maskedKey: res.maskedKey || maskGeminiApiKey(apiKey),
  });
}

export async function mobileDeleteServiceApiKeyAction(slot: string) {
  const normalizedSlot = normalizeByokSlotId(slot);
  await clearUserGeminiApiKey(normalizedSlot);
  return actionResponse({ success: true, slot: normalizedSlot, hadEnvKey: false });
}

export async function mobileRestoreEnvApiKeyAction(slot: string) {
  const normalizedSlot = normalizeByokSlotId(slot);
  return actionResponse({ success: true, slot: normalizedSlot });
}

export async function mobileGetSystemStatus() {
  const overview = await getMobileApiKeysOverview((svcId) => getMobileActiveModel(svcId));
  return actionResponse(
    overview.map((item) => ({
      name: item.slot === 'GLOBAL' ? `${item.envVar} (BYOK Globale)` : item.envVar,
      configured: item.configured,
      preview: item.maskedPreview,
    }))
  );
}

const MOBILE_AI_LOGS_KEY = 'dnd_mobile_ai_logs_v1';

export function appendMobileAiLog(entry: {
  timestamp?: string;
  level?: 'info' | 'warn' | 'error';
  service?: string;
  message: string;
  details?: string;
}) {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(MOBILE_AI_LOGS_KEY);
    const list: any[] = raw ? JSON.parse(raw) : [];
    list.unshift({
      id: makeUuid(),
      timestamp: entry.timestamp || new Date().toISOString(),
      level: entry.level || 'info',
      service: entry.service || 'MOBILE_BYOK',
      message: entry.message,
      details: entry.details || '',
    });
    if (list.length > 150) list.length = 150;
    localStorage.setItem(MOBILE_AI_LOGS_KEY, JSON.stringify(list));
  } catch {}
}

export async function mobileGetAiLogs() {
  let logs: any[] = [];
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(MOBILE_AI_LOGS_KEY);
      if (raw) logs = JSON.parse(raw);
    } catch {}
  }
  if (!Array.isArray(logs)) logs = [];
  const errors = logs.filter((l) => l.level === 'error').length;
  return actionResponse({
    logs,
    stats: {
      total: logs.length,
      errors,
      lastLogAt: logs[0]?.timestamp || null,
    },
  });
}

export async function mobileClearAiLogs() {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(MOBILE_AI_LOGS_KEY);
    } catch {}
  }
  return actionResponse({
    success: true,
    stats: { total: 0, errors: 0, lastLogAt: null },
  });
}

export async function mobileRunVacuum() {
  const db = await getMobileDb();
  const estimateBytes = () => {
    try {
      return new Blob([JSON.stringify(db)]).size;
    } catch {
      return JSON.stringify(db).length;
    }
  };

  const sizeBefore = estimateBytes();
  const dirty: MobileTableName[] = [];

  if (db.ApiUsage.length > 150) {
    db.ApiUsage = db.ApiUsage.slice(0, 150);
    dirty.push('ApiUsage');
  }

  const validCampaignIds = new Set(db.Campaign.map((c) => c.id));
  const cleanOrphans = (table: MobileTableName) => {
    const before = db[table].length;
    db[table] = db[table].filter((r) => !r.campaignId || validCampaignIds.has(r.campaignId));
    if (db[table].length !== before) dirty.push(table);
  };
  cleanOrphans('Session');
  cleanOrphans('StoryArc');
  cleanOrphans('WorldLocation');
  cleanOrphans('Npc');
  cleanOrphans('Shop');
  cleanOrphans('Combat');
  cleanOrphans('LoreEntry');
  cleanOrphans('Bastion');

  const loreIds = new Set(db.LoreEntry.map((l) => l.id));
  const beforeVer = db.LoreVersion.length;
  db.LoreVersion = db.LoreVersion.filter((v) => loreIds.has(v.entryId));
  if (db.LoreVersion.length !== beforeVer) dirty.push('LoreVersion');

  if (dirty.length > 0) {
    await persist(dirty);
  }

  const sizeAfter = estimateBytes();
  return actionResponse({
    success: true,
    sizeBefore,
    sizeAfter,
    spaceSaved: Math.max(0, sizeBefore - sizeAfter),
    optimizedAt: new Date().toISOString(),
  });
}

export async function mobileConsolidateAllDataToDb() {
  const db = await getMobileDb();
  const dirty = ensureSystemSeeds(db);
  if (dirty.length > 0) await persist(dirty);
  const msg = `Archivio locale verificato: ${db.Campaign.length} campagne, ${db.Session.length} sessioni, ${db.Monster.length} mostri, ${db.MagicItem.length} oggetti, ${db.CustomSpell.length} incantesimi, ${db.LoreEntry.length} voci Lore.`;
  return actionResponse({
    success: true,
    message: msg,
    logOutput: `[MOBILE OFFLINE DB]\n${msg}`,
  });
}

export async function mobileFormatAllSavedTexts(campaignId?: string) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  let loreUpdated = 0;
  let sessionsUpdated = 0;
  let arcsUpdated = 0;
  let rulesUpdated = 0;
  let campaignsUpdated = 0;
  let locationsUpdated = 0;
  let totalScanned = 0;

  for (const item of db.LoreEntry) {
    if (campaignId && item.campaignId !== campaignId) continue;
    totalScanned++;
    const title = formatTitleOrTag(item.title);
    const subtitle = formatTitleOrTag(item.subtitle);
    const content = formatNarrativeText(item.content || '');
    const tags = formatTitleOrTag(item.tags);
    if (
      title !== item.title ||
      (subtitle || '') !== (item.subtitle || '') ||
      content !== item.content ||
      (tags || '') !== (item.tags || '')
    ) {
      item.title = title;
      item.subtitle = subtitle || '';
      item.content = content;
      item.tags = tags || '';
      item.updatedAt = now;
      loreUpdated++;
    }
  }

  for (const sess of db.Session) {
    if (campaignId && sess.campaignId !== campaignId) continue;
    totalScanned++;
    const title = formatTitleOrTag(sess.title);
    const notes = sess.notes ? formatNarrativeText(sess.notes) : null;
    if (title !== sess.title || (notes || '') !== (sess.notes || '')) {
      sess.title = title;
      sess.notes = notes;
      sess.updatedAt = now;
      sessionsUpdated++;
    }
  }

  for (const arc of db.StoryArc) {
    if (campaignId && arc.campaignId !== campaignId) continue;
    totalScanned++;
    const title = formatTitleOrTag(arc.title);
    const summary = arc.summary ? formatNarrativeText(arc.summary) : null;
    const impact = arc.world_impact ? formatNarrativeText(arc.world_impact) : null;
    if (
      title !== arc.title ||
      (summary || '') !== (arc.summary || '') ||
      (impact || '') !== (arc.world_impact || '')
    ) {
      arc.title = title;
      arc.summary = summary;
      arc.world_impact = impact;
      arc.updatedAt = now;
      arcsUpdated++;
    }
  }

  for (const rule of db.HomebrewRule) {
    if (campaignId && rule.campaignId !== campaignId) continue;
    totalScanned++;
    const title = formatTitleOrTag(rule.title);
    const content = formatNarrativeText(rule.content || '');
    if (title !== rule.title || content !== rule.content) {
      rule.title = title;
      rule.content = content;
      rule.updatedAt = now;
      rulesUpdated++;
    }
  }

  for (const camp of db.Campaign) {
    if (campaignId && camp.id !== campaignId) continue;
    totalScanned++;
    const summary = camp.summary ? formatNarrativeText(camp.summary) : null;
    const globalComp = camp.global_compendium ? formatNarrativeText(camp.global_compendium) : null;
    const desc = camp.description ? formatNarrativeText(camp.description) : null;
    if (
      (summary || '') !== (camp.summary || '') ||
      (globalComp || '') !== (camp.global_compendium || '') ||
      (desc || '') !== (camp.description || '')
    ) {
      camp.summary = summary;
      camp.global_compendium = globalComp;
      camp.description = desc;
      camp.updatedAt = now;
      campaignsUpdated++;
    }
  }

  for (const loc of db.WorldLocation) {
    if (campaignId && loc.campaignId !== campaignId) continue;
    totalScanned++;
    const details = loc.details ? formatNarrativeText(loc.details) : '';
    const atmosphere = loc.atmosphere ? formatNarrativeText(loc.atmosphere) : '';
    if (details !== (loc.details || '') || atmosphere !== (loc.atmosphere || '')) {
      loc.details = details;
      loc.atmosphere = atmosphere;
      loc.updatedAt = now;
      locationsUpdated++;
    }
  }

  const totalUpdated =
    loreUpdated + sessionsUpdated + arcsUpdated + rulesUpdated + campaignsUpdated + locationsUpdated;
  if (totalUpdated > 0) {
    await persist(['LoreEntry', 'Session', 'StoryArc', 'HomebrewRule', 'Campaign', 'WorldLocation']);
  }

  return actionResponse({
    success: true,
    loreUpdated,
    sessionsUpdated,
    arcsUpdated,
    rulesUpdated,
    campaignsUpdated,
    locationsUpdated,
    totalUpdated,
    totalScanned,
  });
}

export async function mobileRelinkImages() {
  await warmMobileAssetCache();
  const db = await getMobileDb();
  const assetsRes = await mobileListAssetsAction();
  const assetList = assetsRes.data || [];
  const lowerAssetMap = new Map<string, string>();
  for (const a of assetList) {
    if (a?.name) lowerAssetMap.set(String(a.name).toLowerCase(), String(a.name));
  }

  let relinkedCount = 0;
  const dirty = new Set<MobileTableName>();

  const resolveCanonicalAsset = (rawUrl?: string | null, fallbackName?: string | null): string | null => {
    if (rawUrl && typeof rawUrl === 'string') {
      const cleanUrl = rawUrl.trim();
      if (cleanUrl && !cleanUrl.startsWith('data:') && !cleanUrl.startsWith('blob:')) {
        const cleanPath = cleanUrl.split('?')[0].split('#')[0];
        const rawLeaf = cleanPath.split(/[\\/]/).pop() || '';
        let leaf = rawLeaf;
        try { leaf = decodeURIComponent(rawLeaf); } catch {}
        if (leaf) {
          const matchedName = lowerAssetMap.get(leaf.toLowerCase());
          if (matchedName) {
            const canonical = `/api/assets/${matchedName}`;
            if (cleanUrl !== canonical) return canonical;
            return null;
          }
        }
      }
    }

    if ((!rawUrl || !rawUrl.trim()) && fallbackName) {
      const clean = fallbackName.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (clean) {
        const match = assetList.find((a: any) =>
          String(a.name || '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(clean)
        );
        if (match?.name) return `/api/assets/${match.name}`;
      }
    }
    return null;
  };

  for (const pc of db.PlayerCharacter) {
    let pcChanged = false;
    const matchedMain = resolveCanonicalAsset(pc.imageUrl, pc.name);
    if (matchedMain) {
      pc.imageUrl = matchedMain;
      pcChanged = true;
    }
    const matchedThumb = resolveCanonicalAsset(pc.thumbnailUrl, pc.name);
    if (matchedThumb) {
      pc.thumbnailUrl = matchedThumb;
      pcChanged = true;
    } else if (!pc.thumbnailUrl && pc.imageUrl) {
      pc.thumbnailUrl = pc.imageUrl;
      pcChanged = true;
    }

    if (pc.sheetData && typeof pc.sheetData === 'string') {
      try {
        const parsed = JSON.parse(pc.sheetData);
        if (parsed && typeof parsed === 'object') {
          const currentPortrait = parsed?.appearance?.portraitUrl;
          const matchedPortrait = resolveCanonicalAsset(currentPortrait, pc.name);
          if (matchedPortrait) {
            if (!parsed.appearance || typeof parsed.appearance !== 'object') parsed.appearance = {};
            parsed.appearance.portraitUrl = matchedPortrait;
            if (!pc.imageUrl) pc.imageUrl = matchedPortrait;
            pc.sheetData = JSON.stringify(parsed);
            pcChanged = true;
          } else if (!currentPortrait && pc.imageUrl) {
            if (!parsed.appearance || typeof parsed.appearance !== 'object') parsed.appearance = {};
            parsed.appearance.portraitUrl = pc.imageUrl;
            pc.sheetData = JSON.stringify(parsed);
            pcChanged = true;
          }
        }
      } catch {}
    }

    if (pcChanged) {
      dirty.add('PlayerCharacter');
      relinkedCount++;
    }
  }

  for (const npc of db.Npc) {
    try {
      const details = typeof npc.details === 'string' ? JSON.parse(npc.details) : npc.details;
      if (details && typeof details === 'object') {
        const matched = resolveCanonicalAsset(details.imageUrl, npc.name);
        if (matched) {
          details.imageUrl = matched;
          npc.details = typeof npc.details === 'string' ? JSON.stringify(details) : details;
          dirty.add('Npc');
          relinkedCount++;
        }
      }
    } catch {}
  }

  for (const m of db.Monster) {
    const matchedImg = resolveCanonicalAsset(m.imageUrl, m.name);
    const matchedThumb = resolveCanonicalAsset(m.thumbnailUrl, m.name);
    if (matchedImg || matchedThumb) {
      if (matchedImg) m.imageUrl = matchedImg;
      if (matchedThumb) m.thumbnailUrl = matchedThumb;
      dirty.add('Monster');
      relinkedCount++;
    }
  }

  for (const it of db.MagicItem) {
    const matched = resolveCanonicalAsset(it.imageUrl, it.name);
    if (matched) {
      it.imageUrl = matched;
      dirty.add('MagicItem');
      relinkedCount++;
    }
  }

  if (dirty.size > 0) {
    await persist(Array.from(dirty));
  }
  return actionResponse({ relinkedCount });
}

export async function mobileSaveWeapon(weapon: any) {
  return mobileSaveMagicItem({
    ...weapon,
    type: weapon.type || 'Arma',
    rarity: weapon.rarity || 'Comune',
    cost: weapon.cost || 'N/D',
    damage: weapon.damage || '',
    weight: weapon.weight || '',
    mastery: weapon.mastery || '',
    description: weapon.properties
      ? `Proprietà: ${weapon.properties}${weapon.mastery ? ` • Padronanza: ${weapon.mastery}` : ''}${weapon.weight ? ` • Peso: ${weapon.weight}` : ''}${weapon.description ? `\n\n${weapon.description}` : ''}`
      : weapon.description || '',
    techType: weapon.techType || 'damage',
    target: weapon.target || 'system',
  });
}

export async function mobileSaveArmor(armor: any) {
  return mobileSaveMagicItem({
    ...armor,
    type: armor.type || 'Armatura',
    rarity: armor.rarity || 'Comune',
    cost: armor.cost || 'N/D',
    damage: armor.armorClass ? `CA ${armor.armorClass}` : '',
    weight: armor.weight || '',
    description: [
      armor.armorClass ? `CA: ${armor.armorClass}` : '',
      armor.strength ? `Forza: ${armor.strength}` : '',
      armor.stealth ? `Furtività: ${armor.stealth}` : '',
      armor.weight ? `Peso: ${armor.weight}` : '',
      armor.description || '',
    ]
      .filter(Boolean)
      .join('\n'),
    techType: armor.techType || 'defense',
    target: armor.target || 'system',
  });
}

export async function mobileSaveCustomMonster(monster: any) {
  return mobileSaveMonster(monster);
}

export async function mobileBulkImport(campaignId: string, data: any) {
  return mobileBulkSaveImportedContent({
    campaignId,
    items: data?.items || [],
    monsters: data?.monsters || [],
    spells: data?.spells || [],
    skills: data?.skills || [],
    rules: data?.rules || [],
  });
}

export async function mobileQuickSaveRewardAction(campaignId: string, name: string, description: string, sessionId?: string) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  const row = {
    id: makeUuid(),
    campaignId,
    sessionId: sessionId || null,
    name,
    description,
    createdAt: now,
    updatedAt: now,
  };
  db.Reward.push(row);
  await persist('Reward');
  return actionResponse({ success: true, ...row });
}

export const mobileLinkExistingQuestsToEntitiesAction = mobileLinkExistingQuestsToEntities;

export async function mobileImportSystemMonsterAction(monster: any) {
  return mobileSaveMonster({ ...monster, campaignId: 'system' });
}

export async function mobileImportSystemSpellAction(spell: any) {
  return mobileSaveSpell({ ...spell, campaignId: 'system' });
}

export async function mobileImportSystemItemAction(item: any) {
  return mobileSaveMagicItem({ ...item, campaignId: 'system' });
}

export async function mobileGetAllWorldLocationsAction(campaignId?: string) {
  const db = await getMobileDb();
  const locs = campaignId
    ? db.WorldLocation.filter((l) => l.campaignId === campaignId || l.campaignId === 'system')
    : db.WorldLocation;
  return actionResponse(locs);
}

export const mobileGetWorldLocationsAction = mobileGetAllWorldLocationsAction;

export async function mobileGetCampaignMapsAction(campaignId?: string, sessionId?: string) {
  const db = await getMobileDb();
  const list = Array.isArray(db.CampaignMap) ? db.CampaignMap : [];
  let maps = campaignId
    ? list.filter((m: any) => m.campaignId === campaignId || m.campaignId === 'system')
    : list;
  if (sessionId) {
    maps = maps.filter((m: any) => m.sessionId === sessionId);
  }
  const sorted = [...maps].sort((a: any, b: any) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return actionResponse(sorted);
}

export async function mobileSaveCampaignMapAction(data: any) {
  const db = await getMobileDb();
  if (!Array.isArray(db.CampaignMap)) db.CampaignMap = [];
  const id = data?.id || makeUuid();
  const now = new Date().toISOString();
  const idx = db.CampaignMap.findIndex((m: any) => m.id === id);
  const existing = idx > -1 ? db.CampaignMap[idx] : null;
  const resolvedSessionId =
    data?.sessionId !== undefined ? (data.sessionId || null) : (existing?.sessionId ?? null);
  const row = {
    id,
    campaignId: data?.campaignId || existing?.campaignId || 'system',
    sessionId: resolvedSessionId,
    title: String(data?.title || existing?.title || 'Mappa Senza Titolo').trim(),
    category: String(data?.category || existing?.category || 'Dungeon').trim(),
    width: Number.isFinite(Number(data?.width)) ? Math.max(400, Number(data.width)) : existing?.width || 1600,
    height: Number.isFinite(Number(data?.height)) ? Math.max(300, Number(data.height)) : existing?.height || 1120,
    projectData:
      typeof data?.projectData === 'string' ? data.projectData : JSON.stringify(data?.projectData || {}),
    thumbnailDataUrl: data?.thumbnailDataUrl ?? existing?.thumbnailDataUrl ?? null,
    createdAt: existing?.createdAt || data?.createdAt || now,
    updatedAt: now,
  };
  if (idx > -1) db.CampaignMap[idx] = row;
  else db.CampaignMap.unshift(row);
  await persist('CampaignMap');
  return actionResponse(row);
}

export async function mobileLinkCampaignMapToSessionAction(mapId: string, sessionId: string | null) {
  const db = await getMobileDb();
  if (!Array.isArray(db.CampaignMap)) db.CampaignMap = [];
  const row = db.CampaignMap.find((m: any) => m.id === mapId);
  if (row) {
    row.sessionId = sessionId || null;
    row.updatedAt = new Date().toISOString();
    await persist('CampaignMap');
  }
  return actionResponse(row || { success: true });
}

export async function mobileDeleteCampaignMapAction(id: string) {
  const db = await getMobileDb();
  db.CampaignMap = (db.CampaignMap || []).filter((m: any) => m.id !== id);
  await persist('CampaignMap');
  return actionResponse({ success: true });
}

export async function mobileGetCampaignNpcsAction(campaignId: string) {
  const db = await getMobileDb();
  const npcs = db.Npc.filter((n) => n.campaignId === campaignId);
  return actionResponse(npcs);
}

export async function mobileGetLoreVersionsAction(entryId: string) {
  const db = await getMobileDb();
  const versions = db.LoreVersion.filter((v) => v.entryId === entryId);
  return actionResponse(versions);
}

export async function mobileRollbackLoreVersionAction(versionId: string) {
  const db = await getMobileDb();
  const ver = db.LoreVersion.find((v) => v.id === versionId);
  if (!ver) return actionResponse(null, 'Versione Lore non trovata.');
  const entry = db.LoreEntry.find((l) => l.id === ver.entryId);
  if (entry) {
    entry.content = ver.content;
    entry.updatedAt = new Date().toISOString();
    await persist('LoreEntry');
  }
  return actionResponse({ success: true });
}

export async function mobileResetCampaignSystemAction(
  campaignId: string,
  targets: {
    npcs?: boolean;
    magicItems?: boolean;
    monsters?: boolean;
    spells?: boolean;
    skills?: boolean;
    shops?: boolean;
    locations?: boolean;
    combats?: boolean;
    lore?: boolean;
    rules?: boolean;
    sessions?: boolean;
    players?: boolean;
  }
) {
  const db = await getMobileDb();
  const counts: Record<string, number> = {};
  const dirty: MobileTableName[] = [];

  const wipeTable = (table: MobileTableName, predicate: (r: any) => boolean) => {
    const before = db[table].length;
    db[table] = db[table].filter((r) => !predicate(r));
    const removed = before - db[table].length;
    if (removed > 0) dirty.push(table);
    return removed;
  };

  if (targets.npcs) {
    counts.npcs = wipeTable('Npc', (r) => r.campaignId === campaignId || r.campaignId === 'system');
  }
  if (targets.magicItems) {
    const c1 = wipeTable('MagicItem', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    const c2 = wipeTable('PossessedItems', (r) => r.campaignId === campaignId);
    counts.magicItems = c1 + c2;
    const baseNames = getMobileAllRawItemNames().map((n) => normalizeCompendiumName(n));
    const existingDeleted = await readMobileSystemJson<string>('deleted-items.json', 'deletedItems');
    await writeMobileSystemJson(
      'deleted-items.json',
      'deletedItems',
      Array.from(new Set([...existingDeleted, ...baseNames]))
    );
  }
  if (targets.monsters) {
    counts.monsters = wipeTable('Monster', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    const baseNames = getMobileAllRawMonsterNames().map((n) => normalizeCompendiumName(n));
    const existingDeleted = await readMobileSystemJson<string>('deleted-monsters.json', 'deletedMonsters');
    await writeMobileSystemJson(
      'deleted-monsters.json',
      'deletedMonsters',
      Array.from(new Set([...existingDeleted, ...baseNames]))
    );
  }
  if (targets.spells) {
    counts.spells = wipeTable('CustomSpell', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    const baseNames = getMobileAllRawSpellNames().map((n) => normalizeCompendiumName(n));
    const existingDeleted = await readMobileSystemJson<string>('deleted-spells.json', 'deletedSpells');
    await writeMobileSystemJson(
      'deleted-spells.json',
      'deletedSpells',
      Array.from(new Set([...existingDeleted, ...baseNames]))
    );
  }
  if (targets.skills) {
    counts.skills = wipeTable('CustomSkill', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    const baseNames = getMobileAllRawSkillNames().map((n) => normalizeCompendiumName(n));
    const existingDeleted = await readMobileSystemJson<string>('deleted-skills.json', 'deletedSkills');
    await writeMobileSystemJson(
      'deleted-skills.json',
      'deletedSkills',
      Array.from(new Set([...existingDeleted, ...baseNames]))
    );
  }
  if (targets.shops) {
    counts.shops = wipeTable('Shop', (r) => r.campaignId === campaignId || r.campaignId === 'system');
  }
  if (targets.locations) {
    counts.locations = wipeTable('WorldLocation', (r) => r.campaignId === campaignId || r.campaignId === 'system');
  }
  if (targets.combats) {
    counts.combats = wipeTable('Combat', (r) => r.campaignId === campaignId || r.campaignId === 'system');
  }
  if (targets.lore) {
    const c1 = wipeTable('LoreEntry', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    const c2 = wipeTable('LoreVersion', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    counts.lore = c1 + c2;
  }
  if (targets.rules) {
    counts.rules = wipeTable('HomebrewRule', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    await writeMobileSystemJson('custom-rules.json', 'rules', []);
  }
  if (targets.sessions) {
    const c1 = wipeTable('Session', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    const c2 = wipeTable('StoryArc', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    const c3 = wipeTable('CharacterEvent', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    const c4 = wipeTable('Reward', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    counts.sessions = c1 + c2 + c3 + c4;
  }
  if (targets.players) {
    const c1 = wipeTable('PlayerCharacter', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    const c2 = wipeTable('CharacterBackpackItem', (r) => r.campaignId === campaignId || r.campaignId === 'system');
    counts.players = c1 + c2;
  }

  if (dirty.length > 0) await persist(dirty);
  return actionResponse({ success: true, counts });
}

export async function mobileGetCharacterBackpackItems(characterId: string) {
  const db = await getMobileDb();
  const list = (db.CharacterBackpackItem || [])
    .filter((b: any) => b.characterId === characterId && (Number(b.quantity) || 0) > 0)
    .sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return actionResponse(list);
}

export async function mobileSaveCharacterBackpackItem(item: any) {
  const db = await getMobileDb();
  if (!Array.isArray(db.CharacterBackpackItem)) db.CharacterBackpackItem = [];
  const id = item.id || makeUuid();
  const now = new Date().toISOString();
  const normalizedQty = Number.isFinite(Number(item.quantity)) ? Math.max(0, Number(item.quantity)) : 1;
  if (normalizedQty <= 0) {
    db.CharacterBackpackItem = (db.CharacterBackpackItem || []).filter((b: any) => b.id !== id);
    await persist('CharacterBackpackItem');
    return actionResponse({ id, success: true, deleted: true, item: null });
  }
  const idx = db.CharacterBackpackItem.findIndex((b: any) => b.id === id);
  const existing = idx > -1 ? db.CharacterBackpackItem[idx] : null;
  const previousName =
    (item.previousName && String(item.previousName).trim()) ||
    existing?.name ||
    undefined;
  const storageLocation = String(item.storageLocation ?? existing?.storageLocation ?? '').trim() || 'zaino';
  const row: CharacterBackpackItem = {
    id,
    campaignId: item.campaignId || existing?.campaignId || '',
    characterId: item.characterId || existing?.characterId || '',
    name: item.name || 'Oggetto',
    category: item.category || 'gear',
    rarity: item.rarity || null,
    quantity: normalizedQty,
    charges: item.charges ?? null,
    cost: item.cost || null,
    damage: item.damage || null,
    properties: item.properties || null,
    weight: item.weight || null,
    mastery: item.mastery || null,
    description: item.description || null,
    imageUrl: item.imageUrl || null,
    isEquipped: item.isEquipped ? 1 : 0,
    slot: item.slot || null,
    storageLocation,
    source: existing?.source || item.source || 'player_added',
    createdAt: existing?.createdAt || item.createdAt || now,
  };
  if (idx > -1) db.CharacterBackpackItem[idx] = row;
  else db.CharacterBackpackItem.unshift(row);

  let pcUpdated = false;
  if (row.characterId && Array.isArray(db.PlayerCharacter)) {
    const targetPc = db.PlayerCharacter.find((p) => p.id === row.characterId);
    if (targetPc?.sheetData) {
      try {
        const parsed = JSON.parse(targetPc.sheetData);
        if (parsed && typeof parsed === 'object') {
          const updatedSheet = propagateBackpackItemToSheetData(parsed, row, previousName);
          if (updatedSheet) {
            targetPc.sheetData = JSON.stringify(updatedSheet);
            if (typeof updatedSheet.armorClass === 'number' && Number.isFinite(updatedSheet.armorClass)) {
              targetPc.armorClass = String(updatedSheet.armorClass);
            }
            targetPc.updatedAt = now;
            pcUpdated = true;
          }
        }
      } catch {}
    }
  }

  await persist(pcUpdated ? ['CharacterBackpackItem', 'PlayerCharacter'] : 'CharacterBackpackItem');
  return actionResponse({ id, success: true, item: row });
}

export async function mobileDeleteCharacterBackpackItem(itemId: string) {
  const db = await getMobileDb();
  db.CharacterBackpackItem = (db.CharacterBackpackItem || []).filter((b: any) => b.id !== itemId);
  await persist('CharacterBackpackItem');
  return actionResponse({ success: true });
}

export async function mobileSendItemToCharacterBackpack(campaignId: string, characterId: string, item: any) {
  const db = await getMobileDb();
  if (!Array.isArray(db.CharacterBackpackItem)) db.CharacterBackpackItem = [];
  const id = makeUuid();
  const now = new Date().toISOString();
  const normalizedQty = Number.isFinite(Number(item.quantity)) ? Math.max(1, Number(item.quantity)) : 1;
  const storageLocation = String(item.storageLocation || '').trim() || 'zaino';
  const row: CharacterBackpackItem = {
    id,
    campaignId,
    characterId,
    name: item.name || 'Oggetto Inviato',
    category: item.category || 'gear',
    rarity: item.rarity || null,
    quantity: normalizedQty,
    charges: item.charges || null,
    cost: item.cost || null,
    damage: item.damage || null,
    properties: item.properties || null,
    weight: item.weight || null,
    mastery: item.mastery || null,
    description: item.description || '',
    imageUrl: item.imageUrl || null,
    isEquipped: 0,
    slot: null,
    storageLocation,
    source: 'master_sent',
    createdAt: now,
  };
  db.CharacterBackpackItem.unshift(row);
  await persist('CharacterBackpackItem');
  return actionResponse({ success: true, id });
}

export async function mobileApplyStarterKitToCharacter(
  campaignId: string,
  characterId: string,
  customItems?: Array<any>
) {
  const db = await getMobileDb();
  if (!Array.isArray(db.CharacterBackpackItem)) db.CharacterBackpackItem = [];
  const now = new Date().toISOString();
  const defaultStarterItems = [
    { name: 'Zaino da esploratore', category: 'gear', quantity: 1, weight: '2,5 kg', description: 'Include zaino, sacco a pelo, 10 giorni di razioni e borraccia.' },
    { name: 'Pozione di Guarigione', category: 'consumable', quantity: 2, rarity: 'Comune', charges: '2 usi', damage: '2d4+2', weight: '0,25 kg', description: 'Recupera punti ferita quando bevuta.' },
    { name: 'Torcia', category: 'consumable', quantity: 5, weight: '0,5 kg', description: 'Emana luce viva per 1 ora.' },
    { name: 'Corda di canapa (15m)', category: 'gear', quantity: 1, weight: '5 kg', description: 'Corda robusta per scalate o legature.' },
    { name: 'Razioni da viaggio (1 giorno)', category: 'consumable', quantity: 7, weight: '1 kg', description: 'Cibo conservato per i viaggi.' },
    { name: 'Frecce', category: 'gear', quantity: 20, weight: '0,05 kg', description: 'Scorta di frecce da caccia e combattimento.' },
  ];
  const starterItems = Array.isArray(customItems) && customItems.length > 0
    ? customItems.filter((it) => it && String(it.name || '').trim())
    : defaultStarterItems;

  if (starterItems.length === 0) {
    return actionResponse(null, 'Nessun oggetto valido selezionato per il kit iniziale.');
  }

  for (const item of starterItems) {
    db.CharacterBackpackItem.unshift({
      id: makeUuid(),
      campaignId,
      characterId,
      name: String(item.name).trim(),
      category: item.category || 'gear',
      rarity: item.rarity || null,
      quantity: Number.isFinite(Number(item.quantity)) ? Math.max(1, Number(item.quantity)) : 1,
      charges: item.charges || null,
      cost: item.cost || null,
      damage: item.damage || null,
      properties: item.properties || null,
      weight: item.weight || null,
      mastery: item.mastery || null,
      description: item.description || null,
      imageUrl: null,
      isEquipped: 0,
      slot: null,
      storageLocation: String(item.storageLocation || '').trim() || 'zaino',
      source: 'starter_kit',
      createdAt: now,
    });
  }
  await persist('CharacterBackpackItem');
  return actionResponse({ success: true, count: starterItems.length });
}

export async function mobileAssignQuestXpToCharacters(campaignId: string, awards: any[]) {
  const db = await getMobileDb();
  const now = new Date().toISOString();
  if (!Array.isArray(db.PlayerCharacter)) db.PlayerCharacter = [];

  for (const award of awards) {
    if (!award.pcId) continue;
    const pc = db.PlayerCharacter.find((p) => p.id === award.pcId);
    if (!pc) continue;

    const resolvedBefore = resolvePcLevelAndXp(pc);
    const oldLevel = resolvedBefore.level;
    const finalNewXp = Math.max(0, Number(award.totalNewXp) || 0);
    const finalNewLevel = Math.max(
      oldLevel,
      Number(award.newLevel) || getLevelFromXp(finalNewXp),
      getLevelFromXp(finalNewXp)
    );
    const didLevelUp = finalNewLevel > oldLevel;

    pc.experiencePoints = finalNewXp;
    pc.level = finalNewLevel;
    pc.updatedAt = now;

    let parsed: Record<string, any> = {};
    if (pc.sheetData) {
      try {
        parsed = JSON.parse(pc.sheetData) || {};
      } catch {
        parsed = {};
      }
    }
    if (!parsed.header || typeof parsed.header !== 'object') {
      parsed.header = {
        characterName: pc.name || '',
        species: pc.race || '',
        className: (pc.class || 'RANGER').toUpperCase(),
        specialization: pc.archetype || '',
        background: pc.background || '',
      };
    }
    parsed.header.xp = String(finalNewXp);
    parsed.header.level = finalNewLevel;
    parsed.proficiencyBonus = calcProficiencyBonus(finalNewLevel);
    if (parsed.hitDice && typeof parsed.hitDice === 'object') {
      parsed.hitDice.total = finalNewLevel;
    }

    if (didLevelUp) {
      const prevPendingFrom =
        parsed.pendingLevelUp && typeof parsed.pendingLevelUp.fromLevel === 'number'
          ? Math.min(parsed.pendingLevelUp.fromLevel, oldLevel)
          : oldLevel;
      parsed.pendingLevelUp = {
        fromLevel: prevPendingFrom,
        toLevel: finalNewLevel,
        updatedAt: now,
      };
    }

    pc.sheetData = JSON.stringify(parsed);
  }

  await persist('PlayerCharacter');
  const updatedPcs = db.PlayerCharacter.filter((p) => p.campaignId === campaignId);
  return actionResponse(updatedPcs);
}

// ============================================================
// SERVER <-> MOBILE MASTER SYNC HELPERS (LWW + PUSH/PULL)
// ============================================================
const MOBILE_SYNC_TABLES: MobileTableName[] = [
  'Campaign',
  'StoryArc',
  'Session',
  'MagicItem',
  'Monster',
  'SessionLoot',
  'Reward',
  'CharacterEvent',
  'PlayerCharacter',
  'CharacterBackpackItem',
  'Bastion',
  'CustomSpell',
  'CustomSkill',
  'PossessedItems',
  'LetterPreset',
  'Shop',
  'WorldLocation',
  'CampaignMap',
  'Npc',
  'Combat',
  'HomebrewRule',
  'LoreEntry',
  'LoreVersion',
  'SystemPrompt',
  'Device',
  'PlayerMessage',
  'AppSetting',
  'SystemSetting',
];

function isSensitiveSyncSettingKey(key: string): boolean {
  const low = String(key || '').trim().toLowerCase();
  if (!low) return true;
  if (low === 'gemini_api_key' || low === 'sync_master_secret') return true;
  if (low.startsWith('api_key_override_')) return true;
  if (low.startsWith('__sys_json:')) return true;
  return false;
}

function canonicalizeSyncRow(table: MobileTableName, row: Record<string, any>): Record<string, any> {
  const copy: Record<string, any> = { ...row };
  if ('imageUrl' in copy && typeof copy.imageUrl === 'string') {
    copy.imageUrl = mobileCanonicalizeAssetUrl(copy.imageUrl);
  }
  if ('thumbnailUrl' in copy && typeof copy.thumbnailUrl === 'string') {
    copy.thumbnailUrl = mobileCanonicalizeAssetUrl(copy.thumbnailUrl);
  }
  if (table === 'PlayerCharacter' && typeof copy.sheetData === 'string' && copy.sheetData.trim()) {
    try {
      const parsed = JSON.parse(copy.sheetData);
      if (parsed && typeof parsed === 'object' && parsed.appearance?.portraitUrl) {
        const canon = mobileCanonicalizeAssetUrl(parsed.appearance.portraitUrl);
        if (canon && canon !== parsed.appearance.portraitUrl) {
          parsed.appearance.portraitUrl = canon;
          copy.sheetData = JSON.stringify(parsed);
        }
      }
    } catch {}
  }
  if (table === 'Npc' && typeof copy.details === 'string' && copy.details.trim()) {
    try {
      const parsed = JSON.parse(copy.details);
      if (parsed && typeof parsed === 'object' && parsed.imageUrl) {
        const canon = mobileCanonicalizeAssetUrl(parsed.imageUrl);
        if (canon && canon !== parsed.imageUrl) {
          parsed.imageUrl = canon;
          copy.details = JSON.stringify(parsed);
        }
      }
    } catch {}
  }
  return copy;
}

function parseRowTimestampMs(row: any): number {
  if (!row || typeof row !== 'object') return 0;
  const candidate = row.updatedAt || row.last_active || row.createdAt || row.updated_at || row.created_at;
  if (!candidate) return 0;
  const ms = Date.parse(String(candidate));
  return Number.isFinite(ms) ? ms : 0;
}

function syncValuesEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if ((a === null || a === undefined || a === '') && (b === null || b === undefined || b === '')) return true;
  if ((a === 0 || a === false) && (b === 0 || b === false)) return true;
  if ((a === 1 || a === true) && (b === 1 || b === true)) return true;
  if (typeof a === 'object' && typeof b === 'object') {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return String(a) === String(b);
}

function syncRowsDiffer(localRow: Record<string, any>, incomingRow: Record<string, any>): boolean {
  if (!localRow || !incomingRow) return true;
  for (const key of Object.keys(incomingRow)) {
    if (!syncValuesEqual(localRow[key], incomingRow[key])) {
      return true;
    }
  }
  return false;
}

export async function mobileExportSyncPayload(): Promise<Record<string, any[]>> {
  const db = await getMobileDb();
  const out: Record<string, any[]> = {};
  for (const table of MOBILE_SYNC_TABLES) {
    const rows = Array.isArray(db[table]) ? db[table] : [];
    if (table === 'AppSetting' || table === 'SystemSetting') {
      out[table] = rows.filter((r) => r?.key && !isSensitiveSyncSettingKey(String(r.key)));
    } else {
      out[table] = rows.map((r) => canonicalizeSyncRow(table, r));
    }
  }
  return out;
}

export async function mobileApplyServerSyncPayload(
  incomingTables: Record<string, any[]>,
  mode: 'pull_overwrite' | 'merge' = 'merge'
): Promise<{
  inserted: number;
  updated: number;
  keptLocal: number;
  relinkedCount: number;
}> {
  const db = await getMobileDb();
  let inserted = 0;
  let updated = 0;
  let keptLocal = 0;
  const dirty = new Set<MobileTableName>();

  for (const table of MOBILE_SYNC_TABLES) {
    const incomingRaw = incomingTables?.[table];
    if (!Array.isArray(incomingRaw)) continue;

    const cleanIncoming = incomingRaw
      .filter((r) => r && typeof r === 'object')
      .map((r) => canonicalizeSyncRow(table, r));

    if (table === 'AppSetting' || table === 'SystemSetting') {
      const preserved = (db[table] || []).filter((r) => r?.key && isSensitiveSyncSettingKey(String(r.key)));
      if (mode === 'pull_overwrite') {
        const incomingSafe = cleanIncoming.filter((r) => r?.key && !isSensitiveSyncSettingKey(String(r.key)));
        db[table] = [...preserved, ...incomingSafe];
        inserted += incomingSafe.length;
        dirty.add(table);
      } else {
        const current = [...(db[table] || [])];
        let tableChanged = false;
        for (const row of cleanIncoming) {
          const key = String(row.key || '').trim();
          if (!key || isSensitiveSyncSettingKey(key)) continue;
          const idx = current.findIndex((r) => r.key === key);
          if (idx === -1) {
            current.push(row);
            inserted++;
            tableChanged = true;
          } else {
            const incomingTs = parseRowTimestampMs(row);
            const localTs = parseRowTimestampMs(current[idx]);
            if (incomingTs > localTs || (incomingTs === localTs && String(row.value ?? '') !== String(current[idx].value ?? ''))) {
              current[idx] = row;
              updated++;
              tableChanged = true;
            } else if (incomingTs < localTs) {
              keptLocal++;
            }
          }
        }
        if (tableChanged) {
          db[table] = current;
          dirty.add(table);
        }
      }
      continue;
    }

    if (table === 'SystemPrompt') {
      if (mode === 'pull_overwrite') {
        db.SystemPrompt = cleanIncoming;
        updated += cleanIncoming.length;
        dirty.add('SystemPrompt');
      } else {
        const current = [...(db.SystemPrompt || [])];
        let tableChanged = false;
        for (const row of cleanIncoming) {
          if (!row.slug) continue;
          const idx = current.findIndex((r) => r.slug === row.slug);
          if (idx === -1) {
            current.push(row);
            inserted++;
            tableChanged = true;
          } else {
            const incomingTs = parseRowTimestampMs(row);
            const localTs = parseRowTimestampMs(current[idx]);
            if (incomingTs > localTs) {
              current[idx] = row;
              updated++;
              tableChanged = true;
            } else if (incomingTs < localTs) {
              keptLocal++;
            }
          }
        }
        if (tableChanged) {
          db.SystemPrompt = current;
          dirty.add('SystemPrompt');
        }
      }
      continue;
    }

    if (table === 'SessionLoot') {
      if (mode === 'pull_overwrite') {
        db.SessionLoot = cleanIncoming;
        inserted += cleanIncoming.length;
        dirty.add('SessionLoot');
      } else {
        const current = [...(db.SessionLoot || [])];
        const existingKeys = new Set(current.map((r) => `${r.sessionId}::${r.entityId}`));
        let tableChanged = false;
        for (const row of cleanIncoming) {
          if (!row.sessionId || !row.entityId) continue;
          const key = `${row.sessionId}::${row.entityId}`;
          if (!existingKeys.has(key)) {
            current.push(row);
            existingKeys.add(key);
            inserted++;
            tableChanged = true;
          }
        }
        if (tableChanged) {
          db.SessionLoot = current;
          dirty.add('SessionLoot');
        }
      }
      continue;
    }

    if (table === 'PossessedItems') {
      if (mode === 'pull_overwrite') {
        db.PossessedItems = cleanIncoming;
        inserted += cleanIncoming.length;
        dirty.add('PossessedItems');
      } else {
        const current = [...(db.PossessedItems || [])];
        const existingKeys = new Set(current.map((r) => `${r.campaignId}::${r.itemName}`));
        let tableChanged = false;
        for (const row of cleanIncoming) {
          if (!row.campaignId || !row.itemName) continue;
          const key = `${row.campaignId}::${row.itemName}`;
          if (!existingKeys.has(key)) {
            current.push(row);
            existingKeys.add(key);
            inserted++;
            tableChanged = true;
          }
        }
        if (tableChanged) {
          db.PossessedItems = current;
          dirty.add('PossessedItems');
        }
      }
      continue;
    }

    if (mode === 'pull_overwrite' && table !== 'Device') {
      db[table] = cleanIncoming;
      inserted += cleanIncoming.length;
      dirty.add(table);
      continue;
    }

    // LWW Merge (anche per Device in entrambe le modalità per non perdere l'identità Master locale)
    const hasUniqueNameScope =
      table === 'MagicItem' ||
      table === 'Monster' ||
      table === 'CustomSpell' ||
      table === 'CustomSkill';

    const current = [...(db[table] || [])];
    let tableChanged = false;
    for (const row of cleanIncoming) {
      if (!row.id) continue;
      let idx = current.findIndex((r) => r.id === row.id);
      if (idx === -1 && hasUniqueNameScope && row.name && row.campaignId) {
        const nameLow = String(row.name).trim().toLowerCase();
        idx = current.findIndex(
          (r) => String(r.name || '').trim().toLowerCase() === nameLow && r.campaignId === row.campaignId
        );
      }
      if (idx === -1 && table === 'Bastion' && row.campaignId && row.playerCharacterId) {
        idx = current.findIndex(
          (r) => r.campaignId === row.campaignId && r.playerCharacterId === row.playerCharacterId
        );
      }
      if (idx === -1) {
        current.push(row);
        inserted++;
        tableChanged = true;
      } else {
        const incomingTs = parseRowTimestampMs(row);
        const localTs = parseRowTimestampMs(current[idx]);
        if (incomingTs > localTs || (incomingTs === localTs && syncRowsDiffer(current[idx], row))) {
          current[idx] = { ...current[idx], ...row, id: current[idx].id };
          updated++;
          tableChanged = true;
        } else if (incomingTs < localTs) {
          keptLocal++;
        }
      }
    }
    if (tableChanged) {
      db[table] = current;
      dirty.add(table);
    }
  }

  ensureSystemSeeds(db);

  // Preserva sempre il dispositivo locale in modalità Master se è stato scelto Master su questo dispositivo Android
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    const devId = localStorage.getItem('dnd_device_id');
    const devName = localStorage.getItem('dnd_device_name') || 'Master Android';
    const localWasPlayer = localStorage.getItem('dnd_master_is_player_mode') === 'true';
    if (devId && !localWasPlayer) {
      const now = new Date().toISOString();
      const existingDev = db.Device.find((d) => d.id === devId);
      if (existingDev) {
        if (existingDev.mode !== 'master' || existingDev.is_blocked) {
          existingDev.mode = 'master';
          existingDev.is_blocked = 0;
          existingDev.last_active = now;
          dirty.add('Device');
        }
      } else {
        db.Device.push({
          id: devId,
          name: devName,
          mode: 'master',
          blocked_views: '[]',
          blocked_npcs: '[]',
          blocked_locations: '[]',
          is_blocked: 0,
          last_active: now,
          campaignId: db.Campaign.find((c) => c.id !== 'system')?.id || null,
          ip_address: 'locale',
          network_name: 'Master Mobile',
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Capacitor',
          use_custom_views: 0,
        });
        dirty.add('Device');
      }
    }
  }

  if (dirty.size > 0) {
    await persist(Array.from(dirty));
  }
  const relinkRes = await mobileRelinkImages();
  return {
    inserted,
    updated,
    keptLocal,
    relinkedCount: relinkRes?.data?.relinkedCount || 0,
  };
}

// ============================================================
// BASTIONS (D&D 2024 DMG Chapter 8)
// ============================================================
function safeBastionParseArray<T>(raw: any, fallback: T[] = []): T[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function mapMobileBastionRow(row: any): Bastion {
  return {
    id: row.id,
    campaignId: row.campaignId,
    playerCharacterId: row.playerCharacterId,
    name: row.name,
    locationId: row.locationId || null,
    description: row.description || '',
    imageUrl: row.imageUrl || null,
    characterLevel: Number(row.characterLevel) || 5,
    hasDefensiveWalls: Boolean(row.hasDefensiveWalls),
    wallSquares: Number(row.wallSquares) || 0,
    armoryStocked: Boolean(row.armoryStocked),
    defendersCount: Number(row.defendersCount) || 0,
    facilities: safeBastionParseArray<BastionFacilityInstance>(row.facilitiesJson, []),
    basicFacilities: safeBastionParseArray<BastionBasicFacilityInstance>(row.basicFacilitiesJson, []),
    productionQueue: safeBastionParseArray<BastionProductionTask>(row.productionQueueJson, []),
    completedItems: safeBastionParseArray<BastionCompletedReward>(row.completedItemsJson, []),
    treasuryGp: Number(row.treasuryGp) || 0,
    currentDay: Number(row.currentDay) || 0,
    currentTurn: Number(row.currentTurn) || 0,
    missedTurns: Number(row.missedTurns) || 0,
    status: (row.status || 'active') as BastionStatus,
    eventLog: safeBastionParseArray<BastionLogEntry>(row.eventLogJson, []),
    notes: row.notes || '',
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function mobileGetBastions(campaignId: string) {
  const db = await getMobileDb();
  if (!campaignId) return actionResponse([]);
  const rows = (db.Bastion || [])
    .filter((b: any) => b.campaignId === campaignId)
    .sort((a: any, b: any) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return actionResponse(rows.map(mapMobileBastionRow));
}

export async function mobileSaveBastion(
  input: Partial<Bastion> & { campaignId: string; playerCharacterId: string; name: string }
) {
  const db = await getMobileDb();
  if (!Array.isArray(db.Bastion)) db.Bastion = [];

  const campaignId = String(input.campaignId || '').trim();
  const playerCharacterId = String(input.playerCharacterId || '').trim();
  const name = String(input.name || '').trim();

  if (!campaignId || !playerCharacterId || !name) {
    return actionResponse(null, 'Campagna, Personaggio Giocante e nome del Bastione sono obbligatori.');
  }

  const existing = input.id
    ? db.Bastion.find((b: any) => b.id === input.id)
    : db.Bastion.find(
        (b: any) => b.campaignId === campaignId && b.playerCharacterId === playerCharacterId
      );

  const now = new Date().toISOString();
  const id = existing?.id || input.id || `bastion_${makeUuid()}`;
  const facilities = Array.isArray(input.facilities)
    ? input.facilities
    : existing
      ? safeBastionParseArray<BastionFacilityInstance>(existing.facilitiesJson, [])
      : [];
  const basicFacilities = Array.isArray(input.basicFacilities)
    ? input.basicFacilities
    : existing
      ? safeBastionParseArray<BastionBasicFacilityInstance>(existing.basicFacilitiesJson, [])
      : getDefaultStarterBasicFacilities();
  const productionQueue = Array.isArray(input.productionQueue)
    ? input.productionQueue
    : existing
      ? safeBastionParseArray<BastionProductionTask>(existing.productionQueueJson, [])
      : [];
  const completedItems = Array.isArray(input.completedItems)
    ? input.completedItems.slice(0, 200)
    : existing
      ? safeBastionParseArray<BastionCompletedReward>(existing.completedItemsJson, [])
      : [];
  const eventLog = Array.isArray(input.eventLog)
    ? input.eventLog.slice(0, 150)
    : existing
      ? safeBastionParseArray<BastionLogEntry>(existing.eventLogJson, [])
      : [
          {
            id: `log_${makeUuid()}`,
            timestamp: now,
            turn: 0,
            day: 0,
            type: 'system' as const,
            title: 'Bastione Fondato',
            description: `Creato "${name}" con 2 strutture base gratuite iniziali (1 Angusta e 1 Spaziosa, regole D&D 2024).`,
          },
        ];

  const row = {
    id,
    campaignId,
    playerCharacterId,
    name,
    locationId: input.locationId ?? existing?.locationId ?? null,
    description: input.description ?? existing?.description ?? '',
    imageUrl: input.imageUrl ?? existing?.imageUrl ?? null,
    characterLevel: Math.max(1, Math.min(20, Number(input.characterLevel ?? existing?.characterLevel ?? 5))),
    hasDefensiveWalls: (input.hasDefensiveWalls ?? existing?.hasDefensiveWalls) ? 1 : 0,
    wallSquares: Math.max(0, Number(input.wallSquares ?? existing?.wallSquares ?? 0)),
    armoryStocked: (input.armoryStocked ?? existing?.armoryStocked) ? 1 : 0,
    defendersCount: Math.max(0, Number(input.defendersCount ?? existing?.defendersCount ?? 0)),
    facilitiesJson: JSON.stringify(facilities),
    basicFacilitiesJson: JSON.stringify(basicFacilities),
    productionQueueJson: JSON.stringify(productionQueue),
    completedItemsJson: JSON.stringify(completedItems),
    treasuryGp: Number(input.treasuryGp ?? existing?.treasuryGp ?? 0),
    currentDay: Math.max(0, Number(input.currentDay ?? existing?.currentDay ?? 0)),
    currentTurn: Math.max(0, Number(input.currentTurn ?? existing?.currentTurn ?? 0)),
    missedTurns: Math.max(0, Number(input.missedTurns ?? existing?.missedTurns ?? 0)),
    status: (input.status ?? existing?.status ?? 'active') as BastionStatus,
    eventLogJson: JSON.stringify(eventLog),
    notes: input.notes ?? existing?.notes ?? '',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  if (existing) Object.assign(existing, row);
  else db.Bastion.push(row);

  await persist('Bastion');
  return actionResponse(mapMobileBastionRow(row));
}

export async function mobileDeleteBastion(id: string) {
  const db = await getMobileDb();
  db.Bastion = (db.Bastion || []).filter((b: any) => b.id !== id);
  await persist('Bastion');
  return actionResponse({ id });
}

export async function mobileAdvanceBastionTurn(
  bastionId: string,
  mode: 'orders' | 'maintain',
  options?: {
    customRoll?: number;
    ordersByInstance?: Record<string, { order: BastionOrder; notes?: string }>;
  }
) {
  const db = await getMobileDb();
  const row = (db.Bastion || []).find((b: any) => b.id === bastionId);
  if (!row) return actionResponse(null, 'Bastione non trovato.');

  const bastion = mapMobileBastionRow(row);
  const nextTurn = bastion.currentTurn + 1;
  const nextDay = bastion.currentDay + BASTION_TURN_DAYS;
  const now = new Date().toISOString();

  let nextDefenders = bastion.defendersCount;
  let nextArmoryStocked = Boolean(bastion.armoryStocked);
  const nextMissedTurns = mode === 'maintain' ? bastion.missedTurns + 1 : 0;
  let nextStatus: BastionStatus = bastion.status;

  if (nextMissedTurns >= bastion.characterLevel && bastion.status === 'active') {
    nextStatus = 'abandoned';
  } else if (nextMissedTurns >= Math.max(2, Math.floor(bastion.characterLevel / 2)) && bastion.status === 'active') {
    nextStatus = 'neglected';
  } else if (mode === 'orders' && bastion.status === 'neglected') {
    nextStatus = 'active';
  }

  const updatedFacilities = bastion.facilities.map((fac) => {
    if (fac.status === 'damaged') {
      const left = (fac.damagedTurnsLeft ?? 1) - 1;
      if (left <= 0) {
        return { ...fac, status: 'active' as const, damagedTurnsLeft: 0 };
      }
      return { ...fac, damagedTurnsLeft: left };
    }
    if (mode === 'orders') {
      const assigned = options?.ordersByInstance?.[fac.instanceId];
      const chosenOrder = assigned?.order ?? fac.pendingOrder ?? null;
      if (chosenOrder) {
        return {
          ...fac,
          lastOrder: chosenOrder,
          lastOrderNotes: assigned?.notes || fac.lastOrderNotes || '',
          pendingOrder: null,
        };
      }
    }
    return fac;
  });

  const updatedBasicFacilities = bastion.basicFacilities.map((b) => {
    if ((b.underConstructionDaysLeft ?? 0) > 0) {
      return {
        ...b,
        underConstructionDaysLeft: Math.max(0, (b.underConstructionDaysLeft ?? 0) - BASTION_TURN_DAYS),
      };
    }
    return b;
  });

  const activeFacilityIds = new Set(
    updatedFacilities.filter((f) => f.status === 'active').map((f) => f.instanceId)
  );
  const remainingQueue: BastionProductionTask[] = [];
  const newlyCompleted: BastionCompletedReward[] = [];

  for (const task of bastion.productionQueue || []) {
    if (mode === 'orders' && activeFacilityIds.has(task.facilityInstanceId)) {
      const nextRemaining = Math.max(0, Number(task.remainingDays || 0) - BASTION_TURN_DAYS);
      if (nextRemaining <= 0) {
        newlyCompleted.push({
          id: `done_${makeUuid()}`,
          itemName: task.itemName,
          itemCategory: task.itemCategory || 'Artigianato Bastione',
          quantity: Math.max(1, Number(task.quantity) || 1),
          facilityName: task.facilityName,
          completedTurn: nextTurn,
          completedDay: nextDay,
          claimed: false,
          notes: task.notes,
          createdAt: now,
        });
      } else {
        remainingQueue.push({ ...task, remainingDays: nextRemaining });
      }
    } else {
      remainingQueue.push(task);
    }
  }

  const nextCompletedItems = [...newlyCompleted, ...(bastion.completedItems || [])].slice(0, 200);
  const newEntries: BastionLogEntry[] = [];

  if (newlyCompleted.length > 0) {
    newEntries.push({
      id: `log_${makeUuid()}`,
      timestamp: now,
      turn: nextTurn,
      day: nextDay,
      type: 'build',
      title: `Produzione Completata (${newlyCompleted.length})`,
      description: newlyCompleted
        .map((c) => `${c.itemName}${c.quantity > 1 ? ` ×${c.quantity}` : ''} (${c.facilityName})`)
        .join(' · '),
    });
  }

  if (mode === 'maintain') {
    const roll =
      options?.customRoll && options.customRoll >= 1 && options.customRoll <= 100
        ? Math.floor(options.customRoll)
        : Math.floor(Math.random() * 100) + 1;
    const evt = getBastionEventForRoll(roll);

    let attackSummary = '';
    let defendersDelta = 0;

    if (evt.id === 'attack') {
      const atk = rollAttackEvent({
        hasDefensiveWalls: Boolean(bastion.hasDefensiveWalls),
        armoryStocked: Boolean(bastion.armoryStocked),
      });
      const prevDef = nextDefenders;
      nextDefenders = Math.max(0, nextDefenders - atk.defendersLost);
      defendersDelta = nextDefenders - prevDef;
      if (nextArmoryStocked) nextArmoryStocked = false;
      attackSummary = ` Tiro Attacco ${atk.diceNotation}: [${atk.rolls.join(', ')}] → ${atk.defendersLost} Difensori persi${bastion.armoryStocked ? ' (Armeria esaurita)' : ''}.`;
      if (nextDefenders === 0 && updatedFacilities.length > 0) {
        const targetIdx = updatedFacilities.findIndex((f) => f.status === 'active');
        if (targetIdx !== -1) {
          updatedFacilities[targetIdx] = {
            ...updatedFacilities[targetIdx],
            status: 'damaged',
            damagedTurnsLeft: 1,
          };
          const def = getSpecialFacilityById(updatedFacilities[targetIdx].facilityId);
          attackSummary += ` Nessun Difensore rimasto: "${updatedFacilities[targetIdx].customName || def?.name || 'Struttura'}" danneggiata per 1 turno!`;
        }
      }
    }

    newEntries.push({
      id: `log_${makeUuid()}`,
      timestamp: now,
      turn: nextTurn,
      day: nextDay,
      type: evt.id === 'attack' ? 'attack' : 'maintain',
      title: `Turno #${nextTurn} — Manutenzione: ${evt.title}`,
      description: `${evt.summary}${attackSummary}`,
      details: evt.mechanics,
      roll,
      defendersDelta,
    });

    if (nextStatus === 'abandoned' && bastion.status !== 'abandoned') {
      newEntries.push({
        id: `log_${makeUuid()}`,
        timestamp: now,
        turn: nextTurn,
        day: nextDay,
        type: 'event',
        title: 'Bastione Trascurato e Abbandonato!',
        description: `Raggiunti ${nextMissedTurns} turni consecutivi senza ordini (pari al livello ${bastion.characterLevel} del PG): i dipendenti lasciano il Bastione secondo le regole DMG 2024.`,
      });
    }
  } else {
    const summaryParts = updatedFacilities
      .filter((f) => options?.ordersByInstance?.[f.instanceId] || f.lastOrder)
      .map((f) => {
        const def = getSpecialFacilityById(f.facilityId);
        const ord = options?.ordersByInstance?.[f.instanceId]?.order || f.lastOrder;
        return `${f.customName || def?.name || f.facilityId}: ${ord}`;
      });
    newEntries.push({
      id: `log_${makeUuid()}`,
      timestamp: now,
      turn: nextTurn,
      day: nextDay,
      type: 'turn',
      title: `Turno Bastione #${nextTurn} (+${BASTION_TURN_DAYS} gg)`,
      description:
        summaryParts.length > 0
          ? `Ordini impartiti: ${summaryParts.join(' · ')}`
          : 'Turno avanzato di 7 giorni con ordini alle strutture.',
    });
  }

  const nextLog = [...newEntries, ...bastion.eventLog].slice(0, 150);

  Object.assign(row, {
    defendersCount: nextDefenders,
    armoryStocked: nextArmoryStocked ? 1 : 0,
    facilitiesJson: JSON.stringify(updatedFacilities),
    basicFacilitiesJson: JSON.stringify(updatedBasicFacilities),
    productionQueueJson: JSON.stringify(remainingQueue),
    completedItemsJson: JSON.stringify(nextCompletedItems),
    currentDay: nextDay,
    currentTurn: nextTurn,
    missedTurns: nextMissedTurns,
    status: nextStatus,
    eventLogJson: JSON.stringify(nextLog),
    updatedAt: now,
  });

  await persist('Bastion');
  return actionResponse({
    bastion: mapMobileBastionRow(row),
    createdEntries: newEntries,
    completedItems: newlyCompleted,
  });
}

