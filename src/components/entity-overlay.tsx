'use client';

import { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import {
  Beaker,
  Heart,
  ImagePlus,
  Loader2,
  Pencil,
  Save,
  Shield,
  Sparkles,
  Sword,
  Trophy,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { NpcDetailCard, MagicItemDetailCard, MonsterDetailCard } from './ui/entity-detail-cards';
import { isPlayerMode } from '@/lib/pin-storage';
import { SendToBackpackDialog } from './send-to-backpack-dialog';
import { WEAPON_MASTERY_OPTIONS, getWeaponMasteryInfo, normalizeWeaponMastery } from '@/lib/weapon-utils';
import { isStandaloneMobileRuntime } from '@/lib/platform/runtime';
import * as actions from '@/lib/platform/client-actions';
import { useToast } from '@/hooks/use-toast';
import type { PlayerCharacter, TechType } from '@/lib/types';

const EQUIPMENT_TYPE_GROUPS: { id: string; label: string; options: string[] }[] = [
  {
    id: 'objects',
    label: 'Oggetti & Equipaggiamento',
    options: [
      'Oggetto comune',
      'Attrezzatura da avventuriero',
      'Strumento / Kit',
      'Contenitore / Cassa',
      'Pozione',
      'Pergamena',
      'Anello',
      'Amuleto / Talismano',
      'Bacchetta',
      'Verga',
      'Bastone',
      'Oggetto meraviglioso',
      'Tesoro / Gemma',
      'Reliquia / Artefatto',
    ],
  },
  {
    id: 'weapons',
    label: 'Armi & Munizioni',
    options: [
      'Arma',
      'Arma Semplice da Mischia',
      'Arma Semplice a Distanza',
      'Arma da Guerra da Mischia',
      'Arma da Guerra a Distanza',
      'Munizioni',
      'Faretra / Contenitore Munizioni',
      'Faretra Magica',
    ],
  },
  {
    id: 'armor',
    label: 'Armature & Scudi',
    options: [
      'Armatura',
      'Armatura Leggera',
      'Armatura Media',
      'Armatura Pesante',
      'Scudo',
    ],
  },
  {
    id: 'siege',
    label: 'Assedio & Veicoli',
    options: [
      "Strumento d'assedio",
      'Veicolo / Cavalcatura',
    ],
  },
];

const EQUIPMENT_TYPE_VALUE_SET = new Set(
  EQUIPMENT_TYPE_GROUPS.flatMap((group) => group.options)
);

const TECH_TYPE_OPTIONS: { id: TechType; label: string; icon: any }[] = [
  { id: 'damage', icon: Sword, label: 'Danno' },
  { id: 'defense', icon: Shield, label: 'Difesa' },
  { id: 'cure', icon: Heart, label: 'Cura' },
  { id: 'alchemy', icon: Beaker, label: 'Pozione' },
  { id: 'charges', icon: Zap, label: 'Cariche' },
  { id: 'reward', icon: Trophy, label: 'Premio' },
  { id: 'none', icon: X, label: 'Nessuna' },
];

type ItemEditDraft = {
  name: string;
  type: string;
  rarity: string;
  attunement: string;
  cost: string;
  damage: string;
  weight: string;
  mastery: string;
  properties: string;
  strength: string;
  stealth: string;
  techType: TechType;
  description: string;
  imageUrl: string;
};

async function callEquipmentAiFromOverlay(
  payload: { mode: 'complete' | 'enrich'; item: Record<string, any> }
): Promise<{ success: boolean; data?: any; error?: string }> {
  if (isStandaloneMobileRuntime()) {
    const { mobileGenerateEquipmentAi } = await import('@/lib/platform/mobile-ai-flows');
    return mobileGenerateEquipmentAi(payload);
  }
  const res = await fetch('/api/ai/generate-equipment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const rawText = await res.text();
  let json: any = null;
  try {
    json = rawText ? JSON.parse(rawText) : null;
  } catch {
    throw new Error(`Risposta non valida dal server (HTTP ${res.status}).`);
  }
  if (!res.ok || !json?.success || !json?.data) {
    throw new Error(json?.error || `Errore dal server (HTTP ${res.status}).`);
  }
  return json;
}

function buildInitialItemDraft(entity: any): ItemEditDraft {
  const stats = entity?.stats || {};
  const rawType = String(stats.type || (entity?.type === 'Weapon' ? 'Arma' : entity?.type === 'Armor' ? 'Armatura' : 'Oggetto meraviglioso')).trim();
  const rawTech = (stats.techType || (entity?.type === 'Armor' ? 'defense' : entity?.type === 'Weapon' ? 'damage' : 'none')) as TechType;
  const rawDamage = String(stats.damage || stats.armorClass || '').trim();
  const cleanDash = (v: unknown) => {
    const s = String(v ?? '').trim();
    return s === '—' || s === '-' || s === 'N/D' ? '' : s;
  };
  return {
    name: String(stats.name || entity?.name || '').trim(),
    type: rawType || 'Oggetto meraviglioso',
    rarity: String(stats.rarity || 'Comune').trim(),
    attunement: String(stats.attunement || 'No').trim(),
    cost: cleanDash(stats.cost),
    damage: cleanDash(rawDamage),
    weight: cleanDash(stats.weight),
    mastery: normalizeWeaponMastery(stats.mastery),
    properties: cleanDash(stats.properties),
    strength: cleanDash(stats.strength),
    stealth: cleanDash(stats.stealth),
    techType: rawTech,
    description: String(entity?.description || stats.description || '').trim(),
    imageUrl: String(stats.imageUrl || entity?.imageUrl || '').trim(),
  };
}

export function EntityOverlay({ entity, open, onOpenChange, onSave, campaignId, playerCharacters }: { 
    entity: any; 
    open: boolean; 
    onOpenChange: (open: boolean) => void;
    onSave: (entity: any, options?: { isEdit?: boolean; previousName?: string }) => Promise<any> | void;
    campaignId?: string;
    playerCharacters?: PlayerCharacter[];
}) {
    const [playerMode, setPlayerMode] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [isCompletingAi, setIsCompletingAi] = useState(false);
    const [isEnrichingAi, setIsEnrichingAi] = useState(false);
    const [descriptionBackup, setDescriptionBackup] = useState<string | null>(null);
    const [customTypeMode, setCustomTypeMode] = useState(false);
    const [draft, setDraft] = useState<ItemEditDraft>(() => buildInitialItemDraft(entity));
    const initialNameRef = useRef<string>('');
    const lastEntitySignatureRef = useRef<string>('');
    const { toast } = useToast();

    useEffect(() => {
        setPlayerMode(isPlayerMode());
        const handlePlayerModeChange = (e: any) => {
            setPlayerMode(Boolean(e.detail?.isPlayerMode));
        };
        window.addEventListener('dnd-player-mode-changed', handlePlayerModeChange);
        return () => window.removeEventListener('dnd-player-mode-changed', handlePlayerModeChange);
    }, []);

    useEffect(() => {
        if (!open || !entity) {
            setIsEditing(false);
            setDescriptionBackup(null);
            lastEntitySignatureRef.current = '';
            return;
        }
        const sig = `${entity.type || ''}::${entity.id || entity.stats?.id || ''}::${entity.name || ''}`;
        if (lastEntitySignatureRef.current !== sig) {
            lastEntitySignatureRef.current = sig;
            setIsEditing(false);
            setDescriptionBackup(null);
            setDraft(buildInitialItemDraft(entity));
        }
    }, [open, entity]);

    if (!entity) return null;

    const rawId = entity.id || entity.stats?.id;
    const isSyntheticBaseId =
      typeof rawId === 'string' &&
      (rawId.startsWith('weapon:') || rawId.startsWith('armor:'));
    const isExisting = Boolean(rawId && !isSyntheticBaseId && entity.stats?.source !== 'base');
    const isItemEntity = entity.type === 'MagicItem' || entity.type === 'Weapon' || entity.type === 'Armor';
    const resolvedCampaignId = campaignId || entity.stats?.campaignId || entity.campaignId;
    const sendableItem = isItemEntity
        ? {
            ...(entity.stats || {}),
            name: entity.stats?.name || entity.name,
            type: entity.stats?.type || entity.type,
            rarity: entity.stats?.rarity || entity.rarity,
            cost: entity.stats?.cost || entity.cost,
            damage: entity.stats?.damage || entity.damage,
            armorClass: entity.stats?.armorClass || entity.armorClass,
            properties: entity.stats?.properties || entity.properties,
            weight: entity.stats?.weight || entity.weight,
            mastery: entity.stats?.mastery || entity.mastery,
            attunement: entity.stats?.attunement || entity.attunement,
            description: entity.stats?.description || entity.description || '',
            imageUrl: entity.stats?.imageUrl || entity.imageUrl || null,
          }
        : null;

    const showItemSend = Boolean(isItemEntity && sendableItem && resolvedCampaignId && !playerMode);
    const canEditItem = Boolean(isItemEntity && !playerMode);

    const startEditingItem = () => {
        const nextDraft = buildInitialItemDraft(entity);
        initialNameRef.current = String(entity.stats?.name || entity.name || '').trim();
        setDraft(nextDraft);
        setCustomTypeMode(Boolean(nextDraft.type && !EQUIPMENT_TYPE_VALUE_SET.has(nextDraft.type)));
        setDescriptionBackup(null);
        setIsEditing(true);
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploading(true);
        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const result = await actions.uploadGenericImage(event.target?.result as string, draft.name || 'oggetto');
                if (result.success && result.data?.url) {
                    setDraft((prev) => ({ ...prev, imageUrl: result.data.url }));
                    toast({ title: 'Immagine caricata!' });
                } else {
                    toast({ variant: 'destructive', title: 'Errore caricamento', description: result.error });
                }
            } finally {
                setIsUploading(false);
            }
        };
        reader.readAsDataURL(file);
    };

    const handleCompleteWithAi = async () => {
        const trimmedName = draft.name.trim();
        if (!trimmedName) {
            toast({ variant: 'destructive', title: 'Nome mancante', description: 'Inserisci almeno il nome prima di completare i dati.' });
            return;
        }
        setIsCompletingAi(true);
        try {
            const json = await callEquipmentAiFromOverlay({
                mode: 'complete',
                item: { ...draft, name: trimmedName },
            });
            const filled = json.data || {};
            const isEmpty = (v?: string | null) => !v || !v.trim() || v.trim() === '—' || v.trim() === '-' || v.trim().toLowerCase() === 'n/d';
            setDraft((prev) => {
                const nextType = filled.type && isEmpty(prev.type) ? String(filled.type).trim() : prev.type;
                setCustomTypeMode(Boolean(nextType && !EQUIPMENT_TYPE_VALUE_SET.has(nextType)));
                return {
                    ...prev,
                    type: nextType,
                    rarity: filled.rarity && isEmpty(prev.rarity) ? String(filled.rarity).trim() : prev.rarity,
                    attunement: filled.attunement && isEmpty(prev.attunement) ? String(filled.attunement).trim() : prev.attunement,
                    cost: filled.cost && isEmpty(prev.cost) ? String(filled.cost).trim() : prev.cost,
                    damage: filled.damage && isEmpty(prev.damage) ? String(filled.damage).trim() : prev.damage,
                    weight: filled.weight && isEmpty(prev.weight) ? String(filled.weight).trim() : prev.weight,
                    mastery: filled.mastery && isEmpty(prev.mastery) ? normalizeWeaponMastery(filled.mastery) : prev.mastery,
                    techType: (!prev.techType || prev.techType === 'none') && filled.techType ? filled.techType : prev.techType,
                    description: filled.description && isEmpty(prev.description) ? String(filled.description).trim() : prev.description,
                };
            });
            toast({ title: 'Dati completati!', description: 'Verifica i campi compilati e salva le modifiche.' });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Errore IA', description: err?.message || 'Impossibile completare i dati.' });
        } finally {
            setIsCompletingAi(false);
        }
    };

    const handleEnrichDescriptionWithAi = async () => {
        const trimmedName = draft.name.trim();
        const trimmedDesc = draft.description.trim();
        if (!trimmedName && !trimmedDesc) {
            toast({ variant: 'destructive', title: 'Contenuto mancante', description: 'Scrivi almeno il nome o una bozza di descrizione.' });
            return;
        }
        setIsEnrichingAi(true);
        try {
            const json = await callEquipmentAiFromOverlay({
                mode: 'enrich',
                item: { ...draft, name: trimmedName, description: trimmedDesc },
            });
            const filled = json.data || {};
            setDescriptionBackup(draft.description);
            const isEmpty = (v?: string | null) => !v || !v.trim() || v.trim() === '—' || v.trim() === '-' || v.trim().toLowerCase() === 'n/d';
            setDraft((prev) => ({
                ...prev,
                cost: filled.cost && isEmpty(prev.cost) ? String(filled.cost).trim() : prev.cost,
                damage: filled.damage && isEmpty(prev.damage) ? String(filled.damage).trim() : prev.damage,
                weight: filled.weight && isEmpty(prev.weight) ? String(filled.weight).trim() : prev.weight,
                mastery: filled.mastery && isEmpty(prev.mastery) ? normalizeWeaponMastery(filled.mastery) : prev.mastery,
                description: filled.description ? String(filled.description).trim() : prev.description,
            }));
            toast({ title: 'Descrizione arricchita!', description: 'Puoi ripristinare o modificare il testo prima di salvare.' });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Errore IA', description: err?.message || 'Impossibile arricchire la descrizione.' });
        } finally {
            setIsEnrichingAi(false);
        }
    };

    const handleSubmitEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        const cleanName = draft.name.trim();
        if (!cleanName) {
            toast({ variant: 'destructive', title: 'Nome obbligatorio', description: 'Inserisci un nome per questo oggetto.' });
            return;
        }
        const cleanType = draft.type.trim() || 'Oggetto meraviglioso';
        const typeLow = cleanType.toLowerCase();
        const isArmorType = typeLow.includes('armatura') || typeLow.includes('scudo') || typeLow.includes('armor') || typeLow.includes('shield');
        const isWeaponType = typeLow.includes('arma') || typeLow.includes('weapon') || typeLow.includes('spada') || typeLow.includes('arco');
        const nextEntityType = isWeaponType ? 'Weapon' : isArmorType ? 'Armor' : 'MagicItem';

        const updatedStats: Record<string, any> = {
            ...(entity.stats || {}),
            name: cleanName,
            type: cleanType,
            rarity: draft.rarity.trim() || 'Comune',
            attunement: draft.attunement.trim() || 'No',
            cost: draft.cost.trim() || 'N/D',
            damage: draft.damage.trim(),
            weight: draft.weight.trim(),
            mastery: draft.mastery.trim(),
            properties: draft.properties.trim(),
            techType: draft.techType || (isArmorType ? 'defense' : isWeaponType ? 'damage' : 'none'),
            description: draft.description.trim(),
            imageUrl: draft.imageUrl.trim() || null,
        };

        if (isArmorType) {
            updatedStats.armorClass = draft.damage.trim();
            updatedStats.strength = draft.strength.trim();
            updatedStats.stealth = draft.stealth.trim();
        } else {
            delete updatedStats.armorClass;
        }

        const updatedEntity = {
            ...entity,
            name: cleanName,
            type: nextEntityType,
            description: draft.description.trim(),
            stats: updatedStats,
        };

        setIsSaving(true);
        try {
            const res = await onSave(updatedEntity, {
                isEdit: true,
                previousName: initialNameRef.current || undefined,
            });
            if (res && res.success === false) {
                return;
            }
            const nextSigEntity = res?.updatedEntity || updatedEntity;
            lastEntitySignatureRef.current = `${nextSigEntity.type || ''}::${nextSigEntity.id || nextSigEntity.stats?.id || ''}::${nextSigEntity.name || ''}`;
            setIsEditing(false);
        } finally {
            setIsSaving(false);
        }
    };

    const draftTypeLow = (draft.type || '').toLowerCase();
    const isDraftArmor =
      draftTypeLow.includes('armatura') ||
      draftTypeLow.includes('scudo') ||
      draftTypeLow.includes('armor') ||
      draftTypeLow.includes('shield');
    const draftSelectValue = customTypeMode || (Boolean(draft.type) && !EQUIPMENT_TYPE_VALUE_SET.has(draft.type))
      ? '__custom__'
      : (draft.type || 'Oggetto meraviglioso');
    const masteryInfo = getWeaponMasteryInfo(draft.mastery);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="w-[95vw] max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain p-0 border-none bg-background/95 backdrop-blur-md shadow-2xl">
                <DialogTitle className="sr-only">{entity.name || 'Dettagli Entità'}</DialogTitle>
                <DialogDescription className="sr-only">Visualizzazione dettagli ed opzioni dell&apos;entità</DialogDescription>
                <div className="sticky top-0 right-0 z-50 flex items-center justify-end gap-1.5 p-2 pointer-events-none">
                    {canEditItem && !isEditing && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={startEditingItem}
                            className="h-8 rounded-full bg-background/80 hover:bg-background pointer-events-auto shadow-sm border gap-1.5 px-3 text-xs"
                        >
                            <Pencil className="h-3.5 w-3.5" /> Modifica
                        </Button>
                    )}
                    <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => onOpenChange(false)}
                        className="h-8 w-8 rounded-full bg-background/50 hover:bg-background pointer-events-auto shadow-sm border"
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>
                
                <div className="px-6 pb-8 pt-2">
                    {isEditing && canEditItem ? (
                        <form onSubmit={handleSubmitEdit} className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b">
                                <div>
                                    <h3 className="font-headline text-xl text-primary leading-tight">
                                        Modifica Oggetto / Arma / Armatura
                                    </h3>
                                    <p className="text-xs text-muted-foreground">
                                        Le modifiche vengono salvate nel database e applicate alle schede dei giocatori.
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleCompleteWithAi}
                                    disabled={isCompletingAi || isEnrichingAi || isSaving}
                                    className="gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs"
                                >
                                    {isCompletingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                                    Completa dati con IA
                                </Button>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-4">
                                <div className="flex-1 space-y-3">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="story-item-name">Nome</Label>
                                        <Input
                                            id="story-item-name"
                                            value={draft.name}
                                            onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="story-item-type">Tipo</Label>
                                        <select
                                            id="story-item-type"
                                            value={draftSelectValue}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                if (val === '__custom__') {
                                                    setCustomTypeMode(true);
                                                    if (EQUIPMENT_TYPE_VALUE_SET.has(draft.type)) {
                                                        setDraft((p) => ({ ...p, type: '' }));
                                                    }
                                                } else {
                                                    setCustomTypeMode(false);
                                                    setDraft((p) => ({ ...p, type: val }));
                                                }
                                            }}
                                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                        >
                                            {EQUIPMENT_TYPE_GROUPS.map((group) => (
                                                <optgroup key={group.id} label={group.label}>
                                                    {group.options.map((opt) => (
                                                        <option key={opt} value={opt}>{opt}</option>
                                                    ))}
                                                </optgroup>
                                            ))}
                                            <optgroup label="Altro">
                                                <option value="__custom__">Altro (personalizzato)...</option>
                                            </optgroup>
                                        </select>
                                        {(customTypeMode || draftSelectValue === '__custom__') && (
                                            <Input
                                                placeholder="es. Arma (spada lunga), Reliquia..."
                                                value={draft.type}
                                                onChange={(e) => setDraft((p) => ({ ...p, type: e.target.value }))}
                                            />
                                        )}
                                    </div>
                                </div>

                                <div className="w-full sm:w-32 space-y-1.5">
                                    <Label>Immagine</Label>
                                    <div className="relative aspect-square bg-muted rounded-md overflow-hidden border border-dashed flex items-center justify-center">
                                        {draft.imageUrl ? (
                                            <img src={draft.imageUrl} alt={draft.name || 'Anteprima'} className="h-full w-full object-cover" />
                                        ) : (
                                            <ImagePlus className="h-8 w-8 text-muted-foreground" />
                                        )}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={handleImageUpload}
                                            className="absolute inset-0 opacity-0 cursor-pointer"
                                            disabled={isUploading}
                                        />
                                        {isUploading && (
                                            <div className="absolute inset-0 bg-background/60 flex items-center justify-center">
                                                <Loader2 className="h-5 w-5 animate-spin" />
                                            </div>
                                        )}
                                    </div>
                                    {draft.imageUrl && (
                                        <Button
                                            type="button"
                                            variant="link"
                                            size="sm"
                                            className="p-0 h-auto text-[10px] w-full text-center"
                                            onClick={() => setDraft((p) => ({ ...p, imageUrl: '' }))}
                                        >
                                            Rimuovi
                                        </Button>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="story-item-rarity">Rarità</Label>
                                    <Input
                                        id="story-item-rarity"
                                        placeholder="es. Comune, Rara..."
                                        value={draft.rarity}
                                        onChange={(e) => setDraft((p) => ({ ...p, rarity: e.target.value }))}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="story-item-cost">Costo</Label>
                                    <Input
                                        id="story-item-cost"
                                        placeholder="es. 500 mo"
                                        value={draft.cost}
                                        onChange={(e) => setDraft((p) => ({ ...p, cost: e.target.value }))}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="story-item-weight">Peso (Kg)</Label>
                                    <Input
                                        id="story-item-weight"
                                        placeholder="es. 1,5 kg"
                                        value={draft.weight}
                                        onChange={(e) => setDraft((p) => ({ ...p, weight: e.target.value }))}
                                    />
                                </div>
                            </div>

                            <div className="p-3.5 bg-muted/30 rounded-lg space-y-3 border">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="story-item-damage">
                                            {isDraftArmor ? 'Classe Armatura (CA)' : 'Danno / CA / Cariche'}
                                        </Label>
                                        <Input
                                            id="story-item-damage"
                                            placeholder={isDraftArmor ? 'es. CA 14 + mod Des (max 2)' : 'es. 1d8 tagliente, 3 cariche...'}
                                            value={draft.damage}
                                            onChange={(e) => setDraft((p) => ({ ...p, damage: e.target.value }))}
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="story-item-mastery">Padronanza Arma (5e 2024)</Label>
                                        <select
                                            id="story-item-mastery"
                                            value={draft.mastery}
                                            onChange={(e) => setDraft((p) => ({ ...p, mastery: e.target.value }))}
                                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                        >
                                            <option value="">Nessuna / Non applicabile</option>
                                            {WEAPON_MASTERY_OPTIONS.map((opt) => (
                                                <option key={opt.id} value={opt.label}>
                                                    {opt.label} ({opt.englishName})
                                                </option>
                                            ))}
                                        </select>
                                        {masteryInfo && (
                                            <p className="text-[11px] text-emerald-400/90 leading-snug">
                                                {masteryInfo.shortEffect}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="story-item-properties">Proprietà</Label>
                                        <Input
                                            id="story-item-properties"
                                            placeholder="es. Accurata, Leggera, Versatile (1d10)..."
                                            value={draft.properties}
                                            onChange={(e) => setDraft((p) => ({ ...p, properties: e.target.value }))}
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="story-item-attunement">Sintonia</Label>
                                        <Input
                                            id="story-item-attunement"
                                            placeholder="es. No, Sì, Sì (da un mago)..."
                                            value={draft.attunement}
                                            onChange={(e) => setDraft((p) => ({ ...p, attunement: e.target.value }))}
                                        />
                                    </div>
                                </div>

                                {isDraftArmor && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1.5">
                                            <Label htmlFor="story-item-str">Forza Richiesta</Label>
                                            <Input
                                                id="story-item-str"
                                                placeholder="es. For 13"
                                                value={draft.strength}
                                                onChange={(e) => setDraft((p) => ({ ...p, strength: e.target.value }))}
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="story-item-stealth">Furtività</Label>
                                            <Input
                                                id="story-item-stealth"
                                                placeholder="es. Svantaggio"
                                                value={draft.stealth}
                                                onChange={(e) => setDraft((p) => ({ ...p, stealth: e.target.value }))}
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-1.5">
                                    <Label>Natura dell&apos;Effetto (Icona)</Label>
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                        {TECH_TYPE_OPTIONS.map((opt) => (
                                            <Button
                                                key={opt.id}
                                                type="button"
                                                variant={draft.techType === opt.id ? 'default' : 'outline'}
                                                size="sm"
                                                className="h-8 px-2 flex gap-1.5"
                                                onClick={() => setDraft((p) => ({ ...p, techType: opt.id }))}
                                            >
                                                <opt.icon className="h-3.5 w-3.5" />
                                                <span className="text-[10px] uppercase font-bold">{opt.label}</span>
                                            </Button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Label htmlFor="story-item-description">Descrizione</Label>
                                    <div className="flex items-center gap-1.5">
                                        {descriptionBackup !== null && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => {
                                                    setDraft((p) => ({ ...p, description: descriptionBackup }));
                                                    setDescriptionBackup(null);
                                                }}
                                                className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                                            >
                                                Ripristina
                                            </Button>
                                        )}
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={handleEnrichDescriptionWithAi}
                                            disabled={isEnrichingAi || isCompletingAi || isSaving}
                                            className="h-7 px-2.5 gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-[11px]"
                                        >
                                            {isEnrichingAi ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                                            Arricchisci con IA
                                        </Button>
                                    </div>
                                </div>
                                <Textarea
                                    id="story-item-description"
                                    className="min-h-[130px]"
                                    placeholder="Effetti, proprietà, regole e lore..."
                                    value={draft.description}
                                    onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
                                />
                            </div>

                            <div className="pt-4 border-t flex items-center justify-end gap-2">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={() => setIsEditing(false)}
                                    disabled={isSaving}
                                >
                                    Annulla
                                </Button>
                                <Button type="submit" disabled={isSaving} className="gap-2 shadow-lg shadow-primary/20">
                                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                    Salva Modifiche
                                </Button>
                            </div>
                        </form>
                    ) : (
                        <>
                            {entity.type === 'Npc' && <NpcDetailCard npc={entity} playerMode={playerMode} />}
                            {entity.type === 'MagicItem' && <MagicItemDetailCard item={entity} />}
                            {(entity.type === 'Monster' || entity.type === 'Weapon' || entity.type === 'Armor') && entity.type !== 'MagicItem' && entity.type !== 'Npc' && (
                                entity.type === 'Monster' ? <MonsterDetailCard monster={entity} /> : <MagicItemDetailCard item={entity} />
                            )}
                            
                            {((!isExisting && !playerMode) || showItemSend || canEditItem) && (
                                <div className="mt-8 pt-6 border-t flex flex-col sm:flex-row items-center justify-between gap-4 bg-muted/20 -mx-6 px-6 pb-6 rounded-b-lg">
                                    <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                                        {!isExisting
                                            ? 'Questa entità non è ancora presente nel tuo Database permanente.'
                                            : 'Modifica questo oggetto o invialo direttamente allo Zaino di un Eroe.'}
                                    </p>
                                    <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                                        {canEditItem && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                onClick={startEditingItem}
                                                className="gap-2 w-full sm:w-auto"
                                            >
                                                <Pencil className="h-4 w-4" /> Modifica
                                            </Button>
                                        )}
                                        {showItemSend && sendableItem && (
                                            <SendToBackpackDialog
                                                item={sendableItem}
                                                campaignId={resolvedCampaignId}
                                                playerCharacters={playerCharacters}
                                                variant="button"
                                                label="Invia a PG"
                                                className="w-full sm:w-auto"
                                            />
                                        )}
                                        {!isExisting && !playerMode && (
                                            <Button onClick={() => onSave(entity)} className="gap-2 w-full sm:w-auto shadow-lg shadow-primary/20">
                                                <Save className="h-4 w-4" /> Salva nel Database
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}

