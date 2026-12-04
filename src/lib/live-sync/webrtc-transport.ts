'use client';

import Peer, { type DataConnection } from 'peerjs';
import {
  createChunkedMessages,
  roomCodeToPeerId,
  SnapshotChunkCollector,
  type LivePeerJsConfig,
  type LiveProtocolMessage,
} from './types';

function createPeerInstance(peerId: string | undefined, config?: LivePeerJsConfig): Peer {
  const options: Record<string, any> = {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
      ],
    },
  };

  if (config?.customHost) {
    options.host = config.customHost;
    if (config.customPort) options.port = config.customPort;
    if (config.customPath) options.path = config.customPath;
    if (typeof config.secure === 'boolean') options.secure = config.secure;
  }

  return peerId ? new Peer(peerId, options) : new Peer(options);
}

export interface WebRtcHostCallbacks {
  onReady: (peerId: string) => void;
  onPeerHello: (
    connId: string,
    hello: Extract<LiveProtocolMessage, { type: 'HELLO' }>,
    sendFn: (msg: LiveProtocolMessage) => void
  ) => void;
  onPeerMessage?: (
    connId: string,
    msg: LiveProtocolMessage,
    sendFn: (msg: LiveProtocolMessage) => void
  ) => void;
  onPeerClosed: (connId: string) => void;
  onError: (errMsg: string, errType?: string) => void;
}

export class WebRtcTableHost {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;
  private hasOpened = false;
  private reconnectAttempts = 0;

  private scheduleReconnect(targetPeer: Peer) {
    if (this.stopped || this.peer !== targetPeer || targetPeer.destroyed) return;
    if (this.reconnectTimer || this.reconnectAttempts >= 5) return;
    const delay = Math.min(1500 * Math.pow(1.5, this.reconnectAttempts), 8000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.stopped || this.peer !== targetPeer || targetPeer.destroyed) return;
      try {
        if (targetPeer.disconnected) {
          targetPeer.reconnect();
        }
      } catch {}
    }, delay);
  }

  start(roomCode: string, callbacks: WebRtcHostCallbacks, config?: LivePeerJsConfig) {
    this.stop();
    this.stopped = false;
    this.hasOpened = false;
    this.reconnectAttempts = 0;

    const targetPeerId = roomCodeToPeerId(roomCode);
    const peer = createPeerInstance(targetPeerId, config);
    this.peer = peer;

    peer.on('open', (id) => {
      const alreadyOpened = this.hasOpened;
      this.hasOpened = true;
      this.reconnectAttempts = 0;
      if (!alreadyOpened) {
        callbacks.onReady(id);
      }
    });

    peer.on('disconnected', () => {
      this.scheduleReconnect(peer);
    });

    peer.on('connection', (conn) => {
      const connId = conn.peer;
      this.connections.set(connId, conn);

      const sendMessage = (msg: LiveProtocolMessage) => {
        if (conn.open) {
          conn.send(JSON.stringify(msg));
        }
      };

      conn.on('data', (raw) => {
        try {
          const msg = (typeof raw === 'string' ? JSON.parse(raw) : raw) as LiveProtocolMessage;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'HELLO') {
            callbacks.onPeerHello(connId, msg, sendMessage);
          } else if (msg.type === 'PING') {
            sendMessage({ type: 'PONG', ts: msg.ts });
          } else {
            callbacks.onPeerMessage?.(connId, msg, sendMessage);
          }
        } catch {
          // Ignore malformed frame
        }
      });

      conn.on('close', () => {
        this.connections.delete(connId);
        callbacks.onPeerClosed(connId);
      });

      conn.on('error', () => {
        this.connections.delete(connId);
        callbacks.onPeerClosed(connId);
      });
    });

    peer.on('error', (err: any) => {
      if (this.stopped || this.peer !== peer) return;
      const type = err?.type || '';
      const rawMsg = String(err?.message || '');
      const isTransientSignalingError =
        type === 'disconnected' ||
        type === 'network' ||
        type === 'socket-error' ||
        type === 'server-error' ||
        /lost connection to server/i.test(rawMsg);

      if (type === 'unavailable-id') {
        callbacks.onError('Questo Codice Tavolo è già in uso. Generane uno nuovo.', type);
        return;
      }

      if (isTransientSignalingError && !peer.destroyed && (this.hasOpened || this.reconnectAttempts < 5)) {
        if (this.reconnectAttempts < 5) {
          this.scheduleReconnect(peer);
          return;
        }
        // Se ci sono già client collegati P2P, non buttare giù la sessione per una caduta del server di segnalazione
        if (this.connections.size > 0) {
          return;
        }
      }

      if (type === 'network' || type === 'server-error' || type === 'socket-error' || /lost connection to server/i.test(rawMsg)) {
        callbacks.onError('Impossibile contattare il server di segnalazione WebRTC.', type);
      } else {
        callbacks.onError(err?.message || 'Errore connessione P2P.', type);
      }
    });

    this.pingTimer = setInterval(() => {
      const pingFrame = JSON.stringify({ type: 'PING', ts: Date.now() } satisfies LiveProtocolMessage);
      for (const conn of this.connections.values()) {
        if (conn.open) {
          try {
            conn.send(pingFrame);
          } catch {}
        }
      }
    }, 12000);
  }

  sendToPeer(connId: string, msg: LiveProtocolMessage): boolean {
    const conn = this.connections.get(connId);
    if (!conn || !conn.open) return false;
    conn.send(JSON.stringify(msg));
    return true;
  }

  rejectAndClosePeer(connId: string, reason: string) {
    const conn = this.connections.get(connId);
    if (!conn) return;
    try {
      if (conn.open) {
        conn.send(JSON.stringify({ type: 'JOIN_REJECTED', reason } satisfies LiveProtocolMessage));
      }
    } catch {}
    this.connections.delete(connId);
    setTimeout(() => {
      try {
        conn.close();
      } catch {}
    }, 120);
  }

  async sendSnapshotToPeer(connId: string, snapshotJson: string): Promise<boolean> {
    const conn = this.connections.get(connId);
    if (!conn || !conn.open) return false;
    const chunks = createChunkedMessages(snapshotJson);
    for (const chunk of chunks) {
      if (!conn.open) return false;
      conn.send(JSON.stringify(chunk));
      if (chunks.length > 8) {
        await new Promise((r) => setTimeout(r, 8));
      }
    }
    return true;
  }

  stop() {
    this.stopped = true;
    this.hasOpened = false;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    const closingFrame = JSON.stringify({
      type: 'HOST_CLOSING',
      reason: 'Il Master ha chiuso il Tavolo Live.',
    } satisfies LiveProtocolMessage);

    for (const conn of this.connections.values()) {
      try {
        if (conn.open) conn.send(closingFrame);
        conn.close();
      } catch {}
    }
    this.connections.clear();

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {}
      this.peer = null;
    }
  }
}

export interface WebRtcClientCallbacks {
  onWelcome: (welcome: Extract<LiveProtocolMessage, { type: 'WELCOME' }>) => void;
  onPolicy: (policy: Extract<LiveProtocolMessage, { type: 'DEVICE_POLICY' }>) => void;
  onSnapshot: (snapshotJson: string) => void;
  onPcUpsertAck?: (ack: Extract<LiveProtocolMessage, { type: 'PC_UPSERT_ACK' }>) => void;
  onBackpackAck?: (ack: Extract<LiveProtocolMessage, { type: 'BACKPACK_ACK' }>) => void;
  onWhisper?: (whisper: Extract<LiveProtocolMessage, { type: 'WHISPER_MESSAGE' }>) => void;
  onWhisperRejected?: (rejected: Extract<LiveProtocolMessage, { type: 'WHISPER_REJECTED' }>) => void;
  onRoster?: (roster: Extract<LiveProtocolMessage, { type: 'TABLE_ROSTER' }>) => void;
  onDisconnected: (reason?: string) => void;
  onError: (errMsg: string) => void;
}

export class WebRtcTableClient {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private collector = new SnapshotChunkCollector();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private disconnectedManually = false;
  private reconnectAttempts = 0;

  private scheduleReconnect(targetPeer: Peer) {
    if (this.disconnectedManually || this.peer !== targetPeer || targetPeer.destroyed) return;
    if (this.reconnectTimer || this.reconnectAttempts >= 5) return;
    const delay = Math.min(1500 * Math.pow(1.5, this.reconnectAttempts), 8000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.disconnectedManually || this.peer !== targetPeer || targetPeer.destroyed) return;
      try {
        if (targetPeer.disconnected) {
          targetPeer.reconnect();
        }
      } catch {}
    }, delay);
  }

  connect(
    roomCode: string,
    helloInfo: {
      deviceId: string;
      deviceName: string;
      characterName?: string;
      userAgent: string;
      sessionToken?: string;
      expectedCampaignId?: string;
    },
    callbacks: WebRtcClientCallbacks,
    config?: LivePeerJsConfig
  ) {
    this.disconnect();
    this.disconnectedManually = false;
    this.reconnectAttempts = 0;
    this.collector.clear();

    const hostPeerId = roomCodeToPeerId(roomCode);
    const peer = createPeerInstance(undefined, config);
    this.peer = peer;

    let closedNotified = false;
    const notifyClose = (reason?: string) => {
      if (closedNotified) return;
      closedNotified = true;
      callbacks.onDisconnected(reason);
    };

    peer.on('open', () => {
      this.reconnectAttempts = 0;
      if (this.conn) return;

      const conn = peer.connect(hostPeerId, { reliable: true });
      this.conn = conn;

      conn.on('open', () => {
        const hello: LiveProtocolMessage = {
          type: 'HELLO',
          deviceId: helloInfo.deviceId,
          deviceName: helloInfo.deviceName,
          ...(helloInfo.characterName ? { characterName: helloInfo.characterName } : {}),
          userAgent: helloInfo.userAgent,
          protocolVersion: 2,
          ...(helloInfo.sessionToken ? { sessionToken: helloInfo.sessionToken } : {}),
          ...(helloInfo.expectedCampaignId ? { expectedCampaignId: helloInfo.expectedCampaignId } : {}),
        };
        conn.send(JSON.stringify(hello));
      });

      conn.on('data', (raw) => {
        try {
          const msg = (typeof raw === 'string' ? JSON.parse(raw) : raw) as LiveProtocolMessage;
          if (!msg || typeof msg !== 'object') return;
          switch (msg.type) {
            case 'WELCOME':
              callbacks.onWelcome(msg);
              break;
            case 'JOIN_REJECTED':
              closedNotified = true;
              callbacks.onError(msg.reason || 'Accesso al tavolo rifiutato dal Master.');
              this.disconnect();
              break;
            case 'DEVICE_POLICY':
              callbacks.onPolicy(msg);
              break;
            case 'SNAPSHOT_CHUNK': {
              const assembled = this.collector.push(msg);
              if (assembled) {
                callbacks.onSnapshot(assembled);
              }
              break;
            }
            case 'PC_UPSERT_ACK':
              callbacks.onPcUpsertAck?.(msg);
              break;
            case 'BACKPACK_ACK':
              callbacks.onBackpackAck?.(msg);
              break;
            case 'WHISPER_MESSAGE':
              callbacks.onWhisper?.(msg);
              break;
            case 'WHISPER_REJECTED':
              callbacks.onWhisperRejected?.(msg);
              break;
            case 'TABLE_ROSTER':
              callbacks.onRoster?.(msg);
              break;
            case 'PING':
              if (conn.open) conn.send(JSON.stringify({ type: 'PONG', ts: msg.ts } satisfies LiveProtocolMessage));
              break;
            case 'HOST_CLOSING':
              notifyClose(msg.reason || 'Il Master ha chiuso il tavolo.');
              this.disconnect();
              break;
          }
        } catch {
          // Ignore malformed frame
        }
      });

      conn.on('close', () => {
        notifyClose('Connessione chiusa dal Master.');
      });

      conn.on('error', (err: any) => {
        callbacks.onError(err?.message || 'Errore sul canale P2P.');
      });
    });

    peer.on('disconnected', () => {
      if (!this.conn?.open) {
        this.scheduleReconnect(peer);
      }
    });

    peer.on('error', (err: any) => {
      if (this.disconnectedManually || this.peer !== peer) return;
      const type = err?.type || '';
      const rawMsg = String(err?.message || '');
      const isTransientSignalingError =
        type === 'disconnected' ||
        type === 'network' ||
        type === 'socket-error' ||
        type === 'server-error' ||
        /lost connection to server/i.test(rawMsg);

      if (type === 'peer-unavailable') {
        callbacks.onError('Tavolo non trovato. Verifica che il Master abbia avviato la sessione Live con questo codice.');
        return;
      }

      if (isTransientSignalingError) {
        // Se il DataChannel P2P diretto è già aperto, ignora cadute temporanee del broker di segnalazione
        if (this.conn?.open) return;
        if (!peer.destroyed && this.reconnectAttempts < 5) {
          this.scheduleReconnect(peer);
          return;
        }
      }

      callbacks.onError(err?.message || 'Impossibile connettersi al Tavolo Live.');
    });
  }

  sendMessage(msg: LiveProtocolMessage): boolean {
    if (!this.conn || !this.conn.open) return false;
    this.conn.send(JSON.stringify(msg));
    return true;
  }

  disconnect() {
    this.disconnectedManually = true;
    this.reconnectAttempts = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.collector.clear();
    if (this.conn) {
      try {
        this.conn.close();
      } catch {}
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {}
      this.peer = null;
    }
  }
}
