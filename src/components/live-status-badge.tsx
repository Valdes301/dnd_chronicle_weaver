'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Radio, Bluetooth, QrCode } from 'lucide-react';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { isPlayerMode } from '@/lib/pin-storage';

export function LiveStatusBadge({ onHostClick }: { onHostClick?: () => void }) {
  const {
    isClientConnected,
    clientTransport,
    clientCampaignName,
    isWebRtcHostActive,
    isNearbyHostActive,
    connectedPeers,
    setJoinDialogOpen,
    setHostDialogOpen,
  } = useLiveSession();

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

  if (isClientConnected) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setJoinDialogOpen(true)}
        className="h-8 px-2.5 gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-950/40 text-emerald-300 hover:bg-emerald-950/70 text-[11px] font-semibold"
        title={`Connesso al Tavolo Live: ${clientCampaignName || 'Campagna'}`}
      >
        {clientTransport === 'android-nearby' ? (
          <Bluetooth className="h-3.5 w-3.5 text-sky-400 animate-pulse" />
        ) : (
          <Radio className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
        )}
        <span className="hidden sm:inline">Live</span>
      </Button>
    );
  }

  if (isWebRtcHostActive || isNearbyHostActive) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setHostDialogOpen(true)}
        className="h-8 px-2.5 gap-1.5 rounded-full border border-amber-500/40 bg-amber-950/40 text-amber-300 hover:bg-amber-950/70 text-[11px] font-semibold"
        title={`Trasmissione Tavolo Live attiva (${connectedPeers.length} connessi) - Tocca per mostrare QR`}
      >
        <Radio className="h-3.5 w-3.5 text-emerald-400 animate-pulse" />
        <span className="hidden sm:inline">Host ({connectedPeers.length})</span>
      </Button>
    );
  }

  if (!playerMode) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setHostDialogOpen(true)}
        className="h-8 px-2.5 gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-950/30 text-emerald-300 hover:bg-emerald-950/60 text-[11px] font-semibold"
        title="Genera QR Code e condividi il Tavolo Live con i giocatori"
      >
        <QrCode className="h-3.5 w-3.5 text-emerald-400" />
        <span className="hidden sm:inline">QR Tavolo</span>
      </Button>
    );
  }

  return null;
}
