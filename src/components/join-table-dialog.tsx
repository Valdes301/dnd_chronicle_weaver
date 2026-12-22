'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  AlertCircle,
  Bluetooth,
  Camera,
  CheckCircle2,
  ChevronDown,
  Globe,
  ImageUp,
  KeyRound,
  Loader2,
  LogOut,
  QrCode,
  Radio,
  Server,
  ShieldCheck,
  Smartphone,
  StopCircle,
  Trash2,
  User,
  Wifi,
  X,
} from 'lucide-react';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { decodeQrFromImageFile, decodeQrFromVideoFrame } from '@/lib/live-sync/qr-utils';
import { type LiveJoinDescriptor, normalizeRoomCode, parseJoinInput } from '@/lib/live-sync/types';
import { isCapacitorNative, isStandaloneMobileRuntime } from '@/lib/platform/runtime';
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
import { useToast } from '@/hooks/use-toast';

export function JoinTableDialog() {
  const {
    isJoinDialogOpen,
    setJoinDialogOpen,
    playerCharacterName,
    setPlayerCharacterName,
    isClientConnected,
    isClientConnecting,
    clientTransport,
    clientRoomCode,
    clientMasterName,
    clientCampaignName,
    isNearbySupported,
    nearbyUnsupportedReason,
    isNearbyDiscovering,
    discoveredNearbyHosts,
    joinWebRtcTable,
    startNearbyDiscovery,
    stopNearbyDiscovery,
    joinNearbyHost,
    leaveLiveTable,
    connectToServerUrl,
  } = useLiveSession();

  const { toast } = useToast();
  const isCapacitorApp = isCapacitorNative();
  const [activeTab, setActiveTab] = useState<'p2p' | 'nearby' | 'server'>('p2p');
  const [charNameInput, setCharNameInput] = useState('');
  const [charNameError, setCharNameError] = useState(false);
  const [pendingJoinDescriptor, setPendingJoinDescriptor] = useState<LiveJoinDescriptor | null>(null);
  const [roomInput, setRoomInput] = useState('');
  const [serverLocalInput, setServerLocalInput] = useState('');
  const [serverExternalInput, setServerExternalInput] = useState('');
  const [mtlsStatus, setMtlsStatus] = useState<MtlsCertStatus>({
    supported: false,
    hasAlias: false,
    alias: null,
  });
  const [isSelectingMtls, setIsSelectingMtls] = useState(false);
  const [cfCookieHas, setCfCookieHas] = useState(false);
  const [cfAuthenticating, setCfAuthenticating] = useState(false);
  const [showCfServiceTokenBox, setShowCfServiceTokenBox] = useState(false);
  const [cfServiceId, setCfServiceId] = useState(() => getCloudflareServiceToken().clientId);
  const [cfServiceSecret, setCfServiceSecret] = useState(() => getCloudflareServiceToken().clientSecret);
  const [showAdvancedPeer, setShowAdvancedPeer] = useState(false);
  const [customHost, setCustomHost] = useState('');
  const [customPort, setCustomPort] = useState('443');
  const [customPath, setCustomPath] = useState('/');

  const charNameRef = useRef<HTMLInputElement | null>(null);

  // Camera QR Scanner state
  const [isScanningCamera, setIsScanningCamera] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedLocal = localStorage.getItem('dnd_live_last_server_local_url') || '';
      const savedExternal = localStorage.getItem('dnd_live_last_server_external_url') || '';
      const savedUrl = localStorage.getItem('dnd_live_last_server_url') || '';
      if (savedLocal) setServerLocalInput(savedLocal);
      if (savedExternal) setServerExternalInput(savedExternal);
      if (!savedLocal && !savedExternal && savedUrl) {
        if (/^https:\/\/(?!localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(savedUrl)) {
          setServerExternalInput(savedUrl);
        } else {
          setServerLocalInput(savedUrl);
        }
      }
      const savedChar = playerCharacterName || localStorage.getItem('dnd_player_character_name') || '';
      if (savedChar) {
        setCharNameInput((prev) => prev || savedChar);
      }
      if (isCapacitorApp) {
        void getMtlsCertificateStatus().then(setMtlsStatus).catch(() => {});
        const targetCfUrl = [savedExternal, savedUrl].find((u) => isPublicHttpsUrl(u)) || '';
        if (targetCfUrl) {
          void getCloudflareCookieStatus(targetCfUrl).then((st) => setCfCookieHas(st.hasCookie)).catch(() => {});
        } else {
          setCfCookieHas(false);
        }
      }
    }
  }, [playerCharacterName, isCapacitorApp]);

  useEffect(() => {
    if (isJoinDialogOpen) {
      const savedChar = playerCharacterName || (typeof window !== 'undefined' ? localStorage.getItem('dnd_player_character_name') || '' : '');
      if (savedChar) {
        setCharNameInput(savedChar);
      }
      setCharNameError(false);
      if (isCapacitorApp) {
        void getMtlsCertificateStatus().then(setMtlsStatus).catch(() => {});
        const targetCfUrl = [serverExternalInput.trim(), serverLocalInput.trim()].find((u) => isPublicHttpsUrl(u)) || '';
        if (targetCfUrl) {
          void getCloudflareCookieStatus(targetCfUrl).then((st) => setCfCookieHas(st.hasCookie)).catch(() => {});
        } else {
          setCfCookieHas(false);
        }
      }
    }
  }, [isJoinDialogOpen, playerCharacterName, isCapacitorApp, serverExternalInput, serverLocalInput]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isCapacitorApp) return;
    const onCfChanged = () => {
      const targetCfUrl = [serverExternalInput.trim(), serverLocalInput.trim()].find((u) => isPublicHttpsUrl(u)) || '';
      if (targetCfUrl) {
        void getCloudflareCookieStatus(targetCfUrl).then((st) => setCfCookieHas(st.hasCookie)).catch(() => {});
      } else {
        setCfCookieHas(false);
      }
    };
    window.addEventListener('dnd-cloudflare-auth-changed', onCfChanged);
    return () => window.removeEventListener('dnd-cloudflare-auth-changed', onCfChanged);
  }, [isCapacitorApp, serverExternalInput, serverLocalInput]);

  const stopCameraScanner = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setIsScanningCamera(false);
  };

  useEffect(() => {
    if (!isJoinDialogOpen) {
      stopCameraScanner();
      setPendingJoinDescriptor(null);
      if (isNearbyDiscovering) {
        void stopNearbyDiscovery();
      }
    }
  }, [isJoinDialogOpen, isNearbyDiscovering, stopNearbyDiscovery]);

  const requireCharacterName = (): string | null => {
    const clean = charNameInput.trim();
    if (!clean) {
      setCharNameError(true);
      toast({
        variant: 'destructive',
        title: 'Nome Personaggio Obbligatorio',
        description: 'Inserisci il nome del tuo PG prima di entrare al tavolo del Master.',
      });
      charNameRef.current?.focus();
      return null;
    }
    setCharNameError(false);
    setPlayerCharacterName(clean);
    return clean;
  };

  const executeDescriptor = (descriptor: LiveJoinDescriptor, pgName: string) => {
    setPlayerCharacterName(pgName);
    setPendingJoinDescriptor(null);

    if (
      descriptor.type === 'server-docker' &&
      (descriptor.serverUrl || descriptor.localServerUrl || descriptor.externalServerUrl)
    ) {
      setActiveTab('server');
      const lan = descriptor.localServerUrl || '';
      const ext = descriptor.externalServerUrl || '';
      const fallbackPrimary = descriptor.serverUrl || ext || lan || '';
      if (lan) setServerLocalInput(lan);
      if (ext) setServerExternalInput(ext);
      if (!lan && !ext && fallbackPrimary) {
        if (/^https:\/\/(?!localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(fallbackPrimary)) {
          setServerExternalInput(fallbackPrimary);
        } else {
          setServerLocalInput(fallbackPrimary);
        }
      }
      connectToServerUrl(fallbackPrimary, pgName, {
        ...(lan ? { localUrl: lan } : {}),
        ...(ext ? { externalUrl: ext } : {}),
      });
      return;
    }

    if (descriptor.type === 'p2p-webrtc' && descriptor.code) {
      setActiveTab('p2p');
      setRoomInput(descriptor.code);
      joinWebRtcTable(descriptor.code, descriptor.peerConfig, {
        sessionToken: descriptor.sessionToken,
        expectedCampaignId: descriptor.campaignId,
        characterName: pgName,
      });
      return;
    }

    if (descriptor.type === 'android-nearby') {
      setActiveTab('nearby');
      void startNearbyDiscovery();
    }
  };

  const handleDecodedPayload = (rawText: string) => {
    const parsed = parseJoinInput(rawText);
    if (!parsed) {
      toast({
        variant: 'destructive',
        title: 'QR o Codice non riconosciuto',
        description: 'Il contenuto scansionato non corrisponde a un Tavolo Live valido.',
      });
      return;
    }

    stopCameraScanner();

    if (parsed.type === 'server-docker' && (parsed.serverUrl || parsed.localServerUrl || parsed.externalServerUrl)) {
      setActiveTab('server');
      if (parsed.localServerUrl) setServerLocalInput(parsed.localServerUrl);
      if (parsed.externalServerUrl) setServerExternalInput(parsed.externalServerUrl);
      if (!parsed.localServerUrl && !parsed.externalServerUrl && parsed.serverUrl) {
        if (/^https:\/\/(?!localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(parsed.serverUrl)) {
          setServerExternalInput(parsed.serverUrl);
        } else {
          setServerLocalInput(parsed.serverUrl);
        }
      }
    } else if (parsed.type === 'p2p-webrtc' && parsed.code) {
      setActiveTab('p2p');
      setRoomInput(parsed.code);
    } else if (parsed.type === 'android-nearby') {
      setActiveTab('nearby');
    }

    const cleanName = charNameInput.trim();
    if (!cleanName) {
      setPendingJoinDescriptor(parsed);
      setCharNameError(true);
      toast({
        title: 'QR del Master riconosciuto!',
        description: 'Inserisci ora il nome del tuo Personaggio (PG) per completare l’ingresso.',
      });
      setTimeout(() => charNameRef.current?.focus(), 60);
      return;
    }

    executeDescriptor(parsed, cleanName);
  };

  const startCameraScanner = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      toast({
        variant: 'destructive',
        title: 'Fotocamera non disponibile',
        description: 'Usa "Carica Immagine QR" oppure inserisci manualmente il Codice Tavolo.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setIsScanningCamera(true);

      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
        const scanLoop = () => {
          if (!videoRef.current || !canvasRef.current) return;
          const decoded = decodeQrFromVideoFrame(videoRef.current, canvasRef.current);
          if (decoded) {
            handleDecodedPayload(decoded);
            return;
          }
          rafRef.current = requestAnimationFrame(scanLoop);
        };
        rafRef.current = requestAnimationFrame(scanLoop);
      });
    } catch (err: any) {
      stopCameraScanner();
      toast({
        variant: 'destructive',
        title: 'Accesso Fotocamera Negato',
        description: err?.message || 'Consenti l’uso della fotocamera o carica lo screenshot del QR Code.',
      });
    }
  };

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded) {
        toast({
          variant: 'destructive',
          title: 'QR non rilevato',
          description: 'Assicurati che il QR Code del Master sia nitido e ben inquadrato.',
        });
        return;
      }
      handleDecodedPayload(decoded);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore lettura immagine',
        description: err?.message || 'Impossibile decodificare l’immagine.',
      });
    }
  };

  const handleConnectP2P = () => {
    const pgName = requireCharacterName();
    if (!pgName) return;

    if (pendingJoinDescriptor && pendingJoinDescriptor.type === 'p2p-webrtc' && pendingJoinDescriptor.code === normalizeRoomCode(roomInput)) {
      executeDescriptor(pendingJoinDescriptor, pgName);
      return;
    }

    const code = normalizeRoomCode(roomInput);
    const peerCfg =
      showAdvancedPeer && customHost.trim()
        ? {
            customHost: customHost.trim(),
            customPort: customPort ? parseInt(customPort, 10) : 443,
            customPath: customPath.trim() || '/',
            secure: true,
          }
        : undefined;
    joinWebRtcTable(code, peerCfg, { characterName: pgName });
  };

  const handleConnectServer = () => {
    const pgName = requireCharacterName();
    if (!pgName) return;
    const lan = serverLocalInput.trim();
    const ext = serverExternalInput.trim();
    const primary = ext || lan;
    if (!primary) return;
    connectToServerUrl(primary, pgName, {
      ...(lan ? { localUrl: lan } : {}),
      ...(ext ? { externalUrl: ext } : {}),
    });
  };

  const handleSelectMtlsCert = async () => {
    setIsSelectingMtls(true);
    try {
      const res = await selectMtlsClientCertificate(serverExternalInput.trim() || serverLocalInput.trim());
      const updated = await getMtlsCertificateStatus();
      setMtlsStatus(updated);
      if (res.selected && res.alias) {
        toast({
          title: 'Certificato mTLS (.p12) Collegato',
          description: `Alias attivo: ${res.alias}`,
        });
      } else if (res.error) {
        toast({ variant: 'destructive', title: 'Certificato mTLS', description: res.error });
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

  const getCfTargetUrl = () =>
    [serverExternalInput.trim(), serverLocalInput.trim()].find((u) => isPublicHttpsUrl(u)) || '';

  const handleAuthenticateCloudflare = async () => {
    const targetUrl = getCfTargetUrl();
    if (!targetUrl) {
      toast({
        variant: 'destructive',
        title: 'Indirizzo HTTPS pubblico mancante',
        description: 'Inserisci prima l’indirizzo Proxy (HTTPS) protetto da Cloudflare (es. https://tavolo.tuodominio.it), non un indirizzo locale LAN.',
      });
      return;
    }
    setCfAuthenticating(true);
    try {
      const res = await authenticateCloudflareAccess(targetUrl, { forceReauth: cfCookieHas });
      const st = await getCloudflareCookieStatus(targetUrl);
      setCfCookieHas(st.hasCookie);
      if (res.authenticated) {
        toast({
          title: 'Cloudflare Access Autenticato',
          description: 'Sessione OTP salvata. Premi ora Connetti al Server.',
        });
      } else if (!res.cancelled && res.error) {
        toast({ variant: 'destructive', title: 'Cloudflare Access', description: res.error });
      }
    } finally {
      setCfAuthenticating(false);
    }
  };

  const handleClearCloudflare = async () => {
    const targetUrl = getCfTargetUrl();
    await clearCloudflareAuth(targetUrl || undefined);
    setCfCookieHas(false);
    toast({ title: 'Sessione Cloudflare rimossa' });
  };

  const handleJoinNearby = async (endpointId: string) => {
    const pgName = requireCharacterName();
    if (!pgName) return;
    await joinNearbyHost(endpointId, pgName);
  };

  const handleCompletePendingJoin = () => {
    const pgName = requireCharacterName();
    if (!pgName || !pendingJoinDescriptor) return;
    executeDescriptor(pendingJoinDescriptor, pgName);
  };

  return (
    <Dialog open={isJoinDialogOpen} onOpenChange={setJoinDialogOpen}>
      <DialogContent className="sm:max-w-lg w-[95vw] max-h-[92vh] overflow-y-auto border-amber-500/30 bg-stone-950 text-stone-100 rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-headline text-xl sm:text-2xl flex items-center gap-2 text-amber-300">
            <Radio className="h-5 w-5 text-emerald-400" />
            Unisciti al Tavolo Live (Giocatore)
          </DialogTitle>
          <DialogDescription className="text-xs text-stone-400">
            Inserisci il nome del tuo PG e collegati direttamente al dispositivo o al server del tuo Dungeon Master.
          </DialogDescription>
        </DialogHeader>

        {isClientConnected ? (
          <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-950/20 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  <span className="font-headline text-base font-bold text-emerald-200">
                    Connesso al Tavolo Live
                  </span>
                </div>
                <p className="text-xs text-stone-300">
                  Campagna: <strong className="text-amber-300">{clientCampaignName || 'Attiva'}</strong>
                </p>
                {playerCharacterName && (
                  <p className="text-xs text-stone-300">
                    Personaggio (PG): <strong className="text-emerald-300">{playerCharacterName}</strong>
                  </p>
                )}
                <p className="text-xs text-stone-400">
                  Master: {clientMasterName || 'Dungeon Master'} • Canale:{' '}
                  <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-300 ml-1">
                    {clientTransport === 'android-nearby'
                      ? 'Nearby Offline'
                      : clientTransport === 'server-docker'
                        ? 'Server Docker'
                        : 'P2P Live'}{' '}
                    {clientRoomCode ? `(${clientRoomCode})` : ''}
                  </Badge>
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="destructive"
              onClick={() => void leaveLiveTable()}
              className="w-full gap-2"
            >
              <LogOut className="h-4 w-4" />
              Disconnettiti &amp; Torna ai Dati Locali
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* CAMPO OBBLIGATORIO: NOME DEL PG */}
            <div className={`p-3.5 rounded-xl border space-y-2 transition-colors ${
              charNameError
                ? 'border-rose-500/70 bg-rose-950/20'
                : 'border-amber-500/35 bg-amber-950/15'
            }`}>
              <Label
                htmlFor="join-pg-name"
                className="text-xs font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5"
              >
                <User className="h-3.5 w-3.5 text-amber-400" />
                Nome del tuo Personaggio (PG) <span className="text-rose-400">*</span>
              </Label>
              <Input
                ref={charNameRef}
                id="join-pg-name"
                placeholder="es. Tharion Swiftwind"
                value={charNameInput}
                onChange={(e) => {
                  setCharNameInput(e.target.value);
                  if (e.target.value.trim()) {
                    setCharNameError(false);
                    setPlayerCharacterName(e.target.value.trim());
                  }
                }}
                className="bg-stone-900 border-stone-700 text-sm font-medium text-stone-100"
              />
              <p className="text-[11px] text-stone-400 leading-snug">
                Obbligatorio prima di entrare: identifica il tuo PG presso il Master. Vedrai solo la tua scheda personale.
              </p>

              {pendingJoinDescriptor && (
                <div className="mt-2 p-2.5 rounded-lg border border-amber-500/50 bg-amber-950/40 space-y-2">
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      QR del Master riconosciuto! Inserisci il nome del tuo PG qui sopra e premi il pulsante sotto.
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!charNameInput.trim() || isClientConnecting}
                    onClick={handleCompletePendingJoin}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold"
                  >
                    {isClientConnecting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                    Completa Ingresso al Tavolo
                  </Button>
                </div>
              )}
            </div>

            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="w-full">
              <TabsList className="grid grid-cols-3 w-full bg-stone-900 border border-stone-800 h-auto p-1 gap-1">
                <TabsTrigger value="p2p" className="text-[11px] sm:text-xs py-2 gap-1.5 data-[state=active]:bg-emerald-950/60 data-[state=active]:text-emerald-300">
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Codice / QR</span>
                </TabsTrigger>
                <TabsTrigger value="nearby" className="text-[11px] sm:text-xs py-2 gap-1.5 data-[state=active]:bg-sky-950/60 data-[state=active]:text-sky-300">
                  <Bluetooth className="h-3.5 w-3.5" />
                  <span>Offline Vicino</span>
                </TabsTrigger>
                <TabsTrigger value="server" className="text-[11px] sm:text-xs py-2 gap-1.5 data-[state=active]:bg-amber-950/60 data-[state=active]:text-amber-300">
                  <Server className="h-3.5 w-3.5" />
                  <span>Server / Proxy</span>
                </TabsTrigger>
              </TabsList>

              {/* CANALE 1: P2P WebRTC Codice o QR */}
              <TabsContent value="p2p" className="space-y-4 pt-3">
                <div className="p-3 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-xs text-stone-300 leading-relaxed">
                  Collegamento diretto <strong>App ↔ App</strong> senza bisogno di installare server Docker. Il Master ti fornisce un <strong>Codice Tavolo casuale</strong> (es. <code className="text-emerald-300 font-mono">TAV-7K2P-9M4X-Q8WN-3R5V</code>) oppure un <strong>QR Code protetto</strong>.
                </div>

                <div className="space-y-2">
                  <Label htmlFor="p2p-room-code" className="text-xs font-semibold uppercase tracking-wider text-stone-300">
                    Codice Tavolo del Master
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="p2p-room-code"
                      placeholder="es. TAV-7K2P-9M4X-Q8WN-3R5V"
                      value={roomInput}
                      onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => e.key === 'Enter' && handleConnectP2P()}
                      className="bg-stone-900 border-stone-700 font-mono text-xs sm:text-sm tracking-wider uppercase"
                    />
                    <Button
                      type="button"
                      onClick={handleConnectP2P}
                      disabled={isClientConnecting || !roomInput.trim()}
                      className="bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold shrink-0 px-4"
                    >
                      {isClientConnecting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Entra'}
                    </Button>
                  </div>
                </div>

                {/* Scanner QR Fotocamera o Upload Screenshot */}
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => (isScanningCamera ? stopCameraScanner() : void startCameraScanner())}
                      className="gap-2 border-stone-700 hover:bg-stone-900 text-xs"
                    >
                      {isScanningCamera ? <StopCircle className="h-4 w-4 text-rose-400" /> : <Camera className="h-4 w-4 text-emerald-400" />}
                      {isScanningCamera ? 'Chiudi Fotocamera' : 'Scansiona QR con Camera'}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      asChild
                      className="gap-2 border-stone-700 hover:bg-stone-900 text-xs cursor-pointer"
                    >
                      <label>
                        <ImageUp className="h-4 w-4 text-amber-400" />
                        <span>Carica Immagine QR</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleUploadQrImage}
                          className="hidden"
                        />
                      </label>
                    </Button>
                  </div>

                  {isScanningCamera && (
                    <div className="relative rounded-xl overflow-hidden border border-emerald-500/40 bg-black aspect-video flex items-center justify-center">
                      <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                      <canvas ref={canvasRef} className="hidden" />
                      <button
                        type="button"
                        onClick={stopCameraScanner}
                        className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-stone-200 hover:text-white"
                        aria-label="Chiudi scanner"
                      >
                        <X className="h-4 w-4" />
                      </button>
                      <div className="absolute bottom-2 px-3 py-1 rounded-full bg-black/70 text-[11px] text-emerald-300">
                        Inquadra il QR Code sullo schermo del Master...
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-1 border-t border-stone-800/80">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedPeer(!showAdvancedPeer)}
                    className="text-[11px] text-stone-400 hover:text-stone-200 underline"
                  >
                    {showAdvancedPeer ? 'Nascondi server di segnalazione personalizzato' : 'Opzioni server di segnalazione P2P personalizzato'}
                  </button>
                  {showAdvancedPeer && (
                    <div className="grid grid-cols-3 gap-2 mt-2">
                      <Input
                        placeholder="Host PeerJS"
                        value={customHost}
                        onChange={(e) => setCustomHost(e.target.value)}
                        className="h-8 text-xs bg-stone-900 border-stone-800"
                      />
                      <Input
                        placeholder="Porta (443)"
                        value={customPort}
                        onChange={(e) => setCustomPort(e.target.value)}
                        className="h-8 text-xs bg-stone-900 border-stone-800"
                      />
                      <Input
                        placeholder="Path (/)"
                        value={customPath}
                        onChange={(e) => setCustomPath(e.target.value)}
                        className="h-8 text-xs bg-stone-900 border-stone-800"
                      />
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* CANALE 2: Offline Android Nearby Connections */}
              <TabsContent value="nearby" className="space-y-4 pt-3">
                <div className="p-3 rounded-lg bg-sky-950/20 border border-sky-500/30 text-xs text-stone-300 leading-relaxed space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-sky-300">
                    <Bluetooth className="h-4 w-4" />
                    <span>Connessione Diretta Android Offline (Zero Internet)</span>
                  </div>
                  <p>
                    Usa Bluetooth Low Energy + Wi-Fi Direct tramite Google Nearby Connections per collegare smartphone Android allo stesso tavolo senza Wi-Fi né dati mobili.
                  </p>
                </div>

                {!isNearbySupported && (
                  <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-500/30 text-xs text-amber-200">
                    {nearbyUnsupportedReason || 'Disponibile esclusivamente all’interno dell’App Android (APK) con plugin Nearby attivo.'}
                  </div>
                )}

                <div className="flex gap-2">
                  <Button
                    type="button"
                    onClick={() => {
                      if (!isNearbyDiscovering) {
                        const pgName = requireCharacterName();
                        if (!pgName) return;
                      }
                      void (isNearbyDiscovering ? stopNearbyDiscovery() : startNearbyDiscovery());
                    }}
                    disabled={!isNearbySupported}
                    className="w-full gap-2 bg-sky-600 hover:bg-sky-500 text-stone-950 font-bold"
                  >
                    {isNearbyDiscovering ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Ricerca Tavoli Master Vicini in corso... (Ferma)
                      </>
                    ) : (
                      <>
                        <Wifi className="h-4 w-4" />
                        Cerca Tavoli Android nelle Vicinanze
                      </>
                    )}
                  </Button>
                </div>

                <div className="space-y-2">
                  {discoveredNearbyHosts.length === 0 ? (
                    <div className="p-6 border border-dashed border-stone-800 rounded-xl text-center text-xs text-stone-400">
                      <Smartphone className="h-7 w-7 mx-auto mb-2 opacity-40" />
                      {isNearbyDiscovering
                        ? 'Assicurati che il Master abbia attivato "Trasmetti Offline (Nearby)" dal suo pannello Dispositivi Live.'
                        : 'Premi "Cerca Tavoli Android nelle Vicinanze" per rilevare il dispositivo del Master.'}
                    </div>
                  ) : (
                    discoveredNearbyHosts.map((host) => (
                      <div
                        key={host.endpointId}
                        className="p-3 rounded-lg border border-sky-500/40 bg-sky-950/20 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-sky-200 truncate">{host.endpointName}</p>
                          <p className="text-[10px] font-mono text-stone-400">ID: {host.endpointId}</p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isClientConnecting}
                          onClick={() => void handleJoinNearby(host.endpointId)}
                          className="bg-sky-500 hover:bg-sky-400 text-stone-950 font-bold shrink-0"
                        >
                          {isClientConnecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Connetti'}
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </TabsContent>

              {/* CANALE 3: Server LAN & Proxy (HTTPS) */}
              <TabsContent value="server" className="space-y-4 pt-3">
                <div className="p-3 rounded-lg bg-amber-950/20 border border-amber-500/30 text-xs text-stone-300 leading-relaxed space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300">
                    <Globe className="h-4 w-4" />
                    <span>Connessione Perenne LAN &amp; Proxy (HTTPS)</span>
                  </div>
                  <p>
                    Inserisci gli indirizzi o scansiona il QR dal pannello <strong>Codice / QR</strong>: l&apos;app memorizza entrambi gli indirizzi, prova prima il Wi-Fi locale e passa automaticamente al Proxy (HTTPS) quando sei fuori casa.
                  </p>
                  {isStandaloneMobileRuntime() && (
                    <p className="text-[11px] text-amber-200/90 pt-0.5">
                      Il collegamento rimane attivo al riavvio dell&apos;app fino a disconnessione manuale.
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="docker-server-local-url" className="text-xs font-semibold uppercase tracking-wider text-stone-300">
                      Indirizzo Locale (LAN / Wi-Fi)
                    </Label>
                    <Input
                      id="docker-server-local-url"
                      placeholder="es. http://192.168.1.50:3000"
                      value={serverLocalInput}
                      onChange={(e) => setServerLocalInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleConnectServer()}
                      className="bg-stone-900 border-stone-700 text-xs font-mono"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="docker-server-external-url" className="text-xs font-semibold uppercase tracking-wider text-stone-300">
                      Indirizzo Internet — Proxy (HTTPS)
                    </Label>
                    <Input
                      id="docker-server-external-url"
                      placeholder="es. https://tavolo.tuodominio.it"
                      value={serverExternalInput}
                      onChange={(e) => setServerExternalInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleConnectServer()}
                      className="bg-stone-900 border-stone-700 text-xs font-mono"
                    />
                  </div>

                  {isCapacitorApp && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-stone-900/70 border border-stone-800 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <ShieldCheck className={`h-4 w-4 shrink-0 ${mtlsStatus.hasAlias ? 'text-emerald-400' : 'text-amber-400'}`} />
                          <span className="text-stone-300 truncate">
                            {mtlsStatus.hasAlias
                              ? `mTLS (.p12): ${mtlsStatus.alias}`
                              : 'Proxy (HTTPS) mTLS (.p12): opzionale'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isSelectingMtls}
                            onClick={() => void handleSelectMtlsCert()}
                            className="h-7 text-[11px] gap-1 border-amber-500/40 text-amber-200"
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

                      <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Globe className={`h-4 w-4 shrink-0 ${cfCookieHas || (cfServiceId && cfServiceSecret) ? 'text-emerald-400' : 'text-amber-400'}`} />
                            <span className="text-stone-300 truncate">
                              Cloudflare Access (OTP):{' '}
                              <strong className={cfCookieHas ? 'text-emerald-300' : 'text-stone-400'}>
                                {cfCookieHas ? 'Autenticato' : 'Non autenticato'}
                              </strong>
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={cfAuthenticating || !getCfTargetUrl()}
                              onClick={() => void handleAuthenticateCloudflare()}
                              className="h-7 text-[11px] gap-1 border-amber-500/40 text-amber-200"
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
                          Opzionale: Cloudflare Service Token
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

                  <Button
                    type="button"
                    onClick={handleConnectServer}
                    disabled={(!serverLocalInput.trim() && !serverExternalInput.trim()) || isClientConnecting}
                    className="w-full bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold gap-2"
                  >
                    {isClientConnecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Server className="h-4 w-4" />}
                    <span>Connetti al Server (Perenne LAN → Proxy (HTTPS))</span>
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
