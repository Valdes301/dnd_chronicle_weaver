'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { PlayerCharacter } from '@/lib/types';
import { Button } from './ui/button';
import { Input } from './ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';
import { Loader2, Send } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import { fetchBootstrapData } from '@/lib/platform/actions-adapter';
import { isPlayerMode } from '@/lib/pin-storage';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { cn } from '@/lib/utils';
import {
  DEFAULT_STORAGE_LOCATION,
  STORAGE_LOCATION_PRESETS,
  getStorageLocationLabel,
  normalizeStorageLocation,
} from '@/lib/inventory-storage';

export type SendableBackpackItem = {
  name: string;
  type?: string | null;
  category?: 'armor' | 'weapon' | 'consumable' | 'magic' | 'gear';
  rarity?: string | null;
  cost?: string | null;
  damage?: string | null;
  armorClass?: string | null;
  properties?: string | null;
  attunement?: string | null;
  description?: string | null;
  imageUrl?: string | null;
};

export function inferBackpackCategory(
  item: SendableBackpackItem
): 'armor' | 'weapon' | 'consumable' | 'magic' | 'gear' {
  if (item.category) return item.category;
  const typeLow = String(item.type || '').toLowerCase();
  const nameLow = String(item.name || '').toLowerCase();

  if (
    ('armorClass' in item && item.armorClass) ||
    typeLow.includes('armatura') ||
    typeLow.includes('scudo')
  ) {
    return 'armor';
  }
  if (
    ('properties' in item && item.properties) ||
    typeLow.includes('arma')
  ) {
    return 'weapon';
  }
  if (
    typeLow.includes('pozione') ||
    typeLow.includes('pergamena') ||
    typeLow.includes('consumabil') ||
    typeLow.includes('alchimi') ||
    nameLow.includes('pozione') ||
    nameLow.includes('pergamena') ||
    nameLow.includes('frecce') ||
    nameLow.includes('dardi') ||
    nameLow.includes('elisir')
  ) {
    return 'consumable';
  }
  if (
    typeLow.includes('monet') ||
    typeLow.includes('gioiell') ||
    typeLow.includes('tesoro') ||
    typeLow.includes('ricompensa') ||
    typeLow.includes('attrezzatura') ||
    typeLow.includes('equipaggiamento') ||
    typeLow.includes('strument')
  ) {
    return 'gear';
  }
  return 'magic';
}

type SendToBackpackDialogProps = {
  item: SendableBackpackItem;
  campaignId?: string;
  playerCharacters?: PlayerCharacter[];
  trigger?: ReactNode;
  variant?: 'icon' | 'button';
  label?: string;
  className?: string;
  masterOnly?: boolean;
};

export function SendToBackpackDialog({
  item,
  campaignId,
  playerCharacters,
  trigger,
  variant = 'icon',
  label = 'Invia a PG',
  className,
  masterOnly = true,
}: SendToBackpackDialogProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [pcs, setPcs] = useState<PlayerCharacter[]>(playerCharacters || []);
  const [selectedPcId, setSelectedPcId] = useState('');
  const [qty, setQty] = useState(1);
  const [charges, setCharges] = useState('');
  const [storageLocation, setStorageLocation] = useState(DEFAULT_STORAGE_LOCATION);
  const [customLocation, setCustomLocation] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [playerMode, setPlayerModeState] = useState(false);
  const { isClientConnected } = useLiveSession();
  const { toast } = useToast();

  useEffect(() => {
    setPlayerModeState(isPlayerMode());
    const handlePlayerModeChange = (e: any) => {
      setPlayerModeState(Boolean(e.detail?.isPlayerMode));
    };
    window.addEventListener('dnd-player-mode-changed', handlePlayerModeChange);
    return () =>
      window.removeEventListener('dnd-player-mode-changed', handlePlayerModeChange);
  }, []);

  useEffect(() => {
    if (playerCharacters && playerCharacters.length > 0) {
      setPcs(playerCharacters);
      setSelectedPcId((prev) =>
        prev && (prev === 'ALL' || playerCharacters.some((p) => p.id === prev))
          ? prev
          : playerCharacters[0]?.id || ''
      );
    }
  }, [playerCharacters]);

  useEffect(() => {
    if (!isOpen || !campaignId) return;
    if (playerCharacters && playerCharacters.length > 0) return;

    let active = true;
    fetchBootstrapData(campaignId).then((res) => {
      if (!active) return;
      if (res.success && res.data?.activeCampaign?.playerCharacters) {
        const list: PlayerCharacter[] = res.data.activeCampaign.playerCharacters;
        setPcs(list);
        setSelectedPcId((prev) =>
          prev && (prev === 'ALL' || list.some((p) => p.id === prev))
            ? prev
            : list[0]?.id || ''
        );
      }
    });
    return () => {
      active = false;
    };
  }, [isOpen, campaignId, playerCharacters]);

  if (!campaignId) return null;
  if (masterOnly && (playerMode || isClientConnected)) return null;

  const handleSend = async () => {
    if (!selectedPcId) {
      toast({ variant: 'destructive', title: 'Seleziona un Eroe destinatario.' });
      return;
    }
    setIsSending(true);
    try {
      const category = inferBackpackCategory(item);
      const resolvedLocation =
        storageLocation === '__custom__'
          ? normalizeStorageLocation(customLocation.trim() || DEFAULT_STORAGE_LOCATION)
          : normalizeStorageLocation(storageLocation);
      const itemData = {
        name: item.name,
        category,
        rarity: item.rarity || 'Comune',
        quantity: Math.max(1, Number(qty) || 1),
        charges: charges.trim() || null,
        cost: item.cost || null,
        damage:
          item.damage ||
          (item.armorClass ? `CA ${item.armorClass}` : null),
        properties: item.properties || item.attunement || null,
        description: item.description || '',
        imageUrl: item.imageUrl || null,
        storageLocation: resolvedLocation,
      };

      const targetIds =
        selectedPcId === 'ALL' ? pcs.map((pc) => pc.id) : [selectedPcId];
      let successCount = 0;
      let lastError = '';
      for (const targetId of targetIds) {
        const res = await actions.sendItemToCharacterBackpack(
          campaignId,
          targetId,
          itemData
        );
        if (res.success) {
          successCount += 1;
        } else {
          lastError = res.error || lastError;
        }
      }

      if (successCount > 0) {
        const destLabel = getStorageLocationLabel(resolvedLocation, true);
        toast({
          title:
            targetIds.length > 1
              ? `Oggetto inviato (${destLabel}) a ${successCount} Eroi!`
              : `Oggetto inviato in "${destLabel}"!`,
        });
        window.dispatchEvent(new CustomEvent('dnd-data-updated'));
        setIsOpen(false);
        setQty(1);
        setCharges('');
        setStorageLocation(DEFAULT_STORAGE_LOCATION);
        setCustomLocation('');
      } else {
        toast({
          variant: 'destructive',
          title: 'Errore',
          description: lastError || 'Invio non riuscito.',
        });
      }
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Errore',
        description: e.message,
      });
    } finally {
      setIsSending(false);
    }
  };

  const defaultTrigger =
    variant === 'button' ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'min-h-[44px] sm:min-h-[36px] text-xs uppercase font-bold border-amber-500/40 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 gap-1.5',
          className
        )}
        title="Invia allo Zaino di un PG"
      >
        <Send className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </Button>
    ) : (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'h-8 w-8 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 shrink-0',
          className
        )}
        title="Invia allo Zaino di un PG"
        aria-label={`Invia ${item.name} allo Zaino di un PG`}
      >
        <Send className="h-4 w-4" />
      </Button>
    );

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{trigger || defaultTrigger}</DialogTrigger>
      <DialogContent
        className="w-[calc(100vw-1rem)] sm:max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle className="break-words pr-6">
            Invia &quot;{item.name}&quot; allo Zaino
          </DialogTitle>
          <DialogDescription>
            Scegli l&apos;eroe (o tutto il gruppo) che riceverà questo oggetto nel
            proprio zaino.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2 min-w-0">
          <div className="space-y-1 min-w-0">
            <label className="text-xs font-bold uppercase">
              Eroe Destinatario
            </label>
            <select
              value={selectedPcId}
              onChange={(e) => setSelectedPcId(e.target.value)}
              className="w-full border rounded-md p-2 text-xs bg-background min-w-0"
            >
              {pcs.length > 1 && (
                <option value="ALL">Tutti gli Eroi ({pcs.length})</option>
              )}
              {pcs.map((pc) => (
                <option key={pc.id} value={pc.id}>
                  {pc.name} ({pc.class || 'Avventuriero'})
                </option>
              ))}
            </select>
            {pcs.length === 0 && (
              <p className="text-[10px] text-muted-foreground italic">
                Nessun eroe registrato nella campagna.
              </p>
            )}
          </div>
          <div className="space-y-1.5 min-w-0">
            <label className="text-xs font-bold uppercase">
              Destinazione (Zaino o Contenitore)
            </label>
            <select
              value={storageLocation}
              onChange={(e) => {
                setStorageLocation(e.target.value);
                if (e.target.value !== '__custom__') setCustomLocation('');
              }}
              className="w-full border rounded-md p-2 text-xs bg-background min-w-0"
            >
              {STORAGE_LOCATION_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
              <option value="__custom__">+ Altro contenitore personalizzato...</option>
            </select>
            {storageLocation === '__custom__' && (
              <Input
                value={customLocation}
                onChange={(e) => setCustomLocation(e.target.value)}
                placeholder="es. Cassa in taverna, Baule del carro..."
                className="text-xs"
              />
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
            <div className="space-y-1 min-w-0">
              <label className="text-xs font-bold uppercase">Quantità</label>
              <Input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(parseInt(e.target.value, 10) || 1)}
              />
            </div>
            <div className="space-y-1 min-w-0">
              <label className="text-xs font-bold uppercase">
                Cariche / Usi (opzionale)
              </label>
              <Input
                value={charges}
                onChange={(e) => setCharges(e.target.value)}
                placeholder="es. 3 cariche"
              />
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setIsOpen(false)}
          >
            Annulla
          </Button>
          <Button
            type="button"
            onClick={handleSend}
            disabled={pcs.length === 0 || isSending}
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
            ) : (
              <Send className="h-3.5 w-3.5 mr-1.5" />
            )}
            Invia allo Zaino
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
