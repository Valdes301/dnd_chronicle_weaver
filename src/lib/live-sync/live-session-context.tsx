'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { PluginListenerHandle } from '@capacitor/core';
import { fetchBootstrapData, triggerBootstrapReload } from '@/lib/platform/actions-adapter';
import { deleteCharacterBackpackItem, getDevicesAction, getSystemSettings, getWhispersAction, markWhispersReadAction, registerDeviceAction, saveCharacterBackpackItem, savePlayerCharacter, saveSystemSetting, sendWhisperAction, updateDeviceConfigAction } from '@/lib/platform/client-actions';
import { authenticateCloudflareAccess, normalizeServerBaseUrl, platformHttpJson } from '@/lib/platform/http-client';
import { getMasterServerSyncConfig, resolveDualServerEndpoint, syncMasterWithServer } from '@/lib/platform/mobile-sync';
import { isCapacitorNative, isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import {
  DEFAULT_BLOCKED_VIEWS,
  getBlockedBehavior,
  getCommsPermissionsLocal,
  getVisibleViews,
  isPlayerMode,
  NAV_SECTIONS,
  setCommsPermissionsLocal,
} from '@/lib/pin-storage';
import { useToast } from '@/hooks/use-toast';
import {
  checkNearbyCapabilities,
  isAndroidNearbyAvailable,
  NEARBY_SERVICE_ID,
  NearbyPlugin,
  sendNearbyMessage,
  sendNearbySnapshot,
} from './nearby-transport';
import { buildSanitizedSnapshotForDevice, collectInlineAssetMap, resolveImageUrlToDataUri } from './payload-filter';
import { generateQrDataUrl } from './qr-utils';
import {
  encodeJoinQrPayload,
  generateRoomCode,
  generateSessionToken,
  isValidHighEntropyRoomCode,
  normalizeRoomCode,
  SnapshotChunkCollector,
  type LiveBootstrapSnapshot,
  type LiveCommsPermissions,
  type LiveDevicePolicy,
  type LivePeerDevice,
  type LivePeerJsConfig,
  type LiveProtocolMessage,
  type LiveTableRosterMember,
  type LiveWhisperMessage,
  type NearbyDiscoveredHost,
} from './types';
import type { CharacterBackpackItem, PlayerCharacter } from '@/lib/types';
import { WebRtcTableClient, WebRtcTableHost } from './webrtc-transport';
import { loadAndSeedSheetManualRules } from '@/lib/sheet-help-rules';

interface LiveSessionContextValue {
  // Identity
  localDeviceId: string;
  localDeviceName: string;
  playerCharacterName: string;
  setPlayerCharacterName: (name: string) => void;

  // Host (Master)
  isWebRtcHostActive: boolean;
  isWebRtcHostStarting: boolean;
  hostRoomCode: string;
  hostSessionToken: string;
  hostJoinQrUrl: string;
  hostJoinLink: string;
  isNearbyHostActive: boolean;
  isNearbySupported: boolean;
  nearbyUnsupportedReason: string;
  connectedPeers: LivePeerDevice[];
  hostPeerJsConfig: LivePeerJsConfig;
  setHostPeerJsConfig: (cfg: LivePeerJsConfig) => void;
  startWebRtcHost: (customCode?: string, cfg?: LivePeerJsConfig) => Promise<void>;
  regenerateWebRtcHost: () => Promise<void>;
  stopWebRtcHost: () => void;
  startNearbyHost: () => Promise<void>;
  stopNearbyHost: () => Promise<void>;
  syncPolicyToLivePeer: (deviceId: string, policy: LiveDevicePolicy) => Promise<void>;
  broadcastSnapshotToAll: () => Promise<void>;
  sendWhisperToPeers: (params: {
    targetDeviceIds?: string[];
    targetAll?: boolean;
    content: string;
    campaignId?: string;
    senderName?: string;
  }) => Promise<boolean>;

  // Client (Player)
  isClientConnected: boolean;
  isClientConnecting: boolean;
  clientTransport: 'p2p-webrtc' | 'android-nearby' | 'server-docker' | null;
  clientRoomCode: string;
  clientMasterName: string;
  clientCampaignName: string;
  clientPolicy: LiveDevicePolicy | null;
  remoteSnapshot: LiveBootstrapSnapshot | null;
  isNearbyDiscovering: boolean;
  discoveredNearbyHosts: NearbyDiscoveredHost[];
  joinWebRtcTable: (
    roomCode: string,
    cfg?: LivePeerJsConfig,
    options?: { sessionToken?: string; expectedCampaignId?: string; characterName?: string }
  ) => void;
  startNearbyDiscovery: () => Promise<void>;
  stopNearbyDiscovery: () => Promise<void>;
  joinNearbyHost: (endpointId: string, characterName?: string) => Promise<void>;
  leaveLiveTable: () => Promise<void>;
  connectToServerUrl: (
    serverUrl: string,
    characterName?: string,
    options?: { localUrl?: string; externalUrl?: string; silent?: boolean }
  ) => void;
  submitPlayerCharacterToMaster: (
    pc: Partial<PlayerCharacter> & { name: string }
  ) => Promise<{ success: boolean; data?: any; error?: string }>;
  upsertBackpackItemToMaster: (
    item: Partial<CharacterBackpackItem> & { campaignId: string; characterId: string; name: string }
  ) => Promise<{ success: boolean; item?: CharacterBackpackItem; error?: string }>;
  deleteBackpackItemFromMaster: (
    itemId: string,
    characterId: string
  ) => Promise<{ success: boolean; error?: string }>;

  // Whispers & Bidirectional Comms
  whispers: LiveWhisperMessage[];
  unreadWhisperCount: number;
  addIncomingWhispers: (msgs: LiveWhisperMessage[], notifyNew?: boolean) => void;
  markWhispersRead: (ids?: string[], peerDeviceId?: string) => void;
  commsPermissions: LiveCommsPermissions;
  updateCommsPermissions: (next: Partial<LiveCommsPermissions>) => Promise<void>;
  tableRoster: LiveTableRosterMember[];
  sendMessageAsPlayer: (params: {
    targetDeviceId: string;
    targetPcName?: string | null;
    content: string;
    campaignId?: string;
  }) => Promise<{ success: boolean; error?: string }>;

  // Global Join, Host & Comms Modals state
  isJoinDialogOpen: boolean;
  setJoinDialogOpen: (open: boolean) => void;
  isHostDialogOpen: boolean;
  setHostDialogOpen: (open: boolean) => void;
  isCommsCenterOpen: boolean;
  setCommsCenterOpen: (open: boolean) => void;
  selectedCommsPeerId: string;
  setSelectedCommsPeerId: (id: string) => void;
  openCommsForDevice: (deviceId?: string) => void;
}

const LiveSessionContext = createContext<LiveSessionContextValue | null>(null);

export function useLiveSession() {
  const ctx = useContext(LiveSessionContext);
  if (!ctx) {
    throw new Error('useLiveSession must be used inside LiveSessionProvider');
  }
  return ctx;
}

function getOrInitDeviceIdentity(): { id: string; name: string } {
  if (typeof window === 'undefined') {
    return { id: '', name: '' };
  }
  let id = localStorage.getItem('dnd_device_id') || '';
  if (!id) {
    id = 'dev_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString().slice(-4);
    localStorage.setItem('dnd_device_id', id);
  }
  let name = localStorage.getItem('dnd_device_name') || '';
  if (!name) {
    let defaultName = 'Desktop PC';
    if (/iPad/.test(navigator.userAgent)) defaultName = 'iPad';
    else if (/iPhone/.test(navigator.userAgent)) defaultName = 'iPhone';
    else if (/Android/.test(navigator.userAgent)) defaultName = 'Android';
    else if (/Mobi/i.test(navigator.userAgent)) defaultName = 'Mobile';
    const randomCode = Math.floor(1000 + Math.random() * 9000);
    name = `${defaultName} #${randomCode}`;
    localStorage.setItem('dnd_device_name', name);
  }
  return { id, name };
}

function isMessageInboundForDevice(
  msg: LiveWhisperMessage,
  localDeviceId: string,
  playerModeActive: boolean
): boolean {
  if (!msg) return false;
  if (msg.senderDeviceId && localDeviceId && msg.senderDeviceId === localDeviceId) {
    return false;
  }
  if (playerModeActive) {
    return msg.targetDeviceId !== 'MASTER';
  }
  return msg.senderRole === 'player' || msg.targetDeviceId === 'MASTER';
}

function buildDefaultPlayerPolicy(deviceId: string, deviceName: string): LiveDevicePolicy {
  const visibleViews = getVisibleViews();
  const globalBlocked = NAV_SECTIONS.map((s) => s.id).filter((id) => !visibleViews.includes(id));
  return {
    deviceId,
    deviceName,
    mode: 'player',
    isBlocked: false,
    useCustomViews: false,
    blockedViews: globalBlocked.length > 0 ? globalBlocked : DEFAULT_BLOCKED_VIEWS,
    blockedNpcs: [],
    blockedLocations: [],
    blockedBehavior: getBlockedBehavior(),
  };
}

function applyClientPolicyToLocalStorage(policy: LiveDevicePolicy) {
  if (typeof window === 'undefined') return;
  const blockedViews = Array.isArray(policy.blockedViews) ? policy.blockedViews : [];
  const visibleViews = NAV_SECTIONS.map((s) => s.id).filter((id) => !blockedViews.includes(id));

  localStorage.setItem('dnd_live_client_active', 'true');
  localStorage.setItem('dnd_master_visible_views', JSON.stringify(visibleViews));
  localStorage.setItem('dnd_master_blocked_views', JSON.stringify(blockedViews));
  localStorage.setItem('dnd_master_blocked_behavior', policy.blockedBehavior || 'hide');
  localStorage.setItem('dnd_device_blocked_views', JSON.stringify(blockedViews));
  localStorage.setItem('dnd_device_blocked_npcs', JSON.stringify(policy.blockedNpcs || []));
  localStorage.setItem('dnd_device_blocked_locations', JSON.stringify(policy.blockedLocations || []));
  localStorage.setItem('dnd_device_use_custom', policy.useCustomViews ? 'true' : 'false');
  localStorage.setItem('dnd_device_is_blocked', policy.isBlocked ? 'true' : 'false');

  const isPlayer = policy.mode === 'player';
  localStorage.setItem('dnd_master_is_player_mode', isPlayer ? 'true' : 'false');
  localStorage.setItem('dnd_device_last_mode', isPlayer ? 'player' : 'master');

  window.dispatchEvent(
    new CustomEvent('dnd-player-mode-changed', {
      detail: { isPlayerMode: isPlayer, source: 'server-sync' },
    })
  );
  window.dispatchEvent(
    new CustomEvent('dnd-visible-views-changed', {
      detail: { visibleViews, blockedViews },
    })
  );
  window.dispatchEvent(
    new CustomEvent('dnd-blocked-views-changed', {
      detail: { blockedViews },
    })
  );
  window.dispatchEvent(
    new CustomEvent('dnd-blocked-behavior-changed', {
      detail: { behavior: policy.blockedBehavior || 'hide' },
    })
  );
  window.dispatchEvent(
    new CustomEvent('dnd-device-config-changed', {
      detail: {
        id: policy.deviceId,
        mode: policy.mode,
        is_blocked: policy.isBlocked,
        blocked_views: JSON.stringify(blockedViews),
        blocked_npcs: JSON.stringify(policy.blockedNpcs || []),
        blocked_locations: JSON.stringify(policy.blockedLocations || []),
      },
    })
  );
}

export function LiveSessionProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();

  const [identity, setIdentity] = useState<{ id: string; name: string }>({ id: '', name: '' });
  const [localIsPlayer, setLocalIsPlayer] = useState<boolean>(true);
  const [playerCharacterName, setPlayerCharacterNameState] = useState('');
  const [whispers, setWhispers] = useState<LiveWhisperMessage[]>([]);
  const [readWhisperIds, setReadWhisperIds] = useState<string[]>([]);
  const [commsPermissions, setCommsPermissionsState] = useState<LiveCommsPermissions>({
    allowPlayerToMaster: true,
    allowPlayerToPlayer: false,
  });
  const [tableRoster, setTableRoster] = useState<LiveTableRosterMember[]>([]);
  const [isJoinDialogOpen, setJoinDialogOpen] = useState(false);
  const [isHostDialogOpen, setHostDialogOpen] = useState(false);
  const [isCommsCenterOpen, setCommsCenterOpen] = useState(false);
  const [selectedCommsPeerId, setSelectedCommsPeerId] = useState<string>('ALL');

  // Host state
  const [isWebRtcHostActive, setIsWebRtcHostActive] = useState(false);
  const [isWebRtcHostStarting, setIsWebRtcHostStarting] = useState(false);
  const [hostRoomCode, setHostRoomCode] = useState('');
  const [hostSessionToken, setHostSessionToken] = useState('');
  const [hostJoinQrUrl, setHostJoinQrUrl] = useState('');
  const [hostJoinLink, setHostJoinLink] = useState('');
  const [hostPeerJsConfig, setHostPeerJsConfig] = useState<LivePeerJsConfig>({});

  const [isNearbyHostActive, setIsNearbyHostActive] = useState(false);
  const [isNearbySupported, setIsNearbySupported] = useState(false);
  const [nearbyUnsupportedReason, setNearbyUnsupportedReason] = useState('');
  const [connectedPeers, setConnectedPeers] = useState<LivePeerDevice[]>([]);

  // Client state
  const [isClientConnected, setIsClientConnected] = useState(false);
  const [isClientConnecting, setIsClientConnecting] = useState(false);
  const [clientTransport, setClientTransport] = useState<'p2p-webrtc' | 'android-nearby' | 'server-docker' | null>(null);
  const [clientRoomCode, setClientRoomCode] = useState('');
  const [clientMasterName, setClientMasterName] = useState('');
  const [clientCampaignName, setClientCampaignName] = useState('');
  const [clientPolicy, setClientPolicy] = useState<LiveDevicePolicy | null>(null);
  const [remoteSnapshot, setRemoteSnapshot] = useState<LiveBootstrapSnapshot | null>(null);

  const [isNearbyDiscovering, setIsNearbyDiscovering] = useState(false);
  const [discoveredNearbyHosts, setDiscoveredNearbyHosts] = useState<NearbyDiscoveredHost[]>([]);

  const webrtcHostRef = useRef<WebRtcTableHost | null>(null);
  const webrtcClientRef = useRef<WebRtcTableClient | null>(null);
  const serverDockerBaseUrlRef = useRef<string>('');
  const serverDockerPollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const connectedPeersRef = useRef<LivePeerDevice[]>([]);
  const commsPermissionsRef = useRef<LiveCommsPermissions>({ allowPlayerToMaster: true, allowPlayerToPlayer: false });
  const identityRef = useRef<{ id: string; name: string }>({ id: '', name: '' });
  const hostSessionTokenRef = useRef('');
  const webrtcRetryCountRef = useRef(0);
  const snapshotVersionRef = useRef(0);
  const recentlyDeletedBackpackRef = useRef<Map<string, number>>(new Map());
  const nearbyClientEndpointRef = useRef<string | null>(null);
  const nearbyCollectorRef = useRef(new SnapshotChunkCollector());
  const nearbyListenersRef = useRef<PluginListenerHandle[]>([]);
  const playerCharacterNameRef = useRef('');
  const pendingPcResolversRef = useRef<
    Map<string, (ack: Extract<LiveProtocolMessage, { type: 'PC_UPSERT_ACK' }>) => void>
  >(new Map());
  const pendingBackpackResolversRef = useRef<
    Map<string, (ack: Extract<LiveProtocolMessage, { type: 'BACKPACK_ACK' }>) => void>
  >(new Map());

  commsPermissionsRef.current = commsPermissions;
  identityRef.current = identity;

  const setPlayerCharacterName = useCallback((rawName: string) => {
    const clean = (rawName || '').trim();
    setPlayerCharacterNameState(clean);
    playerCharacterNameRef.current = clean;
    if (typeof window !== 'undefined') {
      if (clean) localStorage.setItem('dnd_player_character_name', clean);
      else localStorage.removeItem('dnd_player_character_name');
      window.dispatchEvent(new CustomEvent('dnd-player-character-name-changed', { detail: { characterName: clean } }));
    }
  }, []);

  const applyCommsPermissionsState = useCallback((next: LiveCommsPermissions, persistLocal = true) => {
    setCommsPermissionsState(next);
    commsPermissionsRef.current = next;
    if (persistLocal) {
      setCommsPermissionsLocal(next);
    }
  }, []);

  const addIncomingWhispers = useCallback((incoming: LiveWhisperMessage[], notifyNew = false) => {
    if (!Array.isArray(incoming) || incoming.length === 0) return;
    const localId = identityRef.current.id || (typeof localStorage !== 'undefined' ? localStorage.getItem('dnd_device_id') || '' : '');
    const playerActive = isPlayerMode();
    const newlyAdded: LiveWhisperMessage[] = [];
    setWhispers((prev) => {
      const existingMap = new Map(prev.map((m) => [m.id, m]));
      for (const item of incoming) {
        if (!item?.id) continue;
        if (!existingMap.has(item.id) && isMessageInboundForDevice(item, localId, playerActive)) {
          newlyAdded.push(item);
        }
        existingMap.set(item.id, {
          ...item,
          isRead: Boolean(item.isRead),
        });
      }
      return Array.from(existingMap.values()).sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
      );
    });
    if (notifyNew && newlyAdded.length > 0) {
      const latest = newlyAdded[0];
      if (!latest.isRead) {
        const isFromPlayer = latest.senderRole === 'player' || latest.targetDeviceId === 'MASTER';
        toast({
          title: isFromPlayer
            ? `Messaggio da ${latest.senderName || 'Giocatore'}`
            : `Messaggio da ${latest.senderName || 'Dungeon Master'}`,
          description: latest.content.slice(0, 140),
        });
      }
    }
  }, [toast]);

  const markWhispersRead = useCallback((ids?: string[], peerDeviceId?: string) => {
    const targetIds = ids && ids.length > 0 ? ids : whispers.map((w) => w.id);
    if (targetIds.length === 0 && !peerDeviceId) return;

    setWhispers((prev) =>
      prev.map((w) => {
        if (peerDeviceId) {
          return w.senderDeviceId === peerDeviceId && w.targetDeviceId === 'MASTER'
            ? { ...w, isRead: true }
            : w;
        }
        return targetIds.includes(w.id) ? { ...w, isRead: true } : w;
      })
    );
    if (targetIds.length > 0) {
      setReadWhisperIds((prev) => {
        const merged = Array.from(new Set([...prev, ...targetIds]));
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('dnd_read_whisper_ids', JSON.stringify(merged.slice(-200)));
          } catch {}
        }
        return merged;
      });
    }

    const devId = identityRef.current.id || (typeof localStorage !== 'undefined' ? localStorage.getItem('dnd_device_id') || '' : '');
    if (devId && !isClientConnected) {
      void markWhispersReadAction(devId, ids && ids.length > 0 ? ids : undefined, peerDeviceId).catch(() => {});
    }
  }, [isClientConnected, whispers]);

  const openCommsForDevice = useCallback((deviceId?: string) => {
    setSelectedCommsPeerId(deviceId || 'ALL');
    setCommsCenterOpen(true);
  }, []);

  useEffect(() => {
    connectedPeersRef.current = connectedPeers;
  }, [connectedPeers]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleExternalWhispers = (e: any) => {
      const list = e?.detail?.whispers;
      if (Array.isArray(list) && list.length > 0) {
        addIncomingWhispers(list, Boolean(e?.detail?.notifyNew));
      }
    };
    const handleExternalCharName = (e: any) => {
      const clean = String(e?.detail?.characterName ?? '').trim();
      setPlayerCharacterNameState(clean);
      playerCharacterNameRef.current = clean;
    };
    const handleCommsSync = (e: any) => {
      const perms = e?.detail?.commsPermissions;
      if (perms && typeof perms.allowPlayerToMaster === 'boolean') {
        applyCommsPermissionsState(
          {
            allowPlayerToMaster: Boolean(perms.allowPlayerToMaster),
            allowPlayerToPlayer: Boolean(perms.allowPlayerToPlayer),
          },
          true
        );
      }
      if (Array.isArray(e?.detail?.tableRoster)) {
        setTableRoster(e.detail.tableRoster);
      }
    };
    const handleCommsPermsEvent = (e: any) => {
      if (e?.detail && typeof e.detail.allowPlayerToMaster === 'boolean') {
        setCommsPermissionsState({
          allowPlayerToMaster: Boolean(e.detail.allowPlayerToMaster),
          allowPlayerToPlayer: Boolean(e.detail.allowPlayerToPlayer),
        });
      }
    };
    const handleModeChanged = (e: any) => {
      if (typeof e?.detail?.isPlayerMode === 'boolean') {
        setLocalIsPlayer(e.detail.isPlayerMode);
      } else {
        setLocalIsPlayer(isPlayerMode());
      }
    };
    window.addEventListener('dnd-whispers-received', handleExternalWhispers);
    window.addEventListener('dnd-player-character-name-changed', handleExternalCharName);
    window.addEventListener('dnd-comms-sync', handleCommsSync);
    window.addEventListener('dnd-comms-permissions-changed', handleCommsPermsEvent);
    window.addEventListener('dnd-player-mode-changed', handleModeChanged);
    return () => {
      window.removeEventListener('dnd-whispers-received', handleExternalWhispers);
      window.removeEventListener('dnd-player-character-name-changed', handleExternalCharName);
      window.removeEventListener('dnd-comms-sync', handleCommsSync);
      window.removeEventListener('dnd-comms-permissions-changed', handleCommsPermsEvent);
      window.removeEventListener('dnd-player-mode-changed', handleModeChanged);
    };
  }, [addIncomingWhispers, applyCommsPermissionsState]);

  const getActiveCampaignIdHint = useCallback(() => {
    if (typeof window === 'undefined') return undefined;
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const fromUrl = urlParams.get('campaignId');
      if (fromUrl) return fromUrl;
      return localStorage.getItem('dnd_last_active_campaign_id') || undefined;
    } catch {
      return undefined;
    }
  }, []);

  // Clear stale live client flag and any legacy cached room code on cold mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem('dnd_live_client_active');
    localStorage.removeItem('dnd_live_last_room_code');
    const idObj = getOrInitDeviceIdentity();
    setIdentity(idObj);
    identityRef.current = idObj;
    setLocalIsPlayer(isPlayerMode());

    const localComms = getCommsPermissionsLocal();
    setCommsPermissionsState(localComms);
    commsPermissionsRef.current = localComms;

    const savedChar = localStorage.getItem('dnd_player_character_name') || '';
    if (savedChar) {
      setPlayerCharacterNameState(savedChar);
      playerCharacterNameRef.current = savedChar;
    }
    try {
      const savedRead = localStorage.getItem('dnd_read_whisper_ids');
      if (savedRead) {
        const parsed = JSON.parse(savedRead);
        if (Array.isArray(parsed)) setReadWhisperIds(parsed);
      }
    } catch {}

    try {
      const savedCfg = localStorage.getItem('dnd_live_peerjs_config');
      if (savedCfg) setHostPeerJsConfig(JSON.parse(savedCfg));
    } catch {}

    void checkNearbyCapabilities().then((cap) => {
      setIsNearbySupported(cap.available);
      if (cap.reason) setNearbyUnsupportedReason(cap.reason);
    });

    // Caricamento iniziale di permessi e messaggi dal DB locale/server
    void getSystemSettings().then((settings) => {
      if (settings && typeof settings === 'object') {
        const nextPerms: LiveCommsPermissions = {
          allowPlayerToMaster: settings.comms_allow_player_to_master !== 'false',
          allowPlayerToPlayer: settings.comms_allow_player_to_player === 'true',
        };
        setCommsPermissionsState(nextPerms);
        commsPermissionsRef.current = nextPerms;
        setCommsPermissionsLocal(nextPerms);
      }
    }).catch(() => {});

    if (idObj.id) {
      const roleHint: 'master' | 'player' = isPlayerMode() ? 'player' : 'master';
      void getWhispersAction(idObj.id, getActiveCampaignIdHint(), roleHint).then((res) => {
        if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
          addIncomingWhispers(res.data, false);
        }
      }).catch(() => {});
    }

    return () => {
      webrtcHostRef.current?.stop();
      webrtcClientRef.current?.disconnect();
      if (serverDockerPollTimerRef.current) {
        clearInterval(serverDockerPollTimerRef.current);
        serverDockerPollTimerRef.current = null;
      }
    };
  }, [addIncomingWhispers, getActiveCampaignIdHint]);

  const resolvePolicyFromDbOrDefault = useCallback(
    async (
      deviceId: string,
      deviceName: string,
      userAgent: string,
      campaignId?: string,
      characterName?: string
    ): Promise<LiveDevicePolicy> => {
      const defaultPolicy = buildDefaultPlayerPolicy(deviceId, deviceName);
      if (characterName) {
        defaultPolicy.characterName = characterName;
      }
      try {
        // Registra il peer connesso nella tabella Device locale del Master così appare in "Dispositivi Live"
        await registerDeviceAction(deviceId, deviceName, campaignId, undefined, userAgent, undefined, characterName);
        const devsRes = await getDevicesAction();
        if (devsRes?.success && Array.isArray(devsRes.data)) {
          const existing = devsRes.data.find((d: any) => d.id === deviceId);
          if (existing) {
            let blockedViews = defaultPolicy.blockedViews;
            const useCustom = Boolean(existing.use_custom_views);
            if (useCustom) {
              try {
                const parsed = JSON.parse(existing.blocked_views || '[]');
                if (Array.isArray(parsed)) blockedViews = parsed;
              } catch {}
            }
            let blockedNpcs: string[] = [];
            let blockedLocations: string[] = [];
            try {
              blockedNpcs = JSON.parse(existing.blocked_npcs || '[]');
            } catch {}
            try {
              blockedLocations = JSON.parse(existing.blocked_locations || '[]');
            } catch {}

            return {
              deviceId,
              deviceName: existing.name || deviceName,
              mode: existing.mode === 'master' ? 'master' : 'player',
              isBlocked: Boolean(existing.is_blocked),
              useCustomViews: useCustom,
              blockedViews,
              blockedNpcs: Array.isArray(blockedNpcs) ? blockedNpcs : [],
              blockedLocations: Array.isArray(blockedLocations) ? blockedLocations : [],
              blockedBehavior: getBlockedBehavior(),
              characterName: existing.character_name || characterName || undefined,
              assignedPcId: existing.assigned_pc_id || undefined,
              allowPlayerToMaster: commsPermissionsRef.current.allowPlayerToMaster,
              allowPlayerToPlayer: commsPermissionsRef.current.allowPlayerToPlayer,
            };
          }
        }
      } catch {
        // Fallback silenzioso a policy standard giocatore
      }
      return {
        ...defaultPolicy,
        allowPlayerToMaster: commsPermissionsRef.current.allowPlayerToMaster,
        allowPlayerToPlayer: commsPermissionsRef.current.allowPlayerToPlayer,
      };
    },
    []
  );

  const buildLiveHostRoster = useCallback((peers: LivePeerDevice[]): LiveTableRosterMember[] => {
    return peers
      .filter((p) => !p.policy.isBlocked && p.policy.mode !== 'master')
      .map((p) => ({
        deviceId: p.deviceId,
        deviceName: p.deviceName,
        characterName: p.characterName || p.policy.characterName || null,
        assignedPcId: p.policy.assignedPcId || null,
        isOnline: p.status === 'connected',
      }));
  }, []);

  const broadcastTableRoster = useCallback(
    async (overridePerms?: LiveCommsPermissions, peersOverride?: LivePeerDevice[]) => {
      const peers = peersOverride ?? connectedPeersRef.current;
      const perms = overridePerms ?? commsPermissionsRef.current;
      const liveRoster = buildLiveHostRoster(peers);
      if (!isClientConnected) {
        setTableRoster(liveRoster);
      }
      if (peers.length === 0) return;

      const msg: LiveProtocolMessage = {
        type: 'TABLE_ROSTER',
        roster: perms.allowPlayerToPlayer ? liveRoster : [],
        commsPermissions: perms,
        updatedAt: new Date().toISOString(),
      };

      for (const peer of peers) {
        if (peer.transport === 'p2p-webrtc') {
          webrtcHostRef.current?.sendToPeer(peer.peerId, msg);
        } else if (peer.transport === 'android-nearby') {
          await sendNearbyMessage(peer.peerId, msg);
        }
      }
    },
    [buildLiveHostRoster, isClientConnected]
  );

  const sendFilteredSnapshotToPeer = useCallback(
    async (peer: LivePeerDevice, cachedSource?: any) => {
      snapshotVersionRef.current += 1;
      const version = snapshotVersionRef.current;

      let source = cachedSource;
      if (!source) {
        const res = await fetchBootstrapData(getActiveCampaignIdHint());
        if (!res?.success || !res?.data) return;
        source = res.data;
      }

      let systemRules = Array.isArray(source?.systemRules) ? source.systemRules : undefined;
      if (!systemRules) {
        try {
          systemRules = await loadAndSeedSheetManualRules();
        } catch {}
      }

      const perms = commsPermissionsRef.current;
      const liveRoster = buildLiveHostRoster(connectedPeersRef.current);
      const assetMap = await collectInlineAssetMap(source, peer.policy);
      const snapshot = buildSanitizedSnapshotForDevice(
        {
          ...source,
          systemRules,
          commsPermissions: perms,
          tableRoster: peer.policy.mode === 'master' || perms.allowPlayerToPlayer ? liveRoster : [],
        },
        {
          ...peer.policy,
          allowPlayerToMaster: perms.allowPlayerToMaster,
          allowPlayerToPlayer: perms.allowPlayerToPlayer,
        },
        identity.name || 'Master',
        version,
        assetMap
      );
      const jsonStr = JSON.stringify(snapshot);

      if (peer.transport === 'p2p-webrtc') {
        await webrtcHostRef.current?.sendSnapshotToPeer(peer.peerId, jsonStr);
      } else if (peer.transport === 'android-nearby') {
        await sendNearbySnapshot(peer.peerId, jsonStr);
      }
    },
    [buildLiveHostRoster, getActiveCampaignIdHint, identity.name]
  );

  const broadcastSnapshotToAll = useCallback(async () => {
    const peers = connectedPeersRef.current;
    if (peers.length === 0) return;

    const res = await fetchBootstrapData(getActiveCampaignIdHint());
    if (!res?.success || !res?.data) return;

    await Promise.all(
      peers.map(async (peer) => {
        try {
          await sendFilteredSnapshotToPeer(peer, res.data);
        } catch {}
      })
    );
  }, [getActiveCampaignIdHint, sendFilteredSnapshotToPeer]);

  const syncPolicyToLivePeer = useCallback(
    async (deviceId: string, newPolicy: LiveDevicePolicy) => {
      const targetPeers = connectedPeersRef.current.filter((p) => p.deviceId === deviceId);
      if (targetPeers.length === 0) return;

      setConnectedPeers((prev) =>
        prev.map((p) => (p.deviceId === deviceId ? { ...p, policy: newPolicy } : p))
      );

      const policyMsg: LiveProtocolMessage = {
        type: 'DEVICE_POLICY',
        policy: newPolicy,
        updatedAt: new Date().toISOString(),
      };

      const sourceRes = await fetchBootstrapData(getActiveCampaignIdHint());
      const source = sourceRes?.success ? sourceRes.data : undefined;

      for (const peer of targetPeers) {
        if (peer.transport === 'p2p-webrtc') {
          webrtcHostRef.current?.sendToPeer(peer.peerId, policyMsg);
        } else if (peer.transport === 'android-nearby') {
          await sendNearbyMessage(peer.peerId, policyMsg);
        }
        // Re-invia snapshot aggiornato con i nuovi filtri PNG / Luoghi / Sezioni
        await sendFilteredSnapshotToPeer({ ...peer, policy: newPolicy }, source);
      }
    },
    [getActiveCampaignIdHint, sendFilteredSnapshotToPeer]
  );

  const handleHostIncomingHello = useCallback(
    async (
      transport: 'p2p-webrtc' | 'android-nearby',
      peerConnId: string,
      hello: Extract<LiveProtocolMessage, { type: 'HELLO' }>,
      sendMsg: (msg: LiveProtocolMessage) => Promise<void> | void,
      roomCodeLabel: string
    ) => {
      const rejectConnection = async (reason: string) => {
        if (transport === 'p2p-webrtc') {
          webrtcHostRef.current?.rejectAndClosePeer(peerConnId, reason);
        } else {
          try {
            await sendMsg({ type: 'JOIN_REJECTED', reason });
            await NearbyPlugin.disconnectFromEndpoint({ endpointId: peerConnId });
          } catch {}
        }
      };

      // Se il client si collega tramite QR/link, il token di sessione deve combaciare esattamente
      if (hello.sessionToken && hostSessionTokenRef.current && hello.sessionToken !== hostSessionTokenRef.current) {
        await rejectConnection('QR Code scaduto o relativo a un altro Tavolo Live. Chiedi al Master il nuovo QR.');
        return;
      }

      const campaignIdHint = getActiveCampaignIdHint();
      const bootstrapRes = await fetchBootstrapData(campaignIdHint);
      const campaignName = bootstrapRes?.data?.activeCampaign?.name || 'Campagna D&D';
      const resolvedCampaignId = bootstrapRes?.data?.activeCampaign?.id || campaignIdHint || '';

      if (hello.expectedCampaignId && resolvedCampaignId && hello.expectedCampaignId !== resolvedCampaignId) {
        await rejectConnection('Questo QR appartiene a una campagna diversa da quella attualmente attiva sul Master.');
        return;
      }

      const policy = await resolvePolicyFromDbOrDefault(
        hello.deviceId,
        hello.deviceName,
        hello.userAgent,
        resolvedCampaignId || campaignIdHint,
        hello.characterName
      );

      const newPeer: LivePeerDevice = {
        peerId: peerConnId,
        deviceId: hello.deviceId,
        deviceName: policy.deviceName || hello.deviceName,
        characterName: policy.characterName || hello.characterName,
        userAgent: hello.userAgent,
        transport,
        status: 'connected',
        connectedAt: new Date().toISOString(),
        lastSeen: new Date().toISOString(),
        policy,
      };

      setConnectedPeers((prev) => {
        const filtered = prev.filter((p) => p.peerId !== peerConnId && p.deviceId !== hello.deviceId);
        return [...filtered, newPeer];
      });

      window.dispatchEvent(new CustomEvent('dnd-live-peers-changed'));

      await sendMsg({
        type: 'WELCOME',
        roomCode: roomCodeLabel,
        masterName: identity.name || 'Dungeon Master',
        campaignId: resolvedCampaignId,
        campaignName,
        policy,
      });

      if (bootstrapRes?.success && bootstrapRes?.data) {
        await sendFilteredSnapshotToPeer(newPeer, bootstrapRes.data);
      }

      // Inoltra eventuali sussurri pregressi al giocatore connesso
      try {
        const wRes = await getWhispersAction(hello.deviceId, resolvedCampaignId, policy.mode === 'master' ? 'master' : 'player');
        if (wRes?.success && Array.isArray(wRes.data)) {
          for (const w of wRes.data.slice(0, 20).reverse()) {
            await sendMsg({
              type: 'WHISPER_MESSAGE',
              message: {
                id: w.id,
                campaignId: w.campaignId,
                targetDeviceId: w.targetDeviceId,
                targetPcName: w.targetPcName,
                senderDeviceId: w.senderDeviceId || null,
                senderRole: w.senderRole === 'player' ? 'player' : 'master',
                senderName: w.senderName || identity.name || 'Dungeon Master',
                content: w.content,
                isRead: Boolean(w.isRead),
                createdAt: w.createdAt,
              },
            });
          }
        }
      } catch {}

      const displayPeerTitle = newPeer.characterName
        ? `${newPeer.characterName} (${hello.deviceName})`
        : hello.deviceName;

      toast({
        title: `${displayPeerTitle} connesso!`,
        description: `Canale ${transport === 'p2p-webrtc' ? 'P2P WebRTC' : 'Nearby Offline'} attivo.`,
      });
    },
    [getActiveCampaignIdHint, identity.name, resolvePolicyFromDbOrDefault, sendFilteredSnapshotToPeer, toast]
  );

  const handleHostPeerMessage = useCallback(
    async (
      transport: 'p2p-webrtc' | 'android-nearby',
      peerConnId: string,
      msg: LiveProtocolMessage,
      sendMsg: (out: LiveProtocolMessage) => Promise<void> | void
    ) => {
      if (msg.type === 'PLAYER_WHISPER') {
        const peer = connectedPeersRef.current.find((p) => p.peerId === peerConnId);
        if (peer?.policy?.isBlocked) {
          await sendMsg({
            type: 'WHISPER_REJECTED',
            messageId: msg.id,
            reason: 'Il tuo dispositivo è attualmente isolato dal Master.',
          });
          return;
        }
        const perms = commsPermissionsRef.current;
        const targetId = (msg.targetDeviceId || '').trim();
        if (!targetId || targetId === 'ALL') {
          await sendMsg({
            type: 'WHISPER_REJECTED',
            messageId: msg.id,
            reason: 'I giocatori non possono inviare annunci a tutto il tavolo.',
          });
          return;
        }
        if (targetId === 'MASTER' && !perms.allowPlayerToMaster) {
          await sendMsg({
            type: 'WHISPER_REJECTED',
            messageId: msg.id,
            reason: 'Il Dungeon Master ha disabilitato i messaggi dai giocatori.',
          });
          return;
        }
        if (targetId !== 'MASTER' && !perms.allowPlayerToPlayer) {
          await sendMsg({
            type: 'WHISPER_REJECTED',
            messageId: msg.id,
            reason: 'Il Dungeon Master ha disabilitato i messaggi tra giocatori.',
          });
          return;
        }
        const senderDeviceId = peer?.deviceId || msg.senderDeviceId;
        if (targetId === senderDeviceId) {
          await sendMsg({
            type: 'WHISPER_REJECTED',
            messageId: msg.id,
            reason: 'Non puoi inviare un messaggio a te stesso.',
          });
          return;
        }

        const cleanContent = (msg.content || '').trim();
        if (!cleanContent) return;

        const senderName = (peer?.characterName || peer?.deviceName || msg.senderName || 'Giocatore').trim();
        const campaignId = msg.campaignId || getActiveCampaignIdHint() || null;
        const targetPeer = targetId !== 'MASTER'
          ? connectedPeersRef.current.find((p) => p.deviceId === targetId)
          : undefined;
        const targetPcName =
          targetId === 'MASTER'
            ? 'Dungeon Master'
            : msg.targetPcName || targetPeer?.characterName || targetPeer?.deviceName || null;

        const saveRes = await sendWhisperAction({
          id: msg.id,
          campaignId,
          targetDeviceId: targetId,
          targetPcName,
          senderDeviceId,
          senderRole: 'player',
          senderName,
          content: cleanContent,
        });

        if (saveRes && saveRes.success === false) {
          await sendMsg({
            type: 'WHISPER_REJECTED',
            messageId: msg.id,
            reason: saveRes.error || 'Messaggio non consentito.',
          });
          return;
        }

        const whisperObj: LiveWhisperMessage = {
          id: saveRes?.data?.id || msg.id,
          campaignId,
          targetDeviceId: targetId,
          targetPcName,
          senderDeviceId,
          senderRole: 'player',
          senderName,
          content: cleanContent,
          isRead: false,
          createdAt: saveRes?.data?.createdAt || msg.createdAt || new Date().toISOString(),
        };

        if (targetId === 'MASTER') {
          addIncomingWhispers([whisperObj], true);
        } else {
          const forwardFrame: LiveProtocolMessage = {
            type: 'WHISPER_MESSAGE',
            message: whisperObj,
          };
          const recipients = connectedPeersRef.current.filter((p) => p.deviceId === targetId);
          for (const rec of recipients) {
            if (rec.transport === 'p2p-webrtc') {
              webrtcHostRef.current?.sendToPeer(rec.peerId, forwardFrame);
            } else if (rec.transport === 'android-nearby') {
              await sendNearbyMessage(rec.peerId, forwardFrame);
            }
          }
        }
        return;
      }

      if (msg.type === 'BACKPACK_UPSERT' || msg.type === 'BACKPACK_DELETE') {
        const peer = connectedPeersRef.current.find((p) => p.peerId === peerConnId);
        if (peer?.policy?.isBlocked) {
          await sendMsg({
            type: 'BACKPACK_ACK',
            requestId: msg.requestId,
            success: false,
            error: 'Il tuo dispositivo è attualmente isolato dal Master.',
          });
          return;
        }
        const targetCharId = msg.type === 'BACKPACK_UPSERT' ? msg.item.characterId : msg.characterId;
        if (
          peer?.policy?.mode === 'player' &&
          peer.policy.assignedPcId &&
          targetCharId &&
          peer.policy.assignedPcId !== targetCharId
        ) {
          await sendMsg({
            type: 'BACKPACK_ACK',
            requestId: msg.requestId,
            success: false,
            error: 'Non autorizzato a modificare lo zaino di un altro eroe.',
          });
          return;
        }
        try {
          if (msg.type === 'BACKPACK_UPSERT') {
            const targetCampaignId = getActiveCampaignIdHint() || msg.item.campaignId;
            const res = await saveCharacterBackpackItem({
              ...msg.item,
              campaignId: targetCampaignId,
              characterId: targetCharId,
            });
            if (!res?.success) {
              await sendMsg({
                type: 'BACKPACK_ACK',
                requestId: msg.requestId,
                success: false,
                error: res?.error || 'Errore salvataggio oggetto nello zaino.',
              });
              return;
            }
            const savedItem = res.item || (res as any).data?.item;
            await sendMsg({
              type: 'BACKPACK_ACK',
              requestId: msg.requestId,
              success: true,
              item: savedItem,
              itemId: savedItem?.id || msg.item.id,
            });
          } else {
            const res = await deleteCharacterBackpackItem(msg.itemId);
            if (!res?.success) {
              await sendMsg({
                type: 'BACKPACK_ACK',
                requestId: msg.requestId,
                success: false,
                error: res?.error || 'Errore eliminazione oggetto dallo zaino.',
              });
              return;
            }
            await sendMsg({
              type: 'BACKPACK_ACK',
              requestId: msg.requestId,
              success: true,
              itemId: msg.itemId,
            });
          }
          triggerBootstrapReload();
          setTimeout(() => {
            void broadcastSnapshotToAll();
          }, 200);
        } catch (err: any) {
          await sendMsg({
            type: 'BACKPACK_ACK',
            requestId: msg.requestId,
            success: false,
            error: err?.message || 'Errore sincronizzazione zaino.',
          });
        }
        return;
      }

      if (msg.type !== 'PC_UPSERT') return;

      const peer = connectedPeersRef.current.find((p) => p.peerId === peerConnId);
      const ownerDeviceId = peer?.deviceId || msg.pc.ownerDeviceId || peerConnId;
      const targetCampaignId = getActiveCampaignIdHint() || msg.pc.campaignId;

      if (!targetCampaignId) {
        await sendMsg({
          type: 'PC_UPSERT_ACK',
          requestId: msg.requestId,
          success: false,
          error: 'Nessuna campagna attiva trovata sul Master.',
        });
        return;
      }

      const rawImage =
        msg.imageDataUrl && msg.imageDataUrl.startsWith('data:image/')
          ? msg.imageDataUrl
          : msg.pc.imageUrl && msg.pc.imageUrl.startsWith('data:image/')
            ? msg.pc.imageUrl
            : msg.pc.imageUrl || null;

      let incomingSheetData = msg.pc.sheetData;
      if (rawImage && incomingSheetData && typeof incomingSheetData === 'string') {
        try {
          const parsedSheet = JSON.parse(incomingSheetData);
          if (parsedSheet && typeof parsedSheet === 'object') {
            if (!parsedSheet.appearance || typeof parsedSheet.appearance !== 'object') {
              parsedSheet.appearance = {};
            }
            if (!parsedSheet.appearance.portraitUrl || String(parsedSheet.appearance.portraitUrl).startsWith('data:')) {
              parsedSheet.appearance.portraitUrl = rawImage;
              incomingSheetData = JSON.stringify(parsedSheet);
            }
          }
        } catch {}
      }

      try {
        const res = await savePlayerCharacter({
          ...msg.pc,
          ...(incomingSheetData !== undefined ? { sheetData: incomingSheetData } : {}),
          campaignId: targetCampaignId,
          ownerDeviceId,
          imageUrl: rawImage,
        });

        if (!res?.success || !res?.data?.id) {
          await sendMsg({
            type: 'PC_UPSERT_ACK',
            requestId: msg.requestId,
            success: false,
            error: res?.error || 'Errore salvataggio scheda sul Master.',
          });
          return;
        }

        const savedPcId = res.data.id as string;
        const cleanCharName = (msg.pc.name || peer?.characterName || '').trim();

        // Aggiorna la policy e il Device associato con assigned_pc_id e character_name
        await updateDeviceConfigAction(ownerDeviceId, {
          assigned_pc_id: savedPcId,
          character_name: cleanCharName,
        });

        let updatedPeerForSnapshot: LivePeerDevice | null = null;
        setConnectedPeers((prev) =>
          prev.map((p) => {
            if (p.peerId !== peerConnId && p.deviceId !== ownerDeviceId) return p;
            const nextPolicy: LiveDevicePolicy = {
              ...p.policy,
              characterName: cleanCharName || p.policy.characterName,
              assignedPcId: savedPcId,
            };
            const updated: LivePeerDevice = {
              ...p,
              characterName: cleanCharName || p.characterName,
              lastSeen: new Date().toISOString(),
              policy: nextPolicy,
            };
            updatedPeerForSnapshot = updated;
            return updated;
          })
        );

        await sendMsg({
          type: 'PC_UPSERT_ACK',
          requestId: msg.requestId,
          success: true,
          pcId: savedPcId,
          characterName: cleanCharName,
        });

        if (updatedPeerForSnapshot) {
          await sendMsg({
            type: 'DEVICE_POLICY',
            policy: (updatedPeerForSnapshot as LivePeerDevice).policy,
            updatedAt: new Date().toISOString(),
          });
        }

        triggerBootstrapReload();
        window.dispatchEvent(new CustomEvent('dnd-live-peers-changed'));

        // Re-invia gli snapshot filtrati ai peer dopo breve attesa per includere la nuova scheda
        setTimeout(() => {
          void broadcastSnapshotToAll();
        }, 250);

        toast({
          title: `Scheda PG ricevuta: ${cleanCharName || 'Personaggio'}`,
          description: 'Il personaggio è ora visibile in Personaggi Giocanti e nella Bacheca della Taverna.',
        });
      } catch (err: any) {
        await sendMsg({
          type: 'PC_UPSERT_ACK',
          requestId: msg.requestId,
          success: false,
          error: err?.message || 'Errore ricezione scheda PG.',
        });
      }
    },
    [addIncomingWhispers, broadcastSnapshotToAll, getActiveCampaignIdHint, toast]
  );

  const updateCommsPermissions = useCallback(
    async (next: Partial<LiveCommsPermissions>) => {
      const merged: LiveCommsPermissions = {
        allowPlayerToMaster:
          typeof next.allowPlayerToMaster === 'boolean'
            ? next.allowPlayerToMaster
            : commsPermissionsRef.current.allowPlayerToMaster,
        allowPlayerToPlayer:
          typeof next.allowPlayerToPlayer === 'boolean'
            ? next.allowPlayerToPlayer
            : commsPermissionsRef.current.allowPlayerToPlayer,
      };
      applyCommsPermissionsState(merged, true);

      try {
        await saveSystemSetting('comms_allow_player_to_master', merged.allowPlayerToMaster ? 'true' : 'false');
        await saveSystemSetting('comms_allow_player_to_player', merged.allowPlayerToPlayer ? 'true' : 'false');
      } catch {}

      const peers = connectedPeersRef.current;
      const now = new Date().toISOString();
      for (const peer of peers) {
        const updatedPolicy: LiveDevicePolicy = {
          ...peer.policy,
          allowPlayerToMaster: merged.allowPlayerToMaster,
          allowPlayerToPlayer: merged.allowPlayerToPlayer,
        };
        const policyMsg: LiveProtocolMessage = {
          type: 'DEVICE_POLICY',
          policy: updatedPolicy,
          updatedAt: now,
        };
        if (peer.transport === 'p2p-webrtc') {
          webrtcHostRef.current?.sendToPeer(peer.peerId, policyMsg);
        } else if (peer.transport === 'android-nearby') {
          await sendNearbyMessage(peer.peerId, policyMsg);
        }
      }
      await broadcastTableRoster(merged, peers);
    },
    [applyCommsPermissionsState, broadcastTableRoster]
  );

  const sendWhisperToPeers = useCallback(
    async (params: {
      targetDeviceIds?: string[];
      targetAll?: boolean;
      content: string;
      campaignId?: string;
      senderName?: string;
    }) => {
      const cleanContent = (params.content || '').trim();
      if (!cleanContent) return false;
      const campaignId = params.campaignId || getActiveCampaignIdHint() || null;
      const senderName = (params.senderName || identity.name || 'Dungeon Master').trim();
      const senderDeviceId = identityRef.current.id || null;

      const res = await sendWhisperAction({
        campaignId,
        targetDeviceId: params.targetAll ? 'ALL' : params.targetDeviceIds?.[0] || 'ALL',
        targetDeviceIds: !params.targetAll && params.targetDeviceIds?.length ? params.targetDeviceIds : undefined,
        senderDeviceId,
        senderRole: 'master',
        senderName,
        content: cleanContent,
      });

      const createdList: any[] = res?.success
        ? Array.isArray(res.data)
          ? res.data
          : res.data
            ? [res.data]
            : []
        : [];

      const localCreated: LiveWhisperMessage[] = createdList.map((row) => ({
        id: row.id,
        campaignId: row.campaignId ?? campaignId,
        targetDeviceId: row.targetDeviceId ?? 'ALL',
        targetPcName: row.targetPcName ?? null,
        senderDeviceId: row.senderDeviceId ?? senderDeviceId,
        senderRole: 'master',
        senderName: row.senderName || senderName,
        content: row.content || cleanContent,
        isRead: true,
        createdAt: row.createdAt || new Date().toISOString(),
      }));

      const peers = connectedPeersRef.current;
      for (const peer of peers) {
        const shouldSend =
          Boolean(params.targetAll) ||
          (Array.isArray(params.targetDeviceIds) && params.targetDeviceIds.includes(peer.deviceId));
        if (!shouldSend) continue;

        const matchingRow =
          createdList.find((r) => r.targetDeviceId === peer.deviceId) || createdList[0];

        const msgObj: LiveWhisperMessage = {
          id: matchingRow?.id || `wh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          campaignId,
          targetDeviceId: params.targetAll ? 'ALL' : peer.deviceId,
          targetPcName: params.targetAll ? null : (peer.characterName || peer.deviceName),
          senderDeviceId,
          senderRole: 'master',
          senderName,
          content: cleanContent,
          isRead: false,
          createdAt: matchingRow?.createdAt || new Date().toISOString(),
        };

        const frame: LiveProtocolMessage = {
          type: 'WHISPER_MESSAGE',
          message: msgObj,
        };

        if (peer.transport === 'p2p-webrtc') {
          webrtcHostRef.current?.sendToPeer(peer.peerId, frame);
        } else if (peer.transport === 'android-nearby') {
          await sendNearbyMessage(peer.peerId, frame);
        }
      }

      if (localCreated.length > 0) {
        addIncomingWhispers(localCreated, false);
      } else if (peers.length > 0) {
        const fallbackId = `wh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        addIncomingWhispers(
          [
            {
              id: fallbackId,
              campaignId,
              targetDeviceId: params.targetAll ? 'ALL' : params.targetDeviceIds?.[0] || 'ALL',
              senderDeviceId,
              senderRole: 'master',
              senderName,
              content: cleanContent,
              isRead: true,
              createdAt: new Date().toISOString(),
            },
          ],
          false
        );
      }

      return Boolean(res?.success || peers.length > 0);
    },
    [addIncomingWhispers, getActiveCampaignIdHint, identity.name]
  );

  const sendMessageAsPlayer = useCallback(
    async (params: {
      targetDeviceId: string;
      targetPcName?: string | null;
      content: string;
      campaignId?: string;
    }): Promise<{ success: boolean; error?: string }> => {
      const cleanContent = (params.content || '').trim();
      if (!cleanContent) {
        return { success: false, error: 'Il messaggio non può essere vuoto.' };
      }
      const targetId = (params.targetDeviceId || '').trim();
      if (!targetId || targetId === 'ALL') {
        return { success: false, error: 'Destinatario non valido.' };
      }
      const perms = commsPermissionsRef.current;
      if (targetId === 'MASTER' && !perms.allowPlayerToMaster) {
        return { success: false, error: 'Il Master ha disabilitato i messaggi dei giocatori.' };
      }
      if (targetId !== 'MASTER' && !perms.allowPlayerToPlayer) {
        return { success: false, error: 'Il Master ha disabilitato i messaggi tra giocatori.' };
      }

      const idObj = identityRef.current.id ? identityRef.current : getOrInitDeviceIdentity();
      const senderName = (
        playerCharacterNameRef.current ||
        clientPolicy?.characterName ||
        idObj.name ||
        'Giocatore'
      ).trim();
      const campaignId =
        params.campaignId ||
        remoteSnapshot?.activeCampaign?.id ||
        getActiveCampaignIdHint() ||
        null;
      const msgId = `wh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const createdAt = new Date().toISOString();

      const optimistic: LiveWhisperMessage = {
        id: msgId,
        campaignId,
        targetDeviceId: targetId,
        targetPcName: targetId === 'MASTER' ? 'Dungeon Master' : (params.targetPcName || null),
        senderDeviceId: idObj.id,
        senderRole: 'player',
        senderName,
        content: cleanContent,
        isRead: true,
        createdAt,
      };
      addIncomingWhispers([optimistic], false);

      if (isClientConnected) {
        const frame: LiveProtocolMessage = {
          type: 'PLAYER_WHISPER',
          id: msgId,
          campaignId,
          targetDeviceId: targetId,
          targetPcName: optimistic.targetPcName,
          senderDeviceId: idObj.id,
          senderName,
          content: cleanContent,
          createdAt,
        };
        let sent = false;
        if (clientTransport === 'p2p-webrtc' && webrtcClientRef.current) {
          sent = webrtcClientRef.current.sendMessage(frame);
        } else if (clientTransport === 'android-nearby' && nearbyClientEndpointRef.current) {
          await sendNearbyMessage(nearbyClientEndpointRef.current, frame);
          sent = true;
        } else if (clientTransport === 'server-docker' && serverDockerBaseUrlRef.current) {
          const rpcRes = await platformHttpJson<any>(`${serverDockerBaseUrlRef.current}/api/action`, {
            method: 'POST',
            body: {
              action: 'sendWhisperAction',
              args: [
                {
                  id: msgId,
                  campaignId,
                  targetDeviceId: targetId,
                  targetPcName: optimistic.targetPcName,
                  senderDeviceId: idObj.id,
                  senderRole: 'player',
                  senderName,
                  content: cleanContent,
                },
              ],
            },
          });
          sent = Boolean(rpcRes.ok && rpcRes.data?.ok && rpcRes.data?.result?.success !== false);
          if (!sent) {
            setWhispers((prev) => prev.filter((w) => w.id !== msgId));
            return {
              success: false,
              error: rpcRes.data?.result?.error || rpcRes.error || 'Invio al Server non riuscito.',
            };
          }
          return { success: true };
        }
        if (!sent) {
          setWhispers((prev) => prev.filter((w) => w.id !== msgId));
          return { success: false, error: 'Canale verso il Master non pronto.' };
        }
        return { success: true };
      }

      const res = await sendWhisperAction({
        id: msgId,
        campaignId,
        targetDeviceId: targetId,
        targetPcName: optimistic.targetPcName,
        senderDeviceId: idObj.id,
        senderRole: 'player',
        senderName,
        content: cleanContent,
      });

      if (!res?.success) {
        setWhispers((prev) => prev.filter((w) => w.id !== msgId));
        return { success: false, error: res?.error || 'Invio messaggio non riuscito.' };
      }
      return { success: true };
    },
    [
      addIncomingWhispers,
      clientPolicy?.characterName,
      clientTransport,
      getActiveCampaignIdHint,
      isClientConnected,
      remoteSnapshot?.activeCampaign?.id,
    ]
  );

  // --- HOST: WebRTC P2P ---
  const startWebRtcHost = useCallback(
    async (customCode?: string, cfg?: LivePeerJsConfig) => {
      if (isWebRtcHostStarting) return;
      // Genera SEMPRE codice stanza (80 bit CSPRNG) e token sessione (130 bit CSPRNG) nuovi
      const roomCode = normalizeRoomCode(customCode || generateRoomCode());
      const sessionToken = generateSessionToken();
      const activeCfg = cfg ?? hostPeerJsConfig;
      if (!customCode) {
        webrtcRetryCountRef.current = 0;
      }

      setIsWebRtcHostStarting(true);
      setHostRoomCode(roomCode);
      setHostSessionToken(sessionToken);
      hostSessionTokenRef.current = sessionToken;

      if (cfg) {
        setHostPeerJsConfig(cfg);
        localStorage.setItem('dnd_live_peerjs_config', JSON.stringify(cfg));
      }

      const qrPayload = encodeJoinQrPayload({
        type: 'p2p-webrtc',
        code: roomCode,
        sessionToken,
        campaignId: getActiveCampaignIdHint(),
        peerConfig: activeCfg,
      });
      setHostJoinLink(qrPayload);
      try {
        const qr = await generateQrDataUrl(qrPayload);
        setHostJoinQrUrl(qr);
      } catch {}

      if (!webrtcHostRef.current) {
        webrtcHostRef.current = new WebRtcTableHost();
      }

      const launchHost = (targetCode: string, targetToken: string) => {
        webrtcHostRef.current?.start(
          targetCode,
          {
            onReady: () => {
              webrtcRetryCountRef.current = 0;
              setIsWebRtcHostStarting(false);
              setIsWebRtcHostActive(true);
              toast({
                title: 'Tavolo Live Avviato',
                description: `Nuovo codice casuale ${targetCode} e QR protetto generati.`,
              });
            },
            onPeerHello: (connId, hello, sendFn) => {
              void handleHostIncomingHello('p2p-webrtc', connId, hello, sendFn, targetCode);
            },
            onPeerMessage: (connId, msg, sendFn) => {
              void handleHostPeerMessage('p2p-webrtc', connId, msg, sendFn);
            },
            onPeerClosed: (connId) => {
              setConnectedPeers((prev) => prev.filter((p) => p.peerId !== connId));
              window.dispatchEvent(new CustomEvent('dnd-live-peers-changed'));
            },
            onError: async (errMsg, errType) => {
              if (errType === 'unavailable-id' && !customCode && webrtcRetryCountRef.current < 2) {
                webrtcRetryCountRef.current += 1;
                const retryCode = generateRoomCode();
                const retryToken = generateSessionToken();
                setHostRoomCode(retryCode);
                setHostSessionToken(retryToken);
                hostSessionTokenRef.current = retryToken;
                const retryPayload = encodeJoinQrPayload({
                  type: 'p2p-webrtc',
                  code: retryCode,
                  sessionToken: retryToken,
                  campaignId: getActiveCampaignIdHint(),
                  peerConfig: activeCfg,
                });
                setHostJoinLink(retryPayload);
                try {
                  const retryQr = await generateQrDataUrl(retryPayload);
                  setHostJoinQrUrl(retryQr);
                } catch {}
                launchHost(retryCode, retryToken);
                return;
              }
              setIsWebRtcHostStarting(false);
              setIsWebRtcHostActive(false);
              toast({
                variant: 'destructive',
                title: 'Errore Tavolo P2P',
                description: errMsg,
              });
            },
          },
          activeCfg
        );
      };

      launchHost(roomCode, sessionToken);
    },
    [getActiveCampaignIdHint, handleHostIncomingHello, handleHostPeerMessage, hostPeerJsConfig, isWebRtcHostStarting, toast]
  );

  const stopWebRtcHost = useCallback(() => {
    webrtcHostRef.current?.stop();
    setIsWebRtcHostActive(false);
    setIsWebRtcHostStarting(false);
    setConnectedPeers((prev) => prev.filter((p) => p.transport !== 'p2p-webrtc'));
    if (!isNearbyHostActive) {
      setHostRoomCode('');
      setHostSessionToken('');
      hostSessionTokenRef.current = '';
    }
    setHostJoinQrUrl('');
    setHostJoinLink('');
    toast({ title: 'Tavolo P2P Chiuso' });
  }, [isNearbyHostActive, toast]);

  const regenerateWebRtcHost = useCallback(async () => {
    if (isWebRtcHostStarting) return;
    webrtcHostRef.current?.stop();
    setIsWebRtcHostActive(false);
    setConnectedPeers((prev) => prev.filter((p) => p.transport !== 'p2p-webrtc'));
    await startWebRtcHost(undefined, hostPeerJsConfig);
  }, [hostPeerJsConfig, isWebRtcHostStarting, startWebRtcHost]);

  // --- HOST: Android Nearby Offline ---
  const clearNearbyListeners = useCallback(async () => {
    for (const handle of nearbyListenersRef.current) {
      try {
        await handle.remove();
      } catch {}
    }
    nearbyListenersRef.current = [];
  }, []);

  const startNearbyHost = useCallback(async () => {
    if (!isAndroidNearbyAvailable()) {
      toast({
        variant: 'destructive',
        title: 'Solo su App Android (APK)',
        description: nearbyUnsupportedReason || 'Usa il Codice P2P o il QR Browser su questa piattaforma.',
      });
      return;
    }

    try {
      const perm = await NearbyPlugin.requestPermissions();
      if (!perm?.granted) {
        toast({
          variant: 'destructive',
          title: 'Permessi Bluetooth/Wi-Fi Negati',
          description: 'Concedi i permessi "Dispositivi nelle vicinanze" nelle impostazioni Android.',
        });
        return;
      }

      await clearNearbyListeners();
      const collector = nearbyCollectorRef.current;
      collector.clear();

      // Se WebRTC è già attivo in questa sessione, condividi lo stesso codice sessione; altrimenti genera un nuovo codice CSPRNG
      const roomCode = isWebRtcHostActive && hostRoomCode ? hostRoomCode : generateRoomCode();
      if (!isWebRtcHostActive || !hostRoomCode) {
        const sessionToken = generateSessionToken();
        setHostRoomCode(roomCode);
        setHostSessionToken(sessionToken);
        hostSessionTokenRef.current = sessionToken;
      }

      const hPayload = await NearbyPlugin.addListener('payloadReceived', ({ endpointId, data }) => {
        try {
          const msg = JSON.parse(data) as LiveProtocolMessage;
          if (msg.type === 'HELLO') {
            void handleHostIncomingHello(
              'android-nearby',
              endpointId,
              msg,
              (outMsg) => sendNearbyMessage(endpointId, outMsg),
              roomCode
            );
          } else if (msg.type === 'PING') {
            void sendNearbyMessage(endpointId, { type: 'PONG', ts: msg.ts });
          } else if (
            msg.type === 'PC_UPSERT' ||
            msg.type === 'PLAYER_WHISPER' ||
            msg.type === 'BACKPACK_UPSERT' ||
            msg.type === 'BACKPACK_DELETE'
          ) {
            void handleHostPeerMessage(
              'android-nearby',
              endpointId,
              msg,
              (outMsg) => sendNearbyMessage(endpointId, outMsg)
            );
          }
        } catch {}
      });

      const hDisc = await NearbyPlugin.addListener('endpointDisconnected', ({ endpointId }) => {
        setConnectedPeers((prev) => prev.filter((p) => p.peerId !== endpointId));
        window.dispatchEvent(new CustomEvent('dnd-live-peers-changed'));
      });

      nearbyListenersRef.current.push(hPayload, hDisc);

      await NearbyPlugin.startAdvertising({
        name: `${identity.name || 'Master'} [${roomCode}]`,
        serviceId: NEARBY_SERVICE_ID,
      });

      setIsNearbyHostActive(true);
      toast({
        title: 'Trasmissione Offline Attiva',
        description: 'I dispositivi Android nelle vicinanze possono ora trovarti senza Internet.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Nearby Offline',
        description: err?.message || 'Impossibile avviare la trasmissione Bluetooth/Wi-Fi Direct.',
      });
    }
  }, [clearNearbyListeners, handleHostIncomingHello, handleHostPeerMessage, hostRoomCode, identity.name, isWebRtcHostActive, nearbyUnsupportedReason, toast]);

  const stopNearbyHost = useCallback(async () => {
    try {
      await NearbyPlugin.stopAdvertising();
      await NearbyPlugin.stopAllEndpoints();
    } catch {}
    await clearNearbyListeners();
    setIsNearbyHostActive(false);
    setConnectedPeers((prev) => prev.filter((p) => p.transport !== 'android-nearby'));
    if (!isWebRtcHostActive) {
      setHostRoomCode('');
      setHostSessionToken('');
      hostSessionTokenRef.current = '';
    }
    toast({ title: 'Trasmissione Offline Interrotta' });
  }, [clearNearbyListeners, isWebRtcHostActive, toast]);

  // Auto-broadcast quando il Master modifica dati o permessi globali
  useEffect(() => {
    if (!isWebRtcHostActive && !isNearbyHostActive) return;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleBroadcast = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const visible = getVisibleViews();
        const globalBlocked = NAV_SECTIONS.map((s) => s.id).filter((id) => !visible.includes(id));
        const behavior = getBlockedBehavior();
        // Aggiorna prima la policy di tutti i peer che seguono la pulsantiera globale
        const toUpdate = connectedPeersRef.current.filter((p) => !p.policy.useCustomViews);
        for (const peer of toUpdate) {
          const updatedPolicy: LiveDevicePolicy = {
            ...peer.policy,
            blockedViews: globalBlocked,
            blockedBehavior: behavior,
          };
          void syncPolicyToLivePeer(peer.deviceId, updatedPolicy);
        }
        if (toUpdate.length === 0) {
          void broadcastSnapshotToAll();
        }
      }, 450);
    };

    const handleDataUpdated = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void broadcastSnapshotToAll(), 550);
    };

    window.addEventListener('dnd-visible-views-changed', scheduleBroadcast);
    window.addEventListener('dnd-blocked-behavior-changed', scheduleBroadcast);
    window.addEventListener('dnd-data-updated', handleDataUpdated);

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('dnd-visible-views-changed', scheduleBroadcast);
      window.removeEventListener('dnd-blocked-behavior-changed', scheduleBroadcast);
      window.removeEventListener('dnd-data-updated', handleDataUpdated);
    };
  }, [broadcastSnapshotToAll, isNearbyHostActive, isWebRtcHostActive, syncPolicyToLivePeer]);

  // Auto-Sync Master Android <-> Server Docker (avvio, modifiche locali, ritorno in primo piano e polling ogni 60s)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isStandaloneMobileRuntime()) return;

    let lastBgSyncAt = 0;
    const canRunMasterAutoSync = () => {
      if (isPlayerMode() || isClientConnected) return false;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
      const cfg = getMasterServerSyncConfig();
      return Boolean(
        cfg.autoSync &&
        cfg.syncToken &&
        (cfg.localUrl || cfg.externalUrl || cfg.serverUrl)
      );
    };

    const runSilentBidirectionalSync = () => {
      if (!canRunMasterAutoSync()) return;
      lastBgSyncAt = Date.now();
      void syncMasterWithServer('bidirectional', { silent: true });
    };

    let startupTimer: ReturnType<typeof setTimeout> | null = null;
    if (canRunMasterAutoSync()) {
      startupTimer = setTimeout(() => {
        runSilentBidirectionalSync();
      }, 1500);
    }

    let editTimer: ReturnType<typeof setTimeout> | null = null;
    const handleAutoSyncTrigger = (e: any) => {
      if (e?.detail?.fromServerSync) return;
      if (!canRunMasterAutoSync()) return;
      if (editTimer) clearTimeout(editTimer);
      editTimer = setTimeout(() => {
        runSilentBidirectionalSync();
      }, 2800);
    };

    const handleResumeOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (Date.now() - lastBgSyncAt < 8000) return;
      runSilentBidirectionalSync();
    };

    const periodicTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (Date.now() - lastBgSyncAt < 45000) return;
      runSilentBidirectionalSync();
    }, 60000);

    window.addEventListener('dnd-data-updated', handleAutoSyncTrigger);
    window.addEventListener('focus', handleResumeOrFocus);
    document.addEventListener('visibilitychange', handleResumeOrFocus);
    return () => {
      if (startupTimer) clearTimeout(startupTimer);
      if (editTimer) clearTimeout(editTimer);
      clearInterval(periodicTimer);
      window.removeEventListener('dnd-data-updated', handleAutoSyncTrigger);
      window.removeEventListener('focus', handleResumeOrFocus);
      document.removeEventListener('visibilitychange', handleResumeOrFocus);
    };
  }, [isClientConnected]);

  // Sync live tableRoster to connected peers when roster changes on Host
  useEffect(() => {
    if (!isWebRtcHostActive && !isNearbyHostActive) return;
    void broadcastTableRoster(commsPermissionsRef.current, connectedPeers);
  }, [broadcastTableRoster, connectedPeers, isNearbyHostActive, isWebRtcHostActive]);

  // --- CLIENT: Join WebRTC ---
  const joinWebRtcTable = useCallback(
    (
      rawCode: string,
      cfg?: LivePeerJsConfig,
      options?: { sessionToken?: string; expectedCampaignId?: string; characterName?: string }
    ) => {
      const normCode = normalizeRoomCode(rawCode);
      if (!normCode || !isValidHighEntropyRoomCode(normCode)) {
        toast({
          variant: 'destructive',
          title: 'Codice Tavolo non valido',
          description: 'Inserisci il codice completo ad alta entropia del Master (es. TAV-XXXX-XXXX-XXXX-XXXX) oppure scansiona il QR Code.',
        });
        return;
      }

      const idObj = getOrInitDeviceIdentity();
      const chosenCharName = (options?.characterName ?? playerCharacterNameRef.current ?? '').trim();
      if (chosenCharName) {
        setPlayerCharacterName(chosenCharName);
      }

      setIsClientConnecting(true);
      setClientRoomCode(normCode);

      if (!webrtcClientRef.current) {
        webrtcClientRef.current = new WebRtcTableClient();
      }

      webrtcClientRef.current.connect(
        normCode,
        {
          deviceId: idObj.id,
          deviceName: idObj.name,
          ...(chosenCharName ? { characterName: chosenCharName } : {}),
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
          sessionToken: options?.sessionToken,
          expectedCampaignId: options?.expectedCampaignId,
        },
        {
          onWelcome: (welcome) => {
            setIsClientConnecting(false);
            setIsClientConnected(true);
            setClientTransport('p2p-webrtc');
            setClientMasterName(welcome.masterName);
            setClientCampaignName(welcome.campaignName);
            setClientPolicy(welcome.policy);
            applyClientPolicyToLocalStorage(welcome.policy);
            if (
              typeof welcome.policy.allowPlayerToMaster === 'boolean' ||
              typeof welcome.policy.allowPlayerToPlayer === 'boolean'
            ) {
              applyCommsPermissionsState({
                allowPlayerToMaster: welcome.policy.allowPlayerToMaster ?? true,
                allowPlayerToPlayer: welcome.policy.allowPlayerToPlayer ?? false,
              });
            }
            setJoinDialogOpen(false);
            toast({
              title: `Connesso a "${welcome.campaignName}"`,
              description: `Master: ${welcome.masterName} • Sincronizzazione live attiva.`,
            });
          },
          onPolicy: (msg) => {
            setClientPolicy(msg.policy);
            applyClientPolicyToLocalStorage(msg.policy);
            if (
              typeof msg.policy.allowPlayerToMaster === 'boolean' ||
              typeof msg.policy.allowPlayerToPlayer === 'boolean'
            ) {
              applyCommsPermissionsState({
                allowPlayerToMaster: msg.policy.allowPlayerToMaster ?? commsPermissionsRef.current.allowPlayerToMaster,
                allowPlayerToPlayer: msg.policy.allowPlayerToPlayer ?? commsPermissionsRef.current.allowPlayerToPlayer,
              });
            }
          },
          onSnapshot: (snapshotJson) => {
            try {
              const parsed = JSON.parse(snapshotJson) as LiveBootstrapSnapshot;
              setRemoteSnapshot(parsed);
              if (parsed.commsPermissions) {
                applyCommsPermissionsState(parsed.commsPermissions);
              }
              if (Array.isArray(parsed.tableRoster)) {
                setTableRoster(parsed.tableRoster);
              }
            } catch {}
          },
          onPcUpsertAck: (ack) => {
            const resolver = pendingPcResolversRef.current.get(ack.requestId);
            if (resolver) {
              pendingPcResolversRef.current.delete(ack.requestId);
              resolver(ack);
            }
          },
          onBackpackAck: (ack) => {
            const resolver = pendingBackpackResolversRef.current.get(ack.requestId);
            if (resolver) {
              pendingBackpackResolversRef.current.delete(ack.requestId);
              resolver(ack);
            }
          },
          onWhisper: (frame) => {
            addIncomingWhispers([frame.message], true);
          },
          onWhisperRejected: (rej) => {
            setWhispers((prev) => prev.filter((w) => w.id !== rej.messageId));
            toast({
              variant: 'destructive',
              title: 'Messaggio non inviato',
              description: rej.reason || 'Il Master ha limitato questo canale di comunicazione.',
            });
          },
          onRoster: (msg) => {
            if (Array.isArray(msg.roster)) setTableRoster(msg.roster);
            if (msg.commsPermissions) applyCommsPermissionsState(msg.commsPermissions);
          },
          onDisconnected: (reason) => {
            localStorage.removeItem('dnd_live_client_active');
            setIsClientConnected(false);
            setIsClientConnecting(false);
            setClientTransport(null);
            setRemoteSnapshot(null);
            setTableRoster([]);
            toast({
              title: 'Disconnesso dal Tavolo Live',
              description: reason || 'La connessione con il Master è terminata.',
            });
          },
          onError: (errMsg) => {
            setIsClientConnecting(false);
            toast({
              variant: 'destructive',
              title: 'Connessione Fallita',
              description: errMsg,
            });
          },
        },
        cfg ?? hostPeerJsConfig
      );
    },
    [addIncomingWhispers, hostPeerJsConfig, setPlayerCharacterName, toast]
  );

  // --- CLIENT: Join Android Nearby ---
  const stopNearbyDiscovery = useCallback(async () => {
    try {
      await NearbyPlugin.stopDiscovery();
    } catch {}
    setIsNearbyDiscovering(false);
  }, []);

  const startNearbyDiscovery = useCallback(async () => {
    if (!isAndroidNearbyAvailable()) {
      toast({
        variant: 'destructive',
        title: 'Solo su App Android (APK)',
        description: nearbyUnsupportedReason || 'Nearby offline funziona tra dispositivi con App Android installata.',
      });
      return;
    }

    try {
      const perm = await NearbyPlugin.requestPermissions();
      if (!perm?.granted) {
        toast({
          variant: 'destructive',
          title: 'Permessi Necessari',
          description: 'Consenti i permessi Dispositivi nelle Vicinanze / Posizione per trovare il Master offline.',
        });
        return;
      }

      await clearNearbyListeners();
      setDiscoveredNearbyHosts([]);
      setIsNearbyDiscovering(true);

      const hFound = await NearbyPlugin.addListener('endpointFound', ({ endpointId, endpointName }) => {
        setDiscoveredNearbyHosts((prev) => {
          const filtered = prev.filter((h) => h.endpointId !== endpointId);
          return [...filtered, { endpointId, endpointName, discoveredAt: Date.now() }];
        });
      });

      const hLost = await NearbyPlugin.addListener('endpointLost', ({ endpointId }) => {
        setDiscoveredNearbyHosts((prev) => prev.filter((h) => h.endpointId !== endpointId));
      });

      const hConn = await NearbyPlugin.addListener('connectionResult', async ({ endpointId, connected }) => {
        if (!connected) {
          setIsClientConnecting(false);
          toast({ variant: 'destructive', title: 'Connessione Nearby Rifiutata' });
          return;
        }
        nearbyClientEndpointRef.current = endpointId;
        const idObj = getOrInitDeviceIdentity();
        const chosenCharName = (playerCharacterNameRef.current || '').trim();
        await sendNearbyMessage(endpointId, {
          type: 'HELLO',
          deviceId: idObj.id,
          deviceName: idObj.name,
          ...(chosenCharName ? { characterName: chosenCharName } : {}),
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'Android App',
          protocolVersion: 2,
        });
      });

      const hPayload = await NearbyPlugin.addListener('payloadReceived', ({ data }) => {
        try {
          const msg = JSON.parse(data) as LiveProtocolMessage;
          switch (msg.type) {
            case 'WELCOME':
              setIsClientConnecting(false);
              setIsClientConnected(true);
              setClientTransport('android-nearby');
              setClientMasterName(msg.masterName);
              setClientCampaignName(msg.campaignName);
              setClientRoomCode(msg.roomCode);
              setClientPolicy(msg.policy);
              applyClientPolicyToLocalStorage(msg.policy);
              if (
                typeof msg.policy.allowPlayerToMaster === 'boolean' ||
                typeof msg.policy.allowPlayerToPlayer === 'boolean'
              ) {
                applyCommsPermissionsState({
                  allowPlayerToMaster: msg.policy.allowPlayerToMaster ?? true,
                  allowPlayerToPlayer: msg.policy.allowPlayerToPlayer ?? false,
                });
              }
              setJoinDialogOpen(false);
              void stopNearbyDiscovery();
              toast({
                title: `Connesso Offline a "${msg.campaignName}"`,
                description: `Master: ${msg.masterName}`,
              });
              break;
            case 'JOIN_REJECTED':
              setIsClientConnecting(false);
              toast({
                variant: 'destructive',
                title: 'Accesso Rifiutato',
                description: msg.reason || 'Accesso al tavolo rifiutato dal Master.',
              });
              break;
            case 'DEVICE_POLICY':
              setClientPolicy(msg.policy);
              applyClientPolicyToLocalStorage(msg.policy);
              if (
                typeof msg.policy.allowPlayerToMaster === 'boolean' ||
                typeof msg.policy.allowPlayerToPlayer === 'boolean'
              ) {
                applyCommsPermissionsState({
                  allowPlayerToMaster: msg.policy.allowPlayerToMaster ?? commsPermissionsRef.current.allowPlayerToMaster,
                  allowPlayerToPlayer: msg.policy.allowPlayerToPlayer ?? commsPermissionsRef.current.allowPlayerToPlayer,
                });
              }
              break;
            case 'PC_UPSERT_ACK': {
              const resolver = pendingPcResolversRef.current.get(msg.requestId);
              if (resolver) {
                pendingPcResolversRef.current.delete(msg.requestId);
                resolver(msg);
              }
              break;
            }
            case 'BACKPACK_ACK': {
              const resolver = pendingBackpackResolversRef.current.get(msg.requestId);
              if (resolver) {
                pendingBackpackResolversRef.current.delete(msg.requestId);
                resolver(msg);
              }
              break;
            }
            case 'WHISPER_MESSAGE':
              addIncomingWhispers([msg.message], true);
              break;
            case 'WHISPER_REJECTED':
              setWhispers((prev) => prev.filter((w) => w.id !== msg.messageId));
              toast({
                variant: 'destructive',
                title: 'Messaggio non inviato',
                description: msg.reason || 'Il Master ha limitato questo canale di comunicazione.',
              });
              break;
            case 'TABLE_ROSTER':
              if (Array.isArray(msg.roster)) setTableRoster(msg.roster);
              if (msg.commsPermissions) applyCommsPermissionsState(msg.commsPermissions);
              break;
            case 'SNAPSHOT_CHUNK': {
              const assembled = nearbyCollectorRef.current.push(msg);
              if (assembled) {
                try {
                  const parsed = JSON.parse(assembled) as LiveBootstrapSnapshot;
                  setRemoteSnapshot(parsed);
                  if (parsed.commsPermissions) applyCommsPermissionsState(parsed.commsPermissions);
                  if (Array.isArray(parsed.tableRoster)) setTableRoster(parsed.tableRoster);
                } catch {}
              }
              break;
            }
            case 'HOST_CLOSING':
              localStorage.removeItem('dnd_live_client_active');
              setIsClientConnected(false);
              setClientTransport(null);
              setRemoteSnapshot(null);
              setTableRoster([]);
              toast({ title: 'Tavolo Chiuso', description: msg.reason || 'Il Master ha interrotto la sessione.' });
              break;
          }
        } catch {}
      });

      const hDisc = await NearbyPlugin.addListener('endpointDisconnected', () => {
        localStorage.removeItem('dnd_live_client_active');
        setIsClientConnected(false);
        setIsClientConnecting(false);
        setClientTransport(null);
        setRemoteSnapshot(null);
        toast({ title: 'Connessione Offline Persa' });
      });

      nearbyListenersRef.current.push(hFound, hLost, hConn, hPayload, hDisc);

      await NearbyPlugin.startDiscovery({ serviceId: NEARBY_SERVICE_ID });
    } catch (err: any) {
      setIsNearbyDiscovering(false);
      toast({
        variant: 'destructive',
        title: 'Errore Ricerca Nearby',
        description: err?.message || 'Impossibile cercare tavoli offline.',
      });
    }
  }, [addIncomingWhispers, clearNearbyListeners, nearbyUnsupportedReason, stopNearbyDiscovery, toast]);

  const joinNearbyHost = useCallback(
    async (endpointId: string, characterName?: string) => {
      if (characterName) {
        setPlayerCharacterName(characterName);
      }
      setIsClientConnecting(true);
      try {
        const idObj = getOrInitDeviceIdentity();
        await NearbyPlugin.connectToEndpoint({
          endpointId,
          name: idObj.name,
        });
      } catch (err: any) {
        setIsClientConnecting(false);
        toast({
          variant: 'destructive',
          title: 'Errore Connessione Nearby',
          description: err?.message || 'Impossibile collegarsi al dispositivo Master.',
        });
      }
    },
    [setPlayerCharacterName, toast]
  );

  const rewriteServerAssetUrl = useCallback((baseUrl: string, rawUrl?: string | null) => {
    if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
    const trimmed = rawUrl.trim();
    if (trimmed.startsWith('/api/assets/')) {
      return `${baseUrl}${trimmed}`;
    }
    return trimmed;
  }, []);

  const syncFromRemoteDockerServer = useCallback(
    async (baseUrl: string, charNameHint?: string) => {
      const idObj = getOrInitDeviceIdentity();
      const chosenChar = (charNameHint ?? playerCharacterNameRef.current ?? '').trim();

      const regRes = await platformHttpJson<any>(`${baseUrl}/api/action`, {
        method: 'POST',
        body: {
          action: 'registerDeviceAction',
          args: [
            idObj.id,
            idObj.name,
            undefined,
            'android-apk',
            typeof navigator !== 'undefined' ? navigator.userAgent : 'Android APK',
            undefined,
            chosenChar || undefined,
          ],
        },
        timeoutMs: 12000,
      });

      if (regRes.cloudflareAuthRequired) {
        const cfErr: any = new Error(regRes.error || 'Richiesta autenticazione Cloudflare Access (OTP).');
        cfErr.cloudflareAuthRequired = true;
        cfErr.cloudflareAuthUrl = regRes.cloudflareAuthUrl || baseUrl;
        throw cfErr;
      }

      const bootRes = await platformHttpJson<any>(
        `${baseUrl}/api/bootstrap?deviceId=${encodeURIComponent(idObj.id)}`,
        { method: 'GET', timeoutMs: 20000 }
      );

      if (!bootRes.ok || !bootRes.data?.success || !bootRes.data?.data) {
        const bootErr: any = new Error(bootRes.error || bootRes.data?.error || 'Impossibile scaricare i dati dal Server.');
        if (bootRes.cloudflareAuthRequired) {
          bootErr.cloudflareAuthRequired = true;
          bootErr.cloudflareAuthUrl = bootRes.cloudflareAuthUrl || baseUrl;
        }
        throw bootErr;
      }

      const rawData = bootRes.data.data;
      const regPayload = regRes.data?.result?.data;
      const devCfg = regPayload?.device || regPayload;

      let blockedViews = DEFAULT_BLOCKED_VIEWS;
      try {
        if (Array.isArray(regPayload?.effective_blocked_views)) {
          blockedViews = regPayload.effective_blocked_views;
        } else {
          const useCustom = Boolean(devCfg?.use_custom_views);
          if (useCustom && devCfg?.blocked_views) {
            const parsed = JSON.parse(devCfg.blocked_views);
            if (Array.isArray(parsed)) blockedViews = parsed;
          } else if (rawData.dbSettings?.visible_views) {
            const vis = JSON.parse(rawData.dbSettings.visible_views);
            if (Array.isArray(vis)) blockedViews = NAV_SECTIONS.map((s) => s.id).filter((id) => !vis.includes(id));
          }
        }
      } catch {}

      let blockedNpcs: string[] = [];
      let blockedLocations: string[] = [];
      try {
        if (devCfg?.blocked_npcs) blockedNpcs = JSON.parse(devCfg.blocked_npcs);
      } catch {}
      try {
        if (devCfg?.blocked_locations) blockedLocations = JSON.parse(devCfg.blocked_locations);
      } catch {}

      const policy: LiveDevicePolicy = {
        deviceId: idObj.id,
        deviceName: devCfg?.name || idObj.name,
        mode: devCfg?.mode === 'master' ? 'master' : 'player',
        isBlocked: Boolean(devCfg?.is_blocked),
        useCustomViews: Boolean(devCfg?.use_custom_views),
        blockedViews,
        blockedNpcs,
        blockedLocations,
        blockedBehavior: (rawData.dbSettings?.blocked_behavior === 'pin' ? 'pin' : 'hide'),
        characterName: devCfg?.character_name || chosenChar || undefined,
        assignedPcId: devCfg?.assigned_pc_id || undefined,
        allowPlayerToMaster:
          regPayload?.commsPermissions?.allowPlayerToMaster !== undefined
            ? Boolean(regPayload.commsPermissions.allowPlayerToMaster)
            : rawData.dbSettings?.comms_allow_player_to_master !== 'false',
        allowPlayerToPlayer:
          regPayload?.commsPermissions?.allowPlayerToPlayer !== undefined
            ? Boolean(regPayload.commsPermissions.allowPlayerToPlayer)
            : rawData.dbSettings?.comms_allow_player_to_player === 'true',
      };

      // Riscrivi gli URL /api/assets/... per puntare al Server remoto
      const rewritePcs = (pcs: any[]) =>
        (pcs || []).map((pc) => {
          const nextImg = rewriteServerAssetUrl(baseUrl, pc.imageUrl);
          let nextSheet = pc.sheetData;
          if (typeof pc.sheetData === 'string' && pc.sheetData.includes('/api/assets/')) {
            try {
              const parsed = JSON.parse(pc.sheetData);
              if (parsed?.appearance?.portraitUrl) {
                parsed.appearance.portraitUrl = rewriteServerAssetUrl(baseUrl, parsed.appearance.portraitUrl);
                nextSheet = JSON.stringify(parsed);
              }
            } catch {}
          }
          return { ...pc, imageUrl: nextImg, sheetData: nextSheet };
        });

      if (rawData.activeCampaign) {
        rawData.activeCampaign.playerCharacters = rewritePcs(rawData.activeCampaign.playerCharacters || []);
      }
      if (Array.isArray(rawData.npcs)) {
        rawData.npcs = rawData.npcs.map((npc: any) => {
          if (typeof npc.details === 'string' && npc.details.includes('/api/assets/')) {
            try {
              const d = JSON.parse(npc.details);
              if (d?.imageUrl) {
                d.imageUrl = rewriteServerAssetUrl(baseUrl, d.imageUrl);
                return { ...npc, details: JSON.stringify(d) };
              }
            } catch {}
          }
          return npc;
        });
      }

      // Escludi temporaneamente eventuali oggetti zaino eliminati di recente localmente
      if (Array.isArray(rawData.backpackItems)) {
        const nowTs = Date.now();
        for (const [delId, expiresAt] of recentlyDeletedBackpackRef.current.entries()) {
          if (expiresAt <= nowTs) recentlyDeletedBackpackRef.current.delete(delId);
        }
        rawData.backpackItems = rawData.backpackItems.filter(
          (b: any) =>
            (Number(b?.quantity) || 0) > 0 &&
            !recentlyDeletedBackpackRef.current.has(b?.id)
        );
      }

      const snapshot = buildSanitizedSnapshotForDevice(
        rawData,
        policy,
        'Server Host',
        snapshotVersionRef.current + 1
      );
      snapshotVersionRef.current += 1;

      setClientPolicy(policy);
      applyClientPolicyToLocalStorage(policy);
      applyCommsPermissionsState({
        allowPlayerToMaster: Boolean(policy.allowPlayerToMaster),
        allowPlayerToPlayer: Boolean(policy.allowPlayerToPlayer),
      });
      setRemoteSnapshot(snapshot);
      setClientCampaignName(snapshot.activeCampaign?.name || 'Campagna Server');
      setClientMasterName('Server Host');

      // Carica eventuali sussurri dal Server
      try {
        const wRes = await platformHttpJson<any>(`${baseUrl}/api/action`, {
          method: 'POST',
          body: {
            action: 'getWhispersAction',
            args: [idObj.id, snapshot.activeCampaign?.id, policy.mode],
          },
          timeoutMs: 10000,
        });
        if (wRes.ok && wRes.data?.ok && Array.isArray(wRes.data?.result?.data)) {
          addIncomingWhispers(wRes.data.result.data, false);
        }
      } catch {}

      return { snapshot, policy };
    },
    [addIncomingWhispers, applyCommsPermissionsState, rewriteServerAssetUrl]
  );

  const leaveLiveTable = useCallback(async () => {
    if (webrtcClientRef.current) {
      webrtcClientRef.current.disconnect();
    }
    if (nearbyClientEndpointRef.current) {
      try {
        await NearbyPlugin.disconnectFromEndpoint({ endpointId: nearbyClientEndpointRef.current });
      } catch {}
      nearbyClientEndpointRef.current = null;
    }
    if (serverDockerPollTimerRef.current) {
      clearInterval(serverDockerPollTimerRef.current);
      serverDockerPollTimerRef.current = null;
    }
    serverDockerBaseUrlRef.current = '';
    await stopNearbyDiscovery();
    await clearNearbyListeners();

    if (typeof window !== 'undefined') {
      localStorage.removeItem('dnd_live_client_active');
      localStorage.removeItem('dnd_device_is_blocked');
      localStorage.removeItem('dnd_live_server_pinned');
    }
    setIsClientConnected(false);
    setIsClientConnecting(false);
    setClientTransport(null);
    setClientRoomCode('');
    setClientMasterName('');
    setClientCampaignName('');
    setClientPolicy(null);
    setRemoteSnapshot(null);
    triggerBootstrapReload();
    toast({ title: 'Sei uscito dal Tavolo Live', description: 'Ripristinato il database locale del dispositivo.' });
  }, [clearNearbyListeners, stopNearbyDiscovery, toast]);

  const connectToServerUrl = useCallback(
    async (
      rawUrl: string,
      characterName?: string,
      options?: { localUrl?: string; externalUrl?: string; silent?: boolean; cfRetryDone?: boolean }
    ) => {
      const trimmed = normalizeServerBaseUrl(rawUrl);
      const cleanLocal = normalizeServerBaseUrl(options?.localUrl || '');
      const cleanExt = normalizeServerBaseUrl(options?.externalUrl || '');
      const primaryCandidate = cleanLocal || cleanExt || trimmed;

      if (!/^https?:\/\//i.test(primaryCandidate)) {
        if (!options?.silent) {
          toast({
            variant: 'destructive',
            title: 'URL non valido',
            description: 'Inserisci un indirizzo completo (es. http://192.168.1.50:3000 oppure https://tuo-server.esempio.it).',
          });
        }
        return;
      }
      const chosenCharName = (characterName ?? playerCharacterNameRef.current ?? '').trim();
      if (chosenCharName) {
        setPlayerCharacterName(chosenCharName);
      }

      if (typeof window !== 'undefined') {
        localStorage.setItem('dnd_live_last_server_url', primaryCandidate);
        if (cleanLocal) localStorage.setItem('dnd_live_last_server_local_url', cleanLocal);
        if (cleanExt) localStorage.setItem('dnd_live_last_server_external_url', cleanExt);
      }

      // Su Android APK o app standalone rimaniamo dentro la shell APK senza abbandonare il container
      if (isStandaloneMobileRuntime()) {
        setIsClientConnecting(true);
        try {
          if (serverDockerPollTimerRef.current) {
            clearInterval(serverDockerPollTimerRef.current);
            serverDockerPollTimerRef.current = null;
          }

          const savedLocal =
            cleanLocal ||
            (typeof window !== 'undefined' ? localStorage.getItem('dnd_live_last_server_local_url') || '' : '');
          const savedExt =
            cleanExt ||
            (typeof window !== 'undefined' ? localStorage.getItem('dnd_live_last_server_external_url') || '' : '');

          const resolvedEndpoint = await resolveDualServerEndpoint(
            {
              localUrl: savedLocal,
              externalUrl: savedExt,
              serverUrl: trimmed,
            },
            { probePath: '/api/bootstrap' }
          );

          const targetUrl = resolvedEndpoint.url || primaryCandidate;
          if (resolvedEndpoint.cloudflareAuthRequired) {
            const cfErr: any = new Error(resolvedEndpoint.error || 'Richiesta autenticazione Cloudflare Access (OTP).');
            cfErr.cloudflareAuthRequired = true;
            cfErr.cloudflareAuthUrl = resolvedEndpoint.cloudflareAuthUrl || savedExt || targetUrl;
            throw cfErr;
          }
          if (resolvedEndpoint.error && !targetUrl) {
            throw new Error(resolvedEndpoint.error);
          }

          serverDockerBaseUrlRef.current = targetUrl;
          const { snapshot } = await syncFromRemoteDockerServer(targetUrl, chosenCharName);
          if (typeof window !== 'undefined') {
            localStorage.setItem('dnd_live_server_pinned', 'true');
            localStorage.setItem('dnd_live_last_server_url', targetUrl);
          }
          setIsClientConnected(true);
          setClientTransport('server-docker');
          setClientRoomCode(targetUrl.replace(/^https?:\/\//i, ''));
          setJoinDialogOpen(false);

          serverDockerPollTimerRef.current = setInterval(() => {
            if (!serverDockerBaseUrlRef.current) return;
            void syncFromRemoteDockerServer(serverDockerBaseUrlRef.current).catch(() => {});
          }, 5000);

          if (!options?.silent) {
            toast({
              title: `Connesso al Server "${snapshot.activeCampaign?.name || 'Campagna'}"`,
              description:
                resolvedEndpoint.activeEndpoint === 'local'
                  ? 'Collegamento permanente attivo tramite rete locale (LAN).'
                  : 'Collegamento permanente attivo tramite Proxy (HTTPS).',
            });
          }
        } catch (err: any) {
          serverDockerBaseUrlRef.current = '';
          if (err?.cloudflareAuthRequired && !options?.silent && !options?.cfRetryDone && isCapacitorNative()) {
            const cfUrl = err.cloudflareAuthUrl || cleanExt || primaryCandidate;
            const authRes = await authenticateCloudflareAccess(cfUrl);
            if (authRes.authenticated) {
              setIsClientConnecting(false);
              await connectToServerUrl(rawUrl, characterName, {
                ...options,
                cfRetryDone: true,
              });
              return;
            }
            if (!authRes.cancelled && authRes.error) {
              toast({
                variant: 'destructive',
                title: 'Accesso Cloudflare richiesto',
                description: authRes.error,
              });
            }
          } else if (!options?.silent) {
            toast({
              variant: 'destructive',
              title: err?.cloudflareAuthRequired ? 'Accesso Cloudflare Richiesto' : 'Server Non Raggiungibile',
              description: err?.message || 'Controlla indirizzo LAN / Proxy (HTTPS) o certificato mTLS (.p12).',
            });
          }
        } finally {
          setIsClientConnecting(false);
        }
        return;
      }

      // Su Browser Web standard naviga verso il Server Docker
      let finalUrl = primaryCandidate;
      try {
        const u = new URL(primaryCandidate);
        u.searchParams.set('join', 'server');
        if (chosenCharName) {
          u.searchParams.set('pg', chosenCharName);
        }
        finalUrl = u.toString();
      } catch {}

      if (typeof window !== 'undefined') {
        window.location.href = finalUrl;
      }
    },
    [setPlayerCharacterName, syncFromRemoteDockerServer, toast]
  );

  // Riconnessione automatica perenne del Giocatore Android verso il Server Docker al riavvio app
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!isStandaloneMobileRuntime()) return;
    const pinned = localStorage.getItem('dnd_live_server_pinned') === 'true';
    if (!pinned) return;
    const savedUrl = localStorage.getItem('dnd_live_last_server_url') || '';
    const savedLocal = localStorage.getItem('dnd_live_last_server_local_url') || '';
    const savedExt = localStorage.getItem('dnd_live_last_server_external_url') || '';
    const savedChar = localStorage.getItem('dnd_player_character_name') || '';
    if (!savedUrl && !savedLocal && !savedExt) return;

    const reconnectTimer = setTimeout(() => {
      void connectToServerUrl(savedUrl || savedLocal || savedExt, savedChar, {
        localUrl: savedLocal || undefined,
        externalUrl: savedExt || undefined,
        silent: true,
      });
    }, 900);

    return () => clearTimeout(reconnectTimer);
  }, [connectToServerUrl]);

  const submitPlayerCharacterToMaster = useCallback(
    async (pcInput: Partial<PlayerCharacter> & { name: string }): Promise<{ success: boolean; data?: any; error?: string }> => {
      if (!isClientConnected) {
        return { success: false, error: 'Non connesso al Tavolo Live.' };
      }

      const idObj = getOrInitDeviceIdentity();
      const campaignId = remoteSnapshot?.activeCampaign?.id || pcInput.campaignId || '';
      const pcId = pcInput.id || `pc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      let imageDataUrl: string | null = null;
      if (pcInput.imageUrl && typeof pcInput.imageUrl === 'string') {
        if (pcInput.imageUrl.startsWith('data:image/')) {
          imageDataUrl = pcInput.imageUrl;
        } else {
          imageDataUrl = await resolveImageUrlToDataUri(pcInput.imageUrl);
        }
      }

      const cleanPc: Partial<PlayerCharacter> & { name: string; campaignId: string } = {
        ...pcInput,
        id: pcId,
        campaignId,
        name: pcInput.name.trim(),
        ownerDeviceId: idObj.id,
      };

      setPlayerCharacterName(cleanPc.name);

      // Aggiornamento ottimistico locale nello snapshot del client
      setRemoteSnapshot((prev) => {
        if (!prev || !prev.activeCampaign) return prev;
        const existingPcs = prev.activeCampaign.playerCharacters || [];
        const now = new Date().toISOString();
        const optimisticPc: PlayerCharacter = {
          ...(existingPcs.find((p) => p.id === pcId) || ({} as PlayerCharacter)),
          ...cleanPc,
          id: pcId,
          campaignId,
          name: cleanPc.name,
          createdAt: cleanPc.createdAt || now,
          updatedAt: now,
        };
        const nextPcs = existingPcs.some((p) => p.id === pcId)
          ? existingPcs.map((p) => (p.id === pcId ? optimisticPc : p))
          : [...existingPcs, optimisticPc];
        return {
          ...prev,
          activeCampaign: {
            ...prev.activeCampaign,
            playerCharacters: nextPcs,
          },
        };
      });

      if (clientTransport === 'server-docker' && serverDockerBaseUrlRef.current) {
        const rpcRes = await platformHttpJson<any>(`${serverDockerBaseUrlRef.current}/api/action`, {
          method: 'POST',
          body: {
            action: 'savePlayerCharacter',
            args: [
              {
                ...cleanPc,
                imageUrl: imageDataUrl || cleanPc.imageUrl || null,
              },
            ],
          },
          timeoutMs: 25000,
        });
        const ok = Boolean(rpcRes.ok && rpcRes.data?.ok && rpcRes.data?.result?.success);
        if (!ok) {
          return {
            success: false,
            error: rpcRes.data?.result?.error || rpcRes.error || 'Salvataggio sul Server non riuscito.',
          };
        }
        void syncFromRemoteDockerServer(serverDockerBaseUrlRef.current, cleanPc.name).catch(() => {});
        return { success: true, data: rpcRes.data?.result?.data || { id: pcId } };
      }

      const frame: LiveProtocolMessage = {
        type: 'PC_UPSERT',
        requestId,
        pc: cleanPc,
        imageDataUrl,
      };

      const ackPromise = new Promise<Extract<LiveProtocolMessage, { type: 'PC_UPSERT_ACK' }>>((resolve) => {
        pendingPcResolversRef.current.set(requestId, resolve);
        setTimeout(() => {
          if (pendingPcResolversRef.current.has(requestId)) {
            pendingPcResolversRef.current.delete(requestId);
            resolve({ type: 'PC_UPSERT_ACK', requestId, success: true, pcId, characterName: cleanPc.name });
          }
        }, 12000);
      });

      let sent = false;
      if (clientTransport === 'p2p-webrtc' && webrtcClientRef.current) {
        sent = webrtcClientRef.current.sendMessage(frame);
      } else if (clientTransport === 'android-nearby' && nearbyClientEndpointRef.current) {
        await sendNearbyMessage(nearbyClientEndpointRef.current, frame);
        sent = true;
      }

      if (!sent) {
        pendingPcResolversRef.current.delete(requestId);
        return { success: false, error: 'Canale verso il Master non pronto.' };
      }

      const ack = await ackPromise;
      if (!ack.success) {
        return { success: false, error: ack.error || 'Salvataggio sul Master non riuscito.' };
      }
      return { success: true, data: { id: ack.pcId || pcId } };
    },
    [clientTransport, isClientConnected, remoteSnapshot?.activeCampaign?.id, setPlayerCharacterName, syncFromRemoteDockerServer]
  );

  const upsertBackpackItemToMaster = useCallback(
    async (
      itemInput: Partial<CharacterBackpackItem> & { campaignId: string; characterId: string; name: string }
    ): Promise<{ success: boolean; item?: CharacterBackpackItem; error?: string }> => {
      if (!isClientConnected) {
        return { success: false, error: 'Non connesso al Tavolo Live.' };
      }
      const campaignId = remoteSnapshot?.activeCampaign?.id || itemInput.campaignId || '';
      const itemId = itemInput.id || `bp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const requestId = `bpreq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const now = new Date().toISOString();

      const optimisticItem: CharacterBackpackItem = {
        id: itemId,
        campaignId,
        characterId: itemInput.characterId,
        name: itemInput.name.trim(),
        category: itemInput.category || 'gear',
        rarity: itemInput.rarity ?? 'Comune',
        quantity: typeof itemInput.quantity === 'number' ? Math.max(0, itemInput.quantity) : 1,
        charges: itemInput.charges ?? null,
        cost: itemInput.cost ?? null,
        damage: itemInput.damage ?? null,
        properties: itemInput.properties ?? null,
        weight: itemInput.weight ?? null,
        mastery: itemInput.mastery ?? null,
        description: itemInput.description ?? null,
        imageUrl: itemInput.imageUrl ?? null,
        isEquipped: Boolean(itemInput.isEquipped),
        slot: itemInput.slot ?? null,
        storageLocation: String(itemInput.storageLocation || '').trim() || 'zaino',
        source: itemInput.source || 'player_added',
        createdAt: itemInput.createdAt || now,
      };

      recentlyDeletedBackpackRef.current.delete(itemId);

      setRemoteSnapshot((prev) => {
        if (!prev) return prev;
        const currentItems = Array.isArray(prev.backpackItems) ? prev.backpackItems : [];
        if (optimisticItem.quantity <= 0) {
          return { ...prev, backpackItems: currentItems.filter((entry) => entry.id !== itemId) };
        }
        const exists = currentItems.some((entry) => entry.id === itemId);
        const nextItems = exists
          ? currentItems.map((entry) => (entry.id === itemId ? { ...entry, ...optimisticItem } : entry))
          : [optimisticItem, ...currentItems];
        return { ...prev, backpackItems: nextItems };
      });

      if (clientTransport === 'server-docker' && serverDockerBaseUrlRef.current) {
        const rpcRes = await platformHttpJson<any>(`${serverDockerBaseUrlRef.current}/api/action`, {
          method: 'POST',
          body: {
            action: 'saveCharacterBackpackItem',
            args: [optimisticItem],
          },
          timeoutMs: 15000,
        });
        const ok = Boolean(rpcRes.ok && rpcRes.data?.ok && rpcRes.data?.result?.success);
        if (!ok) {
          return {
            success: false,
            error: rpcRes.data?.result?.error || rpcRes.error || 'Sincronizzazione zaino sul Server non riuscita.',
          };
        }
        return { success: true, item: rpcRes.data?.result?.item || optimisticItem };
      }

      const frame: LiveProtocolMessage = {
        type: 'BACKPACK_UPSERT',
        requestId,
        item: optimisticItem,
      };

      const ackPromise = new Promise<Extract<LiveProtocolMessage, { type: 'BACKPACK_ACK' }>>((resolve) => {
        pendingBackpackResolversRef.current.set(requestId, resolve);
        setTimeout(() => {
          if (pendingBackpackResolversRef.current.has(requestId)) {
            pendingBackpackResolversRef.current.delete(requestId);
            resolve({ type: 'BACKPACK_ACK', requestId, success: true, item: optimisticItem, itemId });
          }
        }, 10000);
      });

      let sent = false;
      if (clientTransport === 'p2p-webrtc' && webrtcClientRef.current) {
        sent = webrtcClientRef.current.sendMessage(frame);
      } else if (clientTransport === 'android-nearby' && nearbyClientEndpointRef.current) {
        await sendNearbyMessage(nearbyClientEndpointRef.current, frame);
        sent = true;
      }

      if (!sent) {
        pendingBackpackResolversRef.current.delete(requestId);
        return { success: false, error: 'Canale verso il Master non pronto.' };
      }

      const ack = await ackPromise;
      if (!ack.success) {
        return { success: false, error: ack.error || 'Sincronizzazione zaino non riuscita.' };
      }
      return { success: true, item: ack.item || optimisticItem };
    },
    [clientTransport, isClientConnected, remoteSnapshot?.activeCampaign?.id]
  );

  const deleteBackpackItemFromMaster = useCallback(
    async (itemId: string, characterId: string): Promise<{ success: boolean; error?: string }> => {
      if (!isClientConnected) {
        return { success: false, error: 'Non connesso al Tavolo Live.' };
      }
      const requestId = `bpdel_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      let removedEntry: CharacterBackpackItem | undefined;

      recentlyDeletedBackpackRef.current.set(itemId, Date.now() + 12000);

      setRemoteSnapshot((prev) => {
        if (!prev) return prev;
        const currentItems = Array.isArray(prev.backpackItems) ? prev.backpackItems : [];
        removedEntry = currentItems.find((entry) => entry.id === itemId);
        return { ...prev, backpackItems: currentItems.filter((entry) => entry.id !== itemId) };
      });

      const restoreDeletedItem = () => {
        recentlyDeletedBackpackRef.current.delete(itemId);
        if (!removedEntry) return;
        const restored = removedEntry;
        setRemoteSnapshot((prev) => {
          if (!prev) return prev;
          const currentItems = Array.isArray(prev.backpackItems) ? prev.backpackItems : [];
          if (currentItems.some((entry) => entry.id === itemId)) return prev;
          return { ...prev, backpackItems: [restored, ...currentItems] };
        });
      };

      if (clientTransport === 'server-docker' && serverDockerBaseUrlRef.current) {
        const rpcRes = await platformHttpJson<any>(`${serverDockerBaseUrlRef.current}/api/action`, {
          method: 'POST',
          body: {
            action: 'deleteCharacterBackpackItem',
            args: [itemId],
          },
          timeoutMs: 15000,
        });
        const ok = Boolean(rpcRes.ok && rpcRes.data?.ok && rpcRes.data?.result?.success);
        if (!ok) {
          restoreDeletedItem();
          return {
            success: false,
            error: rpcRes.data?.result?.error || rpcRes.error || 'Eliminazione sullo zaino del Server non riuscita.',
          };
        }
        return { success: true };
      }

      const frame: LiveProtocolMessage = {
        type: 'BACKPACK_DELETE',
        requestId,
        itemId,
        characterId,
      };

      const ackPromise = new Promise<Extract<LiveProtocolMessage, { type: 'BACKPACK_ACK' }>>((resolve) => {
        pendingBackpackResolversRef.current.set(requestId, resolve);
        setTimeout(() => {
          if (pendingBackpackResolversRef.current.has(requestId)) {
            pendingBackpackResolversRef.current.delete(requestId);
            resolve({ type: 'BACKPACK_ACK', requestId, success: true, itemId });
          }
        }, 10000);
      });

      let sent = false;
      if (clientTransport === 'p2p-webrtc' && webrtcClientRef.current) {
        sent = webrtcClientRef.current.sendMessage(frame);
      } else if (clientTransport === 'android-nearby' && nearbyClientEndpointRef.current) {
        await sendNearbyMessage(nearbyClientEndpointRef.current, frame);
        sent = true;
      }

      if (!sent) {
        pendingBackpackResolversRef.current.delete(requestId);
        restoreDeletedItem();
        return { success: false, error: 'Canale verso il Master non pronto.' };
      }

      const ack = await ackPromise;
      if (!ack.success) {
        restoreDeletedItem();
        return { success: false, error: ack.error || 'Eliminazione sullo zaino del Master non riuscita.' };
      }
      return { success: true };
    },
    [clientTransport, isClientConnected]
  );

  const unreadWhisperCount = whispers.filter(
    (w) =>
      !w.isRead &&
      !readWhisperIds.includes(w.id) &&
      isMessageInboundForDevice(w, identity.id, localIsPlayer)
  ).length;

  const normalizedWhispers = whispers.map((w) => ({
    ...w,
    isRead: Boolean(w.isRead) || readWhisperIds.includes(w.id),
  }));

  return (
    <LiveSessionContext.Provider
      value={{
        localDeviceId: identity.id,
        localDeviceName: identity.name,
        playerCharacterName,
        setPlayerCharacterName,
        isWebRtcHostActive,
        isWebRtcHostStarting,
        hostRoomCode,
        hostSessionToken,
        hostJoinQrUrl,
        hostJoinLink,
        isNearbyHostActive,
        isNearbySupported,
        nearbyUnsupportedReason,
        connectedPeers,
        hostPeerJsConfig,
        setHostPeerJsConfig,
        startWebRtcHost,
        regenerateWebRtcHost,
        stopWebRtcHost,
        startNearbyHost,
        stopNearbyHost,
        syncPolicyToLivePeer,
        broadcastSnapshotToAll,
        sendWhisperToPeers,
        isClientConnected,
        isClientConnecting,
        clientTransport,
        clientRoomCode,
        clientMasterName,
        clientCampaignName,
        clientPolicy,
        remoteSnapshot,
        isNearbyDiscovering,
        discoveredNearbyHosts,
        joinWebRtcTable,
        startNearbyDiscovery,
        stopNearbyDiscovery,
        joinNearbyHost,
        leaveLiveTable,
        connectToServerUrl,
        submitPlayerCharacterToMaster,
        upsertBackpackItemToMaster,
        deleteBackpackItemFromMaster,
        whispers: normalizedWhispers,
        unreadWhisperCount,
        addIncomingWhispers,
        markWhispersRead,
        commsPermissions,
        updateCommsPermissions,
        tableRoster,
        sendMessageAsPlayer,
        isJoinDialogOpen,
        setJoinDialogOpen,
        isHostDialogOpen,
        setHostDialogOpen,
        isCommsCenterOpen,
        setCommsCenterOpen,
        selectedCommsPeerId,
        setSelectedCommsPeerId,
        openCommsForDevice,
      }}
    >
      {children}
    </LiveSessionContext.Provider>
  );
}
