'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { registerDeviceAction, saveSystemSetting, unlockDeviceToMasterAction } from '@/lib/platform/client-actions';
import { triggerBootstrapReload } from '@/lib/platform/actions-adapter';
import { isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import {
  clearLocalPinProtection,
  isPinConfigured,
  isPasswordConfigured,
  isLiveClientActive,
  openPinConfigDialog,
  setMasterDeviceAuthorized,
  setPlayerMode,
  syncFromDatabase,
  verifyPassword,
  verifyPin,
} from '@/lib/pin-storage';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import {
  ArrowLeft,
  Compass,
  Crown,
  FileText,
  Radio,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  User,
} from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from './ui/card';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useToast } from '@/hooks/use-toast';
import { Icons } from './icons';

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

export function DeviceSyncProvider({
  children,
  campaignId,
  hasPopulatedCampaign = false,
}: {
  children: React.ReactNode;
  campaignId?: string;
  hasPopulatedCampaign?: boolean;
}) {
  const [deviceId, setDeviceId] = useState('');
  const [deviceName, setDeviceNameState] = useState('');
  const [characterName, setCharacterNameState] = useState('');
  const [isBlocked, setIsBlocked] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [newNameInput, setNewNameInput] = useState('');
  const [showRoleOnboarding, setShowRoleOnboarding] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState<'choose' | 'master-pin' | 'player'>('choose');
  const [pgOnboardingInput, setPgOnboardingInput] = useState('');
  const [masterPinInput, setMasterPinInput] = useState('');
  const [confirmOnboardingReset, setConfirmOnboardingReset] = useState(false);
  const [isResettingMasterPin, setIsResettingMasterPin] = useState(false);
  const completeMasterOnboardingRef = React.useRef<(title: string) => Promise<void>>(async () => {});
  const { setJoinDialogOpen } = useLiveSession();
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

    const roleDone = localStorage.getItem('dnd_role_onboarding_done') === '1';

    // Leggi ?pg=... o ?join=server dall'URL se presenti
    try {
      const url = new URL(window.location.href);
      const pgParam = (url.searchParams.get('pg') || '').trim();
      const joinParam = url.searchParams.get('join');
      if (pgParam) {
        localStorage.setItem('dnd_player_character_name', pgParam);
        localStorage.setItem('dnd_role_onboarding_done', '1');
        setCharacterNameState(pgParam);
        setPgOnboardingInput(pgParam);
        window.dispatchEvent(new CustomEvent('dnd-player-character-name-changed', { detail: { characterName: pgParam } }));
      } else {
        const storedChar = (localStorage.getItem('dnd_player_character_name') || '').trim();
        if (storedChar) {
          setCharacterNameState(storedChar);
          setPgOnboardingInput(storedChar);
        } else if (joinParam === 'server' && !isStandaloneMobileRuntime()) {
          setOnboardingStep('player');
          setShowRoleOnboarding(true);
        } else if (!isStandaloneMobileRuntime() && !isLiveClientActive() && !roleDone) {
          setOnboardingStep('choose');
          setShowRoleOnboarding(true);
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
      } else if (!isStandaloneMobileRuntime() && !isLiveClientActive() && !roleDone) {
        setOnboardingStep('choose');
        setShowRoleOnboarding(true);
      }
    }

    const handleCharNameChanged = (e: any) => {
      const clean = String(e?.detail?.characterName ?? '').trim();
      setCharacterNameState(clean);
      if (clean) {
        setPgOnboardingInput(clean);
      }
    };
    window.addEventListener('dnd-player-character-name-changed', handleCharNameChanged);

    const handleOpenRoleOnboarding = () => {
      onboardingDismissedRef.current = false;
      setOnboardingStep('choose');
      setShowRoleOnboarding(true);
    };
    window.addEventListener('dnd-open-role-onboarding', handleOpenRoleOnboarding);

    const handleMasterPinOnboardingSaved = () => {
      completeMasterOnboardingRef.current('PIN e Password Master configurati!');
    };
    window.addEventListener('dnd-master-pin-onboarding-saved', handleMasterPinOnboardingSaved);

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
      window.removeEventListener('dnd-open-role-onboarding', handleOpenRoleOnboarding);
      window.removeEventListener('dnd-master-pin-onboarding-saved', handleMasterPinOnboardingSaved);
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
  const lastServerModeRef = React.useRef<string | null>(null);
  const seenServerWhisperIdsRef = React.useRef<Set<string>>(new Set());
  const firstWhisperPollDoneRef = React.useRef(false);
  const onboardingDismissedRef = React.useRef(false);
  const commsDialogOpenRef = React.useRef(false);
  const fastPcSyncRef = React.useRef(false);
  const lastCommsSigRef = React.useRef<string | null>(null);
  const lastBlockedViewsSigRef = React.useRef<string | null>(null);
  const lastDeviceConfigSigRef = React.useRef<string | null>(null);
  const lastWhispersSigRef = React.useRef<string | null>(null);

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
          const commsDetail = {
            commsPermissions,
            tableRoster: Array.isArray(tableRoster) ? tableRoster : [],
          };
          const commsSig = JSON.stringify(commsDetail);
          if (commsSig !== lastCommsSigRef.current) {
            lastCommsSigRef.current = commsSig;
            window.dispatchEvent(
              new CustomEvent('dnd-comms-sync', {
                detail: commsDetail,
              })
            );
          }
        }

        // 2. Salva le viste effettive calcolate dal DB specificamente per questo dispositivo
        const blockedViewsJson = JSON.stringify(effective_blocked_views || []);
        if (blockedViewsJson !== lastBlockedViewsSigRef.current) {
          if (effective_blocked_views) {
            localStorage.setItem('dnd_device_blocked_views', blockedViewsJson);
          }
        }
        const deviceConfigSig = JSON.stringify({
          id: device.id,
          name: device.name,
          mode: device.mode,
          is_blocked: Boolean(device.is_blocked),
          use_custom_views: Boolean(device.use_custom_views),
          blocked_npcs: device.blocked_npcs || '[]',
          blocked_locations: device.blocked_locations || '[]',
          character_name: device.character_name || '',
          assigned_pc_id: device.assigned_pc_id || '',
        });
        const deviceConfigChanged = deviceConfigSig !== lastDeviceConfigSigRef.current;
        if (deviceConfigChanged) {
          localStorage.setItem('dnd_device_blocked_npcs', device.blocked_npcs || '[]');
          localStorage.setItem('dnd_device_blocked_locations', device.blocked_locations || '[]');
          localStorage.setItem('dnd_device_use_custom', device.use_custom_views ? 'true' : 'false');
        }
        
        const nowBlocked = Boolean(device.is_blocked);
        setIsBlocked((prev) => (prev === nowBlocked ? prev : nowBlocked));
        if (deviceConfigChanged) {
          localStorage.setItem('dnd_device_is_blocked', nowBlocked ? 'true' : 'false');
        }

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
            if (serverIsPlayer) {
              setMasterDeviceAuthorized(false);
            }
            localStorage.setItem('dnd_master_is_player_mode', serverIsPlayer ? 'true' : 'false');
            window.dispatchEvent(new CustomEvent('dnd-player-mode-changed', { 
              detail: { isPlayerMode: serverIsPlayer, source: 'server-sync' } 
            }));
          } else if (storedRaw === null) {
            localStorage.setItem('dnd_master_is_player_mode', serverIsPlayer ? 'true' : 'false');
          }
        }

        // 4. Su Server/LAN al primo avvio in modalità giocatore, mostra la schermata iniziale di scelta ruolo
        // (se il Master ha già completato la scelta ruolo e passa a Giocatore, NON riaprire la schermata iniziale)
        const resolvedCharName = (localStorage.getItem('dnd_player_character_name') || dbCharName || '').trim();
        const roleAlreadyChosen = localStorage.getItem('dnd_role_onboarding_done') === '1';
        if (
          !isStandaloneMobileRuntime() &&
          device.mode === 'player' &&
          !nowBlocked &&
          !resolvedCharName &&
          !roleAlreadyChosen &&
          !onboardingDismissedRef.current &&
          noPendingLocalSwitch
        ) {
          setShowRoleOnboarding(true);
        } else if (device.mode === 'master' && noPendingLocalSwitch && roleAlreadyChosen) {
          setShowRoleOnboarding(false);
        }

        // 5. Aggiornamento automatico schede PG su Master/Client quando cambia latest_pc_stamp o il dispositivo passa a Master
        const prevServerMode = lastServerModeRef.current;
        const nextServerMode = String(device?.mode || '');
        lastServerModeRef.current = nextServerMode;
        const modePromotedToMaster = nextServerMode === 'master' && prevServerMode !== 'master';

        const campKey = campaignId || '';
        const incomingStamp = typeof latest_pc_stamp === 'string' ? latest_pc_stamp : '';
        let triggeredBootstrapFromStamp = false;
        if (lastPcStampRef.current === null || lastPcStampCampaignRef.current !== campKey) {
          lastPcStampRef.current = incomingStamp;
          lastPcStampCampaignRef.current = campKey;
        } else if (incomingStamp !== lastPcStampRef.current) {
          const prevStamp = lastPcStampRef.current;
          lastPcStampRef.current = incomingStamp;
          triggerBootstrapReload();
          triggeredBootstrapFromStamp = true;
          const prevCampPrefix = prevStamp.split('|')[0] || '';
          const nextCampPrefix = incomingStamp.split('|')[0] || '';
          if (device.mode === 'master' && prevCampPrefix && prevCampPrefix !== 'none' && prevCampPrefix === nextCampPrefix) {
            toast({
              title: 'Aggiornamento dal Tavolo',
              description: 'Una scheda Personaggio Giocante è stata creata o modificata.',
            });
          }
        }
        if (modePromotedToMaster && !triggeredBootstrapFromStamp) {
          triggerBootstrapReload();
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
          const whispersSig = whispers
            .map((w: any) => `${w?.id || ''}:${w?.isRead ? 1 : 0}:${w?.createdAt || ''}`)
            .join('|');
          if (hasNewWhisper || whispersSig !== lastWhispersSigRef.current) {
            lastWhispersSigRef.current = whispersSig;
            window.dispatchEvent(
              new CustomEvent('dnd-whispers-received', {
                detail: { whispers, notifyNew: hasNewWhisper },
              })
            );
          }
        } else {
          firstWhisperPollDoneRef.current = true;
          lastWhispersSigRef.current = '';
        }

        if (blockedViewsJson !== lastBlockedViewsSigRef.current) {
          lastBlockedViewsSigRef.current = blockedViewsJson;
          window.dispatchEvent(new CustomEvent('dnd-blocked-views-changed', { 
            detail: { blockedViews: effective_blocked_views || [] } 
          }));
        }
        if (deviceConfigChanged) {
          lastDeviceConfigSigRef.current = deviceConfigSig;
          window.dispatchEvent(new CustomEvent('dnd-device-config-changed', { detail: device }));
        }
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

  const handleConfirmPlayerChoice = (targetView: 'scheda-pg' | 'bacheca') => {
    const clean = pgOnboardingInput.trim();
    if (!clean) {
      toast({
        variant: 'destructive',
        title: 'Nome PG Obbligatorio',
        description: 'Inserisci il nome del tuo personaggio prima di proseguire.',
      });
      return;
    }
    changeCharacterName(clean);
    setMasterDeviceAuthorized(false);
    if (typeof window !== 'undefined') {
      localStorage.setItem('dnd_role_onboarding_done', '1');
    }
    onboardingDismissedRef.current = true;
    modeEpochRef.current += 1;
    setShowRoleOnboarding(false);
    setOnboardingStep('choose');
    setPlayerMode(true);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('dnd-player-onboarding-complete', {
          detail: { targetView, characterName: clean },
        })
      );
    }
    void syncDevice('player');
    toast({
      title: `Benvenuto, ${clean}!`,
      description:
        targetView === 'scheda-pg'
          ? 'Apertura della creazione scheda personaggio...'
          : 'Benvenuto nella Bacheca del Gruppo.',
    });
  };

  const completeMasterOnboarding = async (title: string) => {
    setMasterDeviceAuthorized(true);
    if (typeof window !== 'undefined') {
      localStorage.setItem('dnd_role_onboarding_done', '1');
      localStorage.setItem('dnd_device_last_mode', 'master');
    }
    onboardingDismissedRef.current = true;
    modeEpochRef.current += 1;
    setShowRoleOnboarding(false);
    setOnboardingStep('choose');
    setMasterPinInput('');
    setPlayerMode(false);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('dnd-master-unlocked-from-onboarding'));
    }
    toast({ title });
    await syncDevice('master');
    triggerBootstrapReload();
  };
  completeMasterOnboardingRef.current = completeMasterOnboarding;

  const handleUnlockAsMasterFromModal = async () => {
    const pinOrPass = masterPinInput.trim();
    if (!isPinConfigured() || !isPasswordConfigured()) {
      openPinConfigDialog({ onboardingSetup: true });
      return;
    }
    if (!pinOrPass) return;

    const validLocal = verifyPin(pinOrPass) || verifyPassword(pinOrPass);
    const res = await unlockDeviceToMasterAction(deviceId, pinOrPass);
    if (res?.success) {
      await completeMasterOnboarding('Accesso Dungeon Master confermato!');
      return;
    }

    if (validLocal && !res?.error) {
      await completeMasterOnboarding('Accesso Dungeon Master confermato!');
      return;
    }

    toast({
      variant: 'destructive',
      title: 'PIN o Password errati',
      description: res?.error || 'Verifica il PIN o la Password di recupero oppure usa lo sblocco d\'emergenza.',
    });
  };

  const handleEmergencyMasterOnboardingUnlock = async () => {
    setIsResettingMasterPin(true);
    try {
      clearLocalPinProtection();
      await Promise.allSettled([
        saveSystemSetting('master_pin_hash', ''),
        saveSystemSetting('master_password_hash', ''),
        saveSystemSetting('master_pin_configured', 'false'),
        saveSystemSetting('master_password_configured', 'false'),
      ]);
      if (deviceId) {
        await unlockDeviceToMasterAction(deviceId).catch(() => {});
      }
      setConfirmOnboardingReset(false);
      await completeMasterOnboarding('Protezione PIN rimossa • Accesso Master ripristinato!');
    } finally {
      setIsResettingMasterPin(false);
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

      {/* Nuova Schermata Iniziale a tutto schermo: Scelta Ruolo (Master / Giocatore) */}
      {showRoleOnboarding && (
        <div className="fixed inset-0 z-[9000] overflow-y-auto bg-stone-950 text-stone-100 flex items-center justify-center p-4 sm:p-6">
          <div
            className="fixed inset-0 pointer-events-none bg-cover bg-center opacity-40"
            style={{ backgroundImage: "url('/hero-dnd-bg.jpg'), url('/api/assets/hero-dnd-bg.jpg')" }}
          />
          <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,_rgba(12,10,9,0.45)_0%,_rgba(12,10,9,0.92)_100%)]" />

          <div className="relative z-10 w-full max-w-2xl mx-auto my-auto space-y-6">
            <div className="text-center space-y-3">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-950/60 border border-amber-500/40 flex items-center justify-center shadow-lg shadow-amber-950/40">
                <Icons.logo className="h-8 w-8 text-amber-300" />
              </div>
              <h1 className="font-headline text-3xl sm:text-5xl font-bold tracking-wide text-amber-100 drop-shadow-[0_3px_10px_rgba(0,0,0,0.85)]">
                Tessitore di Cronache
              </h1>
              <p className="text-sm sm:text-base text-stone-300 max-w-md mx-auto">
                {onboardingStep === 'choose'
                  ? 'Scegli il tuo ruolo al tavolo per iniziare la sessione.'
                  : onboardingStep === 'master-pin'
                    ? 'Inserisci il PIN o la Password di recupero del Dungeon Master.'
                    : 'Inserisci il nome del tuo personaggio e scegli cosa fare.'}
              </p>
            </div>

            {onboardingStep === 'choose' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    if (isPinConfigured() && isPasswordConfigured()) {
                      setMasterPinInput('');
                      setOnboardingStep('master-pin');
                    } else {
                      openPinConfigDialog({ onboardingSetup: true });
                    }
                  }}
                  className="h-auto py-7 px-6 rounded-2xl border-amber-500/50 bg-stone-900/85 hover:bg-amber-950/70 hover:border-amber-400 text-amber-100 flex flex-col items-center justify-center gap-3 shadow-2xl transition-all whitespace-normal"
                >
                  <div className="p-3.5 rounded-full bg-amber-500/15 border border-amber-500/40">
                    <Crown className="h-7 w-7 text-amber-400" />
                  </div>
                  <div className="space-y-1 text-center">
                    <div className="font-headline text-xl font-bold text-amber-200">
                      Sono il Master
                    </div>
                    <p className="text-xs text-stone-300 font-normal leading-relaxed">
                      Crea una nuova campagna o ripristina un backup e gestisci il tavolo.
                    </p>
                  </div>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOnboardingStep('player')}
                  className="h-auto py-7 px-6 rounded-2xl border-emerald-500/50 bg-stone-900/85 hover:bg-emerald-950/60 hover:border-emerald-400 text-emerald-100 flex flex-col items-center justify-center gap-3 shadow-2xl transition-all whitespace-normal"
                >
                  <div className="p-3.5 rounded-full bg-emerald-500/15 border border-emerald-500/40">
                    <User className="h-7 w-7 text-emerald-400" />
                  </div>
                  <div className="space-y-1 text-center">
                    <div className="font-headline text-xl font-bold text-emerald-200">
                      Sono un Giocatore
                    </div>
                    <p className="text-xs text-stone-300 font-normal leading-relaxed">
                      Inserisci il tuo nome, crea la scheda del PG o esplora la Bacheca.
                    </p>
                  </div>
                </Button>
              </div>
            )}

            {onboardingStep === 'master-pin' && (
              <Card className="border-amber-500/40 bg-stone-900/90 backdrop-blur-md text-stone-100 rounded-2xl shadow-2xl">
                <CardContent className="p-5 sm:p-6 space-y-4">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setOnboardingStep('choose');
                      setMasterPinInput('');
                      setConfirmOnboardingReset(false);
                    }}
                    className="text-stone-400 hover:text-amber-200 -ml-2 gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" /> Torna indietro
                  </Button>

                  <div className="space-y-2">
                    <Label htmlFor="onboarding-master-pin" className="text-xs uppercase font-semibold tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Crown className="h-4 w-4" /> PIN o Password di recupero del Master
                    </Label>
                    <Input
                      id="onboarding-master-pin"
                      type="password"
                      placeholder="Inserisci PIN o Password di recupero..."
                      value={masterPinInput}
                      onChange={(e) => setMasterPinInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && void handleUnlockAsMasterFromModal()}
                      className="h-11 bg-stone-950 border-stone-700 text-stone-100"
                      autoFocus
                    />
                    <p className="text-[11px] text-stone-400">
                      Se hai dimenticato il PIN, inserisci qui la tua Password di recupero oppure usa lo sblocco d'emergenza qui sotto.
                    </p>
                  </div>

                  <Button
                    type="button"
                    onClick={() => void handleUnlockAsMasterFromModal()}
                    disabled={!masterPinInput.trim() || isResettingMasterPin}
                    className="w-full h-11 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-sm gap-2"
                  >
                    <Crown className="h-4 w-4" /> Accedi come Master
                  </Button>

                  {!confirmOnboardingReset ? (
                    <div className="pt-1 text-center">
                      <button
                        type="button"
                        onClick={() => setConfirmOnboardingReset(true)}
                        className="text-xs text-rose-400 hover:text-rose-300 underline underline-offset-2 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        PIN dimenticato? Rimuovi PIN e sblocca Master
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 space-y-2.5">
                      <p className="text-xs text-rose-200 leading-relaxed">
                        Confermi di voler rimuovere la protezione PIN attuale e accedere subito come Dungeon Master?
                      </p>
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isResettingMasterPin}
                          onClick={() => setConfirmOnboardingReset(false)}
                          className="text-xs text-stone-300 hover:text-white"
                        >
                          Annulla
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isResettingMasterPin}
                          onClick={() => void handleEmergencyMasterOnboardingUnlock()}
                          className="text-xs bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                        >
                          {isResettingMasterPin ? 'Sblocco...' : 'Conferma Sblocco Master'}
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {onboardingStep === 'player' && (
              <Card className="border-emerald-500/40 bg-stone-900/90 backdrop-blur-md text-stone-100 rounded-2xl shadow-2xl">
                <CardContent className="p-5 sm:p-6 space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setOnboardingStep('choose')}
                      className="text-stone-400 hover:text-emerald-200 -ml-2 gap-1.5"
                    >
                      <ArrowLeft className="h-4 w-4" /> Torna indietro
                    </Button>
                    <span className="text-[11px] text-emerald-300/80 font-medium">
                      Modalità Giocatore
                    </span>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="onboarding-pg-name" className="text-xs uppercase font-semibold tracking-wider text-emerald-300">
                      Nome del tuo Giocatore / Personaggio (PG) *
                    </Label>
                    <Input
                      id="onboarding-pg-name"
                      placeholder="es. Tharion Swiftwind"
                      value={pgOnboardingInput}
                      onChange={(e) => setPgOnboardingInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handleConfirmPlayerChoice('scheda-pg');
                        }
                      }}
                      className="h-11 bg-stone-950 border-stone-700 text-stone-100 text-base"
                      autoFocus
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <Button
                      type="button"
                      onClick={() => handleConfirmPlayerChoice('scheda-pg')}
                      disabled={!pgOnboardingInput.trim()}
                      className="h-12 bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold text-sm gap-2"
                    >
                      <FileText className="h-4 w-4 shrink-0" />
                      <span>Crea la tua Scheda</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleConfirmPlayerChoice('bacheca')}
                      disabled={!pgOnboardingInput.trim()}
                      className="h-12 border-amber-500/50 bg-stone-950/70 hover:bg-amber-950/50 text-amber-200 hover:text-amber-100 font-semibold text-sm gap-2"
                    >
                      <Compass className="h-4 w-4 shrink-0 text-amber-400" />
                      <span>Esplora l&apos;App</span>
                    </Button>
                  </div>

                  <div className="pt-2 border-t border-stone-800/80 flex justify-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setShowRoleOnboarding(false);
                        setJoinDialogOpen(true);
                      }}
                      className="text-xs text-stone-400 hover:text-emerald-300 gap-1.5"
                    >
                      <Radio className="h-3.5 w-3.5 text-emerald-400" />
                      Hai un codice Tavolo Live? Unisciti al Master
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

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
