'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Bluetooth,
  Camera,
  Check,
  ChevronDown,
  CloudCog,
  Copy,
  Download,
  Eye,
  EyeOff,
  Globe,
  ImageUp,
  KeyRound,
  Loader2,
  QrCode,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Shuffle,
  Smartphone,
  StopCircle,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { decodeQrFromImageFile, decodeQrFromVideoFrame, generateQrDataUrl } from '@/lib/live-sync/qr-utils';
import { encodeJoinQrPayload, generateSessionToken } from '@/lib/live-sync/types';
import {
  getSyncPairingInfoAction,
  regenerateSyncTokenAction,
  saveServerNetworkConfigAction,
} from '@/lib/platform/client-actions';
import {
  authenticateCloudflareAccess,
  clearCloudflareAuth,
  clearMtlsClientCertificate,
  getCloudflareCookieStatus,
  getCloudflareServiceToken,
  getMtlsCertificateStatus,
  isPublicHttpsUrl,
  saveCloudflareServiceToken,
  selectMtlsClientCertificate,
  type MtlsCertStatus,
} from '@/lib/platform/http-client';
import {
  encodeServerSyncPairingPayload,
  getMasterServerSyncConfig,
  parseServerSyncPairingInput,
  saveMasterServerSyncConfig,
  syncMasterWithServer,
  testMasterServerSyncConnection,
  type MasterServerSyncConfig,
  type MasterServerSyncDirection,
  type MasterServerSyncProgress,
} from '@/lib/platform/mobile-sync';
import { isCapacitorNative, isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import { useToast } from '@/hooks/use-toast';

export function LiveTableHostPanel({ campaignId }: { campaignId?: string }) {
  const {
    isWebRtcHostActive,
    isWebRtcHostStarting,
    hostRoomCode,
    hostJoinQrUrl,
    isNearbyHostActive,
    isNearbySupported,
    nearbyUnsupportedReason,
    connectedPeers,
    startWebRtcHost,
    regenerateWebRtcHost,
    stopWebRtcHost,
    startNearbyHost,
    stopNearbyHost,
    broadcastSnapshotToAll,
  } = useLiveSession();

  const { toast } = useToast();
  const isMobileMaster = isStandaloneMobileRuntime();
  const isCapacitorApp = isCapacitorNative();

  const [copiedCode, setCopiedCode] = useState(false);
  const [serverLocalUrl, setServerLocalUrl] = useState('');
  const [serverExternalUrl, setServerExternalUrl] = useState('');
  const [detectedLanUrls, setDetectedLanUrls] = useState<string[]>([]);
  const [detectedServerPort, setDetectedServerPort] = useState<string>('');
  const [portAutoUpdated, setPortAutoUpdated] = useState(false);
  const [isSavingServerUrls, setIsSavingServerUrls] = useState(false);
  const [dockerQrUrl, setDockerQrUrl] = useState('');
  const [serverQrToken, setServerQrToken] = useState(() => generateSessionToken());
  const [isBroadcasting, setIsBroadcasting] = useState(false);

  // Server host pairing state (!isMobileMaster)
  const [serverSyncToken, setServerSyncToken] = useState('');
  const [serverSyncQrUrl, setServerSyncQrUrl] = useState('');
  const [showServerSyncToken, setShowServerSyncToken] = useState(false);
  const [isLoadingServerPairing, setIsLoadingServerPairing] = useState(false);
  const [isRegeneratingSyncToken, setIsRegeneratingSyncToken] = useState(false);
  const [confirmRegenerateSyncToken, setConfirmRegenerateSyncToken] = useState(false);

  // Android Master client sync state (isMobileMaster)
  const [mobileSyncCfg, setMobileSyncCfg] = useState<MasterServerSyncConfig>(() => getMasterServerSyncConfig());
  const [showMobileSyncToken, setShowMobileSyncToken] = useState(false);
  const [isTestingServerSync, setIsTestingServerSync] = useState(false);
  const [serverSyncTestMsg, setServerSyncTestMsg] = useState<string | null>(null);
  const [activeSyncDir, setActiveSyncDir] = useState<MasterServerSyncDirection | null>(null);
  const [syncProgress, setSyncProgress] = useState<MasterServerSyncProgress | null>(null);
  const [mtlsStatus, setMtlsStatus] = useState<MtlsCertStatus>({
    supported: false,
    hasAlias: false,
    alias: null,
  });
  const [isSelectingMtls, setIsSelectingMtls] = useState(false);

  // Cloudflare Access OTP & Service Token state
  const [cfCookieHas, setCfCookieHas] = useState(false);
  const [cfAuthenticating, setCfAuthenticating] = useState(false);
  const [showCfServiceTokenBox, setShowCfServiceTokenBox] = useState(false);
  const [cfServiceId, setCfServiceId] = useState(() => getCloudflareServiceToken().clientId);
  const [cfServiceSecret, setCfServiceSecret] = useState(() => getCloudflareServiceToken().clientSecret);

  // Camera scanner for Master pairing QR
  const [isScanningSyncQr, setIsScanningSyncQr] = useState(false);
  const syncVideoRef = useRef<HTMLVideoElement | null>(null);
  const syncCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const syncStreamRef = useRef<MediaStream | null>(null);
  const syncRafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isMobileMaster) {
      const cfg = getMasterServerSyncConfig();
      const savedLan = localStorage.getItem('dnd_live_host_docker_url') || cfg.localUrl || '';
      setServerLocalUrl(savedLan);
      setServerExternalUrl(cfg.externalUrl || '');
      if (isCapacitorApp) {
        void getMtlsCertificateStatus().then(setMtlsStatus).catch(() => {});
      }
      const getCfTarget = (c: MasterServerSyncConfig) =>
        [c.externalUrl, c.serverUrl, c.localUrl].find((u) => isPublicHttpsUrl(u)) || '';
      const targetCfUrl = getCfTarget(cfg);
      if (targetCfUrl) {
        void getCloudflareCookieStatus(targetCfUrl).then((st) => setCfCookieHas(st.hasCookie)).catch(() => {});
      } else {
        setCfCookieHas(false);
      }
      const handleCfChanged = () => {
        const latestCfg = getMasterServerSyncConfig();
        const latestTarget = getCfTarget(latestCfg);
        if (latestTarget) {
          void getCloudflareCookieStatus(latestTarget)
            .then((st) => setCfCookieHas(st.hasCookie))
            .catch(() => {});
        } else {
          setCfCookieHas(false);
        }
      };
      window.addEventListener('dnd-cloudflare-auth-changed', handleCfChanged);
      return () => {
        window.removeEventListener('dnd-cloudflare-auth-changed', handleCfChanged);
      };
    }

    const handleServerNetUpdated = (e: any) => {
      if (e?.detail) {
        if (typeof e.detail.localUrl === 'string') setServerLocalUrl(e.detail.localUrl);
        if (typeof e.detail.externalUrl === 'string') setServerExternalUrl(e.detail.externalUrl);
      }
    };
    window.addEventListener('dnd-server-network-updated', handleServerNetUpdated);
    return () => {
      window.removeEventListener('dnd-server-network-updated', handleServerNetUpdated);
    };
  }, [isMobileMaster, isCapacitorApp]);

  // Load Server pairing secret & network endpoints when running as Server Host
  useEffect(() => {
    if (isMobileMaster) return;
    let cancelled = false;
    setIsLoadingServerPairing(true);
    void getSyncPairingInfoAction()
      .then((res) => {
        if (cancelled) return;
        if (!res?.success || !res.data) {
          if (res?.error) {
            toast({
              variant: 'destructive',
              title: 'Errore Token di Sincronizzazione Server',
              description: res.error,
            });
          }
          return;
        }
        const tok = String(res.data.syncToken || res.data.token || '');
        if (tok) setServerSyncToken(tok);

        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const isPrivateOrigin =
          /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|[^/]+\.local(?::|$))/i.test(origin) &&
          !/^https?:\/\/172\.17\./i.test(origin);
        const isCurrentOriginPublic =
          /^https:\/\/(?!localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(origin);

        const serverList: string[] = Array.isArray(res.data.detectedLanUrls)
          ? res.data.detectedLanUrls
          : [];
        const lanList = isPrivateOrigin && !serverList.includes(origin)
          ? [origin, ...serverList]
          : serverList;
        setDetectedLanUrls(lanList);

        const savedLegacy =
          typeof window !== 'undefined' ? localStorage.getItem('dnd_live_host_docker_url') || '' : '';

        const serverLocal = String(res.data.localUrl || '').trim();
        const isStaleBridgeUrl = /^https?:\/\/172\.17\./i.test(serverLocal);
        let originHasNewerPort = false;
        if (isPrivateOrigin && serverLocal) {
          try {
            const origU = new URL(origin);
            const savedU = new URL(serverLocal);
            const origPort = origU.port || (origU.protocol === 'https:' ? '443' : '80');
            const savedPort = savedU.port || (savedU.protocol === 'https:' ? '443' : '80');
            originHasNewerPort = origPort !== savedPort;
          } catch {}
        }
        const resolvedLocal =
          originHasNewerPort
            ? origin
            : (!isStaleBridgeUrl && serverLocal) ||
              (isPrivateOrigin ? origin : '') ||
              lanList[0] ||
              (!isCurrentOriginPublic && /^https?:\/\//i.test(origin) && !origin.includes('localhost')
                ? origin
                : savedLegacy) ||
              serverLocal ||
              '';
        const rawExternal = String(res.data.externalUrl || '').trim();
        const resolvedExternal =
          (isPublicHttpsUrl(rawExternal) ? rawExternal : '') ||
          (isPublicHttpsUrl(origin) ? origin : '');

        setDetectedServerPort(String(res.data.effectivePort || res.data.containerPort || '').trim());
        setPortAutoUpdated(Boolean(res.data.portChangedFromSaved || originHasNewerPort));

        setServerLocalUrl(resolvedLocal);
        setServerExternalUrl(resolvedExternal);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsLoadingServerPairing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isMobileMaster]);

  // Build QR for Channel 3 (Players via LAN + Cloudflare)
  useEffect(() => {
    const cleanLocal = serverLocalUrl.trim();
    const cleanExternal = serverExternalUrl.trim();
    const validLocal = /^https?:\/\//i.test(cleanLocal) ? cleanLocal : '';
    const validExternal = /^https?:\/\//i.test(cleanExternal) ? cleanExternal : '';
    const primary = validExternal || validLocal;

    if (!primary) {
      setDockerQrUrl('');
      return;
    }

    const payload = encodeJoinQrPayload({
      type: 'server-docker',
      serverUrl: primary,
      ...(validLocal ? { localServerUrl: validLocal } : {}),
      ...(validExternal ? { externalServerUrl: validExternal } : {}),
      sessionToken: serverQrToken,
      campaignId,
    });
    void generateQrDataUrl(payload).then(setDockerQrUrl).catch(() => setDockerQrUrl(''));
  }, [serverLocalUrl, serverExternalUrl, campaignId, serverQrToken]);

  // Build Dual-URL Persistent QR for Server <-> Master Android pairing
  useEffect(() => {
    if (isMobileMaster) return;
    const validLocal = /^https?:\/\//i.test(serverLocalUrl.trim()) ? serverLocalUrl.trim() : '';
    const validExternal = /^https?:\/\//i.test(serverExternalUrl.trim()) ? serverExternalUrl.trim() : '';
    if (!serverSyncToken || (!validLocal && !validExternal)) {
      setServerSyncQrUrl('');
      return;
    }
    const pairingPayload = encodeServerSyncPairingPayload(validLocal, serverSyncToken, validExternal);
    void generateQrDataUrl(pairingPayload).then(setServerSyncQrUrl).catch(() => setServerSyncQrUrl(''));
  }, [isMobileMaster, serverLocalUrl, serverExternalUrl, serverSyncToken]);

  // Keep Android Master sync config updated if background auto-sync finishes
  useEffect(() => {
    if (!isMobileMaster || typeof window === 'undefined') return;
    const onCfgChanged = () => setMobileSyncCfg(getMasterServerSyncConfig());
    window.addEventListener('dnd-master-sync-config-changed', onCfgChanged);
    return () => window.removeEventListener('dnd-master-sync-config-changed', onCfgChanged);
  }, [isMobileMaster]);

  const stopSyncQrCamera = () => {
    if (syncRafRef.current !== null) {
      cancelAnimationFrame(syncRafRef.current);
      syncRafRef.current = null;
    }
    if (syncStreamRef.current) {
      for (const track of syncStreamRef.current.getTracks()) {
        track.stop();
      }
      syncStreamRef.current = null;
    }
    setIsScanningSyncQr(false);
  };

  useEffect(() => {
    return () => {
      stopSyncQrCamera();
    };
  }, []);

  const handleCopyCode = async () => {
    if (!hostRoomCode) return;
    try {
      await navigator.clipboard.writeText(hostRoomCode);
      setCopiedCode(true);
      toast({ title: 'Codice Copiato!', description: `Condividi ${hostRoomCode} con i tuoi giocatori.` });
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {}
  };

  const handleDownloadQr = (dataUrl: string, fileName: string) => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName;
    link.click();
  };

  const handleForceSync = async () => {
    setIsBroadcasting(true);
    try {
      await broadcastSnapshotToAll();
      toast({ title: 'Sincronizzazione Inviata', description: `Aggiornati ${connectedPeers.length} dispositivi Live.` });
    } finally {
      setIsBroadcasting(false);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: `${label} copiato`, description: 'Pronto per essere incollato sul dispositivo Master Android.' });
    } catch {}
  };

  const handleSaveServerUrlsToSystem = async () => {
    setIsSavingServerUrls(true);
    try {
      const res: any = await saveServerNetworkConfigAction(serverLocalUrl, serverExternalUrl);
      if (res?.success) {
        const savedLocal = String(res.data?.localUrl ?? serverLocalUrl).trim();
        const savedExternal = String(res.data?.externalUrl ?? serverExternalUrl).trim();
        setServerLocalUrl(savedLocal);
        setServerExternalUrl(savedExternal);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('dnd-server-network-updated', {
              detail: { localUrl: savedLocal, externalUrl: savedExternal },
            })
          );
        }
        toast({
          title: 'Indirizzi Server Salvati in Sistema',
          description: 'I QR per Giocatori e Master includono ora rete LAN e indirizzo Proxy (HTTPS).',
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Errore Salvataggio',
          description: res?.error || 'Impossibile salvare gli indirizzi su Sistema.',
        });
      }
    } finally {
      setIsSavingServerUrls(false);
    }
  };

  const handleRegenerateServerToken = async () => {
    setIsRegeneratingSyncToken(true);
    setConfirmRegenerateSyncToken(false);
    try {
      const res = await regenerateSyncTokenAction();
      const newTok = res?.data?.syncToken || res?.data?.token;
      if (res?.success && newTok) {
        setServerSyncToken(String(newTok));
        toast({
          title: 'Token Sincronizzazione Rigenerato',
          description: 'Il vecchio token è stato revocato: riabbina l’App Android del Master con il nuovo QR.',
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Errore rigenerazione',
          description: res?.error || 'Impossibile rigenerare il token del server.',
        });
      }
    } finally {
      setIsRegeneratingSyncToken(false);
    }
  };

  const applyPairingString = (raw: string): boolean => {
    const trimmed = (raw || '').trim();
    if (trimmed.startsWith('tessitore://join')) {
      toast({
        variant: 'destructive',
        title: 'QR Giocatore (Sezione 3) rilevato',
        description: 'Questo QR è per i Giocatori. Per sincronizzare il Master usa il QR Perenne della Sezione 4 sul Server.',
      });
      return false;
    }
    const parsed = parseServerSyncPairingInput(trimmed);
    if (!parsed) return false;
    const next = saveMasterServerSyncConfig({
      serverUrl: parsed.serverUrl,
      localUrl: parsed.localUrl,
      externalUrl: parsed.externalUrl,
      syncToken: parsed.syncToken,
      autoSync: false,
    });
    setMobileSyncCfg(next);
    setServerSyncTestMsg(null);
    stopSyncQrCamera();
    const routesSummary = [parsed.localUrl ? 'LAN' : '', parsed.externalUrl ? 'Proxy (HTTPS)' : '']
      .filter(Boolean)
      .join(' + ');
    toast({
      title: 'Server Abbinato — Pronto per il Pull Iniziale!',
      description: `Canali salvati (${routesSummary || 'URL'}). Premi "Scarica (Server → Master)" per scaricare i dati; poi la sync automatica bidirezionale si attiverà da sola.`,
    });
    return true;
  };

  const startSyncQrCamera = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      toast({
        variant: 'destructive',
        title: 'Fotocamera non disponibile',
        description: 'Usa "Carica Immagine QR" oppure incolla il link tessitore://sync.',
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      syncStreamRef.current = stream;
      setIsScanningSyncQr(true);
      requestAnimationFrame(() => {
        if (syncVideoRef.current) {
          syncVideoRef.current.srcObject = stream;
          void syncVideoRef.current.play();
        }
        const loop = () => {
          if (!syncVideoRef.current || !syncCanvasRef.current) return;
          const decoded = decodeQrFromVideoFrame(syncVideoRef.current, syncCanvasRef.current);
          if (decoded && applyPairingString(decoded)) {
            return;
          }
          syncRafRef.current = requestAnimationFrame(loop);
        };
        syncRafRef.current = requestAnimationFrame(loop);
      });
    } catch (err: any) {
      stopSyncQrCamera();
      toast({
        variant: 'destructive',
        title: 'Accesso Fotocamera Negato',
        description: err?.message || 'Consenti i permessi fotocamera o carica un’immagine QR.',
      });
    }
  };

  const handleUploadSyncQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded || !applyPairingString(decoded)) {
        toast({
          variant: 'destructive',
          title: 'QR Pairing non valido',
          description: 'Assicurati di inquadrare il QR generato nella sezione 4 del Server PC/Docker.',
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore lettura QR',
        description: err?.message || 'Impossibile leggere l’immagine selezionata.',
      });
    }
  };

  const handleSelectMtlsCert = async () => {
    setIsSelectingMtls(true);
    try {
      const res = await selectMtlsClientCertificate(mobileSyncCfg.externalUrl || mobileSyncCfg.serverUrl);
      const updated = await getMtlsCertificateStatus();
      setMtlsStatus(updated);
      if (res.selected && res.alias) {
        toast({
          title: 'Certificato mTLS (.p12) Collegato',
          description: `Alias attivo: ${res.alias}`,
        });
      } else if (res.error) {
        toast({
          variant: 'destructive',
          title: 'Certificato mTLS',
          description: res.error,
        });
      }
    } finally {
      setIsSelectingMtls(false);
    }
  };

  const handleClearMtlsCert = async () => {
    await clearMtlsClientCertificate();
    const updated = await getMtlsCertificateStatus();
    setMtlsStatus(updated);
    toast({ title: 'Certificato mTLS rimosso' });
  };

  const getCloudflareTargetUrl = (preferred?: string) => {
    const candidates = [
      preferred || '',
      mobileSyncCfg.externalUrl,
      mobileSyncCfg.serverUrl,
      mobileSyncCfg.localUrl,
    ];
    return candidates.map((u) => u.trim()).find((u) => isPublicHttpsUrl(u)) || '';
  };

  const handleAuthenticateCloudflare = async () => {
    const targetUrl = getCloudflareTargetUrl();
    if (!targetUrl) {
      toast({
        variant: 'destructive',
        title: 'Indirizzo HTTPS pubblico mancante',
        description: 'Inserisci prima l’indirizzo Internet Proxy (HTTPS) protetto da Cloudflare (es. https://tavolo.tuodominio.it), non un indirizzo locale LAN.',
      });
      return false;
    }
    setCfAuthenticating(true);
    try {
      const res = await authenticateCloudflareAccess(targetUrl, { forceReauth: cfCookieHas });
      const st = await getCloudflareCookieStatus(targetUrl);
      setCfCookieHas(st.hasCookie);
      if (res.authenticated) {
        toast({
          title: 'Cloudflare Access Autenticato',
          description: 'Sessione OTP salvata. Ora puoi collegarti e sincronizzare tramite Proxy (HTTPS).',
        });
        return true;
      }
      if (!res.cancelled && res.error) {
        toast({
          variant: 'destructive',
          title: 'Autenticazione Cloudflare',
          description: res.error,
        });
      }
      return false;
    } finally {
      setCfAuthenticating(false);
    }
  };

  const handleClearCloudflare = async () => {
    const targetUrl = getCloudflareTargetUrl();
    await clearCloudflareAuth(targetUrl || undefined);
    setCfCookieHas(false);
    toast({ title: 'Sessione Cloudflare rimossa' });
  };

  const hasAnyMasterEndpoint = Boolean(
    mobileSyncCfg.localUrl.trim() || mobileSyncCfg.externalUrl.trim() || mobileSyncCfg.serverUrl.trim()
  );

  const trimmedMobileToken = mobileSyncCfg.syncToken.trim();
  const looksLikeWrongPlayerToken = Boolean(
    trimmedMobileToken &&
      (/^[A-Z2-7]{16,32}$/.test(trimmedMobileToken) ||
        /^TAV-/i.test(trimmedMobileToken) ||
        trimmedMobileToken.startsWith('tessitore://join'))
  );

  const handleTestServerConnection = async (cfRetryDone = false) => {
    setIsTestingServerSync(true);
    setServerSyncTestMsg(null);
    try {
      const res = await testMasterServerSyncConnection(
        {
          localUrl: mobileSyncCfg.localUrl,
          externalUrl: mobileSyncCfg.externalUrl,
          serverUrl: mobileSyncCfg.serverUrl,
        },
        mobileSyncCfg.syncToken
      );
      if (res.ok) {
        if (res.activeEndpoint) {
          setMobileSyncCfg(saveMasterServerSyncConfig({ activeEndpoint: res.activeEndpoint }));
        }
        const campaignsCount = res.campaigns?.length ?? 0;
        const routeTag = res.activeEndpoint === 'external' ? 'Proxy (HTTPS)' : 'LAN';
        const msg = `Connesso via ${routeTag}! ${campaignsCount} campagne e ${res.assetsCount ?? 0} immagini sul server.`;
        setServerSyncTestMsg(msg);
        toast({ title: 'Connessione al Server Riuscita', description: msg });
      } else if (
        res.cloudflareAuthRequired &&
        !cfRetryDone &&
        isCapacitorApp &&
        getCloudflareTargetUrl(res.cloudflareAuthUrl)
      ) {
        const cfUrl = getCloudflareTargetUrl(res.cloudflareAuthUrl);
        const authed = await authenticateCloudflareAccess(cfUrl, { forceReauth: cfCookieHas });
        const st = await getCloudflareCookieStatus(cfUrl);
        setCfCookieHas(st.hasCookie);
        if (authed.authenticated) {
          await handleTestServerConnection(true);
          return;
        }
        setServerSyncTestMsg(authed.error || res.error || 'Autenticazione Cloudflare richiesta.');
        if (!authed.cancelled) {
          toast({
            variant: 'destructive',
            title: 'Accesso Cloudflare richiesto',
            description: authed.error || res.error || 'Completa il codice OTP Cloudflare.',
          });
        }
      } else {
        setServerSyncTestMsg(res.error || 'Connessione fallita.');
        toast({ variant: 'destructive', title: 'Test Fallito', description: res.error || 'Verifica URL, Token o certificato mTLS.' });
      }
    } finally {
      setIsTestingServerSync(false);
    }
  };

  const handleRunMasterSync = async (direction: MasterServerSyncDirection, cfRetryDone = false) => {
    setActiveSyncDir(direction);
    setSyncProgress({
      percent: 4,
      phase: 'connecting',
      label: 'Avvio sincronizzazione...',
      detail: direction === 'pull' ? 'Scaricamento dal Server' : direction === 'push' ? 'Invio al Server' : 'Sincronizzazione Bidirezionale',
    });
    try {
      const res = await syncMasterWithServer(direction, {
        localUrl: mobileSyncCfg.localUrl,
        externalUrl: mobileSyncCfg.externalUrl,
        serverUrl: mobileSyncCfg.serverUrl,
        syncToken: mobileSyncCfg.syncToken,
        onProgress: (p) => setSyncProgress(p),
      });
      setMobileSyncCfg(getMasterServerSyncConfig());
      if (res.success) {
        toast({
          title: 'Sincronizzazione Completata',
          description:
            direction === 'pull'
              ? `${res.summary} Sync Perenne Bidirezionale ora attiva.`
              : res.summary,
        });
      } else if (
        res.cloudflareAuthRequired &&
        !cfRetryDone &&
        isCapacitorApp &&
        getCloudflareTargetUrl(res.cloudflareAuthUrl)
      ) {
        const cfUrl = getCloudflareTargetUrl(res.cloudflareAuthUrl);
        const authed = await authenticateCloudflareAccess(cfUrl, { forceReauth: cfCookieHas });
        const st = await getCloudflareCookieStatus(cfUrl);
        setCfCookieHas(st.hasCookie);
        if (authed.authenticated) {
          await handleRunMasterSync(direction, true);
          return;
        }
        if (!authed.cancelled) {
          toast({
            variant: 'destructive',
            title: 'Accesso Cloudflare richiesto',
            description: authed.error || res.error || res.summary,
          });
        }
      } else {
        toast({ variant: 'destructive', title: 'Sincronizzazione Fallita', description: res.error || res.summary });
      }
    } finally {
      setActiveSyncDir(null);
      setSyncProgress(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-950/15 space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            <span className="font-serif text-sm font-bold text-amber-200 uppercase tracking-wider">
              Canali 1–3: Accesso Tavolo Live (SOLO PER GIOCATORI)
            </span>
          </div>
          <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-300 bg-emerald-950/30">
            {connectedPeers.length} {connectedPeers.length === 1 ? 'Giocatore Live Connesso' : 'Giocatori Live Connessi'}
          </Badge>
        </div>
        <p className="text-xs text-stone-300 leading-relaxed">
          I <strong>riquadri 1, 2 e 3</strong> qui sotto servono <strong>esclusivamente ai Giocatori</strong>: si collegano dal loro tasto <strong>Unisciti al Tavolo</strong>, ricevono solo la propria scheda PG filtrata e non possono aprire il pannello Sistema né i segreti del Master. Per sincronizzare i <strong>tuoi dispositivi Master</strong> usa invece il <strong>riquadro 4 in basso (SOLO MASTER)</strong>.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* CANALE 1: P2P WebRTC Standalone (App ↔ App / Browser) */}
        <Card className={`border transition-all ${isWebRtcHostActive ? 'border-emerald-500/50 bg-emerald-950/15' : 'border-stone-800 bg-stone-900/50'}`}>
          <CardHeader className="p-4 pb-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-headline flex items-center gap-2 text-emerald-300">
                <QrCode className="h-4 w-4 shrink-0" />
                1. P2P Live (Giocatori)
              </CardTitle>
              <div className="flex items-center gap-1">
                <Badge variant="outline" className="text-[9px] border-amber-500/40 text-amber-200 bg-amber-950/30">
                  SOLO GIOCATORI
                </Badge>
                <Badge variant="outline" className={`text-[10px] ${isWebRtcHostActive ? 'border-emerald-500 text-emerald-300 bg-emerald-950/50' : 'border-stone-700 text-stone-400'}`}>
                  {isWebRtcHostActive ? 'Attivo' : 'Spento'}
                </Badge>
              </div>
            </div>
            <CardDescription className="text-[11px] leading-snug">
              Collega i dispositivi dei giocatori via Codice o QR senza installare alcun server. Funziona in Wi-Fi o 4G/5G.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            {!isWebRtcHostActive ? (
              <Button
                type="button"
                onClick={() => void startWebRtcHost()}
                disabled={isWebRtcHostStarting}
                className="w-full gap-2 bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold text-xs"
              >
                {isWebRtcHostStarting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />}
                {isWebRtcHostStarting ? 'Apertura Stanza...' : 'Avvia Tavolo Live P2P'}
              </Button>
            ) : (
              <div className="space-y-3">
                <div className="p-2.5 rounded-lg bg-stone-950/90 border border-emerald-500/40 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span className="text-[10px] uppercase tracking-wider text-stone-400">Codice Tavolo Casualizzato</span>
                      <ShieldCheck className="h-3 w-3 text-emerald-400 shrink-0" />
                    </div>
                    <span className="font-mono text-xs sm:text-sm font-bold text-emerald-300 tracking-wider break-all select-all">
                      {hostRoomCode}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={handleCopyCode}
                    className="h-8 w-8 shrink-0 text-emerald-300 hover:bg-emerald-950/50"
                    title="Copia Codice Tavolo"
                  >
                    {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>

                {hostJoinQrUrl && (
                  <div className="flex flex-col items-center gap-2 p-2.5 rounded-lg bg-amber-50/5 border border-stone-800">
                    <img
                      src={hostJoinQrUrl}
                      alt={`QR Code Tavolo ${hostRoomCode}`}
                      className="w-36 h-36 rounded-md border border-amber-500/30"
                    />
                    <span className="text-[10px] text-stone-400 text-center">
                      QR protetto con token casuale di sessione (anti-collisione)
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDownloadQr(hostJoinQrUrl, `QR-Tavolo-${hostRoomCode}.png`)}
                      className="h-6 text-[10px] gap-1 text-stone-300"
                    >
                      <Download className="h-3 w-3" /> Scarica QR
                    </Button>
                  </div>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void regenerateWebRtcHost()}
                  disabled={isWebRtcHostStarting}
                  className="w-full text-[11px] gap-1.5 border-amber-500/40 text-amber-300 hover:bg-amber-950/30"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Genera Nuovo Codice &amp; QR
                </Button>

                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleForceSync}
                    disabled={isBroadcasting || connectedPeers.length === 0}
                    className="flex-1 text-[11px] gap-1 border-emerald-500/40 text-emerald-300"
                  >
                    <RefreshCw className={`h-3 w-3 ${isBroadcasting ? 'animate-spin' : ''}`} />
                    Aggiorna
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    onClick={stopWebRtcHost}
                    className="flex-1 text-[11px] gap-1"
                  >
                    <StopCircle className="h-3 w-3" />
                    Chiudi
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* CANALE 2: Android Offline Nearby Connections */}
        <Card className={`border transition-all ${isNearbyHostActive ? 'border-sky-500/50 bg-sky-950/15' : 'border-stone-800 bg-stone-900/50'}`}>
          <CardHeader className="p-4 pb-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-headline flex items-center gap-2 text-sky-300">
                <Bluetooth className="h-4 w-4 shrink-0" />
                2. Offline Nearby (Giocatori)
              </CardTitle>
              <div className="flex items-center gap-1">
                <Badge variant="outline" className="text-[9px] border-amber-500/40 text-amber-200 bg-amber-950/30">
                  SOLO GIOCATORI
                </Badge>
                <Badge variant="outline" className={`text-[10px] ${isNearbyHostActive ? 'border-sky-500 text-sky-300 bg-sky-950/50' : 'border-stone-700 text-stone-400'}`}>
                  {isNearbyHostActive ? 'In Trasmissione' : isNearbySupported ? 'Pronto' : 'Solo APK'}
                </Badge>
              </div>
            </div>
            <CardDescription className="text-[11px] leading-snug">
              Collega i giocatori Android nella stessa stanza via Bluetooth &amp; Wi-Fi Direct, senza Internet.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            {!isNearbySupported ? (
              <div className="p-3 rounded-lg bg-stone-950/70 border border-stone-800 text-[11px] text-stone-400 leading-relaxed flex items-start gap-2">
                <Smartphone className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                <span>{nearbyUnsupportedReason || 'Attivabile quando usi la app nativa Android (APK).'}</span>
              </div>
            ) : !isNearbyHostActive ? (
              <Button
                type="button"
                onClick={() => void startNearbyHost()}
                className="w-full gap-2 bg-sky-600 hover:bg-sky-500 text-stone-950 font-bold text-xs"
              >
                <Wifi className="h-4 w-4" />
                Trasmetti Offline (Nearby)
              </Button>
            ) : (
              <div className="space-y-3">
                <div className="p-2.5 rounded-lg bg-sky-950/30 border border-sky-500/40 text-xs text-sky-200 leading-snug">
                  I dispositivi Android vicini possono trovarti aprendo <strong>Unisciti al Tavolo → Offline Vicino</strong>.
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => void stopNearbyHost()}
                  className="w-full text-xs gap-1.5"
                >
                  <StopCircle className="h-3.5 w-3.5" />
                  Interrompi Trasmissione Offline
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* CANALE 3: QR Server LAN / Proxy (HTTPS) (SOLO GIOCATORI) */}
        <Card className="border border-stone-800 bg-stone-900/50">
          <CardHeader className="p-4 pb-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-headline flex items-center gap-2 text-amber-300">
                <Server className="h-4 w-4 shrink-0" />
                3. Server LAN / Proxy (HTTPS)
              </CardTitle>
              <Badge variant="outline" className="text-[9px] border-amber-500/40 text-amber-200 bg-amber-950/30 shrink-0">
                SOLO GIOCATORI
              </Badge>
            </div>
            <CardDescription className="text-[11px] leading-snug">
              QR per far entrare i <strong>Giocatori</strong> tramite Server locale (LAN) o Proxy (HTTPS). L&apos;app prova prima la LAN e poi il Proxy (HTTPS) senza mostrare segreti DM.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="host-docker-local-url" className="text-[10px] uppercase tracking-wider text-stone-400">
                  Indirizzo Locale (LAN)
                </Label>
                {!isMobileMaster && detectedServerPort && (
                  <span className="text-[10px] font-mono text-emerald-300">
                    Porta rilevata: :{detectedServerPort}
                    {portAutoUpdated ? ' (aggiornata)' : ''}
                  </span>
                )}
              </div>
              <Input
                id="host-docker-local-url"
                value={serverLocalUrl}
                onChange={(e) => {
                  setServerLocalUrl(e.target.value);
                  if (typeof window !== 'undefined') {
                    localStorage.setItem('dnd_live_host_docker_url', e.target.value);
                  }
                }}
                placeholder="http://192.168.1.50:3000"
                className="h-8 text-xs font-mono bg-stone-950 border-stone-800"
              />
              {!isMobileMaster && detectedLanUrls.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {detectedLanUrls.map((lanUrl) => (
                    <button
                      key={lanUrl}
                      type="button"
                      onClick={() => setServerLocalUrl(lanUrl)}
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                        serverLocalUrl.trim() === lanUrl
                          ? 'border-amber-400 bg-amber-950/60 text-amber-200'
                          : 'border-stone-700 bg-stone-950 text-stone-400 hover:border-amber-500/50'
                      }`}
                    >
                      {lanUrl}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="host-docker-external-url" className="text-[10px] uppercase tracking-wider text-stone-400">
                Indirizzo Internet — Proxy (HTTPS)
              </Label>
              <Input
                id="host-docker-external-url"
                value={serverExternalUrl}
                onChange={(e) => setServerExternalUrl(e.target.value)}
                placeholder="https://tavolo.tuodominio.it"
                className="h-8 text-xs font-mono bg-stone-950 border-stone-800"
              />
            </div>

            {!isMobileMaster && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isSavingServerUrls}
                onClick={() => void handleSaveServerUrlsToSystem()}
                className="w-full h-7 text-[11px] gap-1.5 border-amber-500/40 text-amber-200 hover:bg-amber-950/30"
              >
                {isSavingServerUrls ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                Salva Indirizzi in Sistema
              </Button>
            )}

            {dockerQrUrl ? (
              <div className="flex flex-col items-center gap-1.5 p-2 rounded-lg bg-stone-950/50 border border-stone-800">
                <img
                  src={dockerQrUrl}
                  alt="QR Tavolo Giocatori Server"
                  className="w-28 h-28 rounded-md border border-amber-500/30"
                />
                {/^https?:\/\//i.test(serverLocalUrl.trim()) && /^https?:\/\//i.test(serverExternalUrl.trim()) && (
                  <span className="text-[10px] text-emerald-300">QR Giocatori: LAN + Proxy (HTTPS)</span>
                )}
                <div className="flex gap-1.5 flex-wrap justify-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDownloadQr(dockerQrUrl, 'QR-Server-Tavolo.png')}
                    className="h-6 text-[10px] gap-1 text-stone-300"
                  >
                    <Download className="h-3 w-3" /> Scarica QR
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setServerQrToken(generateSessionToken())}
                    className="h-6 text-[10px] gap-1 text-amber-300"
                  >
                    <Shuffle className="h-3 w-3" /> Rigenera QR
                  </Button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg border border-dashed border-stone-800 text-[11px] text-stone-400 flex items-center gap-2">
                <Globe className="h-4 w-4 text-amber-400 shrink-0" />
                <span>Inserisci almeno un URL valido (<code className="text-amber-300">http://</code> o <code className="text-amber-300">https://</code>) per generare il QR.</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* SEZIONE 4: Collegamento Perenne & Sincronizzazione Bidirezionale SOLO MASTER */}
      <Card className="border-2 border-violet-500/45 bg-violet-950/15">
        <CardHeader className="p-4 pb-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <CardTitle className="text-sm font-headline flex items-center gap-2 text-violet-300">
              <CloudCog className="h-4 w-4 shrink-0" />
              4. Sync Master Android ↔ Server (SOLO PER MASTER)
            </CardTitle>
            <div className="flex items-center gap-1.5">
              <Badge variant="outline" className="text-[10px] border-rose-500/50 text-rose-200 bg-rose-950/40 font-bold">
                SOLO MASTER — NON CONDIVIDERE COI GIOCATORI
              </Badge>
              {isMobileMaster && mobileSyncCfg.activeEndpoint && (
                <Badge
                  variant="outline"
                  className={`text-[10px] ${
                    mobileSyncCfg.activeEndpoint === 'local'
                      ? 'border-emerald-500/40 text-emerald-300 bg-emerald-950/40'
                      : 'border-sky-500/40 text-sky-300 bg-sky-950/40'
                  }`}
                >
                  {mobileSyncCfg.activeEndpoint === 'local' ? 'Via LAN' : 'Via Proxy (HTTPS)'}
                </Badge>
              )}
              <Badge variant="outline" className="text-[10px] border-violet-500/40 text-violet-200 bg-violet-950/40">
                {isMobileMaster ? 'App Android Master' : 'Modalità Server'}
              </Badge>
            </div>
          </div>
          <CardDescription className="text-[11px] leading-snug text-stone-300">
            {isMobileMaster
              ? 'Area riservata al Master: scansiona una volta il QR della Sezione 4 dal tuo Server. L’app prova prima la LAN locale e poi il Proxy (HTTPS), sincronizzando tutto il database SQLite e le immagini.'
              : 'Area riservata al Master (non mostrare questo QR né il token ai giocatori): sincronizza l’intero database SQLite, appunti DM e immagini sul tuo telefono/tablet Master Android via LAN o Proxy (HTTPS).'}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-4 pt-2 space-y-3">
          {!isMobileMaster ? (
            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-start">
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-[10px] uppercase tracking-wider text-stone-400">
                    Token Segreto di Sincronizzazione Server
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      type={showServerSyncToken ? 'text' : 'password'}
                      value={isLoadingServerPairing ? 'Caricamento...' : serverSyncToken}
                      className="h-8 text-xs font-mono bg-stone-950 border-stone-800 text-violet-200"
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      onClick={() => setShowServerSyncToken((prev) => !prev)}
                      className="h-8 w-8 shrink-0 border-stone-700"
                      title={showServerSyncToken ? 'Nascondi token' : 'Mostra token'}
                    >
                      {showServerSyncToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      disabled={!serverSyncToken}
                      onClick={() => void handleCopyText(serverSyncToken, 'Token Sync')}
                      className="h-8 w-8 shrink-0 border-stone-700"
                      title="Copia token"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {!confirmRegenerateSyncToken ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isRegeneratingSyncToken || isLoadingServerPairing}
                      onClick={() => setConfirmRegenerateSyncToken(true)}
                      className="text-xs gap-1.5 border-violet-500/40 text-violet-200 hover:bg-violet-950/30"
                    >
                      {isRegeneratingSyncToken ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <KeyRound className="h-3.5 w-3.5" />
                      )}
                      Rigenera Token Sicuro
                    </Button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-lg bg-rose-950/40 border border-rose-500/40">
                      <span className="text-[11px] text-rose-200 font-semibold px-1">
                        Scollega i Master attuali:
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={isRegeneratingSyncToken}
                        onClick={() => void handleRegenerateServerToken()}
                        className="h-7 text-[11px] px-2.5"
                      >
                        Conferma
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setConfirmRegenerateSyncToken(false)}
                        className="h-7 text-[11px] px-2 text-stone-300"
                      >
                        Annulla
                      </Button>
                    </div>
                  )}
                  {(serverLocalUrl.trim() || serverExternalUrl.trim()) && serverSyncToken && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void handleCopyText(
                          encodeServerSyncPairingPayload(
                            serverLocalUrl.trim(),
                            serverSyncToken,
                            serverExternalUrl.trim()
                          ),
                          'Link Pairing Perenne'
                        )
                      }
                      className="text-xs gap-1.5 text-stone-300"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copia Link Perenne
                    </Button>
                  )}
                </div>

                <div className="p-2.5 rounded-lg bg-amber-950/35 border border-amber-500/40 text-[11px] text-amber-200 flex items-start gap-2 leading-snug">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Non rigenerare questo token</strong> una volta che hai già collegato il tuo dispositivo Master Android: cambiare il token <strong>interrompe subito la sincronizzazione</strong> finché non riscansioni il nuovo QR o aggiorni il token sull&apos;app (fallo solo se vuoi revocare l&apos;accesso a vecchi dispositivi).
                  </span>
                </div>

                <p className="text-[11px] text-stone-400 leading-snug">
                  Indirizzi inclusi nel QR Master:{' '}
                  <span className="font-mono text-stone-200">
                    {[
                      /^https?:\/\//i.test(serverLocalUrl.trim()) ? `LAN (${serverLocalUrl.trim()})` : '',
                      /^https?:\/\//i.test(serverExternalUrl.trim()) ? `Proxy (HTTPS) (${serverExternalUrl.trim()})` : '',
                    ]
                      .filter(Boolean)
                      .join(' + ') || 'Nessuno valido (configurali nel riquadro 3 o in Sistema)'}
                  </span>
                  .
                </p>
              </div>

              {serverSyncQrUrl ? (
                <div className="flex flex-col items-center gap-1.5 p-2.5 rounded-lg bg-stone-950/70 border border-violet-500/30 shrink-0">
                  <img
                    src={serverSyncQrUrl}
                    alt="QR Pairing Perenne Master Android Server"
                    className="w-32 h-32 rounded-md border border-violet-500/40"
                  />
                  <span className="text-[10px] text-rose-200 font-semibold">
                    QR Perenne SOLO MASTER
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => handleDownloadQr(serverSyncQrUrl, 'QR-Master-Collegamento-Perenne.png')}
                    className="h-6 text-[10px] gap-1 text-violet-200"
                  >
                    <Download className="h-3 w-3" /> Scarica QR Pairing
                  </Button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="master-sync-local-url" className="text-[10px] uppercase tracking-wider text-stone-400">
                    Indirizzo Locale (LAN)
                  </Label>
                  <Input
                    id="master-sync-local-url"
                    value={mobileSyncCfg.localUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.trim().startsWith('tessitore://sync') || val.trim().startsWith('{')) {
                        if (applyPairingString(val)) return;
                      }
                      setMobileSyncCfg(saveMasterServerSyncConfig({ localUrl: val }));
                      setServerSyncTestMsg(null);
                    }}
                    placeholder="http://192.168.1.50:3000"
                    className="h-8 text-xs font-mono bg-stone-950 border-stone-800"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="master-sync-external-url" className="text-[10px] uppercase tracking-wider text-stone-400">
                    Indirizzo Internet — Proxy (HTTPS)
                  </Label>
                  <Input
                    id="master-sync-external-url"
                    value={mobileSyncCfg.externalUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val.trim().startsWith('tessitore://sync') || val.trim().startsWith('{')) {
                        if (applyPairingString(val)) return;
                      }
                      setMobileSyncCfg(saveMasterServerSyncConfig({ externalUrl: val }));
                      setServerSyncTestMsg(null);
                    }}
                    placeholder="https://tavolo.tuodominio.it"
                    className="h-8 text-xs font-mono bg-stone-950 border-stone-800"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="master-sync-token" className="text-[10px] uppercase tracking-wider text-stone-400">
                    Token Sync del Server
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="master-sync-token"
                      type={showMobileSyncToken ? 'text' : 'password'}
                      value={mobileSyncCfg.syncToken}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val.trim().startsWith('tessitore://sync') || val.trim().startsWith('{')) {
                          if (applyPairingString(val)) return;
                        }
                        setMobileSyncCfg(saveMasterServerSyncConfig({ syncToken: val }));
                        setServerSyncTestMsg(null);
                      }}
                      placeholder="Incolla token o scansiona QR..."
                      className="h-8 text-xs font-mono bg-stone-950 border-stone-800"
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      onClick={() => setShowMobileSyncToken((prev) => !prev)}
                      className="h-8 w-8 shrink-0 border-stone-700"
                    >
                      {showMobileSyncToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                </div>
              </div>

              {looksLikeWrongPlayerToken && (
                <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/45 text-[11px] text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Attenzione: il valore inserito sembra un <strong>token QR Giocatore (Sezione 3)</strong> o codice stanza, non il <strong>Token Segreto Sync del Server (Sezione 4)</strong>. Copia o scansiona il QR della Sezione 4 dal Server.
                  </span>
                </div>
              )}

              {isCapacitorApp && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-stone-950/60 border border-stone-800 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck className={`h-4 w-4 shrink-0 ${mtlsStatus.hasAlias ? 'text-emerald-400' : 'text-violet-400'}`} />
                      <span className="text-stone-300 truncate">
                        {mtlsStatus.hasAlias
                          ? `Certificato mTLS (.p12): ${mtlsStatus.alias}`
                          : 'Proxy (HTTPS) mTLS (.p12): Nessun certificato client selezionato'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isSelectingMtls}
                        onClick={() => void handleSelectMtlsCert()}
                        className="h-7 text-[11px] gap-1 border-violet-500/40 text-violet-200"
                      >
                        {isSelectingMtls ? <Loader2 className="h-3 w-3 animate-spin" /> : <KeyRound className="h-3 w-3" />}
                        {mtlsStatus.hasAlias ? 'Cambia (.p12)' : 'Seleziona (.p12)'}
                      </Button>
                      {mtlsStatus.hasAlias && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          onClick={() => void handleClearMtlsCert()}
                          className="h-7 w-7 text-rose-300 hover:bg-rose-950/30"
                          title="Rimuovi certificato mTLS"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-stone-950/60 border border-stone-800 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Globe className={`h-4 w-4 shrink-0 ${cfCookieHas || (cfServiceId && cfServiceSecret) ? 'text-emerald-400' : 'text-amber-400'}`} />
                        <span className="text-stone-300 truncate">
                          Cloudflare Access (Email OTP):{' '}
                          <strong className={cfCookieHas ? 'text-emerald-300' : 'text-stone-400'}>
                            {cfCookieHas ? 'Autenticato (Cookie attivo)' : 'Non autenticato'}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={cfAuthenticating || !getCloudflareTargetUrl()}
                          onClick={() => void handleAuthenticateCloudflare()}
                          className="h-7 text-[11px] gap-1 border-amber-500/40 text-amber-200 hover:bg-amber-950/30"
                        >
                          {cfAuthenticating ? <Loader2 className="h-3 w-3 animate-spin" /> : <KeyRound className="h-3 w-3" />}
                          {cfCookieHas ? 'Riautentica OTP' : 'Autentica Cloudflare (OTP)'}
                        </Button>
                        {cfCookieHas && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleClearCloudflare()}
                            className="h-7 w-7 text-rose-300 hover:bg-rose-950/30"
                            title="Rimuovi sessione Cloudflare"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowCfServiceTokenBox((prev) => !prev)}
                      className="flex items-center gap-1 text-[10px] text-stone-400 hover:text-stone-200"
                    >
                      <ChevronDown className={`h-3 w-3 transition-transform ${showCfServiceTokenBox ? 'rotate-180' : ''}`} />
                      Opzionale: Cloudflare Service Token (Bypass OTP senza email)
                    </button>

                    {showCfServiceTokenBox && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        <Input
                          value={cfServiceId}
                          onChange={(e) => {
                            setCfServiceId(e.target.value);
                            saveCloudflareServiceToken(e.target.value, cfServiceSecret);
                          }}
                          placeholder="CF-Access-Client-Id"
                          className="h-7 text-[11px] font-mono bg-stone-950 border-stone-800"
                        />
                        <Input
                          type="password"
                          value={cfServiceSecret}
                          onChange={(e) => {
                            setCfServiceSecret(e.target.value);
                            saveCloudflareServiceToken(cfServiceId, e.target.value);
                          }}
                          placeholder="CF-Access-Client-Secret"
                          className="h-7 text-[11px] font-mono bg-stone-950 border-stone-800"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => (isScanningSyncQr ? stopSyncQrCamera() : void startSyncQrCamera())}
                  className="text-xs gap-1.5 border-stone-700"
                >
                  {isScanningSyncQr ? <StopCircle className="h-3.5 w-3.5 text-rose-400" /> : <Camera className="h-3.5 w-3.5 text-violet-300" />}
                  {isScanningSyncQr ? 'Chiudi Fotocamera' : 'Scansiona QR Server'}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  asChild
                  className="text-xs gap-1.5 border-stone-700 cursor-pointer"
                >
                  <label>
                    <ImageUp className="h-3.5 w-3.5 text-amber-300" />
                    <span>Carica Immagine QR</span>
                    <input type="file" accept="image/*" onChange={handleUploadSyncQrImage} className="hidden" />
                  </label>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isTestingServerSync || !hasAnyMasterEndpoint || !mobileSyncCfg.syncToken}
                  onClick={() => void handleTestServerConnection()}
                  className="text-xs gap-1.5 border-violet-500/40 text-violet-200"
                >
                  {isTestingServerSync ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />}
                  Test Connessione
                </Button>

                <div className="ml-auto flex items-center gap-2 px-2.5 py-1 rounded-lg bg-stone-950/60 border border-stone-800">
                  <Label htmlFor="master-auto-sync" className="text-[11px] text-stone-300 cursor-pointer">
                    Sync Perenne (Bidirezionale)
                  </Label>
                  <Switch
                    id="master-auto-sync"
                    checked={mobileSyncCfg.autoSync}
                    onCheckedChange={(checked) =>
                      setMobileSyncCfg(saveMasterServerSyncConfig({ autoSync: checked }))
                    }
                  />
                </div>
              </div>

              {isScanningSyncQr && (
                <div className="relative rounded-xl overflow-hidden border border-violet-500/40 bg-black aspect-video max-w-md mx-auto flex items-center justify-center">
                  <video ref={syncVideoRef} playsInline muted className="w-full h-full object-cover" />
                  <canvas ref={syncCanvasRef} className="hidden" />
                  <button
                    type="button"
                    onClick={stopSyncQrCamera}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-stone-200 hover:text-white"
                    aria-label="Chiudi scanner pairing"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <div className="absolute bottom-2 px-3 py-1 rounded-full bg-black/75 text-[11px] text-violet-200">
                    Inquadra il QR Perenne nella sezione 4 del Server...
                  </div>
                </div>
              )}

              {serverSyncTestMsg && (
                <div className="p-2.5 rounded-lg bg-stone-950/75 border border-violet-500/30 text-[11px] text-violet-200">
                  {serverSyncTestMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                <Button
                  type="button"
                  disabled={activeSyncDir !== null || !hasAnyMasterEndpoint || !mobileSyncCfg.syncToken}
                  onClick={() => void handleRunMasterSync('bidirectional')}
                  className="gap-1.5 bg-violet-600 hover:bg-violet-500 text-white font-semibold text-xs"
                >
                  {activeSyncDir === 'bidirectional' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  )}
                  Sincronizza (Più Recente)
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={activeSyncDir !== null || !hasAnyMasterEndpoint || !mobileSyncCfg.syncToken}
                  onClick={() => void handleRunMasterSync('push')}
                  className="gap-1.5 border-amber-500/40 text-amber-200 hover:bg-amber-950/30 text-xs"
                >
                  {activeSyncDir === 'push' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowUpFromLine className="h-3.5 w-3.5" />
                  )}
                  Invia (Master → Server)
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={activeSyncDir !== null || !hasAnyMasterEndpoint || !mobileSyncCfg.syncToken}
                  onClick={() => void handleRunMasterSync('pull')}
                  className="gap-1.5 border-emerald-500/40 text-emerald-200 hover:bg-emerald-950/30 text-xs"
                >
                  {activeSyncDir === 'pull' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ArrowDownToLine className="h-3.5 w-3.5" />
                  )}
                  Scarica (Server → Master)
                </Button>
              </div>

              {activeSyncDir !== null && syncProgress && (
                <div className="p-3 rounded-lg bg-stone-950/85 border border-violet-500/45 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400 shrink-0" />
                      <span className="font-semibold text-violet-200 truncate">{syncProgress.label}</span>
                    </div>
                    <span className="font-mono font-bold text-emerald-300 shrink-0">
                      {syncProgress.percent}%
                    </span>
                  </div>
                  <Progress
                    value={syncProgress.percent}
                    className="h-2.5 bg-stone-900 border border-violet-500/30 [&>div]:bg-gradient-to-r [&>div]:from-violet-500 [&>div]:to-emerald-400 [&>div]:duration-300"
                  />
                  {syncProgress.detail && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-stone-300 font-mono">
                      <span className="truncate">{syncProgress.detail}</span>
                      {syncProgress.total ? (
                        <span className="shrink-0 text-violet-300">
                          {syncProgress.current ?? 0}/{syncProgress.total}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>
              )}

              {(mobileSyncCfg.lastSyncAt || mobileSyncCfg.lastSummary) && (
                <div className="p-2.5 rounded-lg bg-stone-950/60 border border-stone-800 text-[11px] text-stone-300 space-y-0.5">
                  {mobileSyncCfg.lastSyncAt && (
                    <div className="text-[10px] text-stone-400">
                      Ultima sincronizzazione: {new Date(mobileSyncCfg.lastSyncAt).toLocaleString('it-IT')}
                    </div>
                  )}
                  {mobileSyncCfg.lastSummary && <div>{mobileSyncCfg.lastSummary}</div>}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
