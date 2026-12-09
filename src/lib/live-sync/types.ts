import type {
  Armor,
  Campaign,
  CampaignWithRelations,
  CharacterBackpackItem,
  Combat,
  LetterPreset,
  MagicItem,
  Monster,
  Npc,
  PlayerCharacter,
  Session,
  Shop,
  Skill,
  Spell,
  Weapon,
  WorldLocation,
} from '@/lib/types';

export type LiveTransportType = 'p2p-webrtc' | 'android-nearby' | 'server-docker';

export type LiveDeviceRole = 'master' | 'player' | 'isola';

export interface LiveCommsPermissions {
  allowPlayerToMaster: boolean;
  allowPlayerToPlayer: boolean;
}

export interface LiveTableRosterMember {
  deviceId: string;
  deviceName: string;
  characterName?: string | null;
  assignedPcId?: string | null;
  isOnline?: boolean;
}

export interface LiveDevicePolicy {
  deviceId: string;
  deviceName: string;
  mode: 'master' | 'player';
  isBlocked: boolean;
  useCustomViews: boolean;
  blockedViews: string[];
  blockedNpcs: string[];
  blockedLocations: string[];
  blockedBehavior: 'hide' | 'pin';
  characterName?: string;
  assignedPcId?: string;
  allowPlayerToMaster?: boolean;
  allowPlayerToPlayer?: boolean;
}

export interface LivePeerDevice {
  peerId: string;
  deviceId: string;
  deviceName: string;
  characterName?: string;
  userAgent: string;
  transport: 'p2p-webrtc' | 'android-nearby';
  status: 'connecting' | 'connected' | 'disconnected';
  connectedAt: string;
  lastSeen: string;
  policy: LiveDevicePolicy;
}

export interface LiveWhisperMessage {
  id: string;
  campaignId?: string | null;
  targetDeviceId?: string | null;
  targetPcName?: string | null;
  senderDeviceId?: string | null;
  senderRole?: 'master' | 'player';
  senderName: string;
  content: string;
  isRead: boolean;
  createdAt: string;
}

export interface LiveBootstrapSnapshot {
  campaigns: Campaign[];
  activeCampaign: CampaignWithRelations | null;
  sessions: Session[];
  possessedItems: string[];
  letterPresets: LetterPreset[];
  shops: Shop[];
  worldLocations: WorldLocation[];
  npcs: Npc[];
  combats: Combat[];
  customSpells: Spell[];
  customSkills: Skill[];
  dbSettings: Record<string, string>;
  commsPermissions?: LiveCommsPermissions;
  tableRoster?: LiveTableRosterMember[];
  dbMagicItems?: MagicItem[];
  dbMonsters?: Monster[];
  dbSpells?: Spell[];
  allArmor?: Armor[];
  allWeapons?: Weapon[];
  magicArmor?: MagicItem[];
  magicWeapons?: MagicItem[];
  skills?: Skill[];
  allItems?: MagicItem[];
  systemRules?: any[];
  masterDeviceName?: string;
  backpackItems?: CharacterBackpackItem[];
  snapshotVersion: number;
  sentAt: string;
}

export interface LivePeerJsConfig {
  customHost?: string;
  customPort?: number;
  customPath?: string;
  secure?: boolean;
}

export interface NearbyDiscoveredHost {
  endpointId: string;
  endpointName: string;
  roomCode?: string;
  campaignName?: string;
  discoveredAt: number;
}

export type LiveProtocolMessage =
  | {
      type: 'HELLO';
      deviceId: string;
      deviceName: string;
      characterName?: string;
      userAgent: string;
      protocolVersion: number;
      sessionToken?: string;
      expectedCampaignId?: string;
    }
  | {
      type: 'WELCOME';
      roomCode: string;
      masterName: string;
      campaignId: string;
      campaignName: string;
      policy: LiveDevicePolicy;
    }
  | {
      type: 'JOIN_REJECTED';
      reason: string;
    }
  | {
      type: 'DEVICE_POLICY';
      policy: LiveDevicePolicy;
      updatedAt: string;
    }
  | {
      type: 'SNAPSHOT_CHUNK';
      transferId: string;
      index: number;
      total: number;
      payload: string;
    }
  | {
      type: 'PC_UPSERT';
      requestId: string;
      pc: Partial<PlayerCharacter> & { name: string; campaignId: string };
      imageDataUrl?: string | null;
    }
  | {
      type: 'PC_UPSERT_ACK';
      requestId: string;
      success: boolean;
      pcId?: string;
      characterName?: string;
      error?: string;
    }
  | {
      type: 'BACKPACK_UPSERT';
      requestId: string;
      item: Partial<CharacterBackpackItem> & { campaignId: string; characterId: string; name: string };
    }
  | {
      type: 'BACKPACK_DELETE';
      requestId: string;
      itemId: string;
      characterId: string;
    }
  | {
      type: 'BACKPACK_ACK';
      requestId: string;
      success: boolean;
      item?: CharacterBackpackItem;
      itemId?: string;
      error?: string;
    }
  | {
      type: 'WHISPER_MESSAGE';
      message: LiveWhisperMessage;
    }
  | {
      type: 'PLAYER_WHISPER';
      id: string;
      campaignId?: string | null;
      targetDeviceId: string; // 'MASTER' | <peerDeviceId>
      targetPcName?: string | null;
      senderDeviceId: string;
      senderName: string;
      content: string;
      createdAt: string;
    }
  | {
      type: 'WHISPER_REJECTED';
      messageId: string;
      reason: string;
    }
  | {
      type: 'TABLE_ROSTER';
      roster: LiveTableRosterMember[];
      commsPermissions: LiveCommsPermissions;
      updatedAt: string;
    }
  | {
      type: 'PING';
      ts: number;
    }
  | {
      type: 'PONG';
      ts: number;
    }
  | {
      type: 'HOST_CLOSING';
      reason?: string;
    };

export interface LiveJoinDescriptor {
  type: LiveTransportType;
  code?: string;
  sessionToken?: string;
  serverUrl?: string;
  localServerUrl?: string;
  externalServerUrl?: string;
  campaignId?: string;
  peerConfig?: LivePeerJsConfig;
}

const ROOM_PREFIX = 'TAV-';
// 32 unambiguous Base32-like characters (256 % 32 === 0 -> zero modulo bias)
const HIGH_ENTROPY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RAW_LENGTH = 16; // 16 * 5 = 80 bits CSPRNG entropy (~1.2e24 combinations)
const SESSION_TOKEN_LENGTH = 26; // 26 * 5 = 130 bits CSPRNG entropy
const MIN_ROOM_CODE_ALNUM_LENGTH = 12;

function getCryptoRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  // Fallback strictly if Web Crypto API is absent in an atypical environment
  let seed = Date.now() ^ (typeof performance !== 'undefined' ? Math.floor(performance.now() * 1000) : 0);
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    bytes[i] = (seed ^ Math.floor(Math.random() * 256)) & 0xff;
  }
  return bytes;
}

function generateCryptoCodeString(charLength: number): string {
  const bytes = getCryptoRandomBytes(charLength);
  let out = '';
  for (let i = 0; i < charLength; i++) {
    out += HIGH_ENTROPY_ALPHABET[bytes[i] & 31];
  }
  return out;
}

export function extractRoomCodeAlnum(raw: string): string {
  const cleaned = (raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return '';
  const withoutPrefix = cleaned.startsWith(ROOM_PREFIX)
    ? cleaned.slice(ROOM_PREFIX.length)
    : cleaned.startsWith('TAV') && cleaned.replace(/-/g, '').length > ROOM_CODE_RAW_LENGTH
      ? cleaned.slice(3)
      : cleaned;
  return withoutPrefix.replace(/-/g, '');
}

export function formatRoomCodeGroups(alnum: string): string {
  if (!alnum) return '';
  if (alnum.length <= 4) return `${ROOM_PREFIX}${alnum}`;
  const groups = alnum.match(/.{1,4}/g) || [alnum];
  return `${ROOM_PREFIX}${groups.join('-')}`;
}

export function normalizeRoomCode(raw: string): string {
  const alnum = extractRoomCodeAlnum(raw);
  if (!alnum) return '';
  return formatRoomCodeGroups(alnum);
}

export function isValidHighEntropyRoomCode(raw: string): boolean {
  return extractRoomCodeAlnum(raw).length >= MIN_ROOM_CODE_ALNUM_LENGTH;
}

export function generateRoomCode(): string {
  const rawChars = generateCryptoCodeString(ROOM_CODE_RAW_LENGTH);
  return formatRoomCodeGroups(rawChars);
}

export function generateSessionToken(): string {
  return generateCryptoCodeString(SESSION_TOKEN_LENGTH);
}

export function roomCodeToPeerId(roomCode: string): string {
  const norm = extractRoomCodeAlnum(roomCode);
  return `tessitore-v2-${norm.toLowerCase()}`;
}

export function encodeJoinQrPayload(descriptor: LiveJoinDescriptor): string {
  if (
    descriptor.type === 'server-docker' &&
    (descriptor.serverUrl || descriptor.localServerUrl || descriptor.externalServerUrl)
  ) {
    const baseCandidate =
      descriptor.externalServerUrl || descriptor.serverUrl || descriptor.localServerUrl || '';
    try {
      const u = new URL(baseCandidate);
      if (descriptor.campaignId && !u.searchParams.has('campaignId')) {
        u.searchParams.set('campaignId', descriptor.campaignId);
      }
      if (descriptor.sessionToken) {
        u.searchParams.set('token', descriptor.sessionToken);
      }
      if (descriptor.localServerUrl) {
        u.searchParams.set('lan', descriptor.localServerUrl.trim().replace(/\/+$/, ''));
      }
      if (descriptor.externalServerUrl) {
        u.searchParams.set('pub', descriptor.externalServerUrl.trim().replace(/\/+$/, ''));
      }
      u.searchParams.set('join', 'server');
      return u.toString();
    } catch {
      return baseCandidate;
    }
  }

  const params = new URLSearchParams();
  params.set('type', descriptor.type);
  if (descriptor.code) {
    params.set('code', normalizeRoomCode(descriptor.code));
  }
  if (descriptor.sessionToken) {
    params.set('token', descriptor.sessionToken);
  }
  if (descriptor.campaignId) {
    params.set('campaignId', descriptor.campaignId);
  }
  if (descriptor.peerConfig?.customHost) {
    params.set('host', descriptor.peerConfig.customHost);
    if (descriptor.peerConfig.customPort) params.set('port', String(descriptor.peerConfig.customPort));
    if (descriptor.peerConfig.customPath) params.set('path', descriptor.peerConfig.customPath);
  }
  return `tessitore://join?${params.toString()}`;
}

export function parseJoinInput(rawInput: string): LiveJoinDescriptor | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  if (/^tessitore:\/\/join/i.test(trimmed)) {
    try {
      const normalizedUrl = trimmed.replace(/^tessitore:\/\//i, 'https://');
      const u = new URL(normalizedUrl);
      const rawType = u.searchParams.get('type');
      const type: LiveTransportType =
        rawType === 'android-nearby' || rawType === 'server-docker' ? rawType : 'p2p-webrtc';
      const code = u.searchParams.get('code') || undefined;
      const sessionToken = u.searchParams.get('token') || undefined;
      const campaignId = u.searchParams.get('campaignId') || undefined;
      const customHost = u.searchParams.get('host') || undefined;
      const portRaw = u.searchParams.get('port');
      const customPath = u.searchParams.get('path') || undefined;

      if (type === 'p2p-webrtc' && (!code || !isValidHighEntropyRoomCode(code))) {
        return null;
      }

      return {
        type,
        code: code ? normalizeRoomCode(code) : undefined,
        sessionToken,
        campaignId,
        peerConfig: customHost
          ? {
              customHost,
              customPort: portRaw ? parseInt(portRaw, 10) : undefined,
              customPath,
              secure: true,
            }
          : undefined,
      };
    } catch {
      return null;
    }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      const p2pCode = u.searchParams.get('tavolo') || u.searchParams.get('code');
      if (p2pCode && u.searchParams.get('type') === 'p2p') {
        if (!isValidHighEntropyRoomCode(p2pCode)) return null;
        return {
          type: 'p2p-webrtc',
          code: normalizeRoomCode(p2pCode),
          sessionToken: u.searchParams.get('token') || undefined,
          campaignId: u.searchParams.get('campaignId') || undefined,
        };
      }
      const lanUrl = u.searchParams.get('lan') || undefined;
      const pubUrl = u.searchParams.get('pub') || undefined;
      const cleanBase = `${u.origin}${u.pathname === '/' ? '' : u.pathname}`.replace(/\/+$/, '');
      return {
        type: 'server-docker',
        serverUrl: lanUrl || pubUrl || cleanBase || trimmed,
        localServerUrl: lanUrl,
        externalServerUrl: pubUrl || cleanBase,
        sessionToken: u.searchParams.get('token') || undefined,
        campaignId: u.searchParams.get('campaignId') || undefined,
      };
    } catch {
      return null;
    }
  }

  // Raw room code e.g. TAV-XXXX-XXXX-XXXX-XXXX
  if (isValidHighEntropyRoomCode(trimmed)) {
    return {
      type: 'p2p-webrtc',
      code: normalizeRoomCode(trimmed),
    };
  }

  return null;
}

const CHUNK_CHAR_LIMIT = 14000;

export function createChunkedMessages(jsonPayload: string, transferId?: string): LiveProtocolMessage[] {
  const id = transferId || `snap_${Date.now()}_${generateCryptoCodeString(6)}`;
  const total = Math.max(1, Math.ceil(jsonPayload.length / CHUNK_CHAR_LIMIT));
  const messages: LiveProtocolMessage[] = [];
  for (let i = 0; i < total; i++) {
    messages.push({
      type: 'SNAPSHOT_CHUNK',
      transferId: id,
      index: i,
      total,
      payload: jsonPayload.slice(i * CHUNK_CHAR_LIMIT, (i + 1) * CHUNK_CHAR_LIMIT),
    });
  }
  return messages;
}

export class SnapshotChunkCollector {
  private buffers = new Map<string, { total: number; parts: string[]; received: number; createdAt: number }>();

  push(chunk: Extract<LiveProtocolMessage, { type: 'SNAPSHOT_CHUNK' }>): string | null {
    // Cleanup stale incomplete transfers older than 45s
    const now = Date.now();
    for (const [key, entry] of this.buffers.entries()) {
      if (now - entry.createdAt > 45000) {
        this.buffers.delete(key);
      }
    }

    let entry = this.buffers.get(chunk.transferId);
    if (!entry) {
      entry = {
        total: chunk.total,
        parts: new Array<string>(chunk.total).fill(''),
        received: 0,
        createdAt: now,
      };
      this.buffers.set(chunk.transferId, entry);
    }

    if (chunk.index >= 0 && chunk.index < entry.total && entry.parts[chunk.index] === '') {
      entry.parts[chunk.index] = chunk.payload;
      entry.received += 1;
    }

    if (entry.received >= entry.total) {
      const full = entry.parts.join('');
      this.buffers.delete(chunk.transferId);
      return full;
    }

    return null;
  }

  clear() {
    this.buffers.clear();
  }
}
