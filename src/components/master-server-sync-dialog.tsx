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
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Camera,
  CheckCircle2,
  CloudCog,
  Copy,
  Globe,
  ImageUp,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  Server,
  ShieldCheck,
  StopCircle,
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
  type MasterServerSyncResult,
} from '@/lib/platform/mobile-sync';
import { useToast } from '@/hooks/use-toast';

export function MasterServerSyncDialog() {
  const [isOpen, setIsOpen] = useState(false);
  const { toast } = useToast();

  const [syncCfg, setSyncCfg] = useState<MasterServerSyncConfig>(() => getMasterServerSyncConfig());
  const [localUrlInput, setLocalUrlInput] = useState('');
  const [externalUrlInput, setExternalUrlInput] = useState('');
  const [tokenInput, setTokenInput] = useState('');

  // QR Code generated for Server Mode
  const [serverQrDataUrl, setServerQrDataUrl] = useState<string>('');

  // Sync Progress State
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStepText, setSyncStepText] = useState('');
  const [syncResult, setSyncResult] = useState<MasterServerSyncResult | null>(null);

  // Camera QR Scanner state
  const [isScanning, setIsScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const handleOpen = () => {
      const cfg = getMasterServerSyncConfig();
      setSyncCfg(cfg);
      setLocalUrlInput(cfg.localUrl || (typeof window !== 'undefined' ? window.location.origin : ''));
      setExternalUrlInput(cfg.externalUrl || '');
      setTokenInput(cfg.syncToken || 'dnd-master-secret-2026');
      setSyncResult(null);
      setIsOpen(true);
    };

    window.addEventListener('dnd-open-master-sync-dialog', handleOpen);
    return () => {
      window.removeEventListener('dnd-open-master-sync-dialog', handleOpen);
    };
  }, []);

  // Generate QR code for server pairing
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const origin = window.location.origin;
    const payload = JSON.stringify({
      serverUrl: origin,
      localUrl: localUrlInput.trim() || origin,
      externalUrl: externalUrlInput.trim() || origin,
      syncToken: tokenInput.trim() || 'dnd-master-secret-2026',
    });
    QRCode.toDataURL(payload, { width: 280, margin: 2, color: { dark: '#000000ff', light: '#ffffffff' } }, (err, url) => {
      if (!err && url) {
        setServerQrDataUrl(url);
      }
    });
  }, [isOpen, localUrlInput, externalUrlInput, tokenInput]);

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
      autoSync: true,
    });
    setSyncCfg(next);
    setLocalUrlInput(next.localUrl || '');
    setExternalUrlInput(next.externalUrl || '');
    setTokenInput(next.syncToken || '');
    stopCamera();
    toast({
      title: 'QR Master Scansionato con Successo!',
      description: `Configurato per LAN (${next.localUrl || 'N/D'}) e Proxy (${next.externalUrl || 'N/D'})`,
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

  const handleRunSyncAction = async (direction: MasterServerSyncDirection) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('dnd_api_key_tutorial_shown_v2', 'true');
    }

    const nextConfig = saveMasterServerSyncConfig({
      localUrl: localUrlInput.trim(),
      externalUrl: externalUrlInput.trim(),
      syncToken: tokenInput.trim(),
    });
    setSyncCfg(nextConfig);

    setIsSyncing(true);
    setSyncResult(null);
    setSyncStepText('Connessione al server e verifica credenziali in corso...');

    try {
      setSyncStepText('Sincronizzazione database SQLite, storie ed entità...');
      const res = await syncMasterWithServer(direction, {
        localUrl: nextConfig.localUrl,
        externalUrl: nextConfig.externalUrl,
        syncToken: nextConfig.syncToken,
      });
      setSyncResult(res);
      if (res.success) {
        toast({ title: 'Sincronizzazione Master Completata!', description: res.summary });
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
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="sm:max-w-2xl w-[95vw] max-h-[92vh] overflow-y-auto border-violet-500/40 bg-stone-950 text-stone-100 rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-headline text-xl sm:text-2xl flex items-center gap-2 text-violet-300">
            <CloudCog className="h-6 w-6 text-violet-400" />
            Centro Sincronizzazione Master &amp; Server
          </DialogTitle>
          <DialogDescription className="text-xs text-stone-400">
            Mostra il QR code del server per collegare i dispositivi Android, oppure scansiona il QR del server master per sincronizzare campagne e dati.
          </DialogDescription>
        </DialogHeader>

        {isSyncing ? (
          <div className="p-8 space-y-6 text-center">
            <Loader2 className="h-12 w-12 animate-spin text-violet-400 mx-auto" />
            <div className="space-y-2">
              <h3 className="font-headline text-lg font-bold text-violet-200">Sincronizzazione in Corso...</h3>
              <p className="text-xs text-stone-300 font-mono animate-pulse">{syncStepText}</p>
            </div>
            <div className="w-full bg-stone-900 rounded-full h-2.5 overflow-hidden border border-stone-800">
              <div className="bg-violet-500 h-2.5 rounded-full animate-pulse w-3/4" />
            </div>
          </div>
        ) : syncResult ? (
          <div className="p-5 rounded-xl border border-violet-500/40 bg-violet-950/20 space-y-4">
            <div className="flex items-center gap-3">
              {syncResult.success ? (
                <CheckCircle2 className="h-8 w-8 text-emerald-400 shrink-0" />
              ) : (
                <ShieldCheck className="h-8 w-8 text-rose-400 shrink-0" />
              )}
              <div>
                <h3 className="font-headline text-base font-bold text-stone-100">
                  {syncResult.success ? 'Sincronizzazione Riuscita!' : 'Sincronizzazione Fallita'}
                </h3>
                <p className="text-xs text-stone-300">{syncResult.summary}</p>
              </div>
            </div>

            {syncResult.success && (
              <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-stone-800">
                <div className="p-2 rounded bg-stone-900/60 border border-stone-800">
                  <span className="text-stone-400 block text-[10px]">Record Aggiornati</span>
                  <strong className="text-emerald-300">+{syncResult.recordsInserted} ins / {syncResult.recordsUpdated} agg</strong>
                </div>
                <div className="p-2 rounded bg-stone-900/60 border border-stone-800">
                  <span className="text-stone-400 block text-[10px]">Immagini / Asset</span>
                  <strong className="text-amber-300">↓ {syncResult.assetsDownloaded} scaricate</strong>
                </div>
              </div>
            )}

            <Button
              type="button"
              onClick={() => setSyncResult(null)}
              className="w-full bg-violet-600 hover:bg-violet-500 text-stone-950 font-bold"
            >
              Chiudi &amp; Torna alla Gestione
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* GRIGLIA DOPPIA: 1. QR Code Server (da far scansionare) | 2. Scanner & Config (per Android) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* COLONNA 1: QR CODE CREATO DAL SERVER */}
              <div className="p-4 rounded-xl border border-violet-500/30 bg-violet-950/15 flex flex-col items-center text-center space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
                  <QrCode className="h-4 w-4 text-violet-400" />
                  QR Code del Server (Mostra ad Android)
                </div>
                <p className="text-[11px] text-stone-400 leading-tight">
                  Inquadra questo QR con l'app Android per sincronizzare automaticamente istantaneamente dati e immagini.
                </p>

                <div className="p-3 bg-white rounded-xl shadow-lg inline-block my-1">
                  {serverQrDataUrl ? (
                    <img src={serverQrDataUrl} alt="Server QR Pairing" className="w-40 h-40 object-contain mx-auto" />
                  ) : (
                    <div className="w-40 h-40 flex items-center justify-center text-stone-400 text-xs">
                      <Loader2 className="h-6 w-6 animate-spin text-violet-600" />
                    </div>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const pairingString = JSON.stringify({
                      serverUrl: typeof window !== 'undefined' ? window.location.origin : '',
                      localUrl: localUrlInput,
                      externalUrl: externalUrlInput,
                      syncToken: tokenInput,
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
                    <Label htmlFor="master-local-url" className="text-[11px] text-stone-300 font-medium">
                      URL Locale / Server
                    </Label>
                    <Input
                      id="master-local-url"
                      placeholder="http://192.168.1.50:3000"
                      value={localUrlInput}
                      onChange={(e) => setLocalUrlInput(e.target.value)}
                      className="bg-stone-900 border-stone-700 h-8 text-xs font-mono text-stone-100"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="master-sync-token" className="text-[11px] text-stone-300 font-medium">
                      Token Segreto
                    </Label>
                    <Input
                      id="master-sync-token"
                      type="password"
                      placeholder="Token di sincronizzazione"
                      value={tokenInput}
                      onChange={(e) => setTokenInput(e.target.value)}
                      className="bg-stone-900 border-stone-700 h-8 text-xs font-mono text-stone-100"
                    />
                  </div>
                </div>

              </div>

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
