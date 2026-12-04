'use client';

import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Bluetooth,
  Check,
  Copy,
  Download,
  Globe,
  Loader2,
  QrCode,
  Radio,
  RefreshCw,
  Server,
  ShieldCheck,
  Shuffle,
  Smartphone,
  StopCircle,
  Wifi,
} from 'lucide-react';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { generateQrDataUrl } from '@/lib/live-sync/qr-utils';
import { encodeJoinQrPayload, generateSessionToken } from '@/lib/live-sync/types';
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
  const [copiedCode, setCopiedCode] = useState(false);
  const [customDockerUrl, setCustomDockerUrl] = useState('');
  const [dockerQrUrl, setDockerQrUrl] = useState('');
  const [serverQrToken, setServerQrToken] = useState(() => generateSessionToken());
  const [isBroadcasting, setIsBroadcasting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedDockerUrl = localStorage.getItem('dnd_live_host_docker_url');
    const origin = window.location.origin;
    const defaultUrl =
      savedDockerUrl ||
      (/^https?:\/\//.test(origin) && !origin.includes('localhost') ? origin : 'http://192.168.1.50:3000');
    setCustomDockerUrl(defaultUrl);
  }, []);

  useEffect(() => {
    if (!customDockerUrl.trim() || !/^https?:\/\//i.test(customDockerUrl.trim())) {
      setDockerQrUrl('');
      return;
    }
    const payload = encodeJoinQrPayload({
      type: 'server-docker',
      serverUrl: customDockerUrl.trim(),
      sessionToken: serverQrToken,
      campaignId,
    });
    void generateQrDataUrl(payload).then(setDockerQrUrl).catch(() => setDockerQrUrl(''));
  }, [customDockerUrl, campaignId, serverQrToken]);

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

  return (
    <div className="space-y-4">
      <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-950/15 space-y-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            <span className="font-serif text-sm font-bold text-amber-200 uppercase tracking-wider">
              Centro Trasmissione Tavolo Live (3 Canali Integrati)
            </span>
          </div>
          <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-300 bg-emerald-950/30">
            {connectedPeers.length} {connectedPeers.length === 1 ? 'Giocatore Live Connesso' : 'Giocatori Live Connessi'}
          </Badge>
        </div>
        <p className="text-xs text-stone-300 leading-relaxed">
          Avvia uno dei canali qui sotto per collegare gli smartphone e i tablet dei giocatori direttamente alla tua sessione, senza mai esporre i segreti del DM o le viste bloccate.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* CANALE 1: P2P WebRTC Standalone (App ↔ App / Browser) */}
        <Card className={`border transition-all ${isWebRtcHostActive ? 'border-emerald-500/50 bg-emerald-950/15' : 'border-stone-800 bg-stone-900/50'}`}>
          <CardHeader className="p-4 pb-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-headline flex items-center gap-2 text-emerald-300">
                <QrCode className="h-4 w-4 shrink-0" />
                1. P2P Live (Codice / QR)
              </CardTitle>
              <Badge variant="outline" className={`text-[10px] ${isWebRtcHostActive ? 'border-emerald-500 text-emerald-300 bg-emerald-950/50' : 'border-stone-700 text-stone-400'}`}>
                {isWebRtcHostActive ? 'Attivo' : 'Spento'}
              </Badge>
            </div>
            <CardDescription className="text-[11px] leading-snug">
              Collega App Android ↔ App/Browser senza installare alcun server Docker. Funziona via Wi-Fi o 4G/5G.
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
                2. Offline Android (Nearby)
              </CardTitle>
              <Badge variant="outline" className={`text-[10px] ${isNearbyHostActive ? 'border-sky-500 text-sky-300 bg-sky-950/50' : 'border-stone-700 text-stone-400'}`}>
                {isNearbyHostActive ? 'In Trasmissione' : isNearbySupported ? 'Pronto' : 'Solo APK'}
              </Badge>
            </div>
            <CardDescription className="text-[11px] leading-snug">
              Sincronizzazione diretta tra dispositivi Android nella stessa stanza via Bluetooth &amp; Wi-Fi Direct, senza Internet.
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

        {/* CANALE 3: QR Server Docker / Proxy / LAN */}
        <Card className="border border-stone-800 bg-stone-900/50">
          <CardHeader className="p-4 pb-2 space-y-1">
            <CardTitle className="text-sm font-headline flex items-center gap-2 text-amber-300">
              <Server className="h-4 w-4 shrink-0" />
              3. Server Docker / LAN (QR)
            </CardTitle>
            <CardDescription className="text-[11px] leading-snug">
              Per chi ospita l&apos;app su PC/NAS/Cloudflare Tunnel: genera il QR di accesso immediato per browser e tablet.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="host-docker-url" className="text-[10px] uppercase tracking-wider text-stone-400">
                Indirizzo Server (LAN / Proxy)
              </Label>
              <Input
                id="host-docker-url"
                value={customDockerUrl}
                onChange={(e) => {
                  setCustomDockerUrl(e.target.value);
                  if (typeof window !== 'undefined') {
                    localStorage.setItem('dnd_live_host_docker_url', e.target.value);
                  }
                }}
                placeholder="http://192.168.1.50:3000"
                className="h-8 text-xs font-mono bg-stone-950 border-stone-800"
              />
            </div>

            {dockerQrUrl ? (
              <div className="flex flex-col items-center gap-2 p-2 rounded-lg bg-stone-950/50 border border-stone-800">
                <img
                  src={dockerQrUrl}
                  alt="QR Server Docker"
                  className="w-28 h-28 rounded-md border border-amber-500/30"
                />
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
                <span>Inserisci un URL valido con <code className="text-amber-300">http://</code> o <code className="text-amber-300">https://</code> per generare il QR.</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
