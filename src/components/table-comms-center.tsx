'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bluetooth,
  ChevronRight,
  Crown,
  Lock,
  MessageSquare,
  Radio,
  Send,
  Shield,
  User,
  Users,
  Wifi,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { isPlayerMode } from '@/lib/pin-storage';
import * as actions from '@/lib/platform/client-actions';
import type { Device } from '@/lib/types';

interface UnifiedRosterPlayer {
  deviceId: string;
  deviceName: string;
  characterName?: string;
  online: boolean;
  transport: 'p2p-webrtc' | 'android-nearby' | 'server-docker';
  unreadCount: number;
}

export function MasterCommsHeaderButton() {
  const { unreadWhisperCount, openCommsForDevice, isClientConnected } = useLiveSession();
  const [playerMode, setPlayerModeState] = useState(true);

  useEffect(() => {
    setPlayerModeState(isPlayerMode());
    const handleChange = (e: any) => {
      if (typeof e?.detail?.isPlayerMode === 'boolean') {
        setPlayerModeState(e.detail.isPlayerMode);
      } else {
        setPlayerModeState(isPlayerMode());
      }
    };
    window.addEventListener('dnd-player-mode-changed', handleChange);
    return () => window.removeEventListener('dnd-player-mode-changed', handleChange);
  }, []);

  if (playerMode || isClientConnected) {
    return null;
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => openCommsForDevice()}
      className={`h-8 px-2.5 gap-1.5 rounded-full border text-[11px] font-semibold transition-all ${
        unreadWhisperCount > 0
          ? 'border-amber-400/70 bg-amber-950/60 text-amber-200 hover:bg-amber-900/70 animate-pulse'
          : 'border-amber-500/30 bg-stone-900/60 text-stone-300 hover:bg-stone-800/80'
      }`}
      title="Centro Comunicazioni con i Giocatori al Tavolo"
    >
      <MessageSquare className="h-3.5 w-3.5 text-amber-400" />
      <span className="hidden sm:inline">Messaggi</span>
      {unreadWhisperCount > 0 && (
        <Badge className="h-4 min-w-[16px] px-1 text-[10px] bg-amber-500 text-stone-950 font-bold rounded-full">
          {unreadWhisperCount}
        </Badge>
      )}
    </Button>
  );
}

export function TableCommsCenter({ campaignId }: { campaignId?: string }) {
  const {
    localDeviceId,
    whispers,
    connectedPeers,
    commsPermissions,
    updateCommsPermissions,
    sendWhisperToPeers,
    markWhispersRead,
    isCommsCenterOpen,
    setCommsCenterOpen,
    selectedCommsPeerId,
    setSelectedCommsPeerId,
  } = useLiveSession();
  const { toast } = useToast();

  const [dbDevices, setDbDevices] = useState<Device[]>([]);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [mobilePane, setMobilePane] = useState<'roster' | 'chat'>('roster');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const selectedPeerRef = useRef(selectedCommsPeerId);
  selectedPeerRef.current = selectedCommsPeerId;

  useEffect(() => {
    if (isCommsCenterOpen) {
      setMobilePane(selectedPeerRef.current && selectedPeerRef.current !== 'ALL' ? 'chat' : 'roster');
    }
  }, [isCommsCenterOpen]);

  const handleSelectRecipient = useCallback(
    (peerId: string) => {
      setSelectedCommsPeerId(peerId);
      setMobilePane('chat');
      setTimeout(() => {
        composerRef.current?.focus();
      }, 60);
    },
    [setSelectedCommsPeerId]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
      new CustomEvent('dnd-comms-dialog-open', { detail: { open: isCommsCenterOpen } })
    );
  }, [isCommsCenterOpen]);

  const loadDevices = useCallback(async () => {
    try {
      const res = await actions.getDevicesAction();
      if (res?.success && Array.isArray(res.data)) {
        setDbDevices(res.data as Device[]);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!isCommsCenterOpen) return;
    void loadDevices();
    const handlePeers = () => void loadDevices();
    window.addEventListener('dnd-live-peers-changed', handlePeers);
    const interval = setInterval(() => void loadDevices(), 4000);
    return () => {
      window.removeEventListener('dnd-live-peers-changed', handlePeers);
      clearInterval(interval);
    };
  }, [isCommsCenterOpen, loadDevices]);

  const rosterPlayers = useMemo<UnifiedRosterPlayer[]>(() => {
    const map = new Map<string, UnifiedRosterPlayer>();
    const nowMs = Date.now();

    for (const dev of dbDevices) {
      if (!dev?.id || dev.id === localDeviceId) continue;
      if (dev.mode === 'master' || dev.is_blocked) continue;
      const lastMs = dev.last_active ? new Date(dev.last_active).getTime() : 0;
      map.set(dev.id, {
        deviceId: dev.id,
        deviceName: dev.name,
        characterName: dev.character_name || undefined,
        online: Boolean(lastMs && nowMs - lastMs < 25000),
        transport: 'server-docker',
        unreadCount: 0,
      });
    }

    for (const peer of connectedPeers) {
      if (!peer.deviceId || peer.deviceId === localDeviceId) continue;
      if (peer.policy?.mode === 'master' || peer.policy?.isBlocked) continue;
      const existing = map.get(peer.deviceId);
      map.set(peer.deviceId, {
        deviceId: peer.deviceId,
        deviceName: peer.deviceName || existing?.deviceName || 'Dispositivo',
        characterName: peer.characterName || peer.policy?.characterName || existing?.characterName,
        online: peer.status === 'connected',
        transport: peer.transport,
        unreadCount: 0,
      });
    }

    // Assicura che anche eventuali giocatori che hanno già scritto ma non sono più in elenco abbiano un thread consultabile
    for (const w of whispers) {
      if (w.senderRole === 'player' && w.senderDeviceId && w.targetDeviceId === 'MASTER') {
        if (!map.has(w.senderDeviceId)) {
          map.set(w.senderDeviceId, {
            deviceId: w.senderDeviceId,
            deviceName: w.senderName || 'Giocatore',
            characterName: w.senderName || undefined,
            online: false,
            transport: 'server-docker',
            unreadCount: 0,
          });
        }
      }
    }

    for (const entry of map.values()) {
      entry.unreadCount = whispers.filter(
        (w) =>
          !w.isRead &&
          w.senderDeviceId === entry.deviceId &&
          w.targetDeviceId === 'MASTER'
      ).length;
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
      if (a.online !== b.online) return a.online ? -1 : 1;
      return (a.characterName || a.deviceName).localeCompare(b.characterName || b.deviceName);
    });
  }, [connectedPeers, dbDevices, localDeviceId, whispers]);

  const activeThreadId = useMemo(() => {
    if (selectedCommsPeerId === 'ALL') return 'ALL';
    if (rosterPlayers.some((p) => p.deviceId === selectedCommsPeerId)) {
      return selectedCommsPeerId;
    }
    return 'ALL';
  }, [rosterPlayers, selectedCommsPeerId]);

  const selectedPlayer = useMemo(
    () => rosterPlayers.find((p) => p.deviceId === activeThreadId) || null,
    [activeThreadId, rosterPlayers]
  );

  const threadMessages = useMemo(() => {
    const filtered = whispers.filter((w) => {
      if (activeThreadId === 'ALL') {
        return w.senderRole !== 'player' && (!w.targetDeviceId || w.targetDeviceId === 'ALL');
      }
      const isMasterToPlayer =
        w.senderRole !== 'player' && w.targetDeviceId === activeThreadId;
      const isPlayerToMaster =
        w.senderRole === 'player' &&
        w.senderDeviceId === activeThreadId &&
        w.targetDeviceId === 'MASTER';
      return isMasterToPlayer || isPlayerToMaster;
    });
    return [...filtered].sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
    );
  }, [activeThreadId, whispers]);

  // Marca automaticamente come letti i messaggi in arrivo nella conversazione aperta
  useEffect(() => {
    if (!isCommsCenterOpen || activeThreadId === 'ALL') return;
    const unreadIds = threadMessages
      .filter((m) => !m.isRead && m.senderDeviceId === activeThreadId && m.targetDeviceId === 'MASTER')
      .map((m) => m.id);
    if (unreadIds.length > 0) {
      markWhispersRead(unreadIds, activeThreadId);
    }
  }, [activeThreadId, isCommsCenterOpen, markWhispersRead, threadMessages]);

  useEffect(() => {
    if (!isCommsCenterOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [isCommsCenterOpen, activeThreadId, threadMessages.length]);

  const handleToggleAllowP2M = async (checked: boolean) => {
    await updateCommsPermissions({ allowPlayerToMaster: checked });
    toast({
      title: checked ? 'Risposte al Master Abilitate' : 'Messaggi Giocatori → Master Disabilitati',
      description: checked
        ? 'I giocatori possono scrivere e rispondere al Dungeon Master.'
        : 'I giocatori possono solo leggere i tuoi messaggi (canale in sola lettura).',
    });
  };

  const handleToggleAllowP2P = async (checked: boolean) => {
    await updateCommsPermissions({ allowPlayerToPlayer: checked });
    toast({
      title: checked ? 'Chat tra PG Abilitata' : 'Chat tra PG Disabilitata',
      description: checked
        ? 'I giocatori collegati possono scambiarsi messaggi privati tra loro.'
        : 'I giocatori non possono scriversi privatamente tra di loro.',
    });
  };

  const handleSend = async () => {
    const clean = draft.trim();
    if (!clean || isSending) return;
    setIsSending(true);
    try {
      const ok = await sendWhisperToPeers({
        targetAll: activeThreadId === 'ALL',
        targetDeviceIds: activeThreadId === 'ALL' ? undefined : [activeThreadId],
        content: clean,
        campaignId,
      });
      if (ok) {
        setDraft('');
      } else {
        toast({
          variant: 'destructive',
          title: 'Invio non riuscito',
          description: 'Impossibile recapitare il messaggio in questo momento.',
        });
      }
    } finally {
      setIsSending(false);
    }
  };

  const totalUnreadCount = useMemo(
    () => rosterPlayers.reduce((sum, p) => sum + p.unreadCount, 0),
    [rosterPlayers]
  );

  return (
    <Dialog open={isCommsCenterOpen} onOpenChange={setCommsCenterOpen}>
      <DialogContent className="w-[calc(100vw-8px)] max-w-none sm:w-[96vw] sm:max-w-4xl h-[94dvh] max-h-[94dvh] sm:h-[85vh] sm:max-h-[780px] flex flex-col p-0 overflow-hidden border-amber-500/35 bg-stone-950 text-stone-100 rounded-xl sm:rounded-2xl">
        <DialogHeader className="px-3.5 pr-12 sm:px-6 sm:pr-12 pt-3 pb-2.5 border-b border-stone-800/80 bg-stone-900/60 space-y-0.5 shrink-0 text-left">
          <DialogTitle className="font-headline text-base sm:text-xl flex items-center gap-2 text-amber-300">
            <Crown className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400 shrink-0" />
            <span className="truncate">Comunicazioni del Tavolo</span>
          </DialogTitle>
          <DialogDescription className="text-[11px] sm:text-xs text-stone-400">
            <span className="hidden sm:inline">
              Seleziona un destinatario, invia messaggi privati o annunci e gestisci i permessi di scrittura dei giocatori.
            </span>
            <span className="sm:hidden">
              Scegli a chi scrivere o gestisci i permessi del tavolo.
            </span>
          </DialogDescription>
        </DialogHeader>

        {/* Mobile Tab Switcher: Destinatari & Regole <-> Chat */}
        <div className="sm:hidden grid grid-cols-2 border-b border-stone-800 bg-stone-900/50 shrink-0">
          <button
            type="button"
            onClick={() => setMobilePane('roster')}
            className={`py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
              mobilePane === 'roster'
                ? 'border-amber-400 text-amber-200 bg-amber-500/10'
                : 'border-transparent text-stone-400 hover:text-stone-200'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>Destinatari ({rosterPlayers.length + 1})</span>
            {totalUnreadCount > 0 && (
              <Badge className="h-4 min-w-[16px] px-1 text-[10px] bg-amber-500 text-stone-950 font-bold rounded-full">
                {totalUnreadCount}
              </Badge>
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('chat')}
            className={`py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors min-w-0 ${
              mobilePane === 'chat'
                ? 'border-emerald-400 text-emerald-200 bg-emerald-500/10'
                : 'border-transparent text-stone-400 hover:text-stone-200'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Chat: {activeThreadId === 'ALL' ? 'Tutti' : selectedPlayer?.characterName || selectedPlayer?.deviceName || 'Giocatore'}
            </span>
          </button>
        </div>

        {/* Desktop Master Communication Controls */}
        <div className="hidden sm:grid sm:grid-cols-2 gap-2.5 px-6 py-2.5 border-b border-stone-800/80 bg-stone-900/30 shrink-0">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-950/75 px-3 py-2">
            <div className="min-w-0 space-y-0.5">
              <Label
                htmlFor="master-comms-p2m-desktop"
                className="text-xs font-semibold text-stone-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Shield className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Risposte dei Giocatori al Master</span>
              </Label>
              <p className="text-[11px] text-stone-400 leading-snug">
                {commsPermissions.allowPlayerToMaster
                  ? 'Attivo: i giocatori possono scriverti e rispondere ai tuoi messaggi.'
                  : 'Solo lettura: i giocatori leggono i tuoi messaggi ma non possono rispondere.'}
              </p>
            </div>
            <Switch
              id="master-comms-p2m-desktop"
              checked={commsPermissions.allowPlayerToMaster}
              onCheckedChange={(v) => void handleToggleAllowP2M(v)}
              className="data-[state=checked]:bg-emerald-600 shrink-0"
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-950/75 px-3 py-2">
            <div className="min-w-0 space-y-0.5">
              <Label
                htmlFor="master-comms-p2p-desktop"
                className="text-xs font-semibold text-stone-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                <span>Chat privata tra Giocatori (PG)</span>
              </Label>
              <p className="text-[11px] text-stone-400 leading-snug">
                {commsPermissions.allowPlayerToPlayer
                  ? 'Attivo: i giocatori possono scambiarsi messaggi privati 1-a-1.'
                  : 'Bloccato: i giocatori non possono scriversi privatamente tra loro.'}
              </p>
            </div>
            <Switch
              id="master-comms-p2p-desktop"
              checked={commsPermissions.allowPlayerToPlayer}
              onCheckedChange={(v) => void handleToggleAllowP2P(v)}
              className="data-[state=checked]:bg-sky-600 shrink-0"
            />
          </div>
        </div>

        {/* Main Content: Mobile Single-Pane Switch OR Desktop Split View */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
          {/* Roster & Mobile Permission Controls */}
          <div
            className={`${
              mobilePane === 'roster' ? 'flex flex-1' : 'hidden sm:flex'
            } sm:flex-none sm:w-64 shrink-0 min-h-0 sm:border-r border-stone-800/80 bg-stone-900/20 flex-col overflow-hidden`}
          >
            <div className="px-3.5 sm:px-3 py-2 text-[10px] uppercase tracking-wider font-semibold text-stone-400 border-b border-stone-800/60 shrink-0 flex items-center justify-between">
              <span>Destinatari al Tavolo ({rosterPlayers.length})</span>
              <span className="text-[10px] text-amber-400/90 font-normal normal-case sm:hidden">
                Tocca per aprire la chat
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 sm:p-2 space-y-2 sm:space-y-1.5">
              <button
                type="button"
                onClick={() => handleSelectRecipient('ALL')}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 sm:px-2.5 sm:py-2 rounded-xl text-left text-xs transition-colors border ${
                  activeThreadId === 'ALL'
                    ? 'bg-amber-500/20 border-amber-500/60 text-amber-200 font-semibold shadow-xs'
                    : 'bg-stone-900/50 border-stone-800/80 text-stone-300 hover:bg-stone-800/70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Users className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">Tutti al Tavolo</div>
                    <div className="text-[10px] text-stone-400 sm:hidden">
                      Invia un annuncio pubblico a tutti
                    </div>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-amber-400/70 shrink-0 sm:hidden" />
              </button>

              {rosterPlayers.length === 0 ? (
                <div className="px-3 py-4 text-xs text-stone-500 italic text-center border border-dashed border-stone-800 rounded-xl">
                  Nessun giocatore collegato al momento.
                </div>
              ) : (
                rosterPlayers.map((player) => {
                  const isActive = activeThreadId === player.deviceId;
                  const primaryLabel = player.characterName || player.deviceName;
                  return (
                    <button
                      key={player.deviceId}
                      type="button"
                      onClick={() => handleSelectRecipient(player.deviceId)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 sm:px-2.5 sm:py-2 rounded-xl text-left text-xs transition-colors border ${
                        isActive
                          ? 'bg-emerald-500/20 border-emerald-500/70 text-emerald-200 font-semibold shadow-xs'
                          : 'bg-stone-900/50 border-stone-800/80 text-stone-300 hover:bg-stone-800/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`h-2.5 w-2.5 sm:h-2 sm:w-2 rounded-full shrink-0 ${
                            player.online ? 'bg-emerald-400' : 'bg-stone-600'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-medium">{primaryLabel}</div>
                          <div className="text-[10px] text-stone-400 flex items-center gap-1.5 flex-wrap">
                            {player.characterName && (
                              <span className="truncate">{player.deviceName} •</span>
                            )}
                            <span className={player.online ? 'text-emerald-400' : 'text-stone-500'}>
                              {player.online ? 'Online' : 'Offline'}
                            </span>
                            <span className="sm:hidden text-stone-500">
                              • {player.transport === 'p2p-webrtc' ? 'P2P' : player.transport === 'android-nearby' ? 'Nearby' : 'LAN'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {player.unreadCount > 0 && (
                          <Badge className="h-5 min-w-[20px] px-1.5 text-[10px] bg-amber-500 text-stone-950 font-bold rounded-full">
                            {player.unreadCount}
                          </Badge>
                        )}
                        <ChevronRight className="h-4 w-4 text-stone-500 sm:hidden" />
                      </div>
                    </button>
                  );
                })
              )}

              {/* Mobile-only clear Permission Controls inside the scrollable Roster view */}
              <div className="sm:hidden pt-3 mt-2 border-t border-stone-800/80 space-y-2.5 pb-4">
                <div className="px-0.5 text-[10px] uppercase tracking-wider font-semibold text-stone-400">
                  Regole di Comunicazione del Tavolo
                </div>

                <div className="flex items-start justify-between gap-3 rounded-xl border border-stone-800 bg-stone-900/70 p-3">
                  <div className="min-w-0 space-y-1">
                    <Label
                      htmlFor="master-comms-p2m-mobile"
                      className="text-xs font-semibold text-stone-100 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Shield className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      <span>Risposte dei Giocatori al Master</span>
                    </Label>
                    <p className="text-[11px] text-stone-400 leading-relaxed">
                      {commsPermissions.allowPlayerToMaster
                        ? 'Attivo: i giocatori possono scriverti e rispondere ai tuoi messaggi.'
                        : 'Solo lettura: i giocatori ricevono i tuoi messaggi ma non possono rispondere.'}
                    </p>
                  </div>
                  <Switch
                    id="master-comms-p2m-mobile"
                    checked={commsPermissions.allowPlayerToMaster}
                    onCheckedChange={(v) => void handleToggleAllowP2M(v)}
                    className="data-[state=checked]:bg-emerald-600 shrink-0 mt-0.5"
                  />
                </div>

                <div className="flex items-start justify-between gap-3 rounded-xl border border-stone-800 bg-stone-900/70 p-3">
                  <div className="min-w-0 space-y-1">
                    <Label
                      htmlFor="master-comms-p2p-mobile"
                      className="text-xs font-semibold text-stone-100 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Users className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                      <span>Chat privata tra Giocatori (PG)</span>
                    </Label>
                    <p className="text-[11px] text-stone-400 leading-relaxed">
                      {commsPermissions.allowPlayerToPlayer
                        ? 'Attivo: i giocatori collegati possono scriversi privatamente tra loro.'
                        : 'Bloccato: i giocatori non possono scriversi privatamente tra di loro.'}
                    </p>
                  </div>
                  <Switch
                    id="master-comms-p2p-mobile"
                    checked={commsPermissions.allowPlayerToPlayer}
                    onCheckedChange={(v) => void handleToggleAllowP2P(v)}
                    className="data-[state=checked]:bg-sky-600 shrink-0 mt-0.5"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Conversation Column */}
          <div
            className={`${
              mobilePane === 'chat' ? 'flex flex-1' : 'hidden sm:flex sm:flex-1'
            } flex-col min-w-0 min-h-0 bg-stone-950 overflow-hidden`}
          >
            {/* Active Thread Header */}
            <div className="px-3 sm:px-4 py-2 border-b border-stone-800/80 flex items-center justify-between gap-2 bg-stone-900/30 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMobilePane('roster')}
                  className="sm:hidden h-8 px-2.5 gap-1 text-xs border-stone-700 bg-stone-900 text-stone-200 hover:bg-stone-800 shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Lista</span>
                </Button>

                {activeThreadId === 'ALL' ? (
                  <>
                    <Users className="h-4 w-4 text-amber-400 shrink-0 hidden sm:block" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-amber-200 truncate">
                        Annuncio a Tutti i Giocatori
                      </div>
                      <div className="text-[10px] text-stone-400 truncate">
                        Visibile a tutto il tavolo collegato
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <User className="h-4 w-4 text-emerald-400 shrink-0 hidden sm:block" />
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-stone-100 truncate">
                        {selectedPlayer?.characterName || selectedPlayer?.deviceName || 'Giocatore'}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-stone-400">
                        {selectedPlayer?.characterName && <span>{selectedPlayer.deviceName} •</span>}
                        <span className={selectedPlayer?.online ? 'text-emerald-400' : 'text-stone-500'}>
                          {selectedPlayer?.online ? 'Online' : 'Offline'}
                        </span>
                        {selectedPlayer?.transport === 'p2p-webrtc' && (
                          <span className="inline-flex items-center gap-0.5 text-purple-300">
                            • <Radio className="h-2.5 w-2.5" /> P2P
                          </span>
                        )}
                        {selectedPlayer?.transport === 'android-nearby' && (
                          <span className="inline-flex items-center gap-0.5 text-sky-300">
                            • <Bluetooth className="h-2.5 w-2.5" /> Nearby
                          </span>
                        )}
                        {selectedPlayer?.transport === 'server-docker' && (
                          <span className="inline-flex items-center gap-0.5 text-stone-400">
                            • <Wifi className="h-2.5 w-2.5" /> LAN
                          </span>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {activeThreadId !== 'ALL' && !commsPermissions.allowPlayerToMaster && (
                <Badge
                  variant="outline"
                  className="text-[10px] border-stone-700 text-stone-400 gap-1 shrink-0"
                >
                  <Lock className="h-2.5 w-2.5" /> Solo lettura PG
                </Badge>
              )}
            </div>

            {/* Message History */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-4 py-3">
              {threadMessages.length === 0 ? (
                <div className="py-8 sm:py-12 text-center space-y-2 text-stone-500">
                  <MessageSquare className="h-8 w-8 mx-auto opacity-40" />
                  <p className="text-xs sm:text-sm font-medium text-stone-300">
                    {activeThreadId === 'ALL'
                      ? 'Nessun annuncio inviato al tavolo.'
                      : `Nessun messaggio privato con ${selectedPlayer?.characterName || selectedPlayer?.deviceName || 'questo giocatore'}.`}
                  </p>
                  <p className="text-[11px] text-stone-400">
                    Scrivi nella casella qui sotto e tocca Invia.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {threadMessages.map((msg) => {
                    const isMine = msg.senderRole !== 'player';
                    let formattedTime = '';
                    try {
                      formattedTime = new Date(msg.createdAt).toLocaleTimeString('it-IT', {
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                    } catch {}

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 border space-y-1 ${
                            isMine
                              ? 'bg-amber-950/45 border-amber-500/40 text-stone-100 rounded-br-sm'
                              : 'bg-stone-900 border-emerald-500/35 text-stone-100 rounded-bl-sm'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[10px]">
                            <span
                              className={`font-bold ${
                                isMine ? 'text-amber-300' : 'text-emerald-300'
                              }`}
                            >
                              {isMine ? 'Tu (Master)' : msg.senderName}
                            </span>
                            {formattedTime && (
                              <span className="text-stone-500 font-mono">{formattedTime}</span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed break-words">
                            {msg.content}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Composer — sempre visibile e ancorato in basso */}
            <div className="shrink-0 p-3 pb-4 sm:pb-3 border-t border-amber-500/25 bg-stone-900/80 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] px-0.5">
                <span className="text-stone-400 truncate">
                  Stai scrivendo a:{' '}
                  <strong className={activeThreadId === 'ALL' ? 'text-amber-300' : 'text-emerald-300'}>
                    {activeThreadId === 'ALL'
                      ? 'Tutti al Tavolo (Annuncio)'
                      : selectedPlayer?.characterName || selectedPlayer?.deviceName || 'Giocatore'}
                  </strong>
                </span>
                <span className="hidden sm:inline text-[10px] text-stone-500 shrink-0">
                  Invio per spedire
                </span>
              </div>
              <div className="flex gap-2 items-end">
                <Textarea
                  ref={composerRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={
                    activeThreadId === 'ALL'
                      ? 'Scrivi qui un annuncio per tutto il tavolo...'
                      : `Scrivi un messaggio a ${selectedPlayer?.characterName || selectedPlayer?.deviceName || 'questo giocatore'}...`
                  }
                  className="min-h-[46px] max-h-28 text-sm bg-stone-950 border-stone-700 focus-visible:border-amber-400 text-stone-100 resize-none flex-1"
                />
                <Button
                  type="button"
                  disabled={isSending || !draft.trim()}
                  onClick={() => void handleSend()}
                  className="h-[46px] px-4 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold gap-1.5 shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span>Invia</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
