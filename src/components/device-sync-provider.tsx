'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { registerDeviceAction, unlockDeviceToMasterAction } from '@/lib/platform/client-actions';
import { triggerBootstrapReload } from '@/lib/platform/actions-adapter';
import { isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import { isPinConfigured, setPlayerMode, syncFromDatabase, verifyPassword, verifyPin } from '@/lib/pin-storage';
import { Crown, RefreshCw, ShieldAlert, Smartphone, User } from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from './ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useToast } from '@/hooks/use-toast';

interface DeviceSyncContextProps {
  deviceId: string;
  deviceName: string;
  characterName: string;
  isBlocked: boolean;
  setDeviceName: (name: string) => void;
  setCharacterName: (name: string) => void;
  syncDevice: () => Promise<void>;
}

const DeviceSyncContext = createContext<DeviceSyncContextProps | null>(null);

export function useDeviceSync() {
  const context = useContext(DeviceSyncContext);
  if (!context) {
    throw new Error('useDeviceSync must be used within a DeviceSyncProvider');
  }
  return context;
}

export function DeviceSyncProvider({ children, campaignId }: { children: React.ReactNode, campaignId?: string }) {
  const [deviceId, setDeviceId] = useState('');
  const [deviceName, setDeviceNameState] = useState('');
  const [characterName, setCharacterNameState] = useState('');
  const [isBlocked, setIsBlocked] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [newNameInput, setNewNameInput] = useState('');
  const [showPgOnboarding, setShowPgOnboarding] = useState(false);
  const [pgOnboardingInput, setPgOnboardingInput] = useState('');
  const [showMasterUnlock, setShowMasterUnlock] = useState(false);
  const [masterPinInput, setMasterPinInput] = useState('');
  const { toast } = useToast();

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let id = localStorage.getItem('dnd_device_id');
    if (!id) {
      id = 'dev_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now().toString().slice(-4);
      localStorage.setItem('dnd_device_id', id);
    }
    setDeviceId(id);

    let name = localStorage.getItem('dnd_device_name');
    if (!name) {
      let defaultName = 'Desktop PC';
      if (/iPad/.test(navigator.userAgent)) {
        defaultName = 'iPad';
      } else if (/iPhone/.test(navigator.userAgent)) {
        defaultName = 'iPhone';
      } else if (/Android/.test(navigator.userAgent)) {
        defaultName = 'Android';
      } else if (/Mobi/i.test(navigator.userAgent)) {
        defaultName = 'Mobile';
      }
      const randomCode = Math.floor(1000 + Math.random() * 9000);
      name = `${defaultName} #${randomCode}`;
      localStorage.setItem('dnd_device_name', name);
    }
    setDeviceNameState(name);
    setNewNameInput(name);

    // Leggi ?pg=... o ?join=server dall'URL se presenti
    try {
      const url = new URL(window.location.href);
      const pgParam = (url.searchParams.get('pg') || '').trim();
      const joinParam = url.searchParams.get('join');
      if (pgParam) {
        localStorage.setItem('dnd_player_character_name', pgParam);
        setCharacterNameState(pgParam);
        setPgOnboardingInput(pgParam);
        window.dispatchEvent(new CustomEvent('dnd-player-character-name-changed', { detail: { characterName: pgParam } }));
      } else {
        const storedChar = (localStorage.getItem('dnd_player_character_name') || '').trim();
        if (storedChar) {
          setCharacterNameState(storedChar);
          setPgOnboardingInput(storedChar);
        } else if (joinParam === 'server' && !isStandaloneMobileRuntime()) {
          setShowPgOnboarding(true);
        }
      }
      if (pgParam || joinParam) {
        url.searchParams.delete('pg');
        url.searchParams.delete('join');
        window.history.replaceState({}, '', url.pathname + url.search);
      }
    } catch {
      const storedChar = (localStorage.getItem('dnd_player_character_name') || '').trim();
      if (storedChar) {
        setCharacterNameState(storedChar);
        setPgOnboardingInput(storedChar);
      }
    }

    const handleCharNameChanged = (e: any) => {
      const clean = String(e?.detail?.characterName ?? '').trim();
      setCharacterNameState(clean);
      if (clean) {
        setPgOnboardingInput(clean);
        setShowPgOnboarding(false);
      }
    };
    window.addEventListener('dnd-player-character-name-changed', handleCharNameChanged);

    // Gestione automatica del disallineamento Server Action in caso di nuovo deployment
    const handleRejection = (event: PromiseRejectionEvent) => {
      const reason = event?.reason;
      if (
        (typeof Event !== 'undefined' && reason instanceof Event) ||
        (reason && typeof reason === 'object' && reason.isTrusted === true && !reason.message)
      ) {
        event.preventDefault();
        return;
      }
      const msg = event?.reason?.message || String(event?.reason || '');
      if (
        msg.includes('Failed to find Server Action') || 
        msg.includes('older or newer deployment') ||
        msg.includes('An unexpected response was received from the server')
      ) {
        event.preventDefault();
        console.warn('Server Action mismatch detected, auto-reloading page...');
        const lastReload = sessionStorage.getItem('last_action_reload');
        const now = Date.now();
        if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
          sessionStorage.setItem('last_action_reload', now.toString());
          window.location.reload();
        }
      }
    };
    window.addEventListener('unhandledrejection', handleRejection);
    return () => {
      window.removeEventListener('dnd-player-character-name-changed', handleCharNameChanged);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  const changeDeviceName = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    localStorage.setItem('dnd_device_name', trimmed);
    setDeviceNameState(trimmed);
    setIsEditingName(false);
    toast({ title: 'Nome Dispositivo Aggiornato', description: `Il dispositivo ora si chiama "${trimmed}"` });
    void syncDevice();
  };

  const changeCharacterName = (name: string) => {
    const trimmed = name.trim();
    if (typeof window !== 'undefined') {
      if (trimmed) localStorage.setItem('dnd_player_character_name', trimmed);
      else localStorage.removeItem('dnd_player_character_name');
      window.dispatchEvent(new CustomEvent('dnd-player-character-name-changed', { detail: { characterName: trimmed } }));
    }
    setCharacterNameState(trimmed);
  };

  const isSyncingRef = React.useRef(false);
  const pendingExplicitModeRef = React.useRef<'master' | 'player' | undefined>(undefined);
  const modeEpochRef = React.useRef(0);
  const lastPcStampRef = React.useRef<string | null>(null);
  const lastPcStampCampaignRef = React.useRef<string>('');
  const seenServerWhisperIdsRef = React.useRef<Set<string>>(new Set());
  const firstWhisperPollDoneRef = React.useRef(false);
  const onboardingDismissedRef = React.useRef(false);
  const commsDialogOpenRef = React.useRef(false);
  const fastPcSyncRef = React.useRef(false);

  const syncDevice = React.useCallback(async (explicitMode?: 'master' | 'player') => {
    if (!deviceId || !deviceName) return;
    if ((window as any).__dndRestoreInProgress && !explicitMode) return;
    if (localStorage.getItem('dnd_live_client_active') === 'true') return;
    if (isSyncingRef.current) {
      if (explicitMode) {
        pendingExplicitModeRef.current = explicitMode;
      }
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    isSyncingRef.current = true;
    const epochAtStart = modeEpochRef.current;
    try {
      const currentCharName = (localStorage.getItem('dnd_player_character_name') || '').trim();
      // Passa explicitMode solo su cambio esplicito dell'utente; durante i poll lascia decidere il DB
      const res = await registerDeviceAction(
        deviceId,
        deviceName,
        campaignId,
        undefined,
        undefined,
        explicitMode,
        currentCharName || undefined
      );
      if (res && res.success && res.data) {
        const { device, systemSettings, effective_blocked_views, latest_pc_stamp, whispers, commsPermissions, tableRoster } = res.data;
        
        // 1. Sincronizza PIN Master e impostazioni globali dal DB nel localStorage
        if (systemSettings) {
          syncFromDatabase(systemSettings);
        }
        if (commsPermissions || Array.isArray(tableRoster)) {
          window.dispatchEvent(
            new CustomEvent('dnd-comms-sync', {
              detail: {
                commsPermissions,
                tableRoster: Array.isArray(tableRoster) ? tableRoster : [],
              },
            })
          );
        }

        // 2. Salva le viste effettive calcolate dal DB specificamente per questo dispositivo
        if (effective_blocked_views) {
          localStorage.setItem('dnd_device_blocked_views', JSON.stringify(effective_blocked_views));
        }
        localStorage.setItem('dnd_device_blocked_npcs', device.blocked_npcs || '[]');
        localStorage.setItem('dnd_device_blocked_locations', device.blocked_locations || '[]');
        localStorage.setItem('dnd_device_use_custom', device.use_custom_views ? 'true' : 'false');
        
        const nowBlocked = Boolean(device.is_blocked);
        setIsBlocked(nowBlocked);
        localStorage.setItem('dnd_device_is_blocked', nowBlocked ? 'true' : 'false');

        // 2b. Allinea eventuale nome PG salvato dal Master su Server se localmente vuoto
        const dbCharName = typeof device.character_name === 'string' ? device.character_name.trim() : '';
        if (!currentCharName && dbCharName) {
          localStorage.setItem('dnd_player_character_name', dbCharName);
          setCharacterNameState(dbCharName);
          setPgOnboardingInput(dbCharName);
          window.dispatchEvent(new CustomEvent('dnd-player-character-name-changed', { detail: { characterName: dbCharName } }));
        }

        // 3. Allinea la modalità locale con quella del DB (solo se non ci sono cambi espliciti locali pendenti/più recenti)
        const noPendingLocalSwitch = !pendingExplicitModeRef.current && (explicitMode !== undefined || epochAtStart === modeEpochRef.current);
        if (noPendingLocalSwitch) {
          const serverIsPlayer = device.mode === 'player';
          localStorage.setItem('dnd_device_last_mode', device.mode);

          const storedRaw = localStorage.getItem('dnd_master_is_player_mode');
          const currentLocalIsPlayer = storedRaw !== 'false';

          if (currentLocalIsPlayer !== serverIsPlayer) {
            localStorage.setItem('dnd_master_is_player_mode', serverIsPlayer ? 'true' : 'false');
            window.dispatchEvent(new CustomEvent('dnd-player-mode-changed', { 
              detail: { isPlayerMode: serverIsPlayer, source: 'server-sync' } 
            }));
          } else if (storedRaw === null) {
            localStorage.setItem('dnd_master_is_player_mode', serverIsPlayer ? 'true' : 'false');
          }
        }

        // 4. Su Server/LAN in modalità giocatore, se manca il nome PG, chiedilo una volta senza mai bloccare il Master
        const resolvedCharName = (localStorage.getItem('dnd_player_character_name') || dbCharName || '').trim();
        if (
          !isStandaloneMobileRuntime() &&
          device.mode === 'player' &&
          !nowBlocked &&
          !resolvedCharName &&
          !onboardingDismissedRef.current
        ) {
          setShowPgOnboarding(true);
        } else if (device.mode === 'master') {
          setShowPgOnboarding(false);
        }

        // 5. Aggiornamento automatico schede PG su Master/Client quando cambia latest_pc_stamp
        const campKey = campaignId || '';
        const incomingStamp = typeof latest_pc_stamp === 'string' ? latest_pc_stamp : '';
        if (lastPcStampRef.current === null || lastPcStampCampaignRef.current !== campKey) {
          lastPcStampRef.current = incomingStamp;
          lastPcStampCampaignRef.current = campKey;
        } else if (incomingStamp !== lastPcStampRef.current) {
          const prevStamp = lastPcStampRef.current;
          lastPcStampRef.current = incomingStamp;
          triggerBootstrapReload();
          const prevCampPrefix = prevStamp.split('|')[0] || '';
          const nextCampPrefix = incomingStamp.split('|')[0] || '';
          if (device.mode === 'master' && prevCampPrefix && prevCampPrefix !== 'none' && prevCampPrefix === nextCampPrefix) {
            toast({
              title: 'Aggiornamento dal Tavolo',
              description: 'Una scheda Personaggio Giocante è stata creata o modificata.',
            });
          }
        }

        // 6. Sussurri ricevuti dal Server
        if (Array.isArray(whispers) && whispers.length > 0) {
          let hasNewWhisper = false;
          const isMasterDev = device?.mode === 'master';
          for (const w of whispers) {
            if (w?.id && !seenServerWhisperIdsRef.current.has(w.id)) {
              seenServerWhisperIdsRef.current.add(w.id);
              const isOwn = Boolean(w.senderDeviceId && w.senderDeviceId === deviceId);
              const isInbound = isMasterDev
                ? w.senderRole === 'player' || w.targetDeviceId === 'MASTER'
                : w.targetDeviceId !== 'MASTER';
              if (firstWhisperPollDoneRef.current && !w.isRead && !isOwn && isInbound) {
                hasNewWhisper = true;
              }
            }
          }
          firstWhisperPollDoneRef.current = true;
          window.dispatchEvent(
            new CustomEvent('dnd-whispers-received', {
              detail: { whispers, notifyNew: hasNewWhisper },
            })
          );
        } else {
          firstWhisperPollDoneRef.current = true;
        }

        window.dispatchEvent(new CustomEvent('dnd-blocked-views-changed', { 
          detail: { blockedViews: effective_blocked_views || [] } 
        }));
        window.dispatchEvent(new CustomEvent('dnd-device-config-changed', { detail: device }));
      }
    } catch (err: any) {
      const msg = err?.message || String(err || '');
      if (
        msg.includes('Failed to find Server Action') ||
        msg.includes('older or newer deployment')
      ) {
        const lastReload = typeof window !== 'undefined' ? sessionStorage.getItem('last_action_reload') : null;
        const now = Date.now();
        if (typeof window !== 'undefined' && (!lastReload || now - parseInt(lastReload, 10) > 10000)) {
          sessionStorage.setItem('last_action_reload', now.toString());
          window.location.reload();
        }
      }
      // Ignora errori di rete transitori durante il polling in background
    } finally {
      isSyncingRef.current = false;
      const queuedMode = pendingExplicitModeRef.current;
      if (queuedMode) {
        pendingExplicitModeRef.current = undefined;
        void syncDevice(queuedMode);
      }
    }
  }, [deviceId, deviceName, campaignId, toast]);

  useEffect(() => {
    if (!deviceId || !deviceName) return;

    (window as any).__dndDeviceSyncActive = true;
    void syncDevice();

    const handlePlayerModeEvent = (e: any) => {
      if (e.detail?.source === 'server-sync') return;
      const isPlayer = e.detail?.isPlayerMode;
      if (typeof isPlayer === 'boolean') {
        modeEpochRef.current += 1;
        void syncDevice(isPlayer ? 'player' : 'master');
      }
    };

    const handleVisibilityOrFocus = () => {
      if ((window as any).__dndRestoreInProgress) return;
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void syncDevice();
      }
    };

    const handleRemoteDeviceConfig = (e: any) => {
      if (e.detail && typeof e.detail.is_blocked !== 'undefined') {
        setIsBlocked(Boolean(e.detail.is_blocked));
      } else {
        setIsBlocked(localStorage.getItem('dnd_device_is_blocked') === 'true');
      }
    };

    let fastInterval: ReturnType<typeof setInterval> | null = null;
    const stopFastPolling = () => {
      if (fastInterval) {
        clearInterval(fastInterval);
        fastInterval = null;
      }
    };
    const startFastPolling = (periodMs: number) => {
      stopFastPolling();
      fastInterval = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        void syncDevice();
      }, periodMs);
    };

    const refreshFastPolling = () => {
      if (commsDialogOpenRef.current) {
        startFastPolling(2500);
      } else if (fastPcSyncRef.current) {
        startFastPolling(3000);
      } else {
        stopFastPolling();
      }
    };

    const handleCommsDialogEvent = (e: any) => {
      const open = Boolean(e?.detail?.open);
      commsDialogOpenRef.current = open;
      if (open) {
        void syncDevice();
      }
      refreshFastPolling();
    };

    const handleFastPcSyncEvent = (e: any) => {
      const active = Boolean(e?.detail?.active);
      fastPcSyncRef.current = active;
      if (active) {
        void syncDevice();
      }
      refreshFastPolling();
    };

    window.addEventListener('dnd-player-mode-changed', handlePlayerModeEvent);
    window.addEventListener('dnd-device-config-changed', handleRemoteDeviceConfig);
    window.addEventListener('dnd-comms-dialog-open', handleCommsDialogEvent);
    window.addEventListener('dnd-fast-pc-sync', handleFastPcSyncEvent);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    const interval = setInterval(() => {
      if (commsDialogOpenRef.current || fastPcSyncRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      void syncDevice();
    }, 10000);

    return () => {
      (window as any).__dndDeviceSyncActive = false;
      window.removeEventListener('dnd-player-mode-changed', handlePlayerModeEvent);
      window.removeEventListener('dnd-device-config-changed', handleRemoteDeviceConfig);
      window.removeEventListener('dnd-comms-dialog-open', handleCommsDialogEvent);
      window.removeEventListener('dnd-fast-pc-sync', handleFastPcSyncEvent);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      clearInterval(interval);
      stopFastPolling();
    };
  }, [deviceId, deviceName, campaignId, syncDevice]);

  const handleConfirmPgOnboarding = async () => {
    const clean = pgOnboardingInput.trim();
    if (!clean) {
      toast({
        variant: 'destructive',
        title: 'Nome PG Obbligatorio',
        description: 'Inserisci il nome del tuo personaggio per entrare al tavolo.',
      });
      return;
    }
    changeCharacterName(clean);
    onboardingDismissedRef.current = true;
    setShowPgOnboarding(false);
    await syncDevice();
    triggerBootstrapReload();
    toast({
      title: `Benvenuto, ${clean}!`,
      description: 'Vai in Personaggi Giocanti per creare la tua scheda.',
    });
  };

  const handleUnlockAsMasterFromModal = async () => {
    const pinOrPass = masterPinInput.trim();
    const completeMasterUnlock = (title: string) => {
      onboardingDismissedRef.current = true;
      modeEpochRef.current += 1;
      setShowPgOnboarding(false);
      setShowMasterUnlock(false);
      setMasterPinInput('');
      setPlayerMode(false);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('dnd-master-unlocked-from-onboarding'));
      }
      void syncDevice('master');
      toast({ title });
    };

    if (!isPinConfigured()) {
      completeMasterUnlock('Modalità Dungeon Master attiva');
      return;
    }
    if (!pinOrPass) return;

    const validLocal = verifyPin(pinOrPass) || verifyPassword(pinOrPass);
    if (validLocal) {
      completeMasterUnlock('Accesso Dungeon Master confermato!');
      return;
    }

    const res = await unlockDeviceToMasterAction(deviceId, pinOrPass);
    if (res?.success) {
      completeMasterUnlock('Accesso Dungeon Master confermato!');
    } else {
      toast({
        variant: 'destructive',
        title: 'PIN o Password errati',
        description: 'Verifica il PIN del Master oppure inserisci il nome del tuo PG.',
      });
    }
  };

  if (isBlocked) {
    return (
      <div className="fixed inset-0 z-[99999] bg-background/95 backdrop-blur-md flex items-center justify-center p-4">
        <Card className="max-w-md w-full border-destructive/30 bg-card shadow-2xl text-center p-6 space-y-6">
          <CardHeader className="space-y-2 pb-2">
            <div className="mx-auto bg-destructive/10 text-destructive p-4 rounded-full w-16 h-16 flex items-center justify-center animate-bounce">
              <ShieldAlert className="h-8 w-8" />
            </div>
            <CardTitle className="font-serif text-2xl text-foreground">Dispositivo Sospeso</CardTitle>
            <CardDescription className="text-muted-foreground">
              Il Master ha temporaneamente sospeso l'accesso di questo dispositivo alla sessione di gioco.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground italic">
              "Il tuo destino è nelle mani del narratore... Attendi che lo schermo venga sbloccato."
            </p>
            <div className="flex flex-col gap-2 pt-2 text-xs text-muted-foreground/60 border-t border-muted">
              <div className="flex items-center justify-between">
                <span>Dispositivo:</span>
                <span className="font-semibold text-foreground/80">{deviceName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>ID:</span>
                <span className="font-mono text-[10px]">{deviceId}</span>
              </div>
            </div>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={() => void syncDevice()}
              className="w-full mt-4 gap-2 text-xs"
            >
              <RefreshCw className="h-3 w-3 animate-spin" /> Verifica Sblocco
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <DeviceSyncContext.Provider
      value={{
        deviceId,
        deviceName,
        characterName,
        isBlocked,
        setDeviceName: changeDeviceName,
        setCharacterName: changeCharacterName,
        syncDevice,
      }}
    >
      {children}

      {/* Onboarding PG su Browser / Server Docker / LAN (solo dispositivi in modalità Giocatore senza nome PG) */}
      <Dialog
        open={showPgOnboarding}
        onOpenChange={(open) => {
          if (!open && pgOnboardingInput.trim()) {
            setShowPgOnboarding(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md w-[94vw] border-amber-500/35 bg-stone-950 text-stone-100 rounded-2xl">
          <DialogHeader className="pr-9 text-left">
            <DialogTitle className="font-headline text-xl flex items-center gap-2 text-amber-300">
              <User className="h-5 w-5 text-emerald-400 shrink-0" />
              <span>Benvenuto al Tavolo del Master</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-stone-400">
              Inserisci il nome del tuo Personaggio (PG) prima di accedere alla campagna. Le schede degli altri giocatori resteranno nascoste.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="server-pg-name" className="text-xs uppercase font-semibold tracking-wider text-amber-300">
                Nome del tuo Personaggio (PG) *
              </Label>
              <Input
                id="server-pg-name"
                placeholder="es. Tharion Swiftwind"
                value={pgOnboardingInput}
                onChange={(e) => setPgOnboardingInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleConfirmPgOnboarding()}
                className="bg-stone-900 border-stone-700 text-stone-100"
                autoFocus
              />
            </div>

            <Button
              type="button"
              onClick={() => void handleConfirmPgOnboarding()}
              disabled={!pgOnboardingInput.trim()}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold"
            >
              Conferma Nome PG &amp; Entra
            </Button>

            <div className="pt-2 border-t border-stone-800/80 text-center">
              {!showMasterUnlock ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (!isPinConfigured()) {
                      void handleUnlockAsMasterFromModal();
                    } else {
                      setShowMasterUnlock(true);
                    }
                  }}
                  className="w-full h-11 border-amber-500/50 bg-amber-950/35 hover:bg-amber-900/50 text-amber-200 hover:text-amber-100 font-semibold text-sm gap-2"
                >
                  <Crown className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>Sono il Dungeon Master</span>
                </Button>
              ) : (
                <div className="space-y-2 text-left bg-stone-900/70 p-3 rounded-lg border border-stone-800">
                  <Label className="text-[11px] text-amber-300 flex items-center gap-1.5">
                    <Crown className="h-3.5 w-3.5" />
                    {isPinConfigured() ? 'Inserisci il PIN Master per sbloccare questo dispositivo' : 'Nessun PIN configurato: attiva vista Master'}
                  </Label>
                  <div className="flex gap-2">
                    {isPinConfigured() && (
                      <Input
                        type="password"
                        placeholder="PIN / Password Master"
                        value={masterPinInput}
                        onChange={(e) => setMasterPinInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void handleUnlockAsMasterFromModal()}
                        className="h-8 text-xs bg-stone-950 border-stone-700"
                        autoFocus
                      />
                    )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleUnlockAsMasterFromModal()}
                      className="h-8 text-xs border-amber-500/40 text-amber-300 hover:bg-amber-950/40 shrink-0"
                    >
                      Attiva Master
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="hidden" />
        </DialogContent>
      </Dialog>

      {deviceId && (
        <div className="fixed bottom-3 right-3 z-50 flex items-center gap-1.5 opacity-60 hover:opacity-100 transition-opacity bg-background/80 backdrop-blur-xs border border-muted py-1 px-2.5 rounded-full shadow-xs text-[10px]">
          <Smartphone className="h-3 w-3 text-muted-foreground" />
          {isEditingName ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={newNameInput}
                onChange={(e) => setNewNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') changeDeviceName(newNameInput);
                  if (e.key === 'Escape') setIsEditingName(false);
                }}
                className="bg-transparent border-b border-primary/40 focus:outline-hidden text-[10px] w-24 text-foreground py-0"
                autoFocus
              />
              <button onClick={() => changeDeviceName(newNameInput)} className="text-emerald-500 font-bold">✓</button>
              <button onClick={() => setIsEditingName(false)} className="text-destructive font-bold">✗</button>
            </div>
          ) : (
            <span 
              onClick={() => setIsEditingName(true)} 
              className="cursor-pointer font-medium hover:text-primary transition-colors flex items-center gap-1"
              title="Clicca per rinominare questo dispositivo"
            >
              {deviceName} <span className="opacity-40">✏️</span>
            </span>
          )}
        </div>
      )}
    </DeviceSyncContext.Provider>
  );
}
