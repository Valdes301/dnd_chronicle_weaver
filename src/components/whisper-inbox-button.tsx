'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  ArrowLeft,
  CheckCheck,
  ChevronRight,
  Crown,
  Lock,
  MessageSquare,
  Send,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { isPlayerMode } from '@/lib/pin-storage';
import { useToast } from '@/hooks/use-toast';

export function WhisperInboxButton() {
  const {
    localDeviceId,
    whispers,
    unreadWhisperCount,
    markWhispersRead,
    isClientConnected,
    playerCharacterName,
    clientMasterName,
    commsPermissions,
    tableRoster,
    sendMessageAsPlayer,
  } = useLiveSession();
  const { toast } = useToast();

  const [open, setOpen] = useState(false);
  const [playerMode, setPlayerModeState] = useState(true);
  const [activeThread, setActiveThread] = useState<string>('MASTER');
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [mobilePane, setMobilePane] = useState<'list' | 'chat'>('list');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  const handleSelectThread = (threadId: string) => {
    setActiveThread(threadId);
    setMobilePane('chat');
    setTimeout(() => {
      composerRef.current?.focus();
    }, 60);
  };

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

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('dnd-comms-dialog-open', { detail: { open } }));
  }, [open]);

  // Compagni collegati disponibili per la chat PG-PG (quando abilitata dal Master)
  const peerRoster = useMemo(() => {
    const map = new Map<
      string,
      { deviceId: string; label: string; subLabel?: string; isOnline: boolean; unread: number }
    >();

    if (commsPermissions.allowPlayerToPlayer) {
      for (const member of tableRoster) {
        if (!member.deviceId || member.deviceId === localDeviceId) continue;
        map.set(member.deviceId, {
          deviceId: member.deviceId,
          label: member.characterName || member.deviceName,
          subLabel: member.characterName ? member.deviceName : undefined,
          isOnline: Boolean(member.isOnline),
          unread: 0,
        });
      }
      for (const w of whispers) {
        if (w.senderRole === 'player' && w.targetDeviceId && w.targetDeviceId !== 'MASTER') {
          const otherId =
            w.senderDeviceId === localDeviceId ? w.targetDeviceId : w.senderDeviceId;
          if (!otherId || otherId === localDeviceId || otherId === 'ALL') continue;
          if (!map.has(otherId)) {
            const label =
              w.senderDeviceId === localDeviceId
                ? w.targetPcName || 'Compagno'
                : w.senderName || 'Compagno';
            map.set(otherId, {
              deviceId: otherId,
              label,
              isOnline: false,
              unread: 0,
            });
          }
        }
      }
    }

    for (const entry of map.values()) {
      entry.unread = whispers.filter(
        (w) =>
          !w.isRead &&
          w.senderDeviceId === entry.deviceId &&
          w.targetDeviceId === localDeviceId
      ).length;
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.unread !== b.unread) return b.unread - a.unread;
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return a.label.localeCompare(b.label);
    });
  }, [commsPermissions.allowPlayerToPlayer, localDeviceId, tableRoster, whispers]);

  // Se la chat PG-PG viene disabilitata mentre si osservava un compagno, torna al thread Master
  const effectiveThread = useMemo(() => {
    if (activeThread === 'MASTER') return 'MASTER';
    if (commsPermissions.allowPlayerToPlayer && peerRoster.some((p) => p.deviceId === activeThread)) {
      return activeThread;
    }
    return 'MASTER';
  }, [activeThread, commsPermissions.allowPlayerToPlayer, peerRoster]);

  const masterUnreadCount = useMemo(
    () =>
      whispers.filter(
        (w) =>
          !w.isRead &&
          w.senderDeviceId !== localDeviceId &&
          (w.senderRole !== 'player' || w.targetDeviceId === 'ALL')
      ).length,
    [localDeviceId, whispers]
  );

  const threadMessages = useMemo(() => {
    const filtered = whispers.filter((w) => {
      if (effectiveThread === 'MASTER') {
        const isFromMaster =
          w.senderRole !== 'player' &&
          (!w.targetDeviceId || w.targetDeviceId === 'ALL' || w.targetDeviceId === localDeviceId);
        const isMyReplyToMaster =
          w.senderRole === 'player' &&
          w.senderDeviceId === localDeviceId &&
          w.targetDeviceId === 'MASTER';
        return isFromMaster || isMyReplyToMaster;
      }
      const sentByMeToPeer =
        w.senderDeviceId === localDeviceId && w.targetDeviceId === effectiveThread;
      const sentByPeerToMe =
        w.senderDeviceId === effectiveThread && w.targetDeviceId === localDeviceId;
      return sentByMeToPeer || sentByPeerToMe;
    });

    return [...filtered].sort((a, b) =>
      String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
    );
  }, [effectiveThread, localDeviceId, whispers]);

  useEffect(() => {
    if (!open) return;
    const unreadInThread = threadMessages
      .filter((m) => !m.isRead && m.senderDeviceId !== localDeviceId)
      .map((m) => m.id);
    if (unreadInThread.length > 0) {
      markWhispersRead(unreadInThread);
    }
  }, [localDeviceId, markWhispersRead, open, threadMessages]);

  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [open, effectiveThread, threadMessages.length]);

  const handleOpenDialog = () => {
    setOpen(true);
  };

  const handleSend = async () => {
    const clean = draft.trim();
    if (!clean || isSending) return;
    setIsSending(true);
    try {
      const targetPeer = peerRoster.find((p) => p.deviceId === effectiveThread);
      const res = await sendMessageAsPlayer({
        targetDeviceId: effectiveThread,
        targetPcName: effectiveThread === 'MASTER' ? 'Dungeon Master' : targetPeer?.label,
        content: clean,
      });
      if (res.success) {
        setDraft('');
      } else {
        toast({
          variant: 'destructive',
          title: 'Impossibile inviare',
          description: res.error || 'Il Master non consente questo invio.',
        });
      }
    } finally {
      setIsSending(false);
    }
  };

  // Sul dispositivo Master il centro messaggi completo è gestito da MasterCommsHeaderButton
  if (!playerMode && !isClientConnected) {
    return null;
  }

  const canReplyInCurrentThread =
    effectiveThread === 'MASTER'
      ? commsPermissions.allowPlayerToMaster
      : commsPermissions.allowPlayerToPlayer;
  const activePeerObj = peerRoster.find((p) => p.deviceId === effectiveThread);

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleOpenDialog}
        className={`h-8 px-2.5 gap-1.5 rounded-full border text-[11px] font-semibold transition-all ${
          unreadWhisperCount > 0
            ? 'border-amber-400/70 bg-amber-950/60 text-amber-200 hover:bg-amber-900/70 animate-pulse'
            : 'border-amber-500/30 bg-stone-900/60 text-stone-300 hover:bg-stone-800/80'
        }`}
        title="Messaggi e Sussurri del Tavolo"
      >
        <MessageSquare className="h-3.5 w-3.5 text-amber-400" />
        <span className="hidden sm:inline">Messaggi</span>
        {unreadWhisperCount > 0 && (
          <Badge className="h-4 min-w-[16px] px-1 text-[10px] bg-amber-500 text-stone-950 font-bold rounded-full">
            {unreadWhisperCount}
          </Badge>
        )}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100vw-8px)] max-w-none sm:w-[95vw] sm:max-w-3xl h-[94dvh] max-h-[94dvh] sm:h-[82vh] sm:max-h-[720px] flex flex-col p-0 overflow-hidden border-amber-500/30 bg-stone-950 text-stone-100 rounded-xl sm:rounded-2xl">
          <DialogHeader className="px-3.5 pr-12 sm:px-6 sm:pr-12 pt-3 pb-2.5 border-b border-stone-800/80 bg-stone-900/60 space-y-0.5 shrink-0 text-left">
            <DialogTitle className="font-headline text-base sm:text-xl flex items-center gap-2 text-amber-300">
              <MessageSquare className="h-4 w-4 sm:h-5 sm:w-5 text-amber-400 shrink-0" />
              <span className="truncate">Messaggi del Tavolo</span>
            </DialogTitle>
            <DialogDescription className="text-[11px] sm:text-xs text-stone-400">
              {playerCharacterName
                ? `Comunicazioni per ${playerCharacterName}${clientMasterName ? ` • Master: ${clientMasterName}` : ''}.`
                : 'Messaggi privati, indizi dal Dungeon Master e chat di tavolo.'}
            </DialogDescription>
          </DialogHeader>

          {/* Mobile Tab Switcher: Contatti <-> Chat */}
          <div className="sm:hidden grid grid-cols-2 border-b border-stone-800 bg-stone-900/50 shrink-0">
            <button
              type="button"
              onClick={() => setMobilePane('list')}
              className={`py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                mobilePane === 'list'
                  ? 'border-amber-400 text-amber-200 bg-amber-500/10'
                  : 'border-transparent text-stone-400 hover:text-stone-200'
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>Contatti</span>
              {unreadWhisperCount > 0 && (
                <Badge className="h-4 min-w-[16px] px-1 text-[10px] bg-amber-500 text-stone-950 font-bold rounded-full">
                  {unreadWhisperCount}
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
                {effectiveThread === 'MASTER' ? 'Master' : activePeerObj?.label || 'Compagno'}
              </span>
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
            {/* Sidebar / Thread Switcher */}
            <div
              className={`${
                mobilePane === 'list' ? 'flex flex-1' : 'hidden sm:flex'
              } sm:flex-none sm:w-56 shrink-0 min-h-0 sm:border-r border-stone-800/80 bg-stone-900/20 flex-col overflow-hidden`}
            >
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2.5 sm:p-2 space-y-2 sm:space-y-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectThread('MASTER')}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 sm:px-2.5 sm:py-2 rounded-xl text-left text-xs transition-colors border ${
                    effectiveThread === 'MASTER'
                      ? 'bg-amber-500/20 border-amber-500/60 text-amber-200 font-semibold'
                      : 'bg-stone-900/50 border-stone-800/80 text-stone-300 hover:bg-stone-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Crown className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">Dungeon Master</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {masterUnreadCount > 0 && (
                      <Badge className="h-4 min-w-[16px] px-1 text-[10px] bg-amber-500 text-stone-950 font-bold rounded-full">
                        {masterUnreadCount}
                      </Badge>
                    )}
                    <ChevronRight className="h-4 w-4 text-amber-400/70 sm:hidden" />
                  </div>
                </button>

                {commsPermissions.allowPlayerToPlayer && (
                  <>
                    <div className="flex items-center gap-1.5 px-2 pt-1.5 pb-0.5 text-[10px] uppercase tracking-wider font-semibold text-stone-500">
                      <Users className="h-3 w-3" />
                      <span>Compagni (PG)</span>
                    </div>
                    {peerRoster.length === 0 ? (
                      <div className="px-2.5 py-2 text-[11px] text-stone-500 italic">
                        Nessun altro PG collegato al momento.
                      </div>
                    ) : (
                      peerRoster.map((peer) => {
                        const isActive = effectiveThread === peer.deviceId;
                        return (
                          <button
                            key={peer.deviceId}
                            type="button"
                            onClick={() => handleSelectThread(peer.deviceId)}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 sm:px-2.5 sm:py-2 rounded-xl text-left text-xs transition-colors border ${
                              isActive
                                ? 'bg-sky-500/20 border-sky-500/60 text-sky-200 font-semibold'
                                : 'bg-stone-900/50 border-stone-800/80 text-stone-300 hover:bg-stone-800/70'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`h-2.5 w-2.5 sm:h-2 sm:w-2 rounded-full shrink-0 ${
                                  peer.isOnline ? 'bg-emerald-400' : 'bg-stone-600'
                                }`}
                              />
                              <span className="truncate">{peer.label}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {peer.unread > 0 && (
                                <Badge className="h-4 min-w-[16px] px-1 text-[10px] bg-sky-500 text-stone-950 font-bold rounded-full">
                                  {peer.unread}
                                </Badge>
                              )}
                              <ChevronRight className="h-4 w-4 text-stone-500 sm:hidden" />
                            </div>
                          </button>
                        );
                      })
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Conversation Column */}
            <div
              className={`${
                mobilePane === 'chat' ? 'flex flex-1' : 'hidden sm:flex sm:flex-1'
              } flex-col min-w-0 min-h-0 bg-stone-950 overflow-hidden`}
            >
              <div className="px-3 sm:px-4 py-2 border-b border-stone-800/80 flex items-center justify-between gap-2 bg-stone-900/30 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setMobilePane('list')}
                    className="sm:hidden h-8 px-2.5 gap-1 text-xs border-stone-700 bg-stone-900 text-stone-200 hover:bg-stone-800 shrink-0"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Contatti</span>
                  </Button>
                  {effectiveThread === 'MASTER' ? (
                    <>
                      <Crown className="h-4 w-4 text-amber-400 shrink-0 hidden sm:block" />
                      <span className="text-xs sm:text-sm font-semibold text-amber-200 truncate">
                        {clientMasterName || 'Dungeon Master'}
                      </span>
                    </>
                  ) : (
                    <>
                      <User className="h-4 w-4 text-sky-400 shrink-0 hidden sm:block" />
                      <span className="text-xs sm:text-sm font-semibold text-sky-200 truncate">
                        {activePeerObj?.label || 'Compagno'}
                      </span>
                    </>
                  )}
                </div>
                {unreadWhisperCount > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => markWhispersRead()}
                    className="h-7 text-[11px] gap-1 text-stone-400 hover:text-stone-100 shrink-0"
                  >
                    <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">Segna letti</span>
                  </Button>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-4 py-3">
                {threadMessages.length === 0 ? (
                  <div className="py-8 sm:py-10 px-4 text-center space-y-2">
                    <Sparkles className="h-8 w-8 text-amber-500/40 mx-auto" />
                    <p className="text-sm font-medium text-stone-300">Nessun messaggio presente</p>
                    <p className="text-xs text-stone-500">
                      {effectiveThread === 'MASTER'
                        ? commsPermissions.allowPlayerToMaster
                          ? 'I sussurri dal Master e le tue risposte appariranno qui.'
                          : 'Quando il Dungeon Master ti invierà un messaggio segreto o un indizio privato, apparirà qui.'
                        : 'Inizia una conversazione privata con questo compagno.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {threadMessages.map((msg) => {
                      const isMine = msg.senderDeviceId === localDeviceId;
                      const isBroadcast = !msg.targetDeviceId || msg.targetDeviceId === 'ALL';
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
                                ? 'bg-emerald-950/40 border-emerald-500/40 text-stone-100 rounded-br-sm'
                                : !msg.isRead
                                  ? 'border-amber-500/60 bg-amber-950/35 text-stone-100 rounded-bl-sm'
                                  : 'border-stone-800 bg-stone-900/75 text-stone-100 rounded-bl-sm'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`font-bold truncate ${
                                    isMine
                                      ? 'text-emerald-300'
                                      : msg.senderRole === 'player'
                                        ? 'text-sky-300'
                                        : 'text-amber-300'
                                  }`}
                                >
                                  {isMine ? 'Tu' : msg.senderName || 'Dungeon Master'}
                                </span>
                                {effectiveThread === 'MASTER' && !isMine && (
                                  <Badge
                                    variant="outline"
                                    className={`text-[9px] h-4 px-1.5 ${
                                      isBroadcast
                                        ? 'border-sky-500/40 text-sky-300'
                                        : 'border-emerald-500/40 text-emerald-300'
                                    }`}
                                  >
                                    {isBroadcast ? 'Al Tavolo' : 'Privato'}
                                  </Badge>
                                )}
                              </div>
                              {formattedTime && (
                                <span className="text-stone-500 font-mono shrink-0">
                                  {formattedTime}
                                </span>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm text-stone-200 whitespace-pre-wrap leading-relaxed break-words">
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

              {canReplyInCurrentThread ? (
                <div className="shrink-0 p-3 pb-4 sm:pb-3 border-t border-emerald-500/25 bg-stone-900/80 space-y-1.5">
                  <div className="text-[11px] text-stone-400 px-0.5 truncate">
                    Stai scrivendo a:{' '}
                    <strong className={effectiveThread === 'MASTER' ? 'text-amber-300' : 'text-sky-300'}>
                      {effectiveThread === 'MASTER'
                        ? clientMasterName || 'Dungeon Master'
                        : activePeerObj?.label || 'Compagno'}
                    </strong>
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
                        effectiveThread === 'MASTER'
                          ? 'Scrivi un messaggio al Dungeon Master...'
                          : `Scrivi in privato a ${activePeerObj?.label || 'compagno'}...`
                      }
                      className="min-h-[46px] max-h-28 text-sm bg-stone-950 border-stone-700 focus-visible:border-emerald-400 text-stone-100 resize-none flex-1"
                    />
                    <Button
                      type="button"
                      disabled={isSending || !draft.trim()}
                      onClick={() => void handleSend()}
                      className="h-[46px] px-4 bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold gap-1.5 shrink-0"
                    >
                      <Send className="h-4 w-4" />
                      <span>Invia</span>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="shrink-0 px-4 py-3 pb-4 sm:pb-3 border-t border-stone-800/80 bg-stone-900/50 flex items-center gap-2 text-xs text-stone-400">
                  <Lock className="h-4 w-4 text-amber-400/80 shrink-0" />
                  <span>
                    {effectiveThread === 'MASTER'
                      ? 'Il Master ha impostato questo canale in sola lettura: puoi ricevere i messaggi ma non rispondere.'
                      : 'Il Master ha disabilitato la chat privata tra giocatori.'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
