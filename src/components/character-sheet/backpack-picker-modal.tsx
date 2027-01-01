'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Archive, Loader2, Package, Scale, Search, Swords, X, Zap } from 'lucide-react';
import type { CharacterBackpackItem } from '@/lib/types';
import * as actions from '@/lib/platform/client-actions';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { cn } from '@/lib/utils';
import { formatWeightKg, getWeaponMasteryInfo, parseWeightKg } from '@/lib/weapon-utils';
import {
  DEFAULT_STORAGE_LOCATION,
  getStorageLocationKey,
  getStorageLocationLabel,
  getUniqueStorageLocations,
  isCarriedLocation,
} from '@/lib/inventory-storage';

const CATEGORY_LABELS: Record<string, string> = {
  all: 'Tutti',
  weapon: 'Armi',
  armor: 'Armature',
  consumable: 'Consumabili',
  magic: 'Magici',
  gear: 'Equipaggiamento',
  custom: 'Altro',
};

interface BackpackPickerModalProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  characterId: string;
  characterName?: string;
  defaultCategory?: string;
  title?: string;
  subtitle?: string;
  onSelect: (item: CharacterBackpackItem) => void;
}

export function BackpackPickerModal({
  isOpen,
  onOpenChange,
  characterId,
  characterName,
  defaultCategory = 'all',
  title = 'Seleziona dallo Zaino',
  subtitle = 'Scegli un oggetto per spostarlo nella scheda (verrà rimosso o scalato dall’inventario di origine).',
  onSelect,
}: BackpackPickerModalProps) {
  const { isClientConnected, remoteSnapshot } = useLiveSession();
  const [items, setItems] = useState<CharacterBackpackItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>(defaultCategory);
  const [locationFilter, setLocationFilter] = useState<string>(DEFAULT_STORAGE_LOCATION);

  useEffect(() => {
    if (!isOpen) return;
    setCategoryFilter(defaultCategory || 'all');
    setLocationFilter(DEFAULT_STORAGE_LOCATION);
    setSearch('');

    if (isClientConnected) {
      const snapItems = Array.isArray(remoteSnapshot?.backpackItems)
        ? remoteSnapshot.backpackItems.filter(
            (item) => item.characterId === characterId && (Number(item.quantity) || 0) > 0
          )
        : [];
      setItems(snapItems);
      return;
    }

    let active = true;
    const loadItems = (showLoader: boolean) => {
      if (showLoader) setIsLoading(true);
      actions
        .getCharacterBackpackItems(characterId)
        .then((res) => {
          if (!active) return;
          if (res.success && Array.isArray(res.data)) {
            setItems(res.data.filter((item) => (Number(item.quantity) || 0) > 0));
          } else {
            setItems([]);
          }
        })
        .finally(() => {
          if (active && showLoader) setIsLoading(false);
        });
    };

    loadItems(true);

    const handleUpdated = () => loadItems(false);
    window.addEventListener('dnd-data-updated', handleUpdated);

    return () => {
      active = false;
      window.removeEventListener('dnd-data-updated', handleUpdated);
    };
  }, [isOpen, characterId, defaultCategory, isClientConnected, remoteSnapshot?.backpackItems]);

  const availableLocations = useMemo(
    () => getUniqueStorageLocations(items, [], false),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const locFilterKey = locationFilter === 'all' ? 'all' : getStorageLocationKey(locationFilter);
    return items.filter((item) => {
      if ((Number(item.quantity) || 0) <= 0) return false;
      if (locFilterKey !== 'all' && getStorageLocationKey(item.storageLocation) !== locFilterKey) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q) {
        const hit =
          item.name.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q) ||
          (item.damage || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [items, locationFilter, categoryFilter, search]);

  if (!isOpen) return null;

  return (
    <div
      style={{ colorScheme: 'dark' }}
      className="fixed inset-0 z-[1000000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 font-sans"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] bg-stone-950 text-stone-100 border border-amber-500/40 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-stone-800 flex items-start justify-between gap-3 bg-stone-900/70">
          <div>
            <h3 className="text-base sm:text-lg font-bold flex items-center gap-2 text-amber-300">
              <Package className="h-5 w-5 text-amber-400 shrink-0" />
              {title}
              {characterName ? ` — ${characterName}` : ''}
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">{subtitle}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onOpenChange(false)}
            className="h-8 w-8 text-stone-400 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-3 border-b border-stone-800 space-y-2.5 bg-stone-900/40">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca per nome, effetto o danno..."
              className="pl-8 h-8 text-xs bg-stone-900 border-stone-700 text-stone-100"
            />
          </div>
          {availableLocations.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {availableLocations.map((loc) => {
                const locKey = getStorageLocationKey(loc);
                const carried = isCarriedLocation(loc);
                const active = locationFilter !== 'all' && getStorageLocationKey(locationFilter) === locKey;
                const count = items.filter((i) => getStorageLocationKey(i.storageLocation) === locKey).length;
                return (
                  <button
                    key={locKey}
                    type="button"
                    onClick={() => setLocationFilter(loc)}
                    className={cn(
                      'px-2.5 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer inline-flex items-center gap-1',
                      active
                        ? carried
                          ? 'bg-amber-600 text-stone-950 border-amber-500'
                          : 'bg-sky-600 text-stone-950 border-sky-500'
                        : 'bg-stone-900 text-stone-300 border-stone-700 hover:bg-stone-800'
                    )}
                  >
                    {carried ? <Package className="h-2.5 w-2.5" /> : <Archive className="h-2.5 w-2.5" />}
                    {getStorageLocationLabel(loc, true)} ({count})
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setLocationFilter('all')}
                className={cn(
                  'px-2.5 py-1 rounded text-[10px] font-semibold border transition-colors cursor-pointer',
                  locationFilter === 'all'
                    ? 'bg-stone-200 text-stone-950 border-stone-300'
                    : 'bg-stone-900 text-stone-400 border-stone-700 hover:bg-stone-800'
                )}
              >
                Tutti ({items.length})
              </button>
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            {(['all', 'weapon', 'armor', 'consumable', 'magic', 'gear'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  'px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer',
                  categoryFilter === cat
                    ? 'bg-amber-600 text-stone-950 border-amber-500'
                    : 'bg-stone-900 text-stone-300 border-stone-700 hover:bg-stone-800'
                )}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-10 text-stone-400 text-xs border border-dashed border-stone-800 rounded-lg">
              {items.length === 0
                ? 'Lo zaino è vuoto. Aggiungi oggetti nella sezione Zaino o attendi che il Master te li invii.'
                : 'Nessun oggetto trovato con questo filtro.'}
            </div>
          ) : (
            filteredItems.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg border border-stone-800 bg-stone-900/60 hover:border-amber-500/60 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-stone-100">{item.name}</span>
                    {!isCarriedLocation(item.storageLocation) && (
                      <Badge variant="outline" className="text-[9px] border-sky-500/40 text-sky-300 gap-1">
                        <Archive className="h-2.5 w-2.5" />
                        {getStorageLocationLabel(item.storageLocation, true)}
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[9px] uppercase border-stone-700 text-stone-300">
                      {CATEGORY_LABELS[item.category] || item.category}
                    </Badge>
                    <Badge variant="secondary" className="text-[10px] font-mono bg-stone-800 text-stone-200">
                      Qtà: {item.quantity}
                    </Badge>
                    {item.charges && (
                      <Badge variant="outline" className="text-[10px] font-mono border-amber-500/40 text-amber-300 gap-1">
                        <Zap className="h-2.5 w-2.5" />
                        {item.charges}
                      </Badge>
                    )}
                    {item.damage && (
                      <Badge variant="outline" className="text-[10px] font-mono border-rose-500/40 text-rose-300">
                        {item.damage}
                      </Badge>
                    )}
                    {getWeaponMasteryInfo(item.mastery) && (
                      <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-300 gap-1">
                        <Swords className="h-2.5 w-2.5" />
                        {getWeaponMasteryInfo(item.mastery)!.label}
                      </Badge>
                    )}
                    {item.weight && (
                      <Badge variant="outline" className="text-[10px] font-mono border-stone-600 text-stone-300 gap-1">
                        <Scale className="h-2.5 w-2.5" />
                        {parseWeightKg(item.weight) > 0
                          ? formatWeightKg(parseWeightKg(item.weight))
                          : item.weight}
                      </Badge>
                    )}
                    {item.source === 'master_sent' && (
                      <Badge variant="outline" className="text-[9px] uppercase border-amber-500/30 text-amber-400">
                        DM
                      </Badge>
                    )}
                  </div>
                  {item.description && (
                    <p className="text-xs text-stone-400 mt-1 line-clamp-2">{item.description}</p>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onSelect(item);
                    onOpenChange(false);
                  }}
                  className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs shrink-0"
                >
                  Seleziona
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
