'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Archive, Loader2, Minus, Package, Plus, X } from 'lucide-react';
import {
  DEFAULT_STORAGE_LOCATION,
  STORAGE_LOCATION_PRESETS,
  getStorageLocationLabel,
  normalizeStorageLocation,
} from '@/lib/inventory-storage';

export type StowItemSource =
  | { kind: 'attack'; index: number }
  | { kind: 'weapon'; index: number }
  | { kind: 'backpack'; index: number }
  | { kind: 'consumable'; index: number }
  | { kind: 'armor' }
  | { kind: 'worn'; wornKey: string; wornLabel: string };

export interface StowItemTarget {
  source: StowItemSource;
  sourceLabel: string;
  name: string;
  category: 'weapon' | 'armor' | 'consumable' | 'magic' | 'gear';
  maxQuantity: number;
  damage?: string;
  properties?: string;
  mastery?: string;
  weight?: string;
  charges?: string;
  description?: string;
  backpackItemId?: string;
}

const CATEGORY_LABELS: Record<StowItemTarget['category'], string> = {
  weapon: 'Arma',
  armor: 'Armatura',
  consumable: 'Consumabile',
  magic: 'Magico',
  gear: 'Equipaggiamento',
};

const PRESET_ID_SET = new Set(STORAGE_LOCATION_PRESETS.map((p) => p.id.toLowerCase()));

interface StowItemModalProps {
  target: StowItemTarget | null;
  existingLocations: string[];
  isSaving?: boolean;
  onClose: () => void;
  onConfirm: (payload: { storageLocation: string; quantity: number }) => void;
}

export function StowItemModal({
  target,
  existingLocations,
  isSaving = false,
  onClose,
  onConfirm,
}: StowItemModalProps) {
  const [selectedLocation, setSelectedLocation] = useState<string>(DEFAULT_STORAGE_LOCATION);
  const [customLocation, setCustomLocation] = useState('');
  const [quantity, setQuantity] = useState<number>(1);

  useEffect(() => {
    if (!target) return;
    setSelectedLocation(DEFAULT_STORAGE_LOCATION);
    setCustomLocation('');
    setQuantity(Math.max(1, target.maxQuantity));
  }, [target]);

  const customLocations = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of existingLocations || []) {
      const norm = normalizeStorageLocation(raw);
      const low = norm.toLowerCase();
      if (!norm || PRESET_ID_SET.has(low) || seen.has(low)) continue;
      seen.add(low);
      result.push(norm);
    }
    return result;
  }, [existingLocations]);

  if (!target) return null;

  const isCustom = selectedLocation === '__custom__';
  const resolvedLocation = isCustom
    ? customLocation.trim()
    : normalizeStorageLocation(selectedLocation);
  const canConfirm = Boolean(resolvedLocation) && quantity >= 1 && !isSaving;

  return (
    <div
      style={{ colorScheme: 'dark' }}
      className="fixed inset-0 z-[1000000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 font-sans"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-stone-950 text-stone-100 border border-amber-500/40 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b border-stone-800 flex items-start justify-between gap-3 bg-stone-900/70">
          <div className="min-w-0">
            <h3 className="text-base font-bold flex items-center gap-2 text-amber-300">
              <Archive className="h-4 w-4 text-amber-400 shrink-0" />
              Riponi in Zaino o Contenitore
            </h3>
            <p className="text-xs text-stone-400 mt-0.5">
              Rimuove l&apos;oggetto dalla scheda e lo conserva nel posto scelto senza perderlo.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isSaving}
            onClick={onClose}
            className="h-8 w-8 text-stone-400 hover:text-white shrink-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-4 space-y-4">
          <div className="rounded-lg border border-stone-800 bg-stone-900/60 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-sm text-stone-100 break-words">{target.name}</span>
              <Badge variant="outline" className="text-[10px] border-stone-700 text-stone-300">
                {CATEGORY_LABELS[target.category]}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px] text-stone-400">
              <span>Da: <strong className="text-stone-200">{target.sourceLabel}</strong></span>
              {target.weight && <span>• {target.weight}</span>}
              {target.damage && <span>• {target.damage}</span>}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase text-stone-300 block">
              Dove vuoi riporlo?
            </label>
            <select
              value={selectedLocation}
              onChange={(e) => {
                setSelectedLocation(e.target.value);
                if (e.target.value !== '__custom__') setCustomLocation('');
              }}
              className="flex h-10 w-full rounded-md border border-stone-700 bg-stone-900 px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-amber-500"
            >
              <optgroup label="Contenitori principali">
                {STORAGE_LOCATION_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </optgroup>
              {customLocations.length > 0 && (
                <optgroup label="I tuoi contenitori">
                  {customLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {getStorageLocationLabel(loc, false)}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Personalizzato">
                <option value="__custom__">+ Nuovo contenitore (Scrigno, Baule...)</option>
              </optgroup>
            </select>

            {isCustom && (
              <Input
                value={customLocation}
                onChange={(e) => setCustomLocation(e.target.value)}
                placeholder="es. Scrigno segreto, Baule in camera, Cassa della gilda..."
                className="text-xs bg-stone-900 border-stone-700 text-stone-100"
                autoFocus
              />
            )}
          </div>

          {target.maxQuantity > 1 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold uppercase text-stone-300">
                  Quantità da spostare (max {target.maxQuantity})
                </label>
                {quantity !== target.maxQuantity && (
                  <button
                    type="button"
                    onClick={() => setQuantity(target.maxQuantity)}
                    className="text-[10px] font-semibold text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    Sposta tutto
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="h-9 w-9 rounded-md border border-stone-700 bg-stone-900 hover:bg-stone-800 flex items-center justify-center cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <Input
                  type="number"
                  min={1}
                  max={target.maxQuantity}
                  value={quantity}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (Number.isNaN(n)) return;
                    setQuantity(Math.min(target.maxQuantity, Math.max(1, n)));
                  }}
                  className="text-center font-mono font-bold bg-stone-900 border-stone-700 text-stone-100 h-9"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(target.maxQuantity, q + 1))}
                  className="h-9 w-9 rounded-md border border-stone-700 bg-stone-900 hover:bg-stone-800 flex items-center justify-center cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-stone-400 flex items-center gap-1.5">
            {resolvedLocation && normalizeStorageLocation(resolvedLocation) === DEFAULT_STORAGE_LOCATION ? (
              <>
                <Package className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                <span>Resterà nello <strong>Zaino (Addosso)</strong>, pronto da riprendere in scheda.</span>
              </>
            ) : (
              <>
                <Archive className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                <span>Verrà conservato in <strong>{resolvedLocation ? getStorageLocationLabel(resolvedLocation, false) : '...'}</strong> (non pesa addosso al PG).</span>
              </>
            )}
          </p>
        </div>

        <div className="p-3 border-t border-stone-800 bg-stone-900/70 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSaving}
            onClick={onClose}
            className="text-xs text-stone-300 hover:text-white"
          >
            Annulla
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!canConfirm}
            onClick={() =>
              onConfirm({
                storageLocation: normalizeStorageLocation(resolvedLocation),
                quantity: Math.min(target.maxQuantity, Math.max(1, quantity)),
              })
            }
            className="bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold text-xs gap-1.5"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
            Riponi
          </Button>
        </div>
      </div>
    </div>
  );
}
