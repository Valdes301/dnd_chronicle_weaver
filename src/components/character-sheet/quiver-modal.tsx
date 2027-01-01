'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Crosshair,
  Minus,
  Plus,
  Scale,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CompendiumAutocompleteInput } from '@/components/character-sheet/compendium-autocomplete-input';
import {
  computeAmmoEntryFromArmory,
  computeQuiverDefaultsFromArmory,
  searchArmoryAmmoSuggestions,
  searchQuiverSuggestions,
} from '@/lib/compendium-search';
import {
  formatWeightKg,
  parseWeightKg,
  type CompendiumSearchCatalog,
} from '@/lib/weapon-utils';
import { cn } from '@/lib/utils';

export interface SheetAmmoItem {
  id: string;
  name: string;
  quantity: number;
  unitWeight?: string;
  damage?: string;
  properties?: string;
  description?: string;
  rarity?: string;
}

export interface SheetQuiver {
  id: string;
  name: string;
  position: 'back' | 'leg';
  capacity: number;
  emptyWeight?: string;
  isMagicWeightless?: boolean;
  notes?: string;
  backpackItemId?: string;
  backpackSourceKey?: string;
  countedInBackpack?: boolean;
  ammo: SheetAmmoItem[];
}

export function getQuiverStats(quiver: SheetQuiver) {
  const totalCount = (quiver.ammo || []).reduce(
    (sum, a) => sum + Math.max(0, Number(a.quantity) || 0),
    0
  );
  const emptyKg = parseWeightKg(quiver.emptyWeight);
  const ammoKg = quiver.isMagicWeightless
    ? 0
    : (quiver.ammo || []).reduce((sum, a) => {
        const qty = Math.max(0, Number(a.quantity) || 0);
        const unit = parseWeightKg(a.unitWeight);
        return sum + qty * unit;
      }, 0);
  const totalKg = Math.round((emptyKg + ammoKg) * 100) / 100;
  const capacity = Math.max(1, Number(quiver.capacity) || 20);
  const isOverCapacity = totalCount > capacity;
  const isNearFull = !isOverCapacity && totalCount >= Math.ceil(capacity * 0.85);
  return {
    totalCount,
    capacity,
    emptyKg,
    ammoKg: Math.round(ammoKg * 100) / 100,
    totalKg,
    isOverCapacity,
    isNearFull,
  };
}

interface QuiverModalProps {
  quiver: SheetQuiver | null;
  allQuivers: SheetQuiver[];
  catalog: CompendiumSearchCatalog;
  inputClass: string;
  onClose: () => void;
  onUpdate: (updated: SheetQuiver) => void;
  onDelete: (quiverId: string) => void;
  onTransferAmmo: (
    fromQuiverId: string,
    toQuiverId: string,
    ammoId: string,
    qty: number
  ) => void;
}

export function QuiverModal({
  quiver,
  allQuivers,
  catalog,
  inputClass,
  onClose,
  onUpdate,
  onDelete,
  onTransferAmmo,
}: QuiverModalProps) {
  const [modalTab, setModalTab] = useState<'ammo' | 'settings'>('ammo');
  const [newAmmoQuery, setNewAmmoQuery] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});

  const quiverId = quiver?.id || null;

  useEffect(() => {
    setModalTab('ammo');
    setNewAmmoQuery('');
    setConfirmDelete(false);
    setQtyDrafts({});
  }, [quiverId]);

  const otherQuivers = useMemo(
    () => (quiver ? allQuivers.filter((q) => q.id !== quiver.id) : []),
    [allQuivers, quiver]
  );

  const quickAmmoPresets = useMemo(
    () => searchArmoryAmmoSuggestions('', catalog, 8),
    [catalog]
  );

  if (!quiver) return null;

  const stats = getQuiverStats(quiver);
  const visibleAmmo = (quiver.ammo || []).filter((a) => (Number(a.quantity) || 0) > 0);

  const handleClose = () => {
    setModalTab('ammo');
    setNewAmmoQuery('');
    setConfirmDelete(false);
    setQtyDrafts({});
    onClose();
  };

  const handleAddAmmoFromArmory = (item: any) => {
    const info = computeAmmoEntryFromArmory(item);
    const normNew = info.name.trim().toLowerCase();
    const existingIdx = (quiver.ammo || []).findIndex(
      (a) => a.name.trim().toLowerCase() === normNew
    );

    if (existingIdx >= 0) {
      const updatedAmmo = [...(quiver.ammo || [])];
      updatedAmmo[existingIdx] = {
        ...updatedAmmo[existingIdx],
        quantity: (Number(updatedAmmo[existingIdx].quantity) || 0) + info.defaultQty,
        unitWeight: updatedAmmo[existingIdx].unitWeight || info.unitWeight,
        damage: updatedAmmo[existingIdx].damage || info.damage,
        properties: updatedAmmo[existingIdx].properties || info.properties,
        description: updatedAmmo[existingIdx].description || info.description,
        rarity: updatedAmmo[existingIdx].rarity || info.rarity,
      };
      onUpdate({ ...quiver, ammo: updatedAmmo });
    } else {
      const newEntry: SheetAmmoItem = {
        id: `ammo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: info.name,
        quantity: info.defaultQty,
        unitWeight: info.unitWeight,
        damage: info.damage,
        properties: info.properties,
        description: info.description,
        rarity: info.rarity,
      };
      onUpdate({ ...quiver, ammo: [...(quiver.ammo || []), newEntry] });
    }
    setNewAmmoQuery('');
  };

  const handleAddManualAmmo = () => {
    const name = newAmmoQuery.trim();
    if (!name) return;
    const normNew = name.toLowerCase();
    const existingIdx = (quiver.ammo || []).findIndex(
      (a) => a.name.trim().toLowerCase() === normNew
    );
    if (existingIdx >= 0) {
      const updatedAmmo = [...(quiver.ammo || [])];
      updatedAmmo[existingIdx] = {
        ...updatedAmmo[existingIdx],
        quantity: (Number(updatedAmmo[existingIdx].quantity) || 0) + 10,
      };
      onUpdate({ ...quiver, ammo: updatedAmmo });
    } else {
      const newEntry: SheetAmmoItem = {
        id: `ammo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        quantity: 10,
        unitWeight: '0,025 kg',
        damage: '',
        properties: 'Munizioni',
        description: '',
        rarity: 'Comune',
      };
      onUpdate({ ...quiver, ammo: [...(quiver.ammo || []), newEntry] });
    }
    setNewAmmoQuery('');
  };

  const updateAmmoItem = (ammoId: string, patch: Partial<SheetAmmoItem>) => {
    if (patch.quantity !== undefined && patch.quantity <= 0) {
      setQtyDrafts((prev) => {
        if (!(ammoId in prev)) return prev;
        const next = { ...prev };
        delete next[ammoId];
        return next;
      });
      onUpdate({
        ...quiver,
        ammo: (quiver.ammo || []).filter((a) => a.id !== ammoId),
      });
      return;
    }
    onUpdate({
      ...quiver,
      ammo: (quiver.ammo || [])
        .map((a) => (a.id === ammoId ? { ...a, ...patch } : a))
        .filter((a) => (Number(a.quantity) || 0) > 0),
    });
  };

  const removeAmmoItem = (ammoId: string) => {
    setQtyDrafts((prev) => {
      if (!(ammoId in prev)) return prev;
      const next = { ...prev };
      delete next[ammoId];
      return next;
    });
    onUpdate({
      ...quiver,
      ammo: (quiver.ammo || []).filter((a) => a.id !== ammoId),
    });
  };

  const moveAmmoItem = (ammoId: string, delta: -1 | 1) => {
    const cleanList = (quiver.ammo || []).filter((a) => (Number(a.quantity) || 0) > 0);
    const idx = cleanList.findIndex((a) => a.id === ammoId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= cleanList.length) return;
    const next = [...cleanList];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    onUpdate({ ...quiver, ammo: next });
  };

  const commitAmmoQtyDraft = (ammo: SheetAmmoItem, rawValue?: string) => {
    const raw = (rawValue ?? qtyDrafts[ammo.id] ?? '').trim();
    setQtyDrafts((prev) => {
      if (!(ammo.id in prev)) return prev;
      const next = { ...prev };
      delete next[ammo.id];
      return next;
    });
    if (raw === '') return;
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    if (parsed <= 0) {
      removeAmmoItem(ammo.id);
    } else if (parsed !== (Number(ammo.quantity) || 0)) {
      updateAmmoItem(ammo.id, { quantity: parsed });
    }
  };

  const handleApplyQuiverSuggestion = (item: any) => {
    const defs = computeQuiverDefaultsFromArmory(item);
    onUpdate({
      ...quiver,
      name: defs.name,
      position: defs.position,
      capacity: defs.capacity,
      emptyWeight: defs.emptyWeight,
      isMagicWeightless: defs.isMagicWeightless,
      notes: defs.notes || quiver.notes || '',
    });
  };

  return (
    <Dialog open={Boolean(quiver)} onOpenChange={(open) => !open && handleClose()}>
      <DialogContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden"
      >
        <DialogHeader className="shrink-0 p-4 pb-3 border-b bg-muted/20 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <DialogTitle className="flex items-center gap-2 text-base font-headline text-primary">
              <Crosshair className="h-4 w-4 shrink-0" />
              <span>{quiver.name || 'Faretra'}</span>
              <span className="text-[10px] uppercase font-sans font-semibold px-1.5 py-0.5 rounded border border-border/70 bg-background/60 text-muted-foreground">
                {quiver.position === 'leg' ? 'Gamba' : 'Schiena'}
              </span>
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              {quiver.isMagicWeightless && (
                <Badge
                  variant="outline"
                  className="text-[10px] gap-1 border-amber-500/45 bg-amber-950/35 text-amber-200"
                >
                  <Sparkles className="h-2.5 w-2.5" /> Peso fisso
                </Badge>
              )}
              <Badge
                variant="outline"
                className={cn(
                  'font-mono text-[11px]',
                  stats.isOverCapacity
                    ? 'border-rose-500/60 bg-rose-950/50 text-rose-200'
                    : stats.isNearFull
                      ? 'border-amber-500/50 bg-amber-950/40 text-amber-200'
                      : 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                )}
              >
                {stats.totalCount}/{stats.capacity}
              </Badge>
              <Badge variant="outline" className="font-mono text-[11px] gap-1">
                <Scale className="h-3 w-3" />
                {formatWeightKg(stats.totalKg)}
              </Badge>
            </div>
          </div>

          <DialogDescription className="sr-only">
            Gestisci le munizioni e le impostazioni della faretra.
          </DialogDescription>

          {/* TAB SWITCHER: MUNIZIONI (default) / IMPOSTAZIONI */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setModalTab('ammo')}
              className={cn(
                'py-1.5 px-2.5 rounded-md text-xs font-semibold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer',
                modalTab === 'ammo'
                  ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                  : 'bg-background/60 text-muted-foreground border-border/70 hover:text-foreground hover:bg-muted/50'
              )}
            >
              <Crosshair className="h-3.5 w-3.5" />
              Munizioni ({stats.totalCount})
            </button>
            <button
              type="button"
              onClick={() => setModalTab('settings')}
              className={cn(
                'py-1.5 px-2.5 rounded-md text-xs font-semibold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer',
                modalTab === 'settings'
                  ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                  : 'bg-background/60 text-muted-foreground border-border/70 hover:text-foreground hover:bg-muted/50'
              )}
            >
              <Settings className="h-3.5 w-3.5" />
              Impostazioni Faretra
            </button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {stats.isOverCapacity && (
            <div className="rounded-md border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
              <span>
                <strong>Capienza superata!</strong> Stai trasportando {stats.totalCount} munizioni in una faretra da {stats.capacity}.
              </span>
            </div>
          )}

          {modalTab === 'ammo' ? (
            <>
              {/* AGGIUNGI MUNIZIONI DALL'ARMERIA */}
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2.5">
                <label className="text-[11px] font-bold uppercase text-primary block">
                  Aggiungi Munizioni dall&apos;Armeria
                </label>
                <div className="flex gap-2 items-start">
                  <div className="flex-1 min-w-0">
                    <CompendiumAutocompleteInput
                      inline
                      value={newAmmoQuery}
                      onValueChange={setNewAmmoQuery}
                      getSuggestions={(q) =>
                        searchArmoryAmmoSuggestions(q, catalog, 12).map((item, i) => {
                          const info = computeAmmoEntryFromArmory(item);
                          return {
                            id: `${item.id || item.name}-${i}`,
                            title: String(item.name || ''),
                            subtitle: `${info.unitWeight}/pz${info.damage ? ` • ${info.damage}` : ''}${info.properties ? ` • ${info.properties}` : ''}`,
                            badge: info.rarity !== 'Comune' ? info.rarity : `+${info.defaultQty}`,
                            badgeVariant: info.rarity !== 'Comune' ? 'purple' : 'emerald',
                            data: item,
                          };
                        })
                      }
                      onSelectSuggestion={(s) => handleAddAmmoFromArmory(s.data)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newAmmoQuery.trim()) {
                          e.preventDefault();
                          handleAddManualAmmo();
                        }
                      }}
                      placeholder="Cerca Frecce, Quadrelli, Dardi, Proiettili..."
                      className={inputClass}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!newAmmoQuery.trim()}
                    onClick={handleAddManualAmmo}
                    className="shrink-0 h-9 gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" /> Aggiungi
                  </Button>
                </div>

                {quickAmmoPresets.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground block">
                      Aggiunta rapida dall&apos;Armeria:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {quickAmmoPresets.map((item, idx) => {
                        const info = computeAmmoEntryFromArmory(item);
                        return (
                          <button
                            key={`${item.id || item.name}-quick-${idx}`}
                            type="button"
                            onClick={() => handleAddAmmoFromArmory(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-950/30 hover:bg-emerald-900/50 px-2 py-1 text-[11px] font-medium text-emerald-100 transition-colors cursor-pointer"
                          >
                            <Plus className="h-3 w-3 text-emerald-300" />
                            <span>{info.name}</span>
                            <span className="font-mono text-[10px] text-emerald-300/90">
                              +{info.defaultQty}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* ELENCO MUNIZIONI */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase text-muted-foreground">
                    Contenuto ({stats.totalCount}/{stats.capacity})
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground">
                    Peso munizioni:{' '}
                    <strong className="text-foreground">
                      {quiver.isMagicWeightless ? '0 kg (magica)' : formatWeightKg(stats.ammoKg)}
                    </strong>
                  </span>
                </div>

                {visibleAmmo.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border/70 p-4 text-center text-xs text-muted-foreground italic">
                    Questa faretra è vuota. Usa uno dei pulsanti rapidi o cerca qui sopra per inserire frecce, quadrelli o altre munizioni.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleAmmo.map((ammo, ammoIdx) => {
                      const unitKg = parseWeightKg(ammo.unitWeight);
                      const rowTotalKg = quiver.isMagicWeightless
                        ? 0
                        : Math.round(unitKg * Math.max(0, Number(ammo.quantity) || 0) * 100) / 100;

                      return (
                        <div
                          key={ammo.id}
                          className="rounded-lg border border-border/70 bg-background/60 p-2.5 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1 min-w-0 flex-1">
                              {visibleAmmo.length > 1 && (
                                <div className="flex flex-col shrink-0">
                                  <button
                                    type="button"
                                    disabled={ammoIdx === 0}
                                    onClick={() => moveAmmoItem(ammo.id, -1)}
                                    className="h-4 w-5 flex items-center justify-center rounded-t border border-border/60 bg-background hover:bg-muted disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                    title="Sposta su"
                                  >
                                    <ArrowUp className="h-2.5 w-2.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={ammoIdx === visibleAmmo.length - 1}
                                    onClick={() => moveAmmoItem(ammo.id, 1)}
                                    className="h-4 w-5 flex items-center justify-center rounded-b border border-t-0 border-border/60 bg-background hover:bg-muted disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer"
                                    title="Sposta giù"
                                  >
                                    <ArrowDown className="h-2.5 w-2.5" />
                                  </button>
                                </div>
                              )}
                              <input
                                type="text"
                                value={ammo.name}
                                onChange={(e) => updateAmmoItem(ammo.id, { name: e.target.value })}
                                className={cn(inputClass, 'font-semibold text-xs h-8 flex-1 min-w-0')}
                              />
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                onClick={() => {
                                  const nextQty = (Number(ammo.quantity) || 0) - 1;
                                  setQtyDrafts((prev) => {
                                    if (!(ammo.id in prev)) return prev;
                                    const next = { ...prev };
                                    delete next[ammo.id];
                                    return next;
                                  });
                                  if (nextQty <= 0) {
                                    removeAmmoItem(ammo.id);
                                  } else {
                                    updateAmmoItem(ammo.id, { quantity: nextQty });
                                  }
                                }}
                                className="h-8 w-8"
                                title="Spara / Rimuovi 1"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </Button>
                              <input
                                type="number"
                                min={0}
                                value={qtyDrafts[ammo.id] ?? String(ammo.quantity)}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setQtyDrafts((prev) => ({ ...prev, [ammo.id]: raw }));
                                  const parsed = parseInt(raw, 10);
                                  if (!Number.isNaN(parsed) && parsed > 0) {
                                    updateAmmoItem(ammo.id, { quantity: parsed });
                                  }
                                }}
                                onBlur={(e) => commitAmmoQtyDraft(ammo, e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitAmmoQtyDraft(ammo, (e.target as HTMLInputElement).value);
                                    (e.target as HTMLInputElement).blur();
                                  }
                                }}
                                className={cn(inputClass, 'w-14 h-8 text-center font-mono font-bold px-1')}
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                onClick={() => {
                                  setQtyDrafts((prev) => {
                                    if (!(ammo.id in prev)) return prev;
                                    const next = { ...prev };
                                    delete next[ammo.id];
                                    return next;
                                  });
                                  updateAmmoItem(ammo.id, {
                                    quantity: (Number(ammo.quantity) || 0) + 1,
                                  });
                                }}
                                className="h-8 w-8"
                                title="Recupera / Aggiungi 1"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => removeAmmoItem(ammo.id)}
                                className="h-8 w-8 text-rose-400 hover:text-rose-300 hover:bg-rose-950/40"
                                title="Elimina munizione"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                            <div className="space-y-0.5">
                              <span className="text-muted-foreground block uppercase">Peso cad.</span>
                              <input
                                type="text"
                                value={ammo.unitWeight || ''}
                                onChange={(e) => updateAmmoItem(ammo.id, { unitWeight: e.target.value })}
                                placeholder="0,025 kg"
                                className={cn(inputClass, 'h-7 text-[11px] font-mono')}
                              />
                            </div>
                            <div className="space-y-0.5">
                              <span className="text-muted-foreground block uppercase">Danno</span>
                              <input
                                type="text"
                                value={ammo.damage || ''}
                                onChange={(e) => updateAmmoItem(ammo.id, { damage: e.target.value })}
                                placeholder="Es. 1d8, +1d6 fuoco"
                                className={cn(inputClass, 'h-7 text-[11px]')}
                              />
                            </div>
                            <div className="space-y-0.5 col-span-2">
                              <span className="text-muted-foreground block uppercase">
                                Proprietà ({quiver.isMagicWeightless ? 'peso fisso' : formatWeightKg(rowTotalKg)})
                              </span>
                              <input
                                type="text"
                                value={ammo.properties || ''}
                                onChange={(e) => updateAmmoItem(ammo.id, { properties: e.target.value })}
                                placeholder="Es. argentate, +1..."
                                className={cn(inputClass, 'h-7 text-[11px]')}
                              />
                            </div>
                          </div>

                          {ammo.description && (
                            <p className="text-[11px] text-muted-foreground leading-snug bg-muted/20 rounded px-2 py-1">
                              {ammo.description}
                            </p>
                          )}

                          {otherQuivers.length > 0 && ammo.quantity > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/50">
                              <ArrowRightLeft className="h-3 w-3 text-muted-foreground shrink-0" />
                              <span className="text-[10px] text-muted-foreground">Sposta in:</span>
                              {otherQuivers.map((target) => (
                                <React.Fragment key={target.id}>
                                  <button
                                    type="button"
                                    onClick={() => onTransferAmmo(quiver.id, target.id, ammo.id, 1)}
                                    className="text-[10px] px-1.5 py-0.5 rounded border border-border/70 bg-background hover:bg-muted text-foreground cursor-pointer"
                                  >
                                    +1 → {target.name}
                                  </button>
                                  {ammo.quantity >= 5 && (
                                    <button
                                      type="button"
                                      onClick={() => onTransferAmmo(quiver.id, target.id, ammo.id, 5)}
                                      className="text-[10px] px-1.5 py-0.5 rounded border border-border/70 bg-background hover:bg-muted text-foreground cursor-pointer"
                                    >
                                      +5 → {target.name}
                                    </button>
                                  )}
                                </React.Fragment>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* TAB IMPOSTAZIONI FARETRA */
            <div className="rounded-lg border border-border/70 bg-muted/15 p-3 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-6 space-y-1">
                  <label className="text-[10px] font-bold uppercase text-muted-foreground">
                    Nome Faretra (da Armeria)
                  </label>
                  <CompendiumAutocompleteInput
                    inline
                    value={quiver.name}
                    onValueChange={(val) => onUpdate({ ...quiver, name: val })}
                    getSuggestions={(q) =>
                      searchQuiverSuggestions(q, catalog, 8).map((item, i) => {
                        const defs = computeQuiverDefaultsFromArmory(item);
                        return {
                          id: `${item.id || item.name}-${i}`,
                          title: String(item.name || ''),
                          subtitle: `${defs.capacity} cap. • ${defs.emptyWeight}${defs.isMagicWeightless ? ' • Peso fisso' : ''}`,
                          badge: defs.isMagicWeightless ? 'Magica' : defs.position === 'leg' ? 'Gamba' : 'Schiena',
                          badgeVariant: defs.isMagicWeightless ? 'amber' : 'sky',
                          data: item,
                        };
                      })
                    }
                    onSelectSuggestion={(s) => handleApplyQuiverSuggestion(s.data)}
                    placeholder="Es. Faretra, Faretra di Ehlonna..."
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label className="text-[10px] font-bold uppercase text-muted-foreground">
                    Posizione
                  </label>
                  <select
                    value={quiver.position}
                    onChange={(e) =>
                      onUpdate({
                        ...quiver,
                        position: e.target.value === 'leg' ? 'leg' : 'back',
                      })
                    }
                    className={inputClass}
                  >
                    <option value="back">Da Schiena</option>
                    <option value="leg">Da Gamba</option>
                  </select>
                </div>

                <div className="sm:col-span-3 space-y-1">
                  <label className="text-[10px] font-bold uppercase text-muted-foreground">
                    Capienza max
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={quiver.capacity}
                    onChange={(e) =>
                      onUpdate({
                        ...quiver,
                        capacity: Math.max(1, parseInt(e.target.value, 10) || 1),
                      })
                    }
                    className={cn(inputClass, 'font-mono')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-4 space-y-1">
                  <label className="text-[10px] font-bold uppercase text-muted-foreground">
                    {quiver.isMagicWeightless ? 'Peso fisso totale' : 'Peso faretra vuota'}
                  </label>
                  <input
                    type="text"
                    value={quiver.emptyWeight || ''}
                    onChange={(e) => onUpdate({ ...quiver, emptyWeight: e.target.value })}
                    placeholder="0,5 kg"
                    className={cn(inputClass, 'font-mono')}
                  />
                </div>

                <div className="sm:col-span-8">
                  <label className="flex items-center gap-2 rounded-md border border-amber-500/35 bg-amber-950/20 px-2.5 py-2 text-xs text-amber-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(quiver.isMagicWeightless)}
                      onChange={(e) =>
                        onUpdate({ ...quiver, isMagicWeightless: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-amber-500 rounded shrink-0"
                    />
                    <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span className="leading-tight">
                      Faretra magica a peso fisso (ignora il peso delle munizioni)
                    </span>
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-muted-foreground">
                  Note faretra
                </label>
                <textarea
                  value={quiver.notes || ''}
                  onChange={(e) => onUpdate({ ...quiver, notes: e.target.value })}
                  placeholder="Es. scomparto giavellotti, effetto magico, posizione estrazione rapida..."
                  className={cn(inputClass, 'min-h-[60px] text-xs')}
                />
              </div>

              <div className="text-[10px] text-muted-foreground flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-border/50">
                <span>
                  Vuota: <strong className="font-mono text-foreground">{formatWeightKg(stats.emptyKg)}</strong>
                  {' • '}
                  Munizioni:{' '}
                  <strong className="font-mono text-foreground">
                    {quiver.isMagicWeightless ? '0 kg (magica)' : formatWeightKg(stats.ammoKg)}
                  </strong>
                </span>
                <span>
                  Totale faretra:{' '}
                  <strong className="font-mono text-primary">{formatWeightKg(stats.totalKg)}</strong>
                </span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 p-3 px-4 border-t bg-muted/15 flex-row items-center justify-between gap-2">
          <div>
            {quiver.backpackSourceKey ? (
              <span className="text-[11px] text-muted-foreground italic">
                Collegata allo Zaino — per rimuoverla, toglila dallo Zaino.
              </span>
            ) : confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    onDelete(quiver.id);
                    handleClose();
                  }}
                  className="h-8 text-xs gap-1"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Conferma elimina
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDelete(false)}
                  className="h-8 text-xs"
                >
                  Annulla
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmDelete(true)}
                className="h-8 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 gap-1"
              >
                <Trash2 className="h-3.5 w-3.5" /> Elimina faretra
              </Button>
            )}
          </div>
          <Button type="button" size="sm" onClick={handleClose} className="h-8 px-4">
            Chiudi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
