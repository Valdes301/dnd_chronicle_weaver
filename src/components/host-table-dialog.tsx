'use client';

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { QrCode } from 'lucide-react';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { LiveTableHostPanel } from './live-table-host-panel';

export function HostTableDialog({ campaignId }: { campaignId?: string }) {
  const { isHostDialogOpen, setHostDialogOpen } = useLiveSession();

  return (
    <Dialog open={isHostDialogOpen} onOpenChange={setHostDialogOpen}>
      <DialogContent className="sm:max-w-4xl w-[95vw] max-h-[90vh] overflow-y-auto p-4 sm:p-6 bg-stone-950 border-amber-500/30 text-stone-100">
        <DialogHeader className="pb-2 border-b border-stone-800">
          <DialogTitle className="font-headline text-xl flex items-center gap-2 text-amber-300">
            <QrCode className="h-5 w-5 text-emerald-400" />
            Condividi Tavolo Live &amp; Genera QR Code
          </DialogTitle>
          <DialogDescription className="text-xs text-stone-400">
            Avvia la stanza P2P o Offline Android per mostrare il codice QR ai giocatori e collegarli istantaneamente alla tua campagna.
          </DialogDescription>
        </DialogHeader>
        <div className="pt-2">
          <LiveTableHostPanel campaignId={campaignId} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
