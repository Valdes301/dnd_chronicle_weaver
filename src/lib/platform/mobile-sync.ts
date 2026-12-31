'use client';

import { triggerBootstrapReload } from './actions-adapter';
import {
  isPrivateLanOrLocalUrl,
  isPublicHttpsUrl,
  normalizeServerBaseUrl,
  platformHttpJson,
} from './http-client';

export type MasterServerSyncDirection = 'bidirectional' | 'push' | 'pull';

export interface MasterServerSyncConfig {
  serverUrl: string;
  localUrl: string;
  externalUrl: string;
  activeEndpoint?: 'local' | 'external';
  syncToken: string;
  autoSync: boolean;
  syncApiKeys?: boolean;
  lastSyncAt?: string;
  lastDirection?: MasterServerSyncDirection;
  lastSummary?: string;
}

export interface MasterServerSyncProgress {
  percent: number;
  phase:
    | 'connecting'
    | 'status'
    | 'uploading_assets'
    | 'pushing_db'
    | 'pulling_db'
    | 'downloading_assets'
    | 'saving_db'
    | 'done';
  label: string;
  detail?: string;
  current?: number;
  total?: number;
}

export interface MasterServerSyncResult {
  success: boolean;
  direction: MasterServerSyncDirection;
  activeEndpoint?: 'local' | 'external';
  usedUrl?: string;
  serverTime?: string;
  assetsUploaded: number;
  assetsDownloaded: number;
  recordsInserted: number;
  recordsUpdated: number;
  apiKeysSynced?: number;
  summary: string;
  error?: string;
  cloudflareAuthRequired?: boolean;
  cloudflareAuthUrl?: string;
}

const ALLOWED_SYNC_API_KEY_SLOTS = new Set([
  'GLOBAL',
  'STORY',
  'SUMMARY',
  'WORLD',
  'SHOPS',
  'EXTRACTION',
  'IMPORT',
]);

function buildSyncAuthHeaders(syncToken: string): Record<string, string> {
  return {
    'X-Sync-Token': syncToken,
    Authorization: `Bearer ${syncToken}`,
  };
}

const SYNC_CONFIG_STORAGE_KEY = 'dnd_master_server_sync_v1';

const SYSTEM_PRESET_NAMES = new Set([
  'hero-dnd-bg.jpg',
  'handout-background.jpg',
  'ancient-grimoire-bg.jpg',
  'tavern-board-bg.jpg',
  'card-background.jpg',
  'card-back-magie.jpg',
  'card-back-oggetti.jpg',
]);

const looksLikePrivateLanUrl = isPrivateLanOrLocalUrl;

function isDockerBridgeIpUrl(rawUrl: string): boolean {
  try {
    const u = new URL(normalizeServerBaseUrl(rawUrl));
    return /^172\.17\.\d{1,3}\.\d{1,3}$/.test(u.hostname);
  } catch {
    return false;
  }
}

function applyServerNetworkHint(
  network: any,
  currentLocal: string,
  currentExternal: string
): { localUrl: string; externalUrl: string; updated: boolean } {
  let nextLocal = normalizeServerBaseUrl(currentLocal);
  let nextExternal = normalizeServerBaseUrl(currentExternal);
  let updated = false;

  if (!network || typeof network !== 'object') {
    return { localUrl: nextLocal, externalUrl: nextExternal, updated };
  }

  const hintLocal = normalizeServerBaseUrl(String(network.localUrl || ''));
  if (
    hintLocal &&
    isPrivateLanOrLocalUrl(hintLocal) &&
    !isDockerBridgeIpUrl(hintLocal) &&
    hintLocal !== nextLocal
  ) {
    nextLocal = hintLocal;
    updated = true;
  }

  const hintExternal = normalizeServerBaseUrl(String(network.externalUrl || ''));
  if (hintExternal && isPublicHttpsUrl(hintExternal) && hintExternal !== nextExternal) {
    nextExternal = hintExternal;
    updated = true;
  }

  if (updated) {
    saveMasterServerSyncConfig({
      localUrl: nextLocal,
      externalUrl: nextExternal,
    });
  }
  return { localUrl: nextLocal, externalUrl: nextExternal, updated };
}

export function getMasterServerSyncConfig(): MasterServerSyncConfig {
  const empty: MasterServerSyncConfig = {
    serverUrl: '',
    localUrl: '',
    externalUrl: '',
    syncToken: '',
    autoSync: false,
    syncApiKeys: false,
  };
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return empty;
    const legacyServer = normalizeServerBaseUrl(String(parsed.serverUrl || ''));
    const localUrl = normalizeServerBaseUrl(
      String(parsed.localUrl || (legacyServer && looksLikePrivateLanUrl(legacyServer) ? legacyServer : ''))
    );
    const externalUrl = normalizeServerBaseUrl(
      String(parsed.externalUrl || (legacyServer && !looksLikePrivateLanUrl(legacyServer) ? legacyServer : ''))
    );
    return {
      serverUrl: legacyServer || localUrl || externalUrl,
      localUrl,
      externalUrl,
      activeEndpoint: parsed.activeEndpoint === 'local' || parsed.activeEndpoint === 'external' ? parsed.activeEndpoint : undefined,
      syncToken: String(parsed.syncToken || ''),
      autoSync: Boolean(parsed.autoSync),
      syncApiKeys: Boolean(parsed.syncApiKeys),
      lastSyncAt: parsed.lastSyncAt ? String(parsed.lastSyncAt) : undefined,
      lastDirection: parsed.lastDirection || undefined,
      lastSummary: parsed.lastSummary ? String(parsed.lastSummary) : undefined,
    };
  } catch {
    return empty;
  }
}

export function saveMasterServerSyncConfig(partial: Partial<MasterServerSyncConfig>): MasterServerSyncConfig {
  const current = getMasterServerSyncConfig();
  const nextLocal =
    partial.localUrl !== undefined ? normalizeServerBaseUrl(partial.localUrl) : current.localUrl;
  const nextExternal =
    partial.externalUrl !== undefined ? normalizeServerBaseUrl(partial.externalUrl) : current.externalUrl;
  const nextServer =
    partial.serverUrl !== undefined
      ? normalizeServerBaseUrl(partial.serverUrl)
      : nextLocal || nextExternal || current.serverUrl;

  const next: MasterServerSyncConfig = {
    ...current,
    ...partial,
    serverUrl: nextServer,
    localUrl: nextLocal,
    externalUrl: nextExternal,
    syncToken:
      partial.syncToken !== undefined ? partial.syncToken.trim() : current.syncToken,
  };
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    localStorage.setItem(SYNC_CONFIG_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('dnd-master-sync-config-changed', { detail: next }));
  }
  return next;
}

export function encodeServerSyncPairingPayload(
  localOrPrimaryUrl: string,
  syncToken: string,
  externalUrl?: string
): string {
  const cleanLocal = normalizeServerBaseUrl(localOrPrimaryUrl);
  const cleanExternal = normalizeServerBaseUrl(externalUrl || '');
  const primary = cleanExternal || cleanLocal;
  const cleanToken = (syncToken || '').trim();
  const params = new URLSearchParams();
  if (primary) params.set('url', primary);
  if (cleanLocal) params.set('lan', cleanLocal);
  if (cleanExternal) params.set('pub', cleanExternal);
  params.set('token', cleanToken);
  return `tessitore://sync?${params.toString()}`;
}

export function parseServerSyncPairingInput(raw: string): {
  serverUrl: string;
  localUrl: string;
  externalUrl: string;
  syncToken: string;
} | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed);
      const token = String(obj?.syncToken || obj?.token || '').trim();
      const lan = normalizeServerBaseUrl(String(obj?.localUrl || obj?.lan || ''));
      const pub = normalizeServerBaseUrl(String(obj?.externalUrl || obj?.pub || ''));
      const url = normalizeServerBaseUrl(String(obj?.serverUrl || obj?.url || ''));
      if (token && (lan || pub || url)) {
        return {
          serverUrl: lan || pub || url,
          localUrl: lan || (url && looksLikePrivateLanUrl(url) ? url : ''),
          externalUrl: pub || (url && !looksLikePrivateLanUrl(url) ? url : ''),
          syncToken: token,
        };
      }
    } catch {}
  }

  try {
    const normalized = trimmed.startsWith('tessitore://sync')
      ? trimmed.replace('tessitore://sync', 'https://pairing.local/sync')
      : trimmed;
    const u = new URL(normalized);
    const urlParam = normalizeServerBaseUrl(u.searchParams.get('url') || '');
    const lanParam = normalizeServerBaseUrl(u.searchParams.get('lan') || u.searchParams.get('local') || '');
    const pubParam = normalizeServerBaseUrl(u.searchParams.get('pub') || u.searchParams.get('ext') || '');
    const tokenParam = (u.searchParams.get('token') || '').trim();
    if (tokenParam && (lanParam || pubParam || urlParam)) {
      const resolvedLocal = lanParam || (urlParam && looksLikePrivateLanUrl(urlParam) ? urlParam : '');
      const resolvedExt = pubParam || (urlParam && !looksLikePrivateLanUrl(urlParam) ? urlParam : '');
      return {
        serverUrl: resolvedLocal || resolvedExt || urlParam,
        localUrl: resolvedLocal,
        externalUrl: resolvedExt,
        syncToken: tokenParam,
      };
    }
  } catch {}

  return null;
}

export async function resolveDualServerEndpoint(
  candidates: { localUrl?: string; externalUrl?: string; serverUrl?: string },
  options?: { syncToken?: string; probePath?: string; lanTimeoutMs?: number }
): Promise<{
  url: string;
  activeEndpoint: 'local' | 'external';
  probeStatus?: any;
  error?: string;
  cloudflareAuthRequired?: boolean;
  cloudflareAuthUrl?: string;
}> {
  const localUrl = normalizeServerBaseUrl(candidates.localUrl || '');
  const externalUrl = normalizeServerBaseUrl(candidates.externalUrl || '');
  const fallbackUrl = normalizeServerBaseUrl(candidates.serverUrl || '');

  const ordered: Array<{ url: string; kind: 'local' | 'external' }> = [];
  const seen = new Set<string>();
  const push = (url: string, kind: 'local' | 'external') => {
    if (!url || !/^https?:\/\//i.test(url) || seen.has(url)) return;
    seen.add(url);
    ordered.push({ url, kind });
  };

  if (localUrl) push(localUrl, 'local');
  if (externalUrl) push(externalUrl, 'external');
  if (fallbackUrl) {
    push(fallbackUrl, looksLikePrivateLanUrl(fallbackUrl) ? 'local' : 'external');
  }

  if (ordered.length === 0) {
    return {
      url: '',
      activeEndpoint: 'local',
      error: 'Inserisci almeno un indirizzo valido (LAN o Proxy (HTTPS)).',
    };
  }

  if (ordered.length === 1) {
    return { url: ordered[0].url, activeEndpoint: ordered[0].kind };
  }

  const probePath =
    options?.probePath ||
    (options?.syncToken ? '/api/sync?action=status' : '/api/bootstrap');
  const headers: Record<string, string> = options?.syncToken
    ? buildSyncAuthHeaders(options.syncToken)
    : {};

  // Prova prima il primo endpoint (LAN locale) con timeout rapido
  const primary = ordered[0];
  const lanTimeoutMs = options?.lanTimeoutMs ?? 2400;
  const primaryRes = await platformHttpJson<any>(`${primary.url}${probePath}`, {
    method: 'GET',
    headers,
    timeoutMs: primary.kind === 'local' ? lanTimeoutMs : 8000,
  });

  if (primaryRes.ok) {
    return {
      url: primary.url,
      activeEndpoint: primary.kind,
      probeStatus: primaryRes.data,
    };
  }

  // Fallback automatico sugli endpoint successivi (Proxy (HTTPS))
  for (let i = 1; i < ordered.length; i++) {
    const alt = ordered[i];
    const altRes = await platformHttpJson<any>(`${alt.url}${probePath}`, {
      method: 'GET',
      headers,
      timeoutMs: 12000,
    });
    if (altRes.ok) {
      return {
        url: alt.url,
        activeEndpoint: alt.kind,
        probeStatus: altRes.data,
      };
    }
    if (i === ordered.length - 1) {
      const altCfUrl = altRes.cloudflareAuthUrl || alt.url;
      const primaryCfUrl = primaryRes.cloudflareAuthUrl || primary.url;
      const altValidCf = Boolean(altRes.cloudflareAuthRequired && isPublicHttpsUrl(altCfUrl));
      const primaryValidCf = Boolean(primaryRes.cloudflareAuthRequired && isPublicHttpsUrl(primaryCfUrl));
      const cfSource = altValidCf ? altRes : primaryValidCf ? primaryRes : null;
      const resolvedCfUrl = altValidCf ? altCfUrl : primaryValidCf ? primaryCfUrl : '';

      const combinedError =
        primaryRes.error && altRes.error && primaryRes.error !== altRes.error
          ? `${primary.kind === 'local' ? 'LAN' : 'Proxy HTTPS'} (${primary.url}): ${primaryRes.error} | ${alt.kind === 'local' ? 'LAN' : 'Proxy HTTPS'} (${alt.url}): ${altRes.error}`
          : altRes.error || primaryRes.error || 'Server non raggiungibile né in LAN né su Proxy (HTTPS).';

      return {
        url: alt.url,
        activeEndpoint: alt.kind,
        error: cfSource?.error || combinedError,
        ...(cfSource && resolvedCfUrl
          ? {
              cloudflareAuthRequired: true,
              cloudflareAuthUrl: resolvedCfUrl,
            }
          : {}),
      };
    }
  }

  const singlePrimaryCfUrl = primaryRes.cloudflareAuthUrl || primary.url;
  const singlePrimaryValidCf = Boolean(
    primaryRes.cloudflareAuthRequired && isPublicHttpsUrl(singlePrimaryCfUrl)
  );
  return {
    url: primary.url,
    activeEndpoint: primary.kind,
    error: primaryRes.error || 'Server non raggiungibile.',
    ...(singlePrimaryValidCf
      ? {
          cloudflareAuthRequired: true,
          cloudflareAuthUrl: singlePrimaryCfUrl,
        }
      : {}),
  };
}

export async function testMasterServerSyncConnection(
  rawUrlOrDual: string | { localUrl?: string; externalUrl?: string; serverUrl?: string },
  rawToken: string
): Promise<{
  ok: boolean;
  error?: string;
  usedUrl?: string;
  activeEndpoint?: 'local' | 'external';
  serverTime?: string;
  campaigns?: Array<{ id: string; name: string; setting: string; updatedAt: string }>;
  assetsCount?: number;
  apiKeysCount?: number;
  configuredApiKeySlots?: string[];
  cloudflareAuthRequired?: boolean;
  cloudflareAuthUrl?: string;
}> {
  const syncToken = (rawToken || '').trim();
  if (!syncToken) {
    return { ok: false, error: 'Inserisci il Token di Sincronizzazione generato dal Server.' };
  }

  const candidates =
    typeof rawUrlOrDual === 'string' ? { serverUrl: rawUrlOrDual } : rawUrlOrDual;
  const resolved = await resolveDualServerEndpoint(candidates, {
    syncToken,
    probePath: '/api/sync?action=status',
  });

  if (!resolved.url || resolved.error) {
    return {
      ok: false,
      usedUrl: resolved.url,
      activeEndpoint: resolved.activeEndpoint,
      error: resolved.error || 'Connessione o token non validi.',
      ...(resolved.cloudflareAuthRequired &&
      isPublicHttpsUrl(resolved.cloudflareAuthUrl || resolved.url)
        ? {
            cloudflareAuthRequired: true,
            cloudflareAuthUrl: resolved.cloudflareAuthUrl || resolved.url,
          }
        : {}),
    };
  }

  if (resolved.probeStatus?.success) {
    if (resolved.probeStatus.network) {
      applyServerNetworkHint(
        resolved.probeStatus.network,
        candidates.localUrl || '',
        candidates.externalUrl || ''
      );
    }
    return {
      ok: true,
      usedUrl: resolved.url,
      activeEndpoint: resolved.activeEndpoint,
      serverTime: resolved.probeStatus.serverTime,
      campaigns: resolved.probeStatus.campaigns || [],
      assetsCount: resolved.probeStatus.assetsCount || 0,
      apiKeysCount: typeof resolved.probeStatus.apiKeysCount === 'number' ? resolved.probeStatus.apiKeysCount : undefined,
      configuredApiKeySlots: Array.isArray(resolved.probeStatus.configuredApiKeySlots)
        ? resolved.probeStatus.configuredApiKeySlots
        : undefined,
    };
  }

  const res = await platformHttpJson<any>(`${resolved.url}/api/sync?action=status`, {
    method: 'GET',
    headers: buildSyncAuthHeaders(syncToken),
    timeoutMs: 12000,
  });

  if (!res.ok || !res.data?.success) {
    return {
      ok: false,
      usedUrl: resolved.url,
      activeEndpoint: resolved.activeEndpoint,
      error: res.error || res.data?.error || 'Connessione o token non validi.',
      ...(res.cloudflareAuthRequired && isPublicHttpsUrl(res.cloudflareAuthUrl || resolved.url)
        ? {
            cloudflareAuthRequired: true,
            cloudflareAuthUrl: res.cloudflareAuthUrl || resolved.url,
          }
        : {}),
    };
  }

  if (res.data.network) {
    applyServerNetworkHint(res.data.network, candidates.localUrl || '', candidates.externalUrl || '');
  }

  return {
    ok: true,
    usedUrl: resolved.url,
    activeEndpoint: resolved.activeEndpoint,
    serverTime: res.data.serverTime,
    campaigns: res.data.campaigns || [],
    assetsCount: res.data.assetsCount || 0,
    apiKeysCount: typeof res.data.apiKeysCount === 'number' ? res.data.apiKeysCount : undefined,
    configuredApiKeySlots: Array.isArray(res.data.configuredApiKeySlots)
      ? res.data.configuredApiKeySlots
      : undefined,
  };
}

let activeSyncPromise: Promise<MasterServerSyncResult> | null = null;

export async function syncMasterWithServer(
  direction: MasterServerSyncDirection = 'bidirectional',
  overrideConfig?: {
    serverUrl?: string;
    localUrl?: string;
    externalUrl?: string;
    syncToken?: string;
    includeApiKeys?: boolean;
    silent?: boolean;
    onProgress?: (progress: MasterServerSyncProgress) => void;
  }
): Promise<MasterServerSyncResult> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  const reportProgress = (p: MasterServerSyncProgress) => {
    try {
      overrideConfig?.onProgress?.({
        ...p,
        percent: Math.max(0, Math.min(100, Math.round(p.percent))),
      });
    } catch {}
  };

  activeSyncPromise = (async () => {
    const saved = getMasterServerSyncConfig();
    const localUrl = normalizeServerBaseUrl(overrideConfig?.localUrl ?? saved.localUrl);
    const externalUrl = normalizeServerBaseUrl(overrideConfig?.externalUrl ?? saved.externalUrl);
    const fallbackUrl = normalizeServerBaseUrl(overrideConfig?.serverUrl ?? saved.serverUrl);
    const syncToken = (overrideConfig?.syncToken || saved.syncToken || '').trim();
    const shouldSyncApiKeys = Boolean(overrideConfig?.includeApiKeys ?? saved.syncApiKeys);

    if ((!localUrl && !externalUrl && !fallbackUrl) || !syncToken) {
      return {
        success: false,
        direction,
        assetsUploaded: 0,
        assetsDownloaded: 0,
        recordsInserted: 0,
        recordsUpdated: 0,
        summary: 'Configura prima almeno un URL Server (LAN o Proxy (HTTPS)) e il Token di Sincronizzazione.',
        error: 'Configurazione Server Sync mancante.',
      };
    }

    reportProgress({
      percent: 5,
      phase: 'connecting',
      label: 'Connessione al server in corso...',
      detail: 'Verifica canale attivo (LAN o Proxy HTTPS)',
    });

    const endpoint = await resolveDualServerEndpoint(
      { localUrl, externalUrl, serverUrl: fallbackUrl },
      { syncToken, probePath: '/api/sync?action=status' }
    );

    if (!endpoint.url || endpoint.error) {
      return {
        success: false,
        direction,
        activeEndpoint: endpoint.activeEndpoint,
        usedUrl: endpoint.url,
        assetsUploaded: 0,
        assetsDownloaded: 0,
        recordsInserted: 0,
        recordsUpdated: 0,
        summary: endpoint.error || 'Server non raggiungibile né su LAN né su Proxy (HTTPS).',
        error: endpoint.error || 'Server non raggiungibile.',
        ...(endpoint.cloudflareAuthRequired &&
        isPublicHttpsUrl(endpoint.cloudflareAuthUrl || endpoint.url)
          ? {
              cloudflareAuthRequired: true,
              cloudflareAuthUrl: endpoint.cloudflareAuthUrl || endpoint.url,
            }
          : {}),
      };
    }

    const baseUrl = endpoint.url;
    const authHeaders = buildSyncAuthHeaders(syncToken);
    let assetsUploaded = 0;
    let assetsDownloaded = 0;
    let recordsInserted = 0;
    let recordsUpdated = 0;
    let localRecordsInserted = 0;
    let localRecordsUpdated = 0;
    let relinkedCount = 0;
    let apiKeysSynced = 0;
    let receivedApiKeys: Record<string, unknown> | null = null;
    let convergedTables: Record<string, any[]> | null = null;
    let serverAssetsManifest: Array<{ name: string; size: number }> = [];
    let serverTime = new Date().toISOString();

    try {
      let statusData = endpoint.probeStatus;
      if (!statusData) {
        const statusRes = await platformHttpJson<any>(`${baseUrl}/api/sync?action=status`, {
          method: 'GET',
          headers: authHeaders,
          timeoutMs: 20000,
        });
        if (!statusRes.ok || !statusRes.data?.success) {
          return {
            success: false,
            direction,
            activeEndpoint: endpoint.activeEndpoint,
            usedUrl: baseUrl,
            assetsUploaded: 0,
            assetsDownloaded: 0,
            recordsInserted: 0,
            recordsUpdated: 0,
            summary: statusRes.error || statusRes.data?.error || 'Server non raggiungibile.',
            error: statusRes.error || statusRes.data?.error || 'Server non raggiungibile.',
            ...(statusRes.cloudflareAuthRequired &&
            isPublicHttpsUrl(statusRes.cloudflareAuthUrl || baseUrl)
              ? {
                  cloudflareAuthRequired: true,
                  cloudflareAuthUrl: statusRes.cloudflareAuthUrl || baseUrl,
                }
              : {}),
          };
        }
        statusData = statusRes.data;
      }

      const hintedNet = applyServerNetworkHint(statusData?.network, localUrl, externalUrl);

      reportProgress({
        percent: 12,
        phase: 'status',
        label: 'Lettura inventario dati e immagini...',
        detail: endpoint.activeEndpoint === 'local' ? 'Connesso via LAN Locale' : 'Connesso via Proxy (HTTPS)',
      });

      serverAssetsManifest = Array.isArray(statusData.assets) ? statusData.assets : [];
      const [
        { mobileGetAssetManifest, mobileGetAssetDataUrlByName, saveMobileBase64Asset },
        { mobileExportSyncPayload, mobileApplyServerSyncPayload },
      ] = await Promise.all([import('./mobile-assets'), import('./mobile-sqlite')]);
      const localAssets = await mobileGetAssetManifest();
      const serverAssetNamesLower = new Set(serverAssetsManifest.map((a) => String(a.name).toLowerCase()));
      const localAssetNamesLower = new Set(localAssets.map((a) => String(a.name).toLowerCase()));

      if (direction === 'push' || direction === 'bidirectional') {
        const toUpload = localAssets.filter((a) => !serverAssetNamesLower.has(a.name.toLowerCase()));
        const BATCH_SIZE = 4;
        const uploadEndPct = direction === 'push' ? 65 : 38;
        for (let i = 0; i < toUpload.length; i += BATCH_SIZE) {
          const slice = toUpload.slice(i, i + BATCH_SIZE);
          const doneCount = Math.min(i + slice.length, toUpload.length);
          reportProgress({
            percent: 15 + (i / Math.max(1, toUpload.length)) * (uploadEndPct - 15),
            phase: 'uploading_assets',
            label: 'Invio immagini al server...',
            detail: `${doneCount} / ${toUpload.length} (${slice[0]?.name || ''})`,
            current: doneCount,
            total: toUpload.length,
          });
          const batchPayload: Array<{ name: string; content: string }> = [];
          for (const item of slice) {
            const dataUrl = await mobileGetAssetDataUrlByName(item.name);
            if (dataUrl) {
              batchPayload.push({ name: item.name, content: dataUrl });
            }
          }
          if (batchPayload.length > 0) {
            const upRes = await platformHttpJson<any>(`${baseUrl}/api/sync/assets`, {
              method: 'POST',
              headers: authHeaders,
              body: { images: batchPayload },
              timeoutMs: 45000,
            });
            if (upRes.ok && Array.isArray(upRes.data?.saved)) {
              assetsUploaded += upRes.data.saved.length;
            }
          }
        }

        reportProgress({
          percent: direction === 'push' ? 75 : 44,
          phase: 'pushing_db',
          label: 'Invio database SQLite al server...',
          detail: direction === 'push' ? 'Caricamento campagne, schede e note' : 'Unione bidirezionale con il server',
        });

        const mobileTables = await mobileExportSyncPayload();
        const pushRes = await platformHttpJson<any>(`${baseUrl}/api/sync`, {
          method: 'POST',
          headers: authHeaders,
          body: {
            mode: direction === 'push' ? 'push_overwrite' : 'merge',
            tables: mobileTables,
            ...(shouldSyncApiKeys && direction === 'bidirectional' ? { includeApiKeys: true } : {}),
          },
          timeoutMs: 45000,
        });

        if (!pushRes.ok || !pushRes.data?.success) {
          return {
            success: false,
            direction,
            activeEndpoint: endpoint.activeEndpoint,
            usedUrl: baseUrl,
            assetsUploaded,
            assetsDownloaded: 0,
            recordsInserted: 0,
            recordsUpdated: 0,
            summary: pushRes.error || pushRes.data?.error || 'Errore invio dati al Server.',
            error: pushRes.error || pushRes.data?.error || 'Errore invio dati al Server.',
            ...(pushRes.cloudflareAuthRequired &&
            isPublicHttpsUrl(pushRes.cloudflareAuthUrl || baseUrl)
              ? {
                  cloudflareAuthRequired: true,
                  cloudflareAuthUrl: pushRes.cloudflareAuthUrl || baseUrl,
                }
              : {}),
          };
        }

        convergedTables = pushRes.data.tables || null;
        if (pushRes.data.apiKeys && typeof pushRes.data.apiKeys === 'object' && !Array.isArray(pushRes.data.apiKeys)) {
          receivedApiKeys = pushRes.data.apiKeys as Record<string, unknown>;
        }
        if (Array.isArray(pushRes.data.assets)) {
          serverAssetsManifest = pushRes.data.assets;
        }
        serverTime = pushRes.data.serverTime || serverTime;
        recordsInserted += Number(pushRes.data.stats?.inserted || 0);
        recordsUpdated += Number(pushRes.data.stats?.updated || 0);
      }

      if (direction === 'pull' || direction === 'bidirectional') {
        if (!convergedTables) {
          reportProgress({
            percent: 20,
            phase: 'pulling_db',
            label: 'Scaricamento campagne e dati dal server...',
            detail: 'Download tabelle SQLite in corso',
          });
          const pullUrl = `${baseUrl}/api/sync?action=pull${shouldSyncApiKeys ? '&includeApiKeys=1' : ''}`;
          const pullRes = await platformHttpJson<any>(pullUrl, {
            method: 'GET',
            headers: authHeaders,
            timeoutMs: 45000,
          });
          if (!pullRes.ok || !pullRes.data?.success) {
            return {
              success: false,
              direction,
              activeEndpoint: endpoint.activeEndpoint,
              usedUrl: baseUrl,
              assetsUploaded,
              assetsDownloaded: 0,
              recordsInserted,
              recordsUpdated,
              summary: pullRes.error || pullRes.data?.error || 'Errore scaricamento dati dal Server.',
              error: pullRes.error || pullRes.data?.error || 'Errore scaricamento dati dal Server.',
              ...(pullRes.cloudflareAuthRequired &&
              isPublicHttpsUrl(pullRes.cloudflareAuthUrl || baseUrl)
                ? {
                    cloudflareAuthRequired: true,
                    cloudflareAuthUrl: pullRes.cloudflareAuthUrl || baseUrl,
                  }
                : {}),
            };
          }
          convergedTables = pullRes.data.tables || null;
          if (pullRes.data.apiKeys && typeof pullRes.data.apiKeys === 'object' && !Array.isArray(pullRes.data.apiKeys)) {
            receivedApiKeys = pullRes.data.apiKeys as Record<string, unknown>;
          }
          if (Array.isArray(pullRes.data.assets)) {
            serverAssetsManifest = pullRes.data.assets;
          }
          serverTime = pullRes.data.serverTime || serverTime;
        }

        const assetsToDownload = serverAssetsManifest.filter(
          (a) =>
            !localAssetNamesLower.has(String(a.name).toLowerCase()) &&
            !SYSTEM_PRESET_NAMES.has(String(a.name).toLowerCase())
        );

        const dlStartPct = direction === 'pull' ? 32 : 52;
        const dlEndPct = 88;
        if (assetsToDownload.length === 0) {
          reportProgress({
            percent: dlEndPct,
            phase: 'downloading_assets',
            label: 'Controllo immagini completato',
            detail: 'Tutte le immagini sono già presenti in locale',
          });
        }

        for (let idx = 0; idx < assetsToDownload.length; idx++) {
          const assetMeta = assetsToDownload[idx];
          reportProgress({
            percent: dlStartPct + (idx / assetsToDownload.length) * (dlEndPct - dlStartPct),
            phase: 'downloading_assets',
            label: 'Scaricamento immagini dal server...',
            detail: `${idx + 1} / ${assetsToDownload.length} — ${assetMeta.name}`,
            current: idx + 1,
            total: assetsToDownload.length,
          });
          const assetRes = await platformHttpJson<any>(
            `${baseUrl}/api/sync/assets?name=${encodeURIComponent(assetMeta.name)}`,
            {
              method: 'GET',
              headers: authHeaders,
              timeoutMs: 25000,
            }
          );
          if (assetRes.ok && assetRes.data?.dataUrl) {
            const savedAsset = await saveMobileBase64Asset(
              assetRes.data.dataUrl,
              undefined,
              assetRes.data.name || assetMeta.name
            );
            if (savedAsset) assetsDownloaded++;
          }
        }

        if (convergedTables) {
          reportProgress({
            percent: 91,
            phase: 'saving_db',
            label: 'Salvataggio dati nel database locale...',
            detail: 'Scrittura SQLite e collegamento immagini',
          });
          const mergeMode = direction === 'pull' ? 'pull_overwrite' : 'merge';
          const applyRes = await mobileApplyServerSyncPayload(convergedTables, mergeMode);
          localRecordsInserted += applyRes.inserted;
          localRecordsUpdated += applyRes.updated;
          recordsInserted += applyRes.inserted;
          recordsUpdated += applyRes.updated;
          relinkedCount += applyRes.relinkedCount;
        }

        if (shouldSyncApiKeys && receivedApiKeys) {
          const {
            getExactSlotGeminiApiKey,
            setUserGeminiApiKey,
            validateGeminiApiKeyFormat,
          } = await import('./secure-key-store');
          for (const [rawSlot, rawKey] of Object.entries(receivedApiKeys)) {
            const slotKey = String(rawSlot || '').trim().toUpperCase();
            if (!ALLOWED_SYNC_API_KEY_SLOTS.has(slotKey)) continue;
            if (typeof rawKey !== 'string') continue;
            const validation = validateGeminiApiKeyFormat(rawKey);
            if (!validation.valid) continue;
            const existing = await getExactSlotGeminiApiKey(slotKey);
            if (existing === validation.cleanKey) continue;
            const saveRes = await setUserGeminiApiKey(validation.cleanKey, slotKey);
            if (saveRes.success) {
              apiKeysSynced++;
            }
          }
        }
      }

      const dirLabel =
        direction === 'push'
          ? 'Master → Server'
          : direction === 'pull'
            ? 'Server → Master'
            : 'Bidirezionale';
      const netTag = endpoint.activeEndpoint === 'local' ? 'LAN Locale' : 'Proxy (HTTPS)';
      const apiKeysTag =
        apiKeysSynced > 0
          ? `, ${apiKeysSynced} chiav${apiKeysSynced === 1 ? 'e' : 'i'} Gemini`
          : '';
      const summary = `${dirLabel} (${netTag}): +${recordsInserted} inseriti, ${recordsUpdated} aggiornati, ${assetsUploaded} img inviate, ${assetsDownloaded} img scaricate${apiKeysTag}.`;

      saveMasterServerSyncConfig({
        serverUrl: baseUrl,
        localUrl: hintedNet.localUrl,
        externalUrl: hintedNet.externalUrl,
        activeEndpoint: endpoint.activeEndpoint,
        syncToken,
        syncApiKeys: shouldSyncApiKeys,
        ...(direction === 'pull' ? { autoSync: true } : {}),
        lastSyncAt: new Date().toISOString(),
        lastDirection: direction,
        lastSummary: summary,
      });

      reportProgress({
        percent: 100,
        phase: 'done',
        label: 'Sincronizzazione completata!',
        detail: summary,
      });

      const hasAssetChanges = assetsDownloaded > 0 || relinkedCount > 0;
      const hasLocalChanges = localRecordsInserted > 0 || localRecordsUpdated > 0 || hasAssetChanges;
      if (typeof window !== 'undefined') {
        if (hasAssetChanges) {
          window.dispatchEvent(new CustomEvent('dnd-assets-updated'));
        }
        if (hasLocalChanges) {
          window.dispatchEvent(new CustomEvent('dnd-data-updated', { detail: { fromServerSync: true } }));
        }
      }
      if (hasLocalChanges && direction === 'pull') {
        triggerBootstrapReload();
      }

      return {
        success: true,
        direction,
        activeEndpoint: endpoint.activeEndpoint,
        usedUrl: baseUrl,
        serverTime,
        assetsUploaded,
        assetsDownloaded,
        recordsInserted,
        recordsUpdated,
        apiKeysSynced,
        summary,
      };
    } catch (err: any) {
      return {
        success: false,
        direction,
        assetsUploaded,
        assetsDownloaded,
        recordsInserted,
        recordsUpdated,
        summary: err?.message || 'Errore imprevisto durante la sincronizzazione.',
        error: err?.message || 'Errore imprevisto durante la sincronizzazione.',
      };
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}
