import { NAV_SECTIONS } from '@/lib/pin-storage';
import type {
  CampaignWithRelations,
  Combat,
  LocationDetails,
  Monster,
  Npc,
  NpcDetails,
  Session,
  Shop,
  WorldLocation,
} from '@/lib/types';
import type { LiveBootstrapSnapshot, LiveCommsPermissions, LiveDevicePolicy } from './types';

function safeParseJson<T>(raw: any, fallback: T): T {
  if (raw && typeof raw === 'object') return raw as T;
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function pcMatchesPolicy(pc: any, policy: LiveDevicePolicy): boolean {
  if (!pc) return false;
  if (policy.mode === 'master') return true;
  if (policy.assignedPcId && pc.id === policy.assignedPcId) return true;
  if (pc.ownerDeviceId && pc.ownerDeviceId === policy.deviceId) return true;
  const targetName = (policy.characterName || '').trim().toLowerCase();
  if (!pc.ownerDeviceId && targetName && (pc.name || '').trim().toLowerCase() === targetName) {
    return true;
  }
  return false;
}

export async function resolveImageUrlToDataUri(rawUrl?: string | null): Promise<string | null> {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:')) {
    // Keep data URIs compact; if reasonably sized reuse directly
    return trimmed.length <= 450_000 ? trimmed : null;
  }

  // Verifica prima se il file risiede nella cache IndexedDB locale dell'APK/PWA Android
  if (typeof window !== 'undefined') {
    try {
      const { mobileResolveDataUriForLive } = await import('@/lib/platform/mobile-assets');
      const localDataUri = await mobileResolveDataUriForLive(trimmed);
      if (localDataUri && localDataUri.length <= 450_000) {
        return localDataUri;
      }
    } catch {}
  }

  // Only convert relative /api/assets or blob URLs on client host
  if (typeof window === 'undefined') return null;
  if (
    !trimmed.startsWith('/') &&
    !trimmed.startsWith('blob:') &&
    !trimmed.includes('/_capacitor_file_/')
  ) {
    return trimmed;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(trimmed, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (blob.size > 380_000) {
      return null;
    }
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Raccoglie in modo sicuro una mappa di immagini inline (solo per entità visibili)
 * così i dispositivi Android connessi in P2P/Nearby visualizzano i ritratti senza server HTTP.
 */
export async function collectInlineAssetMap(
  snapshotSource: any,
  policy: LiveDevicePolicy
): Promise<Record<string, string>> {
  const assetMap: Record<string, string> = {};
  const urlsToResolve = new Set<string>();

  const pcs = snapshotSource?.activeCampaign?.playerCharacters || [];
  for (const pc of pcs) {
    if (!pcMatchesPolicy(pc, policy)) continue;
    if (pc?.imageUrl && typeof pc.imageUrl === 'string') {
      urlsToResolve.add(pc.imageUrl);
    }
    if (pc?.sheetData) {
      const parsedSheet = safeParseJson<any>(pc.sheetData, null);
      const portrait = parsedSheet?.appearance?.portraitUrl;
      if (portrait && typeof portrait === 'string') {
        urlsToResolve.add(portrait);
      }
    }
  }

  const blockedNpcSet = new Set(policy.blockedNpcs || []);
  const npcs = snapshotSource?.npcs || snapshotSource?.activeCampaign?.npcs || [];
  for (const npc of npcs) {
    if (policy.mode === 'player' && blockedNpcSet.has(npc.id)) continue;
    const details = safeParseJson<NpcDetails>(npc.details, {} as NpcDetails);
    if (policy.mode === 'player' && details?.isHidden) continue;
    if (details?.imageUrl && typeof details.imageUrl === 'string') {
      urlsToResolve.add(details.imageUrl);
    }
  }

  // Limit concurrent asset inline conversions so snapshot stays snappy
  const candidates = Array.from(urlsToResolve).slice(0, 24);
  await Promise.all(
    candidates.map(async (url) => {
      const dataUri = await resolveImageUrlToDataUri(url);
      if (dataUri) {
        assetMap[url] = dataUri;
      }
    })
  );

  return assetMap;
}

function filterNpcForPolicy(
  npc: Npc,
  policy: LiveDevicePolicy,
  assetMap: Record<string, string>
): Npc | null {
  const isPlayer = policy.mode === 'player';
  if (isPlayer && (policy.blockedNpcs || []).includes(npc.id)) {
    return null;
  }

  const details = safeParseJson<NpcDetails>(npc.details, {} as NpcDetails);
  if (isPlayer && details?.isHidden) {
    return null;
  }

  const sanitizedDetails: NpcDetails = { ...details };
  if (sanitizedDetails.imageUrl && assetMap[sanitizedDetails.imageUrl]) {
    sanitizedDetails.imageUrl = assetMap[sanitizedDetails.imageUrl];
  }

  if (isPlayer) {
    const hidden = new Set(sanitizedDetails.hiddenFields || ['secret']);
    // In modalità giocatore il segreto del DM è sempre nascosto a meno che non sia esplicitamente sbloccato fuori da hiddenFields
    if (hidden.has('secret')) sanitizedDetails.secret = '';
    if (hidden.has('encounterHook')) sanitizedDetails.encounterHook = '';
    if (hidden.has('personality')) sanitizedDetails.personality = '';
    if (hidden.has('appearance')) sanitizedDetails.appearance = '';
    if (hidden.has('mannerism')) sanitizedDetails.mannerism = '';
    if (hidden.has('occupation')) sanitizedDetails.occupation = '';
    if (hidden.has('attitude')) sanitizedDetails.attitude = undefined;
  }

  return {
    ...npc,
    race: isPlayer && (details.hiddenFields || []).includes('race') ? 'Sconosciuta' : npc.race,
    age: isPlayer && (details.hiddenFields || []).includes('age') ? 'Sconosciuta' : npc.age,
    status: isPlayer && (details.hiddenFields || []).includes('status') ? 'Sconosciuto' : npc.status,
    alignment: isPlayer && (details.hiddenFields || []).includes('alignment') ? 'Sconosciuto' : npc.alignment,
    gender: isPlayer && (details.hiddenFields || []).includes('gender') ? 'Sconosciuto' : npc.gender,
    details: JSON.stringify(sanitizedDetails),
  };
}

function filterLocationForPolicy(
  loc: WorldLocation,
  policy: LiveDevicePolicy
): WorldLocation | null {
  const isPlayer = policy.mode === 'player';
  if (isPlayer && (policy.blockedLocations || []).includes(loc.id)) {
    return null;
  }
  const details = safeParseJson<LocationDetails>(loc.details, {} as LocationDetails);
  if (isPlayer) {
    return {
      ...loc,
      details: JSON.stringify({
        ...details,
        secret: '',
      }),
    };
  }
  return loc;
}

function filterSessionsForPolicy(sessions: Session[], policy: LiveDevicePolicy): Session[] {
  if (policy.mode === 'master') return sessions;
  const storiaBlocked = (policy.blockedViews || []).includes('storia');
  return sessions.map((s) => ({
    ...s,
    notes: storiaBlocked && !s.is_read ? null : s.notes,
  }));
}

/**
 * Costruisce uno snapshot filtrato ZERO-SPOILER specifico per il dispositivo destinatario.
 * Il filtro avviene lato Master PRIMA di inviare i pacchetti P2P o Nearby.
 */
export function buildSanitizedSnapshotForDevice(
  sourceData: any,
  policy: LiveDevicePolicy,
  masterDeviceName: string,
  snapshotVersion: number,
  assetMap: Record<string, string> = {}
): LiveBootstrapSnapshot {
  const isPlayer = policy.mode === 'player';
  const blockedSet = new Set(policy.blockedViews || []);

  const rawCampaign: CampaignWithRelations | null = sourceData?.activeCampaign || null;
  const rawSessions: Session[] = Array.isArray(sourceData?.sessions) ? sourceData.sessions : [];
  const rawNpcs: Npc[] = Array.isArray(sourceData?.npcs) ? sourceData.npcs : [];
  const rawLocations: WorldLocation[] = Array.isArray(sourceData?.worldLocations)
    ? sourceData.worldLocations
    : [];

  const filteredSessions = filterSessionsForPolicy(rawSessions, policy);

  const filteredPcs = (rawCampaign?.playerCharacters || [])
    .filter((pc) => pcMatchesPolicy(pc, policy))
    .map((pc) => {
      const nextImage = pc.imageUrl && assetMap[pc.imageUrl] ? assetMap[pc.imageUrl] : pc.imageUrl;
      let nextSheetData = pc.sheetData;
      if (pc.sheetData) {
        const parsedSheet = safeParseJson<any>(pc.sheetData, null);
        const rawPortrait = parsedSheet?.appearance?.portraitUrl;
        if (parsedSheet && rawPortrait && assetMap[rawPortrait]) {
          parsedSheet.appearance.portraitUrl = assetMap[rawPortrait];
          nextSheetData = typeof pc.sheetData === 'string' ? JSON.stringify(parsedSheet) : parsedSheet;
        }
      }
      return {
        ...pc,
        imageUrl: nextImage,
        sheetData: nextSheetData,
      };
    });

  const filteredNpcs = rawNpcs
    .map((npc) => filterNpcForPolicy(npc, policy, assetMap))
    .filter((n): n is Npc => Boolean(n));

  const filteredLocations = rawLocations
    .map((loc) => filterLocationForPolicy(loc, policy))
    .filter((l): l is WorldLocation => Boolean(l));

  const filteredCombats: Combat[] =
    isPlayer && blockedSet.has('combattimenti')
      ? []
      : Array.isArray(sourceData?.combats)
        ? sourceData.combats
        : [];

  const filteredShops: Shop[] =
    isPlayer && blockedSet.has('botteghe')
      ? []
      : Array.isArray(sourceData?.shops)
        ? sourceData.shops
        : [];

  const filteredMonsters: Monster[] =
    isPlayer && blockedSet.has('bestiario')
      ? []
      : Array.isArray(sourceData?.dbMonsters)
        ? sourceData.dbMonsters
        : Array.isArray(rawCampaign?.monsters)
          ? rawCampaign!.monsters
          : [];

  const visibleViews = NAV_SECTIONS.map((s) => s.id).filter((id) => !blockedSet.has(id));

  const commsPermissions: LiveCommsPermissions = {
    allowPlayerToMaster:
      typeof policy.allowPlayerToMaster === 'boolean'
        ? policy.allowPlayerToMaster
        : sourceData?.commsPermissions?.allowPlayerToMaster ??
          (sourceData?.dbSettings?.comms_allow_player_to_master !== 'false'),
    allowPlayerToPlayer:
      typeof policy.allowPlayerToPlayer === 'boolean'
        ? policy.allowPlayerToPlayer
        : sourceData?.commsPermissions?.allowPlayerToPlayer ??
          (sourceData?.dbSettings?.comms_allow_player_to_player === 'true'),
  };

  // Impostazioni sicure: mai trasmettere hash PIN/Password o chiavi API segrete al client
  const safeDbSettings: Record<string, string> = {
    visible_views: JSON.stringify(visibleViews),
    blocked_views: JSON.stringify(policy.blockedViews || []),
    blocked_behavior: policy.blockedBehavior || 'hide',
    comms_allow_player_to_master: String(commsPermissions.allowPlayerToMaster),
    comms_allow_player_to_player: String(commsPermissions.allowPlayerToPlayer),
  };

  const sanitizedCampaign: CampaignWithRelations | null = rawCampaign
    ? {
        ...rawCampaign,
        global_compendium: isPlayer && blockedSet.has('lore') ? null : rawCampaign.global_compendium,
        sessions: filteredSessions,
        playerCharacters: filteredPcs,
        npcs: filteredNpcs,
        worldLocations: filteredLocations,
        combats: filteredCombats,
        monsters: filteredMonsters,
        loreEntries: isPlayer && blockedSet.has('lore') ? [] : rawCampaign.loreEntries || [],
        homebrewRules:
          isPlayer && blockedSet.has('homebrew') ? [] : rawCampaign.homebrewRules || [],
      }
    : null;

  const minimalCampaignList = sanitizedCampaign
    ? [
        {
          id: sanitizedCampaign.id,
          name: sanitizedCampaign.name,
          setting: sanitizedCampaign.setting,
          description: sanitizedCampaign.description,
          summary: sanitizedCampaign.summary,
          global_compendium: sanitizedCampaign.global_compendium,
          active_arc_label: sanitizedCampaign.active_arc_label,
          player_characters: sanitizedCampaign.player_characters,
          createdAt: sanitizedCampaign.createdAt,
          updatedAt: sanitizedCampaign.updatedAt,
        },
      ]
    : [];

  const visiblePcIds = new Set(filteredPcs.map((pc) => pc.id));
  const filteredBackpackItems = Array.isArray(sourceData?.backpackItems)
    ? sourceData.backpackItems.filter((item: any) => item && visiblePcIds.has(item.characterId))
    : [];

  const blockArmory = isPlayer && blockedSet.has('equipaggiamento');
  const blockMagic = isPlayer && blockedSet.has('oggetti');
  const isArmoryCatalogItem = (item: any) => {
    const typeLow = String(item?.type || '').toLowerCase();
    return (
      typeLow.includes('arma') ||
      typeLow.includes('armatura') ||
      typeLow.includes('scudo') ||
      typeLow.includes('assedio') ||
      typeLow.includes('weapon') ||
      typeLow.includes('armor') ||
      typeLow.includes('shield')
    );
  };

  const filteredAllItems = Array.isArray(sourceData?.allItems)
    ? blockArmory && blockMagic
      ? []
      : blockArmory
        ? sourceData.allItems.filter((item: any) => !isArmoryCatalogItem(item))
        : blockMagic
          ? sourceData.allItems.filter((item: any) => isArmoryCatalogItem(item))
          : sourceData.allItems
    : undefined;

  return {
    campaigns: minimalCampaignList,
    activeCampaign: sanitizedCampaign,
    sessions: filteredSessions,
    possessedItems: Array.isArray(sourceData?.possessedItems) ? sourceData.possessedItems : [],
    letterPresets:
      isPlayer && blockedSet.has('lettere')
        ? []
        : Array.isArray(sourceData?.letterPresets)
          ? sourceData.letterPresets
          : [],
    shops: filteredShops,
    worldLocations: filteredLocations,
    npcs: filteredNpcs,
    combats: filteredCombats,
    customSpells: Array.isArray(sourceData?.customSpells) ? sourceData.customSpells : [],
    customSkills: Array.isArray(sourceData?.customSkills) ? sourceData.customSkills : [],
    dbSettings: safeDbSettings,
    commsPermissions,
    tableRoster:
      !isPlayer || commsPermissions.allowPlayerToPlayer
        ? Array.isArray(sourceData?.tableRoster)
          ? sourceData.tableRoster
          : undefined
        : [],
    dbMagicItems: blockMagic
      ? []
      : Array.isArray(sourceData?.dbMagicItems)
        ? sourceData.dbMagicItems
        : undefined,
    dbMonsters: filteredMonsters,
    dbSpells: Array.isArray(sourceData?.dbSpells) ? sourceData.dbSpells : undefined,
    allArmor: blockArmory
      ? []
      : Array.isArray(sourceData?.allArmor)
        ? sourceData.allArmor
        : undefined,
    allWeapons: blockArmory
      ? []
      : Array.isArray(sourceData?.allWeapons)
        ? sourceData.allWeapons
        : undefined,
    magicArmor: blockArmory
      ? []
      : Array.isArray(sourceData?.magicArmor)
        ? sourceData.magicArmor
        : undefined,
    magicWeapons: blockArmory
      ? []
      : Array.isArray(sourceData?.magicWeapons)
        ? sourceData.magicWeapons
        : undefined,
    skills: Array.isArray(sourceData?.skills) ? sourceData.skills : undefined,
    allItems: filteredAllItems,
    systemRules: Array.isArray(sourceData?.systemRules)
      ? isPlayer && blockedSet.has('manuale')
        ? sourceData.systemRules.filter((r: any) => typeof r?.id === 'string' && r.id.startsWith('sheet-'))
        : sourceData.systemRules
      : undefined,
    backpackItems: filteredBackpackItems,
    masterDeviceName,
    snapshotVersion,
    sentAt: new Date().toISOString(),
  };
}
