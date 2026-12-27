export interface RawGeminiModel {
  name?: string;
  version?: string;
  displayName?: string;
  description?: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  supportedGenerationMethods?: string[];
}

export interface DiscoveredAiModel {
  id: string;
  displayName: string;
  description: string;
  inputTokenLimit?: number;
  outputTokenLimit?: number;
  version?: string;
  badge: string;
  badgeVariant: 'default' | 'secondary' | 'outline' | 'destructive';
  category: 'recommended' | 'current' | 'pointer' | 'custom';
  isPreview: boolean;
  isNewerThanCurrent: boolean;
  isDismissed: boolean;
}

export interface AiModelIntegrationInput {
  id: string;
  label?: string;
  description?: string;
  badge?: string;
  badgeVariant?: 'default' | 'secondary' | 'outline' | 'destructive';
  category?: 'recommended' | 'current' | 'pointer' | 'legacy' | 'custom' | 'text' | 'vision' | 'fast' | 'pro';
}

export interface ModelDiscoveryOptions {
  includePreview?: boolean;
  includeDismissed?: boolean;
}

export interface ModelVersionRank {
  major: number;
  minor: number;
  tier: number;
}

export function cleanGeminiModelId(rawId?: string | null): string {
  if (!rawId) return '';
  return String(rawId)
    .trim()
    .replace(/^models\//i, '')
    .replace(/^googleai\//i, '')
    .trim();
}

export function isDeprecatedOrExcludedGeminiId(rawId?: string | null): boolean {
  const lower = cleanGeminiModelId(rawId).toLowerCase();
  if (!lower) return true;

  // Modelli legacy / dismessi o non compatibili con generateContent testuale
  if (
    lower.includes('gemini-1.0') ||
    lower.includes('gemini-1.5') ||
    lower.includes('gemini-2.0') ||
    lower === 'gemini-pro' ||
    lower === 'gemini-pro-vision' ||
    lower.includes('lyria-realtime-exp')
  ) {
    return true;
  }

  // Escludi utility / media specialistici non adatti come motore narrativo generale
  const excludedTokens = [
    'embedding',
    'embed',
    'text-embedding',
    'aqa',
    'imagen',
    'veo',
    'tts',
    'transcribe',
    'lyria',
    'robotics',
    'computer-use',
    'bison',
    'gecko',
    'learnlm',
    'image-generation',
    'image-preview',
    'native-audio',
    '-audio-',
    '-live-',
  ];
  if (excludedTokens.some((tok) => lower.includes(tok))) {
    return true;
  }

  // Tieni solo la famiglia Gemini per evitare rumore da modelli terzi/experimental non pertinenti
  if (!lower.startsWith('gemini-')) {
    return true;
  }

  return false;
}

export function isPreviewOrExperimentalGeminiId(rawId?: string | null): boolean {
  const lower = cleanGeminiModelId(rawId).toLowerCase();
  return (
    lower.includes('preview') ||
    lower.includes('-exp') ||
    lower.includes('experimental') ||
    lower.includes('latest') ||
    lower.includes('thinking') ||
    /-\d{3}$/.test(lower) ||
    /-\d{2}-\d{2,4}$/.test(lower) ||
    /-\d{4,}$/.test(lower)
  );
}

export function computeModelVersionRank(rawId?: string | null): ModelVersionRank {
  const lower = cleanGeminiModelId(rawId).toLowerCase();
  const versionMatch = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
  const major = versionMatch ? parseInt(versionMatch[1], 10) : 0;
  const minor = versionMatch && versionMatch[2] ? parseInt(versionMatch[2], 10) : 0;

  let tier = 2;
  if (lower.includes('ultra') || lower.includes('hydrogen') || lower.includes('carbon')) tier = 4;
  else if (lower.includes('pro') || lower.includes('argon') || lower.includes('neon')) tier = 3.5;
  else if (lower.includes('flash') && !lower.includes('lite') && !lower.includes('preview')) tier = 3;
  else if (lower.includes('helium')) tier = 2.5;
  else if (lower.includes('lite')) tier = 1;
  else if (lower.includes('preview') || lower.includes('-exp')) tier = 0;

  return { major, minor, tier };
}

export function compareVersionRankDesc(a: ModelVersionRank, b: ModelVersionRank): number {
  if (b.major !== a.major) return b.major - a.major;
  if (b.minor !== a.minor) return b.minor - a.minor;
  if (b.tier !== a.tier) return b.tier - a.tier;
  return 0;
}

export function formatGeminiDisplayName(id: string, apiDisplayName?: string): string {
  const cleanedApi = (apiDisplayName || '').trim();
  if (cleanedApi && !cleanedApi.startsWith('models/')) {
    return cleanedApi;
  }
  return id
    .split('-')
    .map((part) => {
      if (/^\d/.test(part)) return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

export function parseDiscoveredModelMeta(
  rawId: string,
  displayName?: string,
  apiDescription?: string
): {
  id: string;
  displayName: string;
  description: string;
  badge: string;
  badgeVariant: 'default' | 'secondary' | 'outline' | 'destructive';
  category: 'recommended' | 'current' | 'pointer' | 'custom';
  isPreview: boolean;
} {
  const id = cleanGeminiModelId(rawId);
  const lower = id.toLowerCase();
  const isPreview = isPreviewOrExperimentalGeminiId(id);
  const versionMatch = lower.match(/gemini-(\d+(?:\.\d+)?)/);
  const verStr = versionMatch ? versionMatch[1] : '';

  let suffix = '';
  if (lower.includes('hydrogen')) suffix = 'Hydrogen';
  else if (lower.includes('carbon')) suffix = 'Carbon';
  else if (lower.includes('argon')) suffix = 'Argon';
  else if (lower.includes('neon')) suffix = 'Neon';
  else if (lower.includes('helium')) suffix = 'Helium';
  else if (lower.includes('ultra')) suffix = 'Ultra';
  else if (lower.includes('pro')) suffix = 'Pro';
  else if (lower.includes('flash-lite')) suffix = 'Lite';
  else if (lower.includes('flash')) suffix = 'Flash';
  else if (isPreview) suffix = 'Preview';

  const badge = verStr
    ? [verStr, suffix || (isPreview ? 'Preview' : 'AI')].join(' ')
    : isPreview
      ? 'Preview'
      : 'Nuovo AI';

  const rank = computeModelVersionRank(id);
  const category: 'recommended' | 'current' | 'pointer' | 'custom' = isPreview
    ? 'pointer'
    : rank.major >= 4
      ? 'recommended'
      : 'current';

  const badgeVariant: 'default' | 'secondary' | 'outline' | 'destructive' =
    rank.major >= 4 && !isPreview
      ? 'default'
      : isPreview
        ? 'outline'
        : 'secondary';

  const cleanDesc = (apiDescription || '').trim();
  const description =
    cleanDesc && cleanDesc.length >= 12
      ? cleanDesc
      : isPreview
        ? 'Versione in anteprima rilevata direttamente dall\'API Gemini.'
        : 'Nuovo modello Gemini compatibile rilevato dall\'API ufficiale.';

  return {
    id,
    displayName: formatGeminiDisplayName(id, displayName),
    description,
    badge,
    badgeVariant,
    category,
    isPreview,
  };
}

export function parseDismissedModelIds(raw?: string | null): string[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .map((item) => cleanGeminiModelId(typeof item === 'string' ? item : '').toLowerCase())
          .filter(Boolean)
      )
    );
  } catch {
    return [];
  }
}

export function buildDiscoveredModelsList(
  rawModels: RawGeminiModel[],
  existingModelIds: string[],
  dismissedModelIds: string[] = [],
  options: ModelDiscoveryOptions = {}
): {
  newModels: DiscoveredAiModel[];
  dismissedCount: number;
  hiddenPreviewCount: number;
  totalRemoteModels: number;
  highestCurrentId: string | null;
} {
  const existingSet = new Set(existingModelIds.map((id) => cleanGeminiModelId(id).toLowerCase()).filter(Boolean));
  const dismissedSet = new Set(dismissedModelIds.map((id) => cleanGeminiModelId(id).toLowerCase()).filter(Boolean));

  let highestCurrentRank: ModelVersionRank = { major: 0, minor: 0, tier: 0 };
  let highestCurrentId: string | null = null;
  for (const id of existingSet) {
    const r = computeModelVersionRank(id);
    if (compareVersionRankDesc(r, highestCurrentRank) < 0) {
      highestCurrentRank = r;
      highestCurrentId = id;
    }
  }

  const seenRemote = new Set<string>();
  const discovered: DiscoveredAiModel[] = [];
  let hiddenDismissed = 0;
  let hiddenPreviewCount = 0;

  for (const raw of rawModels) {
    const id = cleanGeminiModelId(raw?.name);
    if (!id) continue;
    const lower = id.toLowerCase();
    if (seenRemote.has(lower)) continue;
    seenRemote.add(lower);

    if (isDeprecatedOrExcludedGeminiId(id)) continue;

    // Richiedi esplicitamente il supporto a generateContent se l'API fornisce l'elenco dei metodi
    if (Array.isArray(raw?.supportedGenerationMethods) && raw.supportedGenerationMethods.length > 0) {
      const supportsChat = raw.supportedGenerationMethods.some(
        (m) => String(m || '').trim() === 'generateContent'
      );
      if (!supportsChat) continue;
    }

    if (existingSet.has(lower)) continue;

    const meta = parseDiscoveredModelMeta(id, raw?.displayName, raw?.description);
    const isDismissed = dismissedSet.has(lower);

    if (isDismissed) {
      hiddenDismissed++;
      if (!options.includeDismissed) continue;
    }

    if (meta.isPreview && !options.includePreview) {
      hiddenPreviewCount++;
      continue;
    }

    const rank = computeModelVersionRank(id);
    const isNewerThanCurrent = compareVersionRankDesc(rank, highestCurrentRank) < 0;

    discovered.push({
      id: meta.id,
      displayName: meta.displayName,
      description: meta.description,
      inputTokenLimit: typeof raw?.inputTokenLimit === 'number' ? raw.inputTokenLimit : undefined,
      outputTokenLimit: typeof raw?.outputTokenLimit === 'number' ? raw.outputTokenLimit : undefined,
      version: raw?.version ? String(raw.version) : undefined,
      badge: meta.badge,
      badgeVariant: meta.badgeVariant,
      category: meta.category,
      isPreview: meta.isPreview,
      isNewerThanCurrent,
      isDismissed,
    });
  }

  discovered.sort((a, b) => {
    if (a.isDismissed !== b.isDismissed) return a.isDismissed ? 1 : -1;
    if (a.isPreview !== b.isPreview) return a.isPreview ? 1 : -1;
    const rankDiff = compareVersionRankDesc(
      computeModelVersionRank(a.id),
      computeModelVersionRank(b.id)
    );
    if (rankDiff !== 0) return rankDiff;
    return a.id.localeCompare(b.id);
  });

  return {
    newModels: discovered,
    dismissedCount: hiddenDismissed,
    hiddenPreviewCount,
    totalRemoteModels: seenRemote.size,
    highestCurrentId,
  };
}

export function normalizeIntegratedModel(input: AiModelIntegrationInput) {
  const cleanId = cleanGeminiModelId(input?.id);
  const meta = parseDiscoveredModelMeta(cleanId, input?.label, input?.description);
  return {
    id: cleanId,
    label: input?.label?.trim() || meta.displayName,
    name: input?.label?.trim() || meta.displayName,
    provider: 'Google',
    category: input?.category || meta.category,
    description: input?.description?.trim() || meta.description,
    badge: input?.badge?.trim() || meta.badge,
    badgeVariant: input?.badgeVariant || meta.badgeVariant,
    isCustom: true,
  };
}

export function mapModelsListApiError(status: number, rawMessage?: string): string {
  const msg = String(rawMessage || '').trim();
  const lower = msg.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied')
  ) {
    return 'Chiave API Gemini non valida o non autorizzata a leggere l\'elenco modelli. Verifica la chiave in Sistema → IA & Chiavi API.';
  }
  if (status === 429 || lower.includes('quota') || lower.includes('resource_exhausted')) {
    return 'Limite richieste API Gemini raggiunto temporaneamente (429). Riprova tra qualche secondo.';
  }
  if (status >= 500) {
    return `Servizio Google Gemini temporaneamente non disponibile (HTTP ${status}). Riprova più tardi.`;
  }
  if (msg) {
    return `Errore interrogazione API modelli Gemini: ${msg}`;
  }
  return `Impossibile leggere i modelli Gemini disponibili (HTTP ${status}).`;
}

export async function fetchGeminiModelsFromRest(
  apiKey: string,
  options?: { isServer?: boolean; maxPages?: number; timeoutMs?: number }
): Promise<RawGeminiModel[]> {
  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    throw new Error('Nessuna chiave API Gemini configurata.');
  }

  const maxPages = options?.maxPages ?? 5;
  const timeoutMs = options?.timeoutMs ?? 15000;
  const allModels: RawGeminiModel[] = [];
  let pageToken = '';

  const headers: Record<string, string> = {
    'x-goog-api-key': cleanKey,
    Accept: 'application/json',
  };
  if (options?.isServer) {
    headers['User-Agent'] = 'aistudio-build';
  }

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({ pageSize: '100' });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?${params.toString()}`,
        {
          method: 'GET',
          headers,
          cache: 'no-store',
          signal: controller.signal,
        }
      );
    } catch (err: any) {
      clearTimeout(timer);
      if (err?.name === 'AbortError') {
        throw new Error('Timeout durante il controllo delle nuove versioni AI su Google Gemini.');
      }
      throw new Error(err?.message || 'Errore di rete durante la verifica dei modelli Gemini.');
    }
    clearTimeout(timer);

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const apiErr = payload?.error?.message || '';
      throw new Error(mapModelsListApiError(res.status, apiErr));
    }

    if (Array.isArray(payload?.models)) {
      allModels.push(...payload.models);
    }

    const next = typeof payload?.nextPageToken === 'string' ? payload.nextPageToken.trim() : '';
    if (!next) break;
    pageToken = next;
  }

  return allModels;
}
