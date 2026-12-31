'use client';

import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Camera,
  CheckCircle2,
  ChevronDown,
  CloudCog,
  Copy,
  Eye,
  EyeOff,
  Globe,
  ImageUp,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  StopCircle,
  Trash2,
  X,
} from 'lucide-react';
import { decodeQrFromImageFile, decodeQrFromVideoFrame } from '@/lib/live-sync/qr-utils';
import {
  getMasterServerSyncConfig,
  parseServerSyncPairingInput,
  saveMasterServerSyncConfig,
  syncMasterWithServer,
  type MasterServerSyncConfig,
  type MasterServerSyncDirection,
  type MasterServerSyncProgress,
  type MasterServerSyncResult,
} from '@/lib/platform/mobile-sync';
import { isCapacitorNative, isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import { getSyncPairingInfoAction } from '@/lib/platform/client-actions';
import {
  authenticateCloudflareAccess,
  clearCloudflareAuth,
  clearMtlsClientCertificate,
  getCloudflareCookieStatus,
  getCloudflareServiceToken,
  getMtlsCertificateStatus,
  isPrivateLanOrLocalUrl,
  isPublicHttpsUrl,
  saveCloudflareServiceToken,
  selectMtlsClientCertificate,
  type MtlsCertStatus,
} from '@/lib/platform/http-client';
import { useToast } from '@/hooks/use-toast';

export function MasterServerSyncDialog() {
  const [isOpen, setIsOpen] = useState(false);
  const { toast } = useToast();
  const isCapacitorApp = isCapacitorNative();
  const isMobileRuntime = isStandaloneMobileRuntime();

  const [syncCfg, setSyncCfg] = useState<MasterServerSyncConfig>(() => getMasterServerSyncConfig());
  const [localUrlInput, setLocalUrlInput] = useState('');
  const [externalUrlInput, setExternalUrlInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [syncApiKeys, setSyncApiKeys] = useState(false);
  const [detectedLanUrls, setDetectedLanUrls] = useState<string[]>([]);
  const [detectedServerPort, setDetectedServerPort] = useState<string>('');

  // Remote Auth: Cloudflare Access (OTP + Service Token) & mTLS (.p12)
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

  // QR Code generated for Server Mode
  const [serverQrDataUrl, setServerQrDataUrl] = useState<string>('');
  const [showSyncToken, setShowSyncToken] = useState(false);

  // Sync Progress State
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStepText, setSyncStepText] = useState('');
  const [syncProgress, setSyncProgress] = useState<MasterServerSyncProgress | null>(null);
  const [syncResult, setSyncResult] = useState<MasterServerSyncResult | null>(null);
  const [lastDirection, setLastDirection] = useState<MasterServerSyncDirection>('pull');

  // Camera QR Scanner state
  const [isScanning, setIsScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const getTargetRemoteUrl = (preferredUrl?: string) => {
    const cleanPreferred = (preferredUrl || '').trim();
    if (cleanPreferred && isPublicHttpsUrl(cleanPreferred)) return cleanPreferred;
    const ext = externalUrlInput.trim();
    if (ext && isPublicHttpsUrl(ext)) return ext;
    const loc = localUrlInput.trim();
    if (loc && isPublicHttpsUrl(loc)) return loc;
    return '';
  };

  const refreshAuthStatuses = (targetUrl?: string) => {
    if (!isCapacitorApp) return;
    void getMtlsCertificateStatus().then(setMtlsStatus).catch(() => {});
    const resolved = getTargetRemoteUrl(targetUrl);
    if (resolved) {
      void getCloudflareCookieStatus(resolved).then((st) => setCfCookieHas(st.hasCookie)).catch(() => {});
    } else {
      setCfCookieHas(false);
    }
  };

  useEffect(() => {
    const handleOpen = () => {
      const cfg = getMasterServerSyncConfig();
      setSyncCfg(cfg);
      const nextLocal =
        cfg.localUrl || (!isCapacitorApp && !isMobileRuntime && typeof window !== 'undefined' ? window.location.origin : '');
      const nextExternal = cfg.externalUrl || '';
      setLocalUrlInput(nextLocal);
      setExternalUrlInput(nextExternal);
      setTokenInput(cfg.syncToken || '');
      setSyncApiKeys(Boolean(cfg.syncApiKeys));
      const st = getCloudflareServiceToken();
      setCfServiceId(st.clientId);
      setCfServiceSecret(st.clientSecret);
      setSyncResult(null);
      setIsOpen(true);

      if (!isCapacitorApp && !isMobileRuntime) {
        void getSyncPairingInfoAction()
          .then((res: any) => {
            if (!res?.success || !res.data) return;
            const origin = typeof window !== 'undefined' ? window.location.origin : '';
            const isPrivateOrigin =
              /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|[^/]+\.local(?::|$))/i.test(origin) &&
              !/^https?:\/\/172\.17\./i.test(origin);
            const serverList: string[] = Array.isArray(res.data.detectedLanUrls)
              ? res.data.detectedLanUrls
              : [];
            const lanList = isPrivateOrigin && !serverList.includes(origin)
              ? [origin, ...serverList]
              : serverList;
            setDetectedLanUrls(lanList);
            setDetectedServerPort(String(res.data.effectivePort || res.data.containerPort || '').trim());

            const serverLocal = String(res.data.localUrl || '').trim();
            const isBridge = /^https?:\/\/172\.17\./i.test(serverLocal);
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
            const resolvedLocal = originHasNewerPort
              ? origin
              : (!isBridge && serverLocal) || (isPrivateOrigin ? origin : '') || lanList[0] || '';
            const rawExternal = String(res.data.externalUrl || '').trim();
            const resolvedExternal =
              (isPublicHttpsUrl(rawExternal) ? rawExternal : '') ||
              (isPublicHttpsUrl(origin) ? origin : '');
            const tok = String(res.data.syncToken || res.data.token || '').trim();

            if (resolvedLocal) setLocalUrlInput(resolvedLocal);
            if (resolvedExternal) setExternalUrlInput(resolvedExternal);
            if (tok) setTokenInput(tok);
          })
          .catch(() => {});
      }

      if (isCapacitorApp) {
        void getMtlsCertificateStatus().then(setMtlsStatus).catch(() => {});
        const target = [nextExternal.trim(), nextLocal.trim()].find((u) => isPublicHttpsUrl(u)) || '';
        if (target) {
          void getCloudflareCookieStatus(target).then((res) => setCfCookieHas(res.hasCookie)).catch(() => {});
        } else {
          setCfCookieHas(false);
        }
      }
    };

    window.addEventListener('dnd-open-master-sync-dialog', handleOpen);
    return () => {
      window.removeEventListener('dnd-open-master-sync-dialog', handleOpen);
    };
  }, [isCapacitorApp, isMobileRuntime]);

  useEffect(() => {
    if (!isOpen || !isCapacitorApp) return;
    const target = [externalUrlInput.trim(), localUrlInput.trim()].find((u) => isPublicHttpsUrl(u)) || '';
    if (target) {
      void getCloudflareCookieStatus(target).then((st) => setCfCookieHas(st.hasCookie)).catch(() => {});
    } else {
      setCfCookieHas(false);
    }
  }, [isOpen, isCapacitorApp, externalUrlInput, localUrlInput]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isCapacitorApp) return;
    const onCfChanged = () => {
      const target = [externalUrlInput.trim(), localUrlInput.trim()].find((u) => isPublicHttpsUrl(u)) || '';
      if (target) {
        void getCloudflareCookieStatus(target).then((st) => setCfCookieHas(st.hasCookie)).catch(() => {});
      }
    };
    window.addEventListener('dnd-cloudflare-auth-changed', onCfChanged);
    return () => window.removeEventListener('dnd-cloudflare-auth-changed', onCfChanged);
  }, [isCapacitorApp, externalUrlInput, localUrlInput]);

  // Generate QR code for server pairing (Server/Web only)
  useEffect(() => {
    if (!isOpen || isCapacitorApp || isMobileRuntime || typeof window === 'undefined') {
      if (isCapacitorApp || isMobileRuntime) {
        setServerQrDataUrl('');
      }
      return;
    }
    const origin = window.location.origin;
    const publicOrigin = isPublicHttpsUrl(origin) ? origin : '';
    const resolvedExt = isPublicHttpsUrl(externalUrlInput.trim()) ? externalUrlInput.trim() : publicOrigin;
    const payload = JSON.stringify({
      serverUrl: localUrlInput.trim() || resolvedExt || origin,
      localUrl: localUrlInput.trim() || (isPrivateLanOrLocalUrl(origin) ? origin : ''),
      externalUrl: resolvedExt,
      syncToken: tokenInput.trim(),
    });
    if (!tokenInput.trim()) {
      setServerQrDataUrl('');
      return;
    }
    QRCode.toDataURL(payload, { width: 280, margin: 2, color: { dark: '#000000ff', light: '#ffffffff' } }, (err, url) => {
      if (!err && url) {
        setServerQrDataUrl(url);
      }
    });
  }, [isOpen, isCapacitorApp, isMobileRuntime, localUrlInput, externalUrlInput, tokenInput]);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const t of streamRef.current.getTracks()) t.stop();
      streamRef.current = null;
    }
    setIsScanning(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
    }
  }, [isOpen]);

  const applyPairingPayload = (raw: string): boolean => {
    const parsed = parseServerSyncPairingInput(raw);
    if (!parsed) return false;
    const next = saveMasterServerSyncConfig({
      serverUrl: parsed.serverUrl,
      localUrl: parsed.localUrl,
      externalUrl: parsed.externalUrl,
      syncToken: parsed.syncToken,
      autoSync: false,
    });
    setSyncCfg(next);
    setLocalUrlInput(next.localUrl || '');
    setExternalUrlInput(next.externalUrl || '');
    setTokenInput(next.syncToken || '');
    stopCamera();
    refreshAuthStatuses(next.externalUrl || next.localUrl);
    toast({
      title: 'QR Master Scansionato con Successo!',
      description: `Configurato per LAN (${next.localUrl || 'N/D'}) e Proxy (${next.externalUrl || 'N/D'}). Premi "Scarica dal Server (Pull)" per iniziare; poi la sync diventerà bidirezionale.`,
    });
    return true;
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast({ variant: 'destructive', title: 'Fotocamera non disponibile' });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setIsScanning(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
        const loop = () => {
          if (!videoRef.current || !canvasRef.current) return;
          const decoded = decodeQrFromVideoFrame(videoRef.current, canvasRef.current);
          if (decoded && applyPairingPayload(decoded)) return;
          rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      });
    } catch (err: any) {
      stopCamera();
      toast({ variant: 'destructive', title: 'Accesso fotocamera negato', description: err?.message });
    }
  };

  const handleUploadQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded || !applyPairingPayload(decoded)) {
        toast({
          variant: 'destructive',
          title: 'QR non valido',
          description: 'Impossibile leggere il QR Code di sincronizzazione Master.',
        });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Errore lettura immagine', description: err?.message });
    }
  };

  const handleSelectMtlsCert = async (preferredUrl?: string) => {
    setIsSelectingMtls(true);
    try {
      const targetUrl = getTargetRemoteUrl(preferredUrl);
      const res = await selectMtlsClientCertificate(targetUrl);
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

  const handleAuthenticateCloudflare = async (preferredUrl?: string) => {
    const targetUrl = getTargetRemoteUrl(preferredUrl);
    if (!targetUrl) {
      toast({
        variant: 'destructive',
        title: 'Indirizzo HTTPS pubblico mancante',
        description: 'Inserisci prima l’indirizzo Proxy (HTTPS) protetto da Cloudflare (es. https://cronache.tuodominio.it), non un IP locale 192.168.x.x.',
      });
      return;
    }
    setCfAuthenticating(true);
    try {
      const shouldForce = cfCookieHas || Boolean(syncResult && !syncResult.success);
      const res = await authenticateCloudflareAccess(targetUrl, { forceReauth: shouldForce });
      const st = await getCloudflareCookieStatus(targetUrl);
      setCfCookieHas(st.hasCookie);
      if (res.authenticated) {
        toast({
          title: 'Cloudflare Access Autenticato',
          description: `Sessione OTP salvata per ${targetUrl}. Premi ora Riprova o avvia la sincronizzazione.`,
        });
      } else if (!res.cancelled && res.error) {
        toast({ variant: 'destructive', title: 'Cloudflare Access', description: res.error });
      }
    } finally {
      setCfAuthenticating(false);
    }
  };

  const handleClearCloudflare = async () => {
    const targetUrl = getTargetRemoteUrl();
    await clearCloudflareAuth(targetUrl || undefined);
    setCfCookieHas(false);
    toast({ title: 'Sessione Cloudflare rimossa' });
  };

  const renderRemoteSecurityControls = (preferredUrl?: string, compact = false) => {
    const targetUrl = getTargetRemoteUrl(preferredUrl);
    return (
      <div className={compact ? 'space-y-2' : 'space-y-2 pt-2 border-t border-violet-500/20'}>
        {!compact && (
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
            <span>Accesso Remoto (Cloudflare &amp; Certificato .p12)</span>
          </div>
        )}

        {isCapacitorApp && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-stone-900/70 border border-stone-800 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className={`h-4 w-4 shrink-0 ${mtlsStatus.hasAlias ? 'text-emerald-400' : 'text-amber-400'}`} />
              <span className="text-stone-300 truncate">
                {mtlsStatus.hasAlias
                  ? `mTLS (.p12): ${mtlsStatus.alias}`
                  : 'Certificato mTLS (.p12): opzionale'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isSelectingMtls}
                onClick={() => void handleSelectMtlsCert(preferredUrl)}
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
        )}

        <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800 text-xs space-y-2">
          {isCapacitorApp ? (
            <div className="space-y-1.5">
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
                    disabled={cfAuthenticating || !targetUrl}
                    onClick={() => void handleAuthenticateCloudflare(preferredUrl)}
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
              {targetUrl ? (
                <p className="text-[10px] font-mono text-stone-400 truncate">
                  Target OTP: {targetUrl}
                </p>
              ) : (
                <p className="text-[10px] text-amber-300 leading-snug">
                  Inserisci prima un URL Internet HTTPS pubblico (es. https://cronache.tuodominio.it) per usare Cloudflare Access OTP.
                </p>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[11px] text-stone-400">
              <Globe className="h-3.5 w-3.5 text-amber-400 shrink-0" />
              <span>
                Il login OTP email e il certificato <strong>.p12</strong> sono attivi nell&apos;app Android. Su browser puoi usare il <strong>Service Token</strong> qui sotto.
              </span>
            </div>
          )}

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
    );
  };

  const handleRunSyncAction = async (direction: MasterServerSyncDirection) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('dnd_api_key_tutorial_shown_v2', 'true');
    }

    const nextConfig = saveMasterServerSyncConfig({
      localUrl: localUrlInput.trim(),
      externalUrl: externalUrlInput.trim(),
      syncToken: tokenInput.trim(),
      syncApiKeys,
    });
    setSyncCfg(nextConfig);
    setLocalUrlInput(nextConfig.localUrl || '');
    setExternalUrlInput(nextConfig.externalUrl || '');
    setLastDirection(direction);

    setIsSyncing(true);
    setSyncResult(null);
    setSyncStepText('Connessione al server e verifica credenziali in corso...');
    setSyncProgress({
      percent: 4,
      phase: 'connecting',
      label: 'Connessione al server in corso...',
      detail: 'Verifica credenziali e canale attivo',
    });

    try {
      const res = await syncMasterWithServer(direction, {
        localUrl: nextConfig.localUrl,
        externalUrl: nextConfig.externalUrl,
        syncToken: nextConfig.syncToken,
        includeApiKeys: syncApiKeys,
        onProgress: (p) => {
          setSyncProgress(p);
          setSyncStepText(p.detail ? `${p.label} — ${p.detail}` : p.label);
        },
      });
      setSyncCfg(getMasterServerSyncConfig());
      setSyncResult(res);
      if (res.success) {
        toast({
          title: 'Sincronizzazione Master Completata!',
          description:
            direction === 'pull'
              ? `${res.summary} Sync automatica bidirezionale ora attiva.`
              : res.summary,
        });
      } else {
        toast({ variant: 'destructive', title: 'Errore Sincronizzazione', description: res.error || res.summary });
      }
    } catch (err: any) {
      setSyncResult({
        success: false,
        direction,
        assetsUploaded: 0,
        assetsDownloaded: 0,
        recordsInserted: 0,
        recordsUpdated: 0,
        summary: err?.message || 'Errore imprevisto.',
        error: err?.message || 'Errore imprevisto.',
      });
      toast({ variant: 'destructive', title: 'Errore', description: err?.message });
    } finally {
      setIsSyncing(false);
      setSyncStepText('');
      setSyncProgress(null);
    }
  };

  const needsCloudflareAuth =
    Boolean(syncResult && !syncResult.success) &&
    (Boolean(syncResult?.cloudflareAuthRequired) ||
      /cloudflare access|codice otp|service token|mtls|certificat/i.test(`${syncResult?.error || ''} ${syncResult?.summary || ''}`));

  const isHtmlOrOmvMismatch =
    Boolean(syncResult && !syncResult.success) &&
    /pagina html|openmediavault|porta corretta/i.test(`${syncResult?.error || ''} ${syncResult?.summary || ''}`);

  const isTokenMismatch =
    Boolean(syncResult && !syncResult.success) &&
    /token di sincronizzazione non valido|rigenerato sul server|non riesce a leggere o salvare il token/i.test(
      `${syncResult?.error || ''} ${syncResult?.summary || ''}`
    );

  const isClientSyncOnly = isCapacitorApp || isMobileRuntime;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-2xl w-[95vw] max-h-[92vh] overflow-y-auto border-violet-500/40 bg-stone-950 text-stone-100 rounded-2xl">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="font-headline text-lg sm:text-2xl flex items-center gap-2 text-violet-300 leading-tight">
            <CloudCog className="h-5 w-5 sm:h-6 sm:w-6 text-violet-400 shrink-0" />
            <span>Centro Sincronizzazione Master &amp; Server</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-stone-400">
            {isClientSyncOnly
              ? 'Scansiona il QR della Sezione 4 del Server oppure inserisci indirizzi e Token per sincronizzare campagne e dati.'
              : 'Mostra il QR code del server per collegare i dispositivi Android, oppure scansiona il QR del server master per sincronizzare campagne e dati.'}
          </DialogDescription>
        </DialogHeader>

        {isSyncing ? (
          <div className="p-6 sm:p-8 space-y-5 text-center">
            <Loader2 className="h-11 w-11 animate-spin text-violet-400 mx-auto" />
            <div className="space-y-1.5">
              <h3 className="font-headline text-lg font-bold text-violet-200">
                {syncProgress?.label || 'Sincronizzazione in Corso...'}
              </h3>
              <p className="text-xs text-stone-300 font-mono truncate">
                {syncProgress?.detail || syncStepText}
              </p>
            </div>
            <div className="space-y-1.5 text-left">
              <div className="flex items-center justify-between text-[11px] font-semibold text-violet-200">
                <span>
                  {syncProgress?.total
                    ? `File ${syncProgress.current ?? 0} di ${syncProgress.total}`
                    : 'Trasferimento dati'}
                </span>
                <span className="font-mono text-emerald-300">{syncProgress?.percent ?? 5}%</span>
              </div>
              <Progress
                value={syncProgress?.percent ?? 5}
                className="h-3 bg-stone-900 border border-violet-500/30 [&>div]:bg-gradient-to-r [&>div]:from-violet-500 [&>div]:to-emerald-400 [&>div]:duration-300"
              />
            </div>
          </div>
        ) : syncResult ? (
          <div className="p-5 rounded-xl border border-violet-500/40 bg-violet-950/20 space-y-4">
            <div className="flex items-start gap-3">
              {syncResult.success ? (
                <CheckCircle2 className="h-8 w-8 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <ShieldCheck className="h-8 w-8 text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 space-y-1">
                <h3 className="font-headline text-base font-bold text-stone-100">
                  {syncResult.success ? 'Sincronizzazione Riuscita!' : 'Sincronizzazione Fallita'}
                </h3>
                <p className="text-xs text-stone-300 leading-relaxed">{syncResult.summary}</p>
              </div>
            </div>

            {syncResult.success && (
              <div className="space-y-2 pt-2 border-t border-stone-800">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded bg-stone-900/60 border border-stone-800">
                    <span className="text-stone-400 block text-[10px]">Record Aggiornati</span>
                    <strong className="text-emerald-300">+{syncResult.recordsInserted} ins / {syncResult.recordsUpdated} agg</strong>
                  </div>
                  <div className="p-2 rounded bg-stone-900/60 border border-stone-800">
                    <span className="text-stone-400 block text-[10px]">Immagini / Asset</span>
                    <strong className="text-amber-300">↓ {syncResult.assetsDownloaded} scaricate</strong>
                  </div>
                </div>
                {typeof syncResult.apiKeysSynced === 'number' && syncResult.apiKeysSynced > 0 && (
                  <div className="p-2 rounded bg-stone-900/60 border border-violet-500/30 flex items-center justify-between gap-2 text-xs">
                    <span className="text-stone-300 flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                      Chiavi API Gemini sincronizzate
                    </span>
                    <strong className="text-violet-300">
                      {syncResult.apiKeysSynced} slot
                    </strong>
                  </div>
                )}
                {syncResult.direction === 'pull' && (
                  <div className="p-2 rounded bg-emerald-950/30 border border-emerald-500/30 text-[11px] text-emerald-200">
                    <strong>Sync Perenne Bidirezionale attiva:</strong> d&apos;ora in poi le modifiche tra Android e Server si sincronizzeranno automaticamente.
                  </div>
                )}
              </div>
            )}

            {isHtmlOrOmvMismatch && (
              <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-500/40 text-[11px] text-amber-200 space-y-1">
                <p className="font-semibold">Controlla porta e destinazione del server:</p>
                <p className="text-amber-100/90 leading-relaxed">
                  1) In <strong>URL Locale (LAN)</strong> inserisci la porta dell&apos;app (es. <span className="font-mono">http://192.168.1.120:3000</span>).<br />
                  2) Nel <strong>Tunnel Cloudflare / Reverse Proxy</strong> verifica che il dominio HTTPS punti a <span className="font-mono">:3000</span> e non a OpenMediaVault (<span className="font-mono">:80</span>).
                </p>
              </div>
            )}

            {isTokenMismatch && (
              <div className="p-3 rounded-lg bg-rose-950/35 border border-rose-500/40 text-[11px] text-rose-100 space-y-1">
                <p className="font-semibold">Come risolvere l&apos;errore di Token:</p>
                <p className="text-rose-100/90 leading-relaxed">
                  1) Torna alla configurazione, tocca l&apos;icona occhio sul campo <strong>Token Segreto</strong> e confrontalo con quello mostrato nella <strong>Sezione 4 del Server</strong>.<br />
                  2) Se il token continua a fallire anche dopo averlo rigenerato, verifica che nel container Docker la cartella dati (<span className="font-mono">/app/data</span>) abbia permessi di scrittura.
                </p>
              </div>
            )}

            {needsCloudflareAuth && (
              <div className="pt-2 border-t border-stone-800 space-y-2">
                {renderRemoteSecurityControls(syncResult.cloudflareAuthUrl, true)}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              {!syncResult.success && (
                <Button
                  type="button"
                  onClick={() => void handleRunSyncAction(lastDirection)}
                  disabled={!tokenInput.trim()}
                  className="flex-1 bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold gap-1.5"
                >
                  <RefreshCw className="h-4 w-4" />
                  Riprova Sincronizzazione
                </Button>
              )}
              <Button
                type="button"
                variant={syncResult.success ? 'default' : 'outline'}
                onClick={() => setSyncResult(null)}
                className={
                  syncResult.success
                    ? 'w-full bg-violet-600 hover:bg-violet-500 text-stone-950 font-bold'
                    : 'flex-1 border-violet-500/40 text-violet-200 hover:bg-violet-900/30 font-semibold'
                }
              >
                {syncResult.success ? 'Chiudi & Torna alla Gestione' : 'Torna alla Configurazione'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* GRIGLIA DOPPIA su Server/Web | COLONNA UNICA su App Android */}
            <div className={isClientSyncOnly ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
              
              {/* COLONNA 1: QR CODE CREATO DAL SERVER (solo Server/Web) */}
              {!isClientSyncOnly && (
                <div className="p-4 rounded-xl border border-violet-500/30 bg-violet-950/15 flex flex-col items-center text-center space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
                    <QrCode className="h-4 w-4 text-violet-400" />
                    QR Code del Server (Mostra ad Android)
                  </div>
                  <p className="text-[11px] text-stone-400 leading-tight">
                    Inquadra questo QR con l&apos;app Android per sincronizzare automaticamente istantaneamente dati e immagini.
                  </p>

                  <div className="p-3 bg-white rounded-xl shadow-lg inline-block my-1">
                    {serverQrDataUrl ? (
                      <img src={serverQrDataUrl} alt="Server QR Pairing" className="w-40 h-40 object-contain mx-auto" />
                    ) : (
                      <div className="w-40 h-40 flex items-center justify-center text-stone-600 text-[11px] px-2 text-center leading-snug">
                        {tokenInput.trim() ? (
                          <Loader2 className="h-6 w-6 animate-spin text-violet-600" />
                        ) : (
                          'Attendi il caricamento del Token dal Server o inseriscilo qui accanto per generare il QR.'
                        )}
                      </div>
                    )}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const origin = typeof window !== 'undefined' ? window.location.origin : '';
                      const publicOrigin = origin && !isPrivateLanOrLocalUrl(origin) ? origin : '';
                      const pairingString = JSON.stringify({
                        serverUrl: localUrlInput.trim() || externalUrlInput.trim() || origin,
                        localUrl: localUrlInput.trim() || (origin && isPrivateLanOrLocalUrl(origin) ? origin : ''),
                        externalUrl: externalUrlInput.trim() || publicOrigin,
                        syncToken: tokenInput.trim(),
                      });
                      navigator.clipboard.writeText(pairingString);
                      toast({ title: 'Dati di accoppiamento copiati negli appunti!' });
                    }}
                    className="gap-1.5 text-xs border-violet-500/30 hover:bg-violet-900/40 text-violet-200 w-full"
                  >
                    <Copy className="h-3.5 w-3.5 text-violet-400" />
                    Copia Stringa Accoppiamento
                  </Button>
                </div>
              )}

              {/* COLONNA 2: SCANSIONE QR & CONFIGURAZIONE */}
              <div className="p-4 rounded-xl border border-violet-500/30 bg-violet-950/15 flex flex-col justify-between space-y-3">
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
                    <Camera className="h-4 w-4 text-violet-400" />
                    Scansiona QR o Configura
                  </div>
                  <p className="text-[11px] text-stone-400 leading-tight">
                    Usa la fotocamera o carica un'immagine QR per collegarti al server principale.
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => (isScanning ? stopCamera() : void startCamera())}
                      className="gap-1.5 border-stone-700 hover:bg-stone-900 text-xs"
                    >
                      {isScanning ? <StopCircle className="h-3.5 w-3.5 text-rose-400" /> : <Camera className="h-3.5 w-3.5 text-violet-400" />}
                      {isScanning ? 'Chiudi' : 'Scansiona'}
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      asChild
                      className="gap-1.5 border-stone-700 hover:bg-stone-900 text-xs cursor-pointer"
                    >
                      <label>
                        <ImageUp className="h-3.5 w-3.5 text-amber-400" />
                        <span>Carica QR</span>
                        <input type="file" accept="image/*" onChange={handleUploadQr} className="hidden" />
                      </label>
                    </Button>
                  </div>

                  {isScanning && (
                    <div className="relative rounded-xl overflow-hidden border border-violet-500/40 bg-black aspect-video flex items-center justify-center">
                      <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                      <canvas ref={canvasRef} className="hidden" />
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-stone-200 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-2 border-t border-violet-500/20 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="master-local-url" className="text-[11px] text-stone-300 font-medium">
                        URL Locale (LAN / Wi-Fi)
                      </Label>
                      {detectedServerPort && (
                        <span className="text-[10px] font-mono text-emerald-300">
                          Porta: :{detectedServerPort}
                        </span>
                      )}
                    </div>
                    <Input
                      id="master-local-url"
                      placeholder="http://192.168.1.50:3000"
                      value={localUrlInput}
                      onChange={(e) => setLocalUrlInput(e.target.value)}
                      className="bg-stone-900 border-stone-700 h-8 text-xs font-mono text-stone-100"
                    />
                    {detectedLanUrls.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {detectedLanUrls.map((lanUrl) => (
                          <button
                            key={lanUrl}
                            type="button"
                            onClick={() => setLocalUrlInput(lanUrl)}
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border transition-colors ${
                              localUrlInput.trim() === lanUrl
                                ? 'border-violet-400 bg-violet-950/60 text-violet-200'
                                : 'border-stone-700 bg-stone-900/70 text-stone-300 hover:border-violet-500/50'
                            }`}
                          >
                            {lanUrl}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="master-external-url" className="text-[11px] text-stone-300 font-medium">
                      URL Internet — Proxy (HTTPS)
                    </Label>
                    <Input
                      id="master-external-url"
                      placeholder="https://chronicle.tuodominio.it"
                      value={externalUrlInput}
                      onChange={(e) => setExternalUrlInput(e.target.value)}
                      className="bg-stone-900 border-stone-700 h-8 text-xs font-mono text-stone-100"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="master-sync-token" className="text-[11px] text-stone-300 font-medium">
                      Token Segreto
                    </Label>
                    <div className="relative">
                      <Input
                        id="master-sync-token"
                        type={showSyncToken ? 'text' : 'password'}
                        placeholder="Token di sincronizzazione"
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        className="bg-stone-900 border-stone-700 h-8 pr-9 text-xs font-mono text-stone-100"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSyncToken((prev) => !prev)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-100"
                        title={showSyncToken ? 'Nascondi token' : 'Mostra token'}
                      >
                        {showSyncToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>

              </div>

            </div>

            {/* Sicurezza remota: Cloudflare Access (OTP + Service Token) & Certificato mTLS (.p12) */}
            {renderRemoteSecurityControls()}

            {/* Opzione opt-in: sincronizzazione chiavi API Gemini dal server al dispositivo */}
            <div className="p-3 rounded-xl border border-violet-500/30 bg-stone-900/70 flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <Label
                  htmlFor="sync-gemini-api-keys"
                  className="text-xs font-semibold text-stone-100 flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5 text-violet-400 shrink-0" />
                  <span>Includi chiavi API Google Gemini (Server → Android)</span>
                </Label>
                <p className="text-[11px] text-stone-400 leading-snug">
                  Trasferisce le chiavi configurate sul server nell&apos;archivio locale di questo dispositivo solo con <strong>Pull</strong> o <strong>Bidirezionale</strong>, protetto dal Token di Sincronizzazione. Consigliato su LAN fidata o Proxy HTTPS.
                </p>
              </div>
              <Switch
                id="sync-gemini-api-keys"
                checked={syncApiKeys}
                onCheckedChange={(checked) => {
                  setSyncApiKeys(checked);
                  const updated = saveMasterServerSyncConfig({ syncApiKeys: checked });
                  setSyncCfg(updated);
                }}
                className="shrink-0 mt-0.5"
              />
            </div>

            {/* Pulsanti di Sincronizzazione in fondo */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-stone-800">
              <Button
                type="button"
                onClick={() => void handleRunSyncAction('pull')}
                disabled={!tokenInput.trim()}
                className="bg-violet-600 hover:bg-violet-500 text-stone-950 font-bold text-xs gap-1.5 h-10"
              >
                <ArrowDownToLine className="h-4 w-4" />
                Scarica dal Server (Pull)
              </Button>

              <Button
                type="button"
                onClick={() => void handleRunSyncAction('push')}
                disabled={!tokenInput.trim()}
                className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs gap-1.5 h-10"
              >
                <ArrowUpFromLine className="h-4 w-4" />
                Invia al Server (Push)
              </Button>

              <Button
                type="button"
                onClick={() => void handleRunSyncAction('bidirectional')}
                disabled={!tokenInput.trim()}
                className="bg-emerald-600 hover:bg-emerald-500 text-stone-950 font-bold text-xs gap-1.5 h-10"
              >
                <RefreshCw className="h-4 w-4" />
                Sincronizza Bidirezionale
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
