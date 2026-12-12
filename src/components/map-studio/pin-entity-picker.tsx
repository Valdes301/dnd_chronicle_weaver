'use client';

import React, { useMemo, useState } from 'react';
import {
  Gem,
  ImagePlus,
  Loader2,
  Plus,
  Search,
  Shield,
  Sparkles,
  StickyNote,
  Sword,
  User,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import { cn, safeJsonParse } from '@/lib/utils';
import type { Armor, MagicItem, Npc, NpcDetails, Weapon } from '@/lib/types';
import type { PinCategory, PinEntityType } from './types';

export type PinSourceTab = 'database' | 'treasure' | 'note';
export type DatabaseSubTab = 'npc' | 'item' | 'weapon' | 'armor';

export interface PickedPinEntity {
  category: PinCategory;
  title: string;
  content: string;
  imageUrl?: string | null;
  entityType?: PinEntityType;
  entityId?: string | null;
  entityMeta?: string | null;
}

interface PinEntityPickerProps {
  campaignId?: string;
  npcs: Npc[];
  items: MagicItem[];
  weapons: Weapon[];
  armor: Armor[];
  magicWeapons?: MagicItem[];
  magicArmor?: MagicItem[];
  activeSourceTab: PinSourceTab;
  onSourceTabChange: (tab: PinSourceTab) => void;
  activeDatabaseSubTab: DatabaseSubTab;
  onDatabaseSubTabChange: (subTab: DatabaseSubTab) => void;
  selectedImageUrl?: string | null;
  onImageUrlChange: (url: string | null) => void;
  onSelectEntity: (picked: PickedPinEntity) => void;
  onSelectAndClose?: (picked: PickedPinEntity) => void;
  onEntityCreated?: (payload: {
    kind: 'npc' | 'item' | 'weapon' | 'armor';
    npc?: Npc;
    magicItem?: MagicItem;
  }) => void;
}

function isWeaponItem(item: MagicItem): boolean {
  const t = (item.type || '').toLowerCase();
  return t.includes('arma') || t.includes('weapon') || t.includes('spada') || t.includes('arco');
}

function isArmorItem(item: MagicItem): boolean {
  const t = (item.type || '').toLowerCase();
  return (
    t.includes('armatura') ||
    t.includes('scudo') ||
    t.includes('armor') ||
    t.includes('shield')
  );
}

export function PinEntityPicker({
  campaignId,
  npcs,
  items,
  weapons,
  armor,
  magicWeapons = [],
  magicArmor = [],
  activeSourceTab,
  onSourceTabChange,
  activeDatabaseSubTab,
  onDatabaseSubTabChange,
  selectedImageUrl,
  onImageUrlChange,
  onSelectEntity,
  onSelectAndClose,
  onEntityCreated,
}: PinEntityPickerProps) {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [createMode, setCreateMode] = useState<DatabaseSubTab | null>(null);
  const [isSavingNew, setIsSavingNew] = useState(false);
  const [isUploadingImg, setIsUploadingImg] = useState(false);

  const handlePick = (picked: PickedPinEntity) => {
    if (onSelectAndClose) {
      onSelectAndClose(picked);
    } else {
      onSelectEntity(picked);
    }
  };

  // Quick-create form fields
  const [newName, setNewName] = useState('');
  const [newSubA, setNewSubA] = useState(''); // NPC: race | Item: type | Weapon: weapon type | Armor: armor type
  const [newSubB, setNewSubB] = useState(''); // NPC: occupation | Item: rarity | Weapon: damage | Armor: CA
  const [newSubC, setNewSubC] = useState(''); // Cost / Rarity
  const [newDesc, setNewDesc] = useState('');
  const [newImageUrl, setNewImageUrl] = useState<string | null>(null);

  const resetCreateForm = (kind: DatabaseSubTab | null) => {
    setCreateMode(kind);
    setNewName('');
    setNewSubA(
      kind === 'npc'
        ? 'Umano'
        : kind === 'weapon'
          ? 'Arma (spada)'
          : kind === 'armor'
            ? 'Armatura (media)'
            : 'Oggetto meraviglioso'
    );
    setNewSubB(
      kind === 'npc'
        ? ''
        : kind === 'weapon'
          ? '1d8 tagliente'
          : kind === 'armor'
            ? 'CA 14 + Des'
            : 'Comune'
    );
    setNewSubC(kind === 'item' ? '' : 'Comune');
    setNewDesc('');
    setNewImageUrl(null);
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'quick-create' | 'pin'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploadingImg(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (ev) => resolve(String(ev.target?.result || ''));
        reader.onerror = () => reject(new Error('Errore lettura file immagine.'));
        reader.readAsDataURL(file);
      });
      const prefix = (newName || target || 'pin').trim();
      const uploadRes = await actions.uploadGenericImage(dataUrl, prefix);
      const finalUrl = uploadRes?.success && uploadRes?.data?.url ? uploadRes.data.url : dataUrl;
      if (target === 'quick-create') {
        setNewImageUrl(finalUrl);
      } else {
        onImageUrlChange(finalUrl);
      }
      toast({ title: 'Immagine caricata' });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore immagine',
        description: err?.message || 'Impossibile caricare immagine.',
      });
    } finally {
      setIsUploadingImg(false);
    }
  };

  const normalizedNpcs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return npcs
      .map((n) => {
        const d = safeJsonParse<Partial<NpcDetails>>(n.details, {});
        const summary = [
          d.occupation || n.status,
          d.appearance || d.personality || d.encounterHook,
        ]
          .filter(Boolean)
          .join(' — ');
        return {
          raw: n,
          details: d,
          imageUrl: d.imageUrl || null,
          meta: [n.race, d.occupation].filter(Boolean).join(' • '),
          summary,
        };
      })
      .filter((entry) => {
        if (!q) return true;
        return (
          entry.raw.name.toLowerCase().includes(q) ||
          entry.meta.toLowerCase().includes(q) ||
          entry.summary.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [npcs, search]);

  const normalizedItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((i) => !isWeaponItem(i) && !isArmorItem(i))
      .filter((i) => {
        if (!q) return true;
        return (
          i.name.toLowerCase().includes(q) ||
          (i.type || '').toLowerCase().includes(q) ||
          (i.rarity || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [items, search]);

  const normalizedWeapons = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<
      string,
      {
        id?: string;
        name: string;
        type: string;
        damage: string;
        rarity: string;
        cost: string;
        description: string;
        imageUrl?: string | null;
      }
    >();

    for (const mw of [...magicWeapons, ...items.filter(isWeaponItem)]) {
      const key = mw.name.toLowerCase().trim();
      map.set(key, {
        id: mw.id,
        name: mw.name,
        type: mw.type || 'Arma',
        damage: mw.damage || '',
        rarity: mw.rarity || 'Comune',
        cost: mw.cost || '',
        description: mw.description || '',
        imageUrl: mw.imageUrl || mw.thumbnailUrl || null,
      });
    }
    for (const w of weapons) {
      const key = w.name.toLowerCase().trim();
      if (!map.has(key)) {
        map.set(key, {
          name: w.name,
          type: w.type || 'Arma',
          damage: w.damage || '',
          rarity: w.rarity || 'Comune',
          cost: w.cost || '',
          description: [w.properties, w.weight ? `Peso: ${w.weight}` : ''].filter(Boolean).join(' • '),
          imageUrl: null,
        });
      }
    }

    return Array.from(map.values())
      .filter((w) => {
        if (!q) return true;
        return (
          w.name.toLowerCase().includes(q) ||
          w.type.toLowerCase().includes(q) ||
          w.damage.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [weapons, magicWeapons, items, search]);

  const normalizedArmor = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<
      string,
      {
        id?: string;
        name: string;
        type: string;
        ac: string;
        rarity: string;
        cost: string;
        description: string;
        imageUrl?: string | null;
      }
    >();

    for (const ma of [...magicArmor, ...items.filter(isArmorItem)]) {
      const key = ma.name.toLowerCase().trim();
      map.set(key, {
        id: ma.id,
        name: ma.name,
        type: ma.type || 'Armatura',
        ac: ma.damage || '',
        rarity: ma.rarity || 'Comune',
        cost: ma.cost || '',
        description: ma.description || '',
        imageUrl: ma.imageUrl || ma.thumbnailUrl || null,
      });
    }
    for (const a of armor) {
      const key = a.name.toLowerCase().trim();
      if (!map.has(key)) {
        map.set(key, {
          name: a.name,
          type: a.type || 'Armatura',
          ac: a.armorClass || '',
          rarity: a.rarity || 'Comune',
          cost: a.cost || '',
          description: [
            a.armorClass ? `CA: ${a.armorClass}` : '',
            a.stealth && a.stealth !== '—' ? `Furtività: ${a.stealth}` : '',
            a.strength && a.strength !== '—' ? `Forza: ${a.strength}` : '',
          ]
            .filter(Boolean)
            .join(' • '),
          imageUrl: null,
        });
      }
    }

    return Array.from(map.values())
      .filter((a) => {
        if (!q) return true;
        return (
          a.name.toLowerCase().includes(q) ||
          a.type.toLowerCase().includes(q) ||
          a.ac.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [armor, magicArmor, items, search]);

  const handleSaveAndPickNewEntity = async () => {
    if (!createMode || !newName.trim()) {
      toast({ variant: 'destructive', title: 'Nome obbligatorio', description: 'Inserisci un nome valido.' });
      return;
    }

    setIsSavingNew(true);
    try {
      const cleanName = newName.trim();
      if (createMode === 'npc') {
        const detailsObj: NpcDetails = {
          name: cleanName,
          race: newSubA.trim() || 'Umano',
          occupation: newSubB.trim() || 'Avventuriero',
          appearance: newDesc.trim() || '',
          personality: '',
          mannerism: '',
          secret: '',
          encounterHook: newDesc.trim() || '',
          imageUrl: newImageUrl || null,
        };
        const payload = {
          campaignId: campaignId || 'system',
          name: cleanName,
          race: detailsObj.race,
          gender: 'Indefinito',
          age: 'Adulto',
          status: 'Attivo',
          alignment: 'Neutrale',
          details: JSON.stringify(detailsObj),
        };
        const res = await actions.saveNpc(payload);
        if (!res?.success) {
          throw new Error(res?.error || 'Impossibile salvare il PNG nella sezione Anagrafe.');
        }
        const savedId = res?.data?.id || `npc-${Date.now()}`;
        const now = new Date().toISOString();
        const createdNpc: Npc = {
          id: savedId,
          campaignId: campaignId || 'system',
          name: cleanName,
          race: detailsObj.race,
          gender: 'Indefinito',
          age: 'Adulto',
          status: 'Attivo',
          alignment: 'Neutrale',
          details: JSON.stringify(detailsObj),
          createdAt: now,
          updatedAt: now,
        };
        onEntityCreated?.({ kind: 'npc', npc: createdNpc });
        handlePick({
          category: 'npc',
          title: cleanName,
          content: [detailsObj.race, detailsObj.occupation, newDesc.trim()].filter(Boolean).join('\n'),
          imageUrl: newImageUrl || null,
          entityType: 'npc',
          entityId: savedId,
          entityMeta: [detailsObj.race, detailsObj.occupation].filter(Boolean).join(' • '),
        });
        toast({ title: 'PNG salvato e collegato', description: `"${cleanName}" aggiunto all'Anagrafe PNG.` });
      } else {
        const isWeapon = createMode === 'weapon';
        const isArmor = createMode === 'armor';
        const resolvedType =
          newSubA.trim() ||
          (isWeapon ? 'Arma (personalizzata)' : isArmor ? 'Armatura (personalizzata)' : 'Oggetto meraviglioso');
        const ensuredType =
          isWeapon && !resolvedType.toLowerCase().includes('arma')
            ? `Arma (${resolvedType})`
            : isArmor &&
                !resolvedType.toLowerCase().includes('armatura') &&
                !resolvedType.toLowerCase().includes('scudo')
              ? `Armatura (${resolvedType})`
              : resolvedType;

        const payload = {
          campaignId: campaignId || 'system',
          name: cleanName,
          type: ensuredType,
          rarity: isWeapon || isArmor ? newSubC.trim() || 'Comune' : newSubB.trim() || 'Comune',
          attunement: 'No',
          cost: isWeapon || isArmor ? '' : newSubC.trim() || 'N/D',
          damage: isWeapon || isArmor ? newSubB.trim() : '',
          techType: isWeapon ? ('damage' as const) : isArmor ? ('defense' as const) : ('none' as const),
          description: newDesc.trim() || `${ensuredType} creato dallo Studio Mappe.`,
          imageUrl: newImageUrl || null,
          thumbnailUrl: newImageUrl || null,
          source: 'created' as const,
        };

        const res = await actions.saveMagicItem(payload);
        if (!res?.success) {
          throw new Error(res?.error || 'Impossibile salvare nella sezione dedicata.');
        }
        const savedId = res?.data?.id || `item-${Date.now()}`;
        const createdItem: MagicItem = { ...payload, id: savedId };
        onEntityCreated?.({ kind: createMode, magicItem: createdItem });
        handlePick({
          category: createMode,
          title: cleanName,
          content: [
            `${ensuredType} • ${payload.rarity}`,
            payload.damage ? `${isArmor ? 'Difesa' : 'Danno'}: ${payload.damage}` : '',
            payload.cost && payload.cost !== 'N/D' ? `Costo: ${payload.cost}` : '',
            newDesc.trim(),
          ]
            .filter(Boolean)
            .join('\n'),
          imageUrl: newImageUrl || null,
          entityType: createMode,
          entityId: savedId,
          entityMeta: [ensuredType, payload.damage || payload.rarity].filter(Boolean).join(' • '),
        });
        toast({
          title:
            createMode === 'weapon'
              ? 'Arma salvata in Armeria'
              : createMode === 'armor'
                ? 'Armatura salvata in Armeria'
                : 'Oggetto salvato in Oggetti',
          description: `"${cleanName}" salvato nella relativa sezione e pronto sulla mappa.`,
        });
      }
      resetCreateForm(null);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore salvataggio',
        description: err?.message || 'Impossibile salvare il nuovo elemento.',
      });
    } finally {
      setIsSavingNew(false);
    }
  };

  const mainTabs: Array<{ id: PinSourceTab; label: string }> = [
    { id: 'database', label: 'Database' },
    { id: 'treasure', label: 'Scrigno' },
    { id: 'note', label: 'Note' },
  ];

  const databaseSubTabs: Array<{ id: DatabaseSubTab; label: string }> = [
    { id: 'npc', label: `PNG (${npcs.length})` },
    { id: 'item', label: 'Oggetti' },
    { id: 'weapon', label: 'Armi' },
    { id: 'armor', label: 'Armature' },
  ];

  return (
    <div className="space-y-2.5">
      {/* 3 Sezioni Principali: Database, Scrigno, Note */}
      <div className="grid grid-cols-3 gap-1">
        {mainTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              onSourceTabChange(t.id);
              setCreateMode(null);
              if (t.id === 'treasure') {
                onSelectEntity({ category: 'treasure', title: 'Scrigno del Tesoro', content: '' });
              } else if (t.id === 'note') {
                onSelectEntity({ category: 'note', title: 'Nota Mappa', content: '' });
              }
            }}
            className={cn(
              'py-1.5 px-2 rounded-md text-xs font-semibold border transition-colors text-center',
              activeSourceTab === t.id
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-background/50 text-muted-foreground border-border/70 hover:text-foreground'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sotto-sezioni Database (PNG, Oggetti, Armi, Armature) */}
      {activeSourceTab === 'database' && (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-4 gap-1">
            {databaseSubTabs.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => {
                  onDatabaseSubTabChange(sub.id);
                  setCreateMode(null);
                }}
                className={cn(
                  'py-1 px-1 rounded text-[11px] font-medium border transition-colors text-center truncate',
                  activeDatabaseSubTab === sub.id
                    ? 'bg-secondary text-secondary-foreground border-primary/60 font-semibold'
                    : 'bg-background/40 text-muted-foreground border-border/60 hover:text-foreground'
                )}
              >
                {sub.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Immagine personalizzata opzionale per segnalino corrente */}
      <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/40 px-2.5 py-1.5">
        <div className="flex items-center gap-2 min-w-0">
          {selectedImageUrl ? (
            <img
              src={selectedImageUrl}
              alt="Foto segnalino"
              className="h-8 w-8 rounded-full object-cover border border-primary/60 shrink-0"
            />
          ) : (
            <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center shrink-0">
              <ImagePlus className="h-4 w-4 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-medium truncate">
              {selectedImageUrl ? 'Foto segnalino attiva' : 'Icona categoria (o carica foto)'}
            </p>
            <p className="text-[10px] text-muted-foreground truncate">
              Senza foto mostra l&apos;icona dedicata sulla mappa
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <label className="cursor-pointer">
            <input
              type="file"
              accept="image/*"
              className="hidden"
              disabled={isUploadingImg}
              onChange={(e) => void handleUploadImage(e, 'pin')}
            />
            <span className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] hover:bg-muted">
              {isUploadingImg ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImagePlus className="h-3 w-3" />}
              Foto
            </span>
          </label>
          {selectedImageUrl && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              onClick={() => onImageUrlChange(null)}
              title="Rimuovi foto (usa icona categoria)"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Sezione selezione / creazione rapida dalle categorie database */}
      {activeSourceTab === 'database' && (
        <div className="rounded-lg border border-border/70 bg-background/50 p-2.5 space-y-2">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  activeDatabaseSubTab === 'npc'
                    ? 'Cerca PNG...'
                    : activeDatabaseSubTab === 'item'
                      ? 'Cerca oggetto...'
                      : activeDatabaseSubTab === 'weapon'
                        ? 'Cerca arma...'
                        : 'Cerca armatura o scudo...'
                }
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant={createMode === activeDatabaseSubTab ? 'secondary' : 'outline'}
              className="h-8 text-[11px] gap-1 shrink-0"
              onClick={() =>
                createMode === activeDatabaseSubTab
                  ? resetCreateForm(null)
                  : resetCreateForm(activeDatabaseSubTab)
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Crea e Salva
            </Button>
          </div>

          {createMode === activeDatabaseSubTab ? (
            <div className="rounded-md border border-primary/40 bg-card/90 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5 text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  {createMode === 'npc'
                    ? 'Nuovo PNG (salva in Anagrafe PNG)'
                    : createMode === 'weapon'
                      ? 'Nuova Arma (salva in Equipaggiamento)'
                      : createMode === 'armor'
                        ? 'Nuova Armatura (salva in Equipaggiamento)'
                        : 'Nuovo Oggetto (salva in Oggetti)'}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => resetCreateForm(null)}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>

              <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={
                    createMode === 'npc'
                      ? 'Nome PNG...'
                      : createMode === 'weapon'
                        ? 'Nome arma...'
                        : createMode === 'armor'
                          ? 'Nome armatura / scudo...'
                          : 'Nome oggetto...'
                  }
                  className="h-8 text-xs"
                />
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={isUploadingImg}
                    onChange={(e) => void handleUploadImage(e, 'quick-create')}
                  />
                  <span className="inline-flex items-center gap-1 rounded border border-dashed border-border px-2 h-8 text-[11px] hover:bg-muted">
                    {newImageUrl ? (
                      <img src={newImageUrl} alt="Preview" className="h-5 w-5 rounded-full object-cover" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                    Foto
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[10px] text-muted-foreground">
                    {createMode === 'npc' ? 'Razza' : 'Tipo'}
                  </Label>
                  <Input
                    value={newSubA}
                    onChange={(e) => setNewSubA(e.target.value)}
                    className="h-7 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] text-muted-foreground">
                    {createMode === 'npc'
                      ? 'Ruolo / Occupazione'
                      : createMode === 'weapon'
                        ? 'Danno'
                        : createMode === 'armor'
                          ? 'Classe Armatura (CA)'
                          : 'Rarità'}
                  </Label>
                  <Input
                    value={newSubB}
                    onChange={(e) => setNewSubB(e.target.value)}
                    className="h-7 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] text-muted-foreground">
                  {createMode === 'item'
                    ? 'Costo / Valore (opzionale)'
                    : createMode === 'npc'
                      ? 'Descrizione / Tratti / Aggancio'
                      : 'Rarità / Proprietà e Descrizione'}
                </Label>
                {createMode !== 'npc' && (
                  <Input
                    value={newSubC}
                    onChange={(e) => setNewSubC(e.target.value)}
                    placeholder={createMode === 'item' ? 'es. 250 mo' : 'Rarità (es. Comune, Rara...)'}
                    className="h-7 text-xs mb-1.5"
                  />
                )}
                <Textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  rows={2}
                  placeholder="Dettagli o effetti da salvare nella sezione e mostrare sulla mappa..."
                  className="text-xs resize-none"
                />
              </div>

              <Button
                type="button"
                size="sm"
                disabled={isSavingNew || !newName.trim()}
                onClick={() => void handleSaveAndPickNewEntity()}
                className="w-full h-8 text-xs gap-1.5"
              >
                {isSavingNew ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Salva nella Sezione & Usa come Segnalino
              </Button>
            </div>
          ) : (
            <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
              {activeDatabaseSubTab === 'npc' &&
                (normalizedNpcs.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground text-center py-4">
                    Nessun PNG trovato. Usa &quot;Crea e Salva&quot; per inserirne uno ora.
                  </p>
                ) : (
                  normalizedNpcs.map((entry) => (
                    <button
                      key={entry.raw.id}
                      type="button"
                      onClick={() =>
                        handlePick({
                          category: 'npc',
                          title: entry.raw.name,
                          content: entry.summary || entry.meta,
                          imageUrl: entry.imageUrl,
                          entityType: 'npc',
                          entityId: entry.raw.id,
                          entityMeta: entry.meta,
                        })
                      }
                      className="w-full flex items-center gap-2 rounded-md border border-border/50 bg-card/70 hover:border-primary/60 hover:bg-primary/10 px-2 py-1.5 text-left transition-colors"
                    >
                      {entry.imageUrl ? (
                        <img
                          src={entry.imageUrl}
                          alt={entry.raw.name}
                          className="h-7 w-7 rounded-full object-cover border border-emerald-500/60 shrink-0"
                        />
                      ) : (
                        <div className="h-7 w-7 rounded-full bg-emerald-600/20 text-emerald-400 flex items-center justify-center shrink-0">
                          <User className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{entry.raw.name}</p>
                        {entry.meta && (
                          <p className="text-[10px] text-muted-foreground truncate">{entry.meta}</p>
                        )}
                      </div>
                      <Badge variant="outline" className="text-[9px] h-4 px-1 shrink-0">
                        PNG
                      </Badge>
                    </button>
                  ))
                ))}

              {activeDatabaseSubTab === 'item' &&
                (normalizedItems.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground text-center py-4">
                    Nessun oggetto trovato. Usa &quot;Crea e Salva&quot; per inserirne uno ora.
                  </p>
                ) : (
                  normalizedItems.map((it) => (
                    <button
                      key={`${it.id || it.name}`}
                      type="button"
                      onClick={() =>
                        handlePick({
                          category: 'item',
                          title: it.name,
                          content: [
                            `${it.type} • ${it.rarity}`,
                            it.cost && it.cost !== 'N/D' ? `Valore: ${it.cost}` : '',
                            it.description,
                          ]
                            .filter(Boolean)
                            .join('\n'),
                          imageUrl: it.imageUrl || it.thumbnailUrl || null,
                          entityType: 'item',
                          entityId: it.id || it.name,
                          entityMeta: [it.type, it.rarity].filter(Boolean).join(' • '),
                        })
                      }
                      className="w-full flex items-center gap-2 rounded-md border border-border/50 bg-card/70 hover:border-primary/60 hover:bg-primary/10 px-2 py-1.5 text-left transition-colors"
                    >
                      {it.imageUrl || it.thumbnailUrl ? (
                        <img
                          src={it.imageUrl || it.thumbnailUrl || ''}
                          alt={it.name}
                          className="h-7 w-7 rounded-full object-cover border border-teal-500/60 shrink-0"
                        />
                      ) : (
                        <div className="h-7 w-7 rounded-full bg-teal-600/20 text-teal-400 flex items-center justify-center shrink-0">
                          <Gem className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{it.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {[it.type, it.rarity, it.cost].filter(Boolean).join(' • ')}
                        </p>
                      </div>
                    </button>
                  ))
                ))}

              {activeDatabaseSubTab === 'weapon' &&
                (normalizedWeapons.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground text-center py-4">
                    Nessuna arma trovata. Usa &quot;Crea e Salva&quot; per inserirne una ora.
                  </p>
                ) : (
                  normalizedWeapons.map((w) => (
                    <button
                      key={`${w.id || w.name}`}
                      type="button"
                      onClick={() =>
                        handlePick({
                          category: 'weapon',
                          title: w.name,
                          content: [
                            `${w.type} • ${w.rarity}`,
                            w.damage ? `Danno: ${w.damage}` : '',
                            w.cost ? `Costo: ${w.cost}` : '',
                            w.description,
                          ]
                            .filter(Boolean)
                            .join('\n'),
                          imageUrl: w.imageUrl || null,
                          entityType: 'weapon',
                          entityId: w.id || w.name,
                          entityMeta: [w.damage, w.rarity].filter(Boolean).join(' • '),
                        })
                      }
                      className="w-full flex items-center gap-2 rounded-md border border-border/50 bg-card/70 hover:border-primary/60 hover:bg-primary/10 px-2 py-1.5 text-left transition-colors"
                    >
                      {w.imageUrl ? (
                        <img
                          src={w.imageUrl}
                          alt={w.name}
                          className="h-7 w-7 rounded-full object-cover border border-rose-500/60 shrink-0"
                        />
                      ) : (
                        <div className="h-7 w-7 rounded-full bg-rose-600/20 text-rose-400 flex items-center justify-center shrink-0">
                          <Sword className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{w.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {[w.type, w.damage, w.rarity].filter(Boolean).join(' • ')}
                        </p>
                      </div>
                    </button>
                  ))
                ))}

              {activeDatabaseSubTab === 'armor' &&
                (normalizedArmor.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground text-center py-4">
                    Nessuna armatura trovata. Usa &quot;Crea e Salva&quot; per inserirne una ora.
                  </p>
                ) : (
                  normalizedArmor.map((a) => (
                    <button
                      key={`${a.id || a.name}`}
                      type="button"
                      onClick={() =>
                        handlePick({
                          category: 'armor',
                          title: a.name,
                          content: [
                            `${a.type} • ${a.rarity}`,
                            a.ac ? `CA: ${a.ac}` : '',
                            a.cost ? `Costo: ${a.cost}` : '',
                            a.description,
                          ]
                            .filter(Boolean)
                            .join('\n'),
                          imageUrl: a.imageUrl || null,
                          entityType: 'armor',
                          entityId: a.id || a.name,
                          entityMeta: [a.ac ? `CA ${a.ac}` : '', a.rarity].filter(Boolean).join(' • '),
                        })
                      }
                      className="w-full flex items-center gap-2 rounded-md border border-border/50 bg-card/70 hover:border-primary/60 hover:bg-primary/10 px-2 py-1.5 text-left transition-colors"
                    >
                      {a.imageUrl ? (
                        <img
                          src={a.imageUrl}
                          alt={a.name}
                          className="h-7 w-7 rounded-full object-cover border border-indigo-500/60 shrink-0"
                        />
                      ) : (
                        <div className="h-7 w-7 rounded-full bg-indigo-600/20 text-indigo-400 flex items-center justify-center shrink-0">
                          <Shield className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{a.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {[a.type, a.ac ? `CA ${a.ac}` : '', a.rarity].filter(Boolean).join(' • ')}
                        </p>
                      </div>
                    </button>
                  ))
                ))}
            </div>
          )}
        </div>
      )}

      {activeSourceTab === 'note' && (
        <div className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200 flex items-center gap-2">
          <StickyNote className="h-4 w-4 text-amber-400 shrink-0" />
          <span>
            Nota interattiva: il testo apparirà e scomparirà toccando il segnalino sulla mappa.
          </span>
        </div>
      )}
    </div>
  );
}
