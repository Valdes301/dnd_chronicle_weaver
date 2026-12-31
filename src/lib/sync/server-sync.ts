import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import db, { dbPath, ensureSystemCampaignRow, getAppSetting, setAppSetting, setAppSettingStrict } from '@/lib/db';
import { getAssetDir } from '@/lib/actions/utils';
import { AI_SERVICE_DEFINITIONS, type ApiKeySlotId } from '@/lib/ai-services';
import { isValidGeminiKeyString, resolveServerSlotKey } from '@/ai/genai-client';

export const SYNC_SECRET_SETTING_KEY = 'sync_master_secret';
export const SERVER_LOCAL_URL_KEY = 'server_local_url';
export const SERVER_EXTERNAL_URL_KEY = 'server_external_url';
export const SERVER_LAST_CONTAINER_PORT_KEY = 'server_last_container_port';

const SYNC_TABLE_ORDER = [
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
  'CustomSpell',
  'CustomSkill',
  'PossessedItems',
  'LetterPreset',
  'Shop',
  'WorldLocation',
  'Bastion',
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
] as const;

export type SyncTableName = (typeof SYNC_TABLE_ORDER)[number];

const SENSITIVE_SETTING_EXACT = new Set([
  'gemini_api_key',
  'sync_master_secret',
  SERVER_LOCAL_URL_KEY,
  SERVER_EXTERNAL_URL_KEY,
  SERVER_LAST_CONTAINER_PORT_KEY,
]);

function isSensitiveSettingKey(key: string): boolean {
  const lower = String(key || '').trim().toLowerCase();
  if (!lower) return true;
  if (SENSITIVE_SETTING_EXACT.has(lower)) return true;
  if (lower.startsWith('api_key_override_')) return true;
  if (lower.startsWith('__sys_json:')) return true;
  return false;
}

function getEnvSyncSecret(): string {
  const raw = String(process.env.SYNC_MASTER_SECRET || '').trim();
  return raw.length >= 24 ? raw : '';
}

function persistSyncSecretOrThrow(secret: string): string {
  try {
    setAppSettingStrict(SYNC_SECRET_SETTING_KEY, secret);
    const readBack = (getAppSetting(SYNC_SECRET_SETTING_KEY) || '').trim();
    if (readBack !== secret) {
      throw new Error('verifica rilettura fallita');
    }
    return secret;
  } catch (err: any) {
    const detail = err?.message ? ` (${err.message})` : '';
    throw new Error(
      `Impossibile salvare il Token di sincronizzazione nel database SQLite "${dbPath}"${detail}. Verifica i permessi di scrittura della cartella /data del container Docker (non deve essere read-only).`
    );
  }
}

export function getOrCreateSyncSecret(): string {
  const envSecret = getEnvSyncSecret();
  if (envSecret) {
    return envSecret;
  }
  const existing = (getAppSetting(SYNC_SECRET_SETTING_KEY) || '').trim();
  if (existing && existing.length >= 24) {
    return existing;
  }
  const secret = crypto.randomBytes(24).toString('base64url');
  return persistSyncSecretOrThrow(secret);
}

export function regenerateSyncSecret(): string {
  if (getEnvSyncSecret()) {
    throw new Error(
      'Il Token di sincronizzazione è fissato tramite variabile ambiente SYNC_MASTER_SECRET nel container Docker. Modifica quella variabile per cambiarlo.'
    );
  }
  const secret = crypto.randomBytes(24).toString('base64url');
  return persistSyncSecretOrThrow(secret);
}

function normalizeServerUrlInput(raw?: string | null): string {
  const clean = String(raw || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (!/^https?:\/\//i.test(clean)) return '';
  const portSlashMatch = clean.match(/^(https?:\/\/)(\d{1,3}(?:\.\d{1,3}){3}|localhost|[^/:?#]+\.local)\/(\d{2,5})$/i);
  if (portSlashMatch) {
    const portNum = Number(portSlashMatch[3]);
    if (Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535) {
      return `${portSlashMatch[1]}${portSlashMatch[2]}:${portNum}`;
    }
  }
  return clean;
}

function isLocalhostHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

function isPrivateLanHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (!h || isLocalhostHostname(h)) return false;
  if (h.endsWith('.local')) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  const m172 = h.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (m172) {
    const oct = Number(m172[1]);
    return oct >= 16 && oct <= 31;
  }
  return false;
}

function isDockerBridgeUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return /^172\.17\.\d{1,3}\.\d{1,3}$/.test(u.hostname);
  } catch {
    return false;
  }
}

function isPrivateShareableOrigin(url: string): boolean {
  try {
    const u = new URL(url);
    return isPrivateLanHostname(u.hostname);
  } catch {
    return false;
  }
}

function isPublicHttpsOrigin(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return false;
    return !isLocalhostHostname(u.hostname) && !isPrivateLanHostname(u.hostname);
  } catch {
    return false;
  }
}

function getEffectiveContainerPort(): string {
  const raw = String(process.env.HOST_PORT || process.env.APP_PORT || process.env.PORT || '3000').trim();
  const parsed = Number(raw);
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
    return String(parsed);
  }
  return '3000';
}

function extractPortFromUrl(rawUrl?: string | null): string {
  const clean = normalizeServerUrlInput(rawUrl);
  if (!clean) return '';
  try {
    const u = new URL(clean);
    if (u.port) return u.port;
    return u.protocol === 'https:' ? '443' : '80';
  } catch {
    return '';
  }
}

function replaceUrlPort(rawUrl: string, newPort: string): string {
  const clean = normalizeServerUrlInput(rawUrl);
  const portClean = String(newPort || '').trim();
  if (!clean || !portClean) return clean;
  try {
    const u = new URL(clean);
    if ((u.protocol === 'http:' && portClean === '80') || (u.protocol === 'https:' && portClean === '443')) {
      u.port = '';
    } else {
      u.port = portClean;
    }
    return u.origin;
  } catch {
    return clean;
  }
}

export function detectServerLanUrls(
  port = getEffectiveContainerPort(),
  requestOrigin?: string
): string[] {
  const urls: string[] = [];
  const pushUnique = (u?: string) => {
    const clean = normalizeServerUrlInput(u);
    if (!clean || urls.includes(clean)) return;
    urls.push(clean);
  };

  const envLan = normalizeServerUrlInput(process.env.LAN_URL);
  if (envLan && isPrivateShareableOrigin(envLan)) {
    pushUnique(envLan);
  }

  const normalizedReq = normalizeServerUrlInput(requestOrigin);
  let effectivePort = port;
  if (normalizedReq) {
    try {
      const reqParsed = new URL(normalizedReq);
      const isLanReq = isPrivateShareableOrigin(normalizedReq) && !isDockerBridgeUrl(normalizedReq);
      const isLocalReq = isLocalhostHostname(reqParsed.hostname);
      if (isLanReq) {
        pushUnique(normalizedReq);
      }
      if ((isLanReq || isLocalReq) && reqParsed.port) {
        effectivePort = reqParsed.port;
      } else if (isLanReq && !reqParsed.port && reqParsed.protocol === 'http:') {
        // Solo se l'utente usa esplicitamente un IP LAN senza porta lasciamo invariato l'URL della richiesta,
        // ma per gli IP rilevati dal container preferiamo la porta attiva del container.
        effectivePort = port;
      }
    } catch {}
  }

  try {
    const nets = os.networkInterfaces();
    const candidates: Array<{ address: string; priority: number }> = [];
    for (const ifaceList of Object.values(nets)) {
      if (!ifaceList) continue;
      for (const iface of ifaceList) {
        if (!iface || iface.internal) continue;
        const isV4 = iface.family === 'IPv4' || (iface as any).family === 4;
        if (!isV4 || !iface.address) continue;
        if (iface.address.startsWith('169.254.')) continue;
        let priority = 3;
        if (iface.address.startsWith('192.168.')) priority = 0;
        else if (iface.address.startsWith('10.')) priority = 1;
        else if (/^172\.(1[6-9]|2\d|3[01])\./.test(iface.address)) {
          priority = iface.address.startsWith('172.17.') ? 4 : 2;
        }
        candidates.push({ address: iface.address, priority });
      }
    }
    candidates.sort((a, b) => a.priority - b.priority);
    const hasPreferredRealLan = urls.length > 0 || candidates.some((c) => c.priority < 4);
    const portSuffix = effectivePort && effectivePort !== '80' ? `:${effectivePort}` : '';
    for (const c of candidates) {
      if (c.priority === 4 && hasPreferredRealLan) {
        continue;
      }
      pushUnique(`http://${c.address}${portSuffix}`);
    }
  } catch {}
  return urls;
}

export function getServerEndpointConfig(
  requestOrigin?: string,
  options?: { persistDetectedPort?: boolean }
): {
  localUrl: string;
  externalUrl: string;
  detectedLanUrls: string[];
  containerPort: string;
  effectivePort: string;
  portChangedFromSaved: boolean;
} {
  const containerPort = getEffectiveContainerPort();
  const lastContainerPort = String(getAppSetting(SERVER_LAST_CONTAINER_PORT_KEY) || '').trim();
  const detectedLanUrls = detectServerLanUrls(containerPort, requestOrigin);
  const savedLocal = normalizeServerUrlInput(getAppSetting(SERVER_LOCAL_URL_KEY));
  const savedExternal = normalizeServerUrlInput(getAppSetting(SERVER_EXTERNAL_URL_KEY));
  const normalizedReq = normalizeServerUrlInput(requestOrigin);
  const envLan = normalizeServerUrlInput(process.env.LAN_URL);
  const envPublic = normalizeServerUrlInput(process.env.PUBLIC_URL || process.env.APP_URL);

  let reqIsLan = false;
  let reqIsLocalhost = false;
  let reqPort = '';
  if (normalizedReq) {
    try {
      const reqParsed = new URL(normalizedReq);
      reqIsLan = isPrivateShareableOrigin(normalizedReq) && !isDockerBridgeUrl(normalizedReq);
      reqIsLocalhost = isLocalhostHostname(reqParsed.hostname);
      reqPort = reqParsed.port || (reqParsed.protocol === 'https:' ? '443' : '80');
    } catch {}
  }

  const savedLocalPort = extractPortFromUrl(savedLocal);
  const containerPortChanged = Boolean(lastContainerPort && lastContainerPort !== containerPort);
  const effectivePort =
    envLan && isPrivateShareableOrigin(envLan)
      ? extractPortFromUrl(envLan) || containerPort
      : (reqIsLan || reqIsLocalhost) && reqPort
        ? reqPort
        : containerPortChanged
          ? containerPort
          : savedLocalPort || containerPort;

  const nonBridgeLan = detectedLanUrls.find((u) => !isDockerBridgeUrl(u)) || '';
  let localUrl = '';
  let shouldPersistLocal = false;
  let portChangedFromSaved = false;

  if (envLan && isPrivateShareableOrigin(envLan)) {
    localUrl = envLan;
  } else if (savedLocal && (!isDockerBridgeUrl(savedLocal) || !nonBridgeLan)) {
    if (reqIsLan && reqPort && reqPort !== savedLocalPort) {
      localUrl = replaceUrlPort(savedLocal, reqPort);
      shouldPersistLocal = true;
      portChangedFromSaved = true;
    } else if (reqIsLocalhost && reqPort && reqPort !== savedLocalPort) {
      localUrl = replaceUrlPort(savedLocal, reqPort);
      shouldPersistLocal = true;
      portChangedFromSaved = true;
    } else if (containerPortChanged) {
      localUrl = replaceUrlPort(savedLocal, containerPort);
      shouldPersistLocal = true;
      portChangedFromSaved = true;
    } else if (savedLocalPort === '80' && containerPort !== '80' && !reqIsLan) {
      localUrl = replaceUrlPort(savedLocal, containerPort);
      shouldPersistLocal = true;
      portChangedFromSaved = true;
    } else {
      localUrl = savedLocal;
    }
  } else {
    localUrl = nonBridgeLan || detectedLanUrls[0] || '';
    if (localUrl && !isDockerBridgeUrl(localUrl) && savedLocal !== localUrl) {
      shouldPersistLocal = true;
    }
  }

  if (options?.persistDetectedPort) {
    if (shouldPersistLocal && localUrl && isPrivateShareableOrigin(localUrl) && !isDockerBridgeUrl(localUrl)) {
      setAppSetting(SERVER_LOCAL_URL_KEY, localUrl);
    }
    if (lastContainerPort !== containerPort) {
      setAppSetting(SERVER_LAST_CONTAINER_PORT_KEY, containerPort);
    }
  }

  const externalUrl =
    (isPublicHttpsOrigin(savedExternal) ? savedExternal : '') ||
    (isPublicHttpsOrigin(envPublic) ? envPublic : '') ||
    (isPublicHttpsOrigin(normalizedReq) ? normalizedReq : '');

  return {
    localUrl,
    externalUrl,
    detectedLanUrls,
    containerPort,
    effectivePort,
    portChangedFromSaved,
  };
}

export function saveServerEndpointConfig(localUrl: string, externalUrl: string, requestOrigin?: string) {
  const cleanLocal = localUrl.trim() ? normalizeServerUrlInput(localUrl) : '';
  const cleanExternal = externalUrl.trim() ? normalizeServerUrlInput(externalUrl) : '';
  if (localUrl.trim() && !cleanLocal) {
    throw new Error('Indirizzo locale LAN non valido: deve iniziare con http:// o https://');
  }
  if (externalUrl.trim() && !cleanExternal) {
    throw new Error('Indirizzo esterno Cloudflare non valido: deve iniziare con http:// o https://');
  }
  setAppSetting(SERVER_LOCAL_URL_KEY, cleanLocal);
  setAppSetting(SERVER_EXTERNAL_URL_KEY, cleanExternal);
  setAppSetting(SERVER_LAST_CONTAINER_PORT_KEY, getEffectiveContainerPort());
  return getServerEndpointConfig(requestOrigin);
}

export function extractSyncTokenFromHeaders(headers: Headers): string {
  const direct = (headers.get('x-sync-token') || '').trim().replace(/^["']|["']$/g, '');
  if (direct) return direct;
  const auth = (headers.get('authorization') || '').trim();
  if (/^bearer\s+/i.test(auth)) {
    return auth.replace(/^bearer\s+/i, '').trim().replace(/^["']|["']$/g, '');
  }
  return '';
}

export function verifySyncToken(candidateToken: string): boolean {
  const candidate = (candidateToken || '').trim().replace(/^["']|["']$/g, '');
  if (!candidate) return false;
  const stored = getOrCreateSyncSecret();
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(stored, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function diagnoseSyncTokenFailure(candidateToken: string): string {
  const clean = (candidateToken || '').trim().replace(/^["']|["']$/g, '');
  if (!clean) {
    return 'Token di sincronizzazione mancante nella richiesta.';
  }
  if (/^TAV-/i.test(clean) || /^[A-Z2-7]{16,32}$/.test(clean)) {
    return 'Token non valido: sembra un codice/QR per Giocatori (Sezione 1 o 3). Usa il Token o QR della Sezione 4 (Sync Master Android ↔ Server).';
  }
  const envSecret = getEnvSyncSecret();
  const persisted = (getAppSetting(SYNC_SECRET_SETTING_KEY) || '').trim();
  if (!envSecret && !persisted) {
    return 'Il Server non riesce a leggere o salvare il Token di sincronizzazione nel database SQLite (permessi cartella /data o volume read-only?).';
  }
  const expectedLen = (envSecret || persisted).length;
  return `Token di sincronizzazione non valido o rigenerato sul Server (lunghezza ricevuta: ${clean.length}, attesa: ${expectedLen}). Verifica o riscansiona il Token dalla Sezione 4 del Server.`;
}

export function canonicalizeAssetReference(rawUrl?: string | null): string | null | undefined {
  if (rawUrl === null || rawUrl === undefined) return rawUrl;
  if (typeof rawUrl !== 'string') return rawUrl;
  const trimmed = rawUrl.trim();
  if (!trimmed) return trimmed;
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return trimmed;

  const isLocalAssetLike =
    trimmed.includes('/api/assets/') ||
    trimmed.includes('/_capacitor_file_/') ||
    trimmed.startsWith('assets/') ||
    trimmed.startsWith('/assets/');

  if (!isLocalAssetLike) return trimmed;

  const cleanPath = trimmed.split('?')[0].split('#')[0];
  const rawLeaf = cleanPath.split(/[\\/]/).pop() || '';
  if (!rawLeaf) return trimmed;
  let leaf = rawLeaf;
  try {
    leaf = decodeURIComponent(rawLeaf);
  } catch {}
  const safeLeaf = path.basename(leaf);
  if (!safeLeaf || safeLeaf === '.' || safeLeaf === '..') return trimmed;
  return `/api/assets/${safeLeaf}`;
}

function normalizeRowForSync(table: SyncTableName, row: Record<string, any>): Record<string, any> {
  const copy: Record<string, any> = { ...row };
  if ('imageUrl' in copy && typeof copy.imageUrl === 'string') {
    copy.imageUrl = canonicalizeAssetReference(copy.imageUrl);
  }
  if ('thumbnailUrl' in copy && typeof copy.thumbnailUrl === 'string') {
    copy.thumbnailUrl = canonicalizeAssetReference(copy.thumbnailUrl);
  }

  if (table === 'PlayerCharacter' && typeof copy.sheetData === 'string' && copy.sheetData.trim()) {
    try {
      const parsed = JSON.parse(copy.sheetData);
      if (parsed && typeof parsed === 'object' && parsed.appearance?.portraitUrl) {
        const canon = canonicalizeAssetReference(parsed.appearance.portraitUrl);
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
        const canon = canonicalizeAssetReference(parsed.imageUrl);
        if (canon && canon !== parsed.imageUrl) {
          parsed.imageUrl = canon;
          copy.details = JSON.stringify(parsed);
        }
      }
    } catch {}
  }

  return copy;
}

export interface ServerAssetMeta {
  name: string;
  size: number;
  mtimeMs: number;
}

export function listServerAssets(): ServerAssetMeta[] {
  const assetDir = getAssetDir();
  if (!fs.existsSync(assetDir)) return [];
  const entries = fs.readdirSync(assetDir, { withFileTypes: true });
  const result: ServerAssetMeta[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const full = path.resolve(assetDir, entry.name);
    if (!full.startsWith(assetDir + path.sep)) continue;
    try {
      const stat = fs.statSync(full);
      result.push({
        name: entry.name,
        size: stat.size,
        mtimeMs: Math.floor(stat.mtimeMs),
      });
    } catch {}
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}

function getMimeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.svg':
      return 'image/svg+xml';
    default:
      return 'image/jpeg';
  }
}

export function readServerAssetAsDataUrl(rawName: string): {
  name: string;
  dataUrl: string;
  size: number;
} | null {
  const assetDir = path.resolve(getAssetDir());
  const safeName = path.basename(String(rawName || '').trim());
  if (!safeName || safeName === '.' || safeName === '..' || safeName.includes('..')) {
    return null;
  }
  const resolved = path.resolve(assetDir, safeName);
  if (!resolved.startsWith(assetDir + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  const stat = fs.statSync(resolved);
  if (!stat.isFile() || stat.size > 15 * 1024 * 1024) {
    return null;
  }
  const buf = fs.readFileSync(resolved);
  const mime = getMimeFromFilename(safeName);
  return {
    name: safeName,
    dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
    size: stat.size,
  };
}

export function saveServerAssetsFromPayload(
  images: Array<{ name?: string; content?: string; dataUrl?: string }>
): { saved: string[]; skipped: number } {
  const assetDir = path.resolve(getAssetDir());
  const saved: string[] = [];
  let skipped = 0;

  for (const img of images) {
    if (!img || typeof img !== 'object') {
      skipped++;
      continue;
    }
    const rawContent = img.content || img.dataUrl || '';
    if (typeof rawContent !== 'string' || !rawContent.trim()) {
      skipped++;
      continue;
    }

    let base64Payload = rawContent.trim();
    let detectedExt = 'jpg';
    const dataUrlMatch = base64Payload.match(/^data:([^;]+);base64,(.+)$/i);
    if (dataUrlMatch && dataUrlMatch.length === 3) {
      const extMatch = dataUrlMatch[1].match(/\/(png|jpg|jpeg|webp|svg\+xml|svg|gif)/i);
      if (extMatch) {
        detectedExt = extMatch[1].toLowerCase() === 'svg+xml' ? 'svg' : extMatch[1].toLowerCase();
      }
      base64Payload = dataUrlMatch[2];
    }

    const buffer = Buffer.from(base64Payload, 'base64');
    if (buffer.length === 0 || buffer.length > 15 * 1024 * 1024) {
      skipped++;
      continue;
    }

    const rawLeaf = path.basename(String(img.name || '').trim()).replace(/[^\w.\-() ]+/g, '_');
    let filename = rawLeaf && rawLeaf !== '.' && rawLeaf !== '..'
      ? rawLeaf
      : `sync_${Date.now()}_${Math.floor(Math.random() * 1000)}.${detectedExt}`;
    if (!path.extname(filename)) {
      filename = `${filename}.${detectedExt}`;
    }

    const resolved = path.resolve(assetDir, filename);
    if (!resolved.startsWith(assetDir + path.sep)) {
      skipped++;
      continue;
    }

    fs.writeFileSync(resolved, buffer);
    saved.push(filename);
  }

  return { saved, skipped };
}

export function getServerSyncStatus(requestOrigin?: string) {
  const existingTables = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name)
  );
  const campaigns = existingTables.has('Campaign')
    ? (db
        .prepare("SELECT id, name, setting, updatedAt FROM Campaign WHERE id != 'system' ORDER BY updatedAt DESC")
        .all() as Array<{ id: string; name: string; setting: string; updatedAt: string }>)
    : [];

  const counts: Record<string, number> = {};
  for (const t of ['Campaign', 'Session', 'PlayerCharacter', 'Npc', 'WorldLocation', 'Bastion', 'MagicItem', 'Monster', 'LoreEntry']) {
    if (!existingTables.has(t)) continue;
    const row = db.prepare(`SELECT COUNT(*) as c FROM "${t}"`).get() as { c: number } | undefined;
    counts[t] = row?.c || 0;
  }

  const assets = listServerAssets();
  const network = getServerEndpointConfig(requestOrigin, { persistDetectedPort: true });
  const configuredApiKeySlots = getConfiguredServerApiKeySlots();
  return {
    serverTime: new Date().toISOString(),
    campaigns,
    counts,
    assetsCount: assets.length,
    assets,
    network,
    apiKeysCount: configuredApiKeySlots.length,
    configuredApiKeySlots,
  };
}

const SYNC_API_KEY_SLOTS: ApiKeySlotId[] = [
  'GLOBAL',
  ...AI_SERVICE_DEFINITIONS.map((def) => def.id),
];

export function exportServerGeminiApiKeys(): Partial<Record<ApiKeySlotId, string>> {
  const exported: Partial<Record<ApiKeySlotId, string>> = {};
  for (const slot of SYNC_API_KEY_SLOTS) {
    const resolved = resolveServerSlotKey(slot);
    if (
      resolved.ownConfigured &&
      resolved.source !== 'global_fallback' &&
      resolved.source !== 'disabled' &&
      resolved.key &&
      isValidGeminiKeyString(resolved.key)
    ) {
      exported[slot] = resolved.key.trim();
    }
  }
  return exported;
}

export function getConfiguredServerApiKeySlots(): ApiKeySlotId[] {
  return Object.keys(exportServerGeminiApiKeys()) as ApiKeySlotId[];
}

export function exportServerSyncPayload(): Record<string, any[]> {
  const existingTables = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name)
  );

  const tables: Record<string, any[]> = {};
  for (const table of SYNC_TABLE_ORDER) {
    if (!existingTables.has(table)) {
      tables[table] = [];
      continue;
    }
    const rawRows = db.prepare(`SELECT * FROM "${table}"`).all() as Record<string, any>[];
    if (table === 'AppSetting' || table === 'SystemSetting') {
      tables[table] = rawRows.filter((r) => r?.key && !isSensitiveSettingKey(String(r.key)));
    } else {
      tables[table] = rawRows.map((r) => normalizeRowForSync(table, r));
    }
  }
  return tables;
}

function parseSyncTimestamp(row: any): number {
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

export interface ServerSyncMergeStats {
  mode: 'push_overwrite' | 'merge';
  inserted: number;
  updated: number;
  keptServer: number;
}

export function applyClientSyncToServer(
  incomingTables: Record<string, any[]>,
  mode: 'push_overwrite' | 'merge' = 'merge'
): {
  stats: ServerSyncMergeStats;
  tables: Record<string, any[]>;
  assets: ServerAssetMeta[];
  serverTime: string;
} {
  const existingTables = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name)
  );

  const stats: ServerSyncMergeStats = {
    mode,
    inserted: 0,
    updated: 0,
    keptServer: 0,
  };

  db.exec('PRAGMA foreign_keys = OFF');
  try {
    db.transaction(() => {
      for (const table of SYNC_TABLE_ORDER) {
        if (!existingTables.has(table)) continue;
        const incomingRowsRaw = incomingTables?.[table];
        if (!Array.isArray(incomingRowsRaw)) continue;

        const colInfo = db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
        const validCols = colInfo.map((c) => c.name);
        if (validCols.length === 0) continue;

        const cleanRows = incomingRowsRaw
          .filter((r) => r && typeof r === 'object')
          .map((r) => normalizeRowForSync(table, r));

        if (mode === 'push_overwrite') {
          if (table === 'AppSetting' || table === 'SystemSetting') {
            db.prepare(
              `DELETE FROM "${table}" WHERE key NOT IN (?, ?, ?, ?, 'gemini_api_key') AND key NOT LIKE 'api_key_override_%' AND key NOT LIKE '__sys_json:%'`
            ).run(
              SYNC_SECRET_SETTING_KEY,
              SERVER_LOCAL_URL_KEY,
              SERVER_EXTERNAL_URL_KEY,
              SERVER_LAST_CONTAINER_PORT_KEY
            );
          } else if (table === 'Device') {
            // Non cancellare eventuali record Device di altri client se non necessario, ma aggiorna/unisci
          } else {
            db.prepare(`DELETE FROM "${table}"`).run();
          }
        }

        // Handle special key tables
        if (table === 'AppSetting' || table === 'SystemSetting') {
          const selectStmt = db.prepare(`SELECT key, value, updatedAt FROM "${table}" WHERE key = ?`);
          const upsertStmt = db.prepare(
            `INSERT INTO "${table}" (key, value, updatedAt) VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt`
          );

          for (const row of cleanRows) {
            const key = String(row.key || '').trim();
            if (!key || isSensitiveSettingKey(key)) continue;
            const existing = selectStmt.get(key) as any;
            if (!existing) {
              upsertStmt.run(key, String(row.value ?? ''), row.updatedAt || new Date().toISOString());
              stats.inserted++;
            } else {
              const incomingTs = parseSyncTimestamp(row);
              const existingTs = parseSyncTimestamp(existing);
              const incomingVal = String(row.value ?? '');
              const existingVal = String(existing.value ?? '');
              if (mode === 'push_overwrite' || incomingTs > existingTs || (incomingTs === existingTs && incomingVal !== existingVal)) {
                upsertStmt.run(key, incomingVal, row.updatedAt || new Date().toISOString());
                stats.updated++;
              } else if (incomingTs < existingTs) {
                stats.keptServer++;
              }
            }
          }
          continue;
        }

        if (table === 'SystemPrompt') {
          const selectStmt = db.prepare('SELECT * FROM SystemPrompt WHERE slug = ?');
          const upsertCols = validCols.filter((c) => cleanRows.some((r) => r[c] !== undefined));
          for (const row of cleanRows) {
            const slug = String(row.slug || '').trim();
            if (!slug) continue;
            const existing = selectStmt.get(slug) as any;
            if (!existing || mode === 'push_overwrite' || parseSyncTimestamp(row) > parseSyncTimestamp(existing)) {
              const rowCols = validCols.filter((c) => row[c] !== undefined);
              if (rowCols.length === 0) continue;
              const placeholders = rowCols.map(() => '?').join(',');
              const vals = rowCols.map((c) => {
                const v = row[c];
                return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
              });
              db.prepare(`INSERT OR REPLACE INTO "SystemPrompt" (${rowCols.map((c) => `"${c}"`).join(',')}) VALUES (${placeholders})`).run(...vals);
              if (existing) stats.updated++;
              else stats.inserted++;
            } else {
              stats.keptServer++;
            }
          }
          void upsertCols;
          continue;
        }

        if (table === 'SessionLoot') {
          const ins = db.prepare('INSERT OR IGNORE INTO SessionLoot (sessionId, entityId, entityType) VALUES (?, ?, ?)');
          for (const row of cleanRows) {
            if (!row.sessionId || !row.entityId) continue;
            const res = ins.run(String(row.sessionId), String(row.entityId), String(row.entityType || 'MagicItem'));
            if (res.changes > 0) stats.inserted++;
          }
          continue;
        }

        if (table === 'PossessedItems') {
          const ins = db.prepare('INSERT OR IGNORE INTO PossessedItems (campaignId, itemName) VALUES (?, ?)');
          for (const row of cleanRows) {
            if (!row.campaignId || !row.itemName) continue;
            const res = ins.run(String(row.campaignId), String(row.itemName));
            if (res.changes > 0) stats.inserted++;
          }
          continue;
        }

        // Standard primary-key tables ('id')
        const hasUniqueNameScope =
          table === 'MagicItem' ||
          table === 'Monster' ||
          table === 'CustomSpell' ||
          table === 'CustomSkill';

        const selectById = db.prepare(`SELECT * FROM "${table}" WHERE id = ?`);
        const selectByNameCamp = hasUniqueNameScope
          ? db.prepare(`SELECT * FROM "${table}" WHERE name = ? AND campaignId = ?`)
          : null;
        const selectBastionByCampPc =
          table === 'Bastion'
            ? db.prepare('SELECT * FROM "Bastion" WHERE campaignId = ? AND playerCharacterId = ?')
            : null;

        for (const row of cleanRows) {
          const rowId = row.id ? String(row.id) : '';
          if (!rowId) continue;

          let existing = selectById.get(rowId) as Record<string, any> | undefined;
          let matchedByComposite = false;
          if (!existing && selectByNameCamp && row.name && row.campaignId) {
            existing = selectByNameCamp.get(String(row.name), String(row.campaignId)) as Record<string, any> | undefined;
            if (existing) matchedByComposite = true;
          } else if (!existing && selectBastionByCampPc && row.campaignId && row.playerCharacterId) {
            existing = selectBastionByCampPc.get(String(row.campaignId), String(row.playerCharacterId)) as Record<string, any> | undefined;
            if (existing) matchedByComposite = true;
          }

          const effectiveRow = matchedByComposite && existing ? { ...row, id: existing.id } : row;
          if (existing && mode === 'merge') {
            const incomingTs = parseSyncTimestamp(row);
            const serverTs = parseSyncTimestamp(existing);
            if (incomingTs < serverTs) {
              stats.keptServer++;
              continue;
            }
            if (incomingTs === serverTs && !syncRowsDiffer(existing, effectiveRow)) {
              continue;
            }
          }

          const colsToWrite = validCols.filter((c) => effectiveRow[c] !== undefined);
          if (colsToWrite.length === 0) continue;

          const colSql = colsToWrite.map((c) => `"${c}"`).join(',');
          const placeholderSql = colsToWrite.map(() => '?').join(',');
          const values = colsToWrite.map((c) => {
            const v = effectiveRow[c];
            if (typeof v === 'boolean') return v ? 1 : 0;
            if (v !== null && typeof v === 'object') return JSON.stringify(v);
            return v;
          });

          if (hasUniqueNameScope && existing && !matchedByComposite) {
            db.prepare(`DELETE FROM "${table}" WHERE name = ? AND campaignId = ? AND id != ?`).run(
              String(effectiveRow.name || ''),
              String(effectiveRow.campaignId || ''),
              String(effectiveRow.id)
            );
          }
          if (table === 'Bastion' && effectiveRow.campaignId && effectiveRow.playerCharacterId) {
            db.prepare('DELETE FROM "Bastion" WHERE campaignId = ? AND playerCharacterId = ? AND id != ?').run(
              String(effectiveRow.campaignId),
              String(effectiveRow.playerCharacterId),
              String(effectiveRow.id)
            );
          }

          db.prepare(`INSERT OR REPLACE INTO "${table}" (${colSql}) VALUES (${placeholderSql})`).run(...values);
          if (existing) stats.updated++;
          else stats.inserted++;
        }
      }

      ensureSystemCampaignRow();
    })();
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }

  return {
    stats,
    tables: exportServerSyncPayload(),
    assets: listServerAssets(),
    serverTime: new Date().toISOString(),
  };
}
