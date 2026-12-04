'use client';

import React, { useState } from 'react';
import { Button } from './ui/button';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from './ui/alert-dialog';
import { Checkbox } from './ui/checkbox';
import { Label } from './ui/label';
import { Trash2, AlertTriangle } from 'lucide-react';
import { resetCampaignSystemAction } from '@/lib/platform/client-actions';
import { useToast } from '@/hooks/use-toast';

export function SystemResetPanel({ campaignId }: { campaignId: string }) {
  const [targets, setTargets] = useState({ npcs: false, magicItems: false, monsters: false });
  const [isResetting, setIsResetting] = useState(false);
  const { toast } = useToast();

  const handleReset = async () => {
    setIsResetting(true);
    const result = await resetCampaignSystemAction(campaignId, targets);
    setIsResetting(false);
    if (result.success) {
      toast({ title: "Sistema svuotato con successo!" });
    } else {
      toast({ variant: 'destructive', title: "Errore durante il reset", description: result.error });
    }
  };

  const hasSelected = targets.npcs || targets.magicItems || targets.monsters;

  return (
    <div className="bg-card border border-rose-500/30 rounded-xl p-4 space-y-4">
      <div className="flex items-center gap-2 text-rose-500 font-bold">
        <AlertTriangle className="w-5 h-5" />
        <h3>Area Pericolo: Svuota Campagna</h3>
      </div>
      
      <div className="space-y-2">
        <div className="flex items-center space-x-2">
          <Checkbox id="reset-npcs" checked={targets.npcs} onCheckedChange={(c) => setTargets(p => ({...p, npcs: !!c}))} />
          <Label htmlFor="reset-npcs">Svuota tutti i PNG</Label>
        </div>
        <div className="flex items-center space-x-2">
          <Checkbox id="reset-items" checked={targets.magicItems} onCheckedChange={(c) => setTargets(p => ({...p, magicItems: !!c}))} />
          <Label htmlFor="reset-items">Svuota tutti gli Oggetti Magici</Label>
        </div>
        <div className="flex items-center space-x-2">
          <Checkbox id="reset-monsters" checked={targets.monsters} onCheckedChange={(c) => setTargets(p => ({...p, monsters: !!c}))} />
          <Label htmlFor="reset-monsters">Svuota tutto il Bestiario</Label>
        </div>
      </div>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button disabled={!hasSelected || isResetting} variant="destructive" className="w-full gap-2">
            <Trash2 className="w-4 h-4" /> Esegui Svuotamento Selezionato
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sei assolutamente sicuro?</AlertDialogTitle>
            <AlertDialogDescription>
              Questa azione non è reversibile. Tutti i dati selezionati verranno eliminati permanentemente dalla campagna.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annulla</AlertDialogCancel>
            <AlertDialogAction onClick={handleReset} className="bg-destructive hover:bg-destructive/90">Svuota Dati</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
