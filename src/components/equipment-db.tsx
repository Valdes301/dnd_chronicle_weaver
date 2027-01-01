'use client';

import { useState, useMemo, useEffect, useId, useRef } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ShieldCheck, Swords, PlusCircle, Plus, Trash2, Pencil, ChevronDown, CheckCircle, Filter, ArrowUp, X, Sword, Shield, Heart, Beaker, Zap, Trophy, Sparkles, ImagePlus, Loader2, Package, Truck, Wrench, Scale, Wand2, Dice5 } from 'lucide-react';
import type { Weapon, Armor, MagicItem, TechType } from '@/lib/types';
import { WEAPON_MASTERY_OPTIONS, getWeaponMasteryInfo, normalizeWeaponMastery, formatWeightKg, parseWeightKg } from '@/lib/weapon-utils';
import equipmentData from '@/lib/dnd-data/equipment.json';
import { Accordion, AccordionContent, AccordionItem } from '@/components/ui/accordion';
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { Badge } from './ui/badge';
import { Separator } from './ui/separator';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from './ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from './ui/form';
import { Textarea } from './ui/textarea';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { cn, normalizeCompendiumName } from '@/lib/utils';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Label } from './ui/label';
import { Switch } from './ui/switch';
import { MarkdownRenderer } from './ui/markdown-renderer';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import { isPlayerMode } from '@/lib/pin-storage';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { SendToBackpackDialog } from './send-to-backpack-dialog';
import { isStandaloneMobileRuntime } from '@/lib/platform/runtime';

type GenerateEquipmentAiPayload =
  | { mode: 'complete'; item: Record<string, any> }
  | { mode: 'enrich'; item: Record<string, any> }
  | { mode: 'generate'; prompt?: string; categoryHint?: string; sectionMode?: string; styleHint?: 'base' | 'special' };

async function callGenerateEquipmentAi(
  payload: GenerateEquipmentAiPayload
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
    throw new Error(
      `Risposta non valida dal server (HTTP ${res.status}). Verifica la connessione o la configurazione dell’app.`
    );
  }

  if (!res.ok || !json?.success || !json?.data) {
    throw new Error(json?.error || `Errore dal server (HTTP ${res.status}).`);
  }

  return json;
}

const GENERIC_TYPE_DEFAULTS = new Set([
  'arma',
  'armatura',
  'oggetto meraviglioso',
  'oggetto magico',
  'personalizzato',
  'equipaggiamento',
  'oggetto',
  'oggetto comune',
]);

const EQUIPMENT_TYPE_GROUPS: { id: 'objects' | 'weapons' | 'armor' | 'siege'; label: string; options: string[] }[] = [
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

function findClientBaseEquipment(rawName: string): Partial<MagicItem> | null {
  const key = normalizeCompendiumName(rawName);
  if (!key) return null;

  const weapon = (equipmentData.weapons as Weapon[]).find(
    (w) => normalizeCompendiumName(w.name) === key
  );
  if (weapon) {
    const masteryNorm = normalizeWeaponMastery(weapon.mastery);
    const masteryInfo = getWeaponMasteryInfo(masteryNorm);
    const descParts = [
      weapon.damage ? `Danno: ${weapon.damage}` : null,
      weapon.properties && weapon.properties !== '—' ? `Proprietà: ${weapon.properties}` : null,
      masteryNorm
        ? `Padronanza 5e: ${masteryNorm}${masteryInfo ? ` (${masteryInfo.shortEffect})` : ''}`
        : null,
      weapon.weight ? `Peso: ${weapon.weight}` : null,
      weapon.cost ? `Costo: ${weapon.cost}` : null,
      (weapon as any).description ? `\n${String((weapon as any).description).trim()}` : null,
    ].filter(Boolean);
    return {
      name: weapon.name,
      type: weapon.type || 'Arma',
      rarity: weapon.rarity || 'Comune',
      attunement: 'No',
      cost: weapon.cost || '—',
      damage: weapon.damage && weapon.damage !== '—' ? weapon.damage : '',
      weight: weapon.weight || '',
      mastery: masteryNorm,
      techType: 'damage',
      description: descParts.join('\n'),
    };
  }

  const armor = (equipmentData.armor as Armor[]).find(
    (a) => normalizeCompendiumName(a.name) === key
  );
  if (armor) {
    const descParts = [
      armor.armorClass ? `Classe Armatura: ${armor.armorClass}` : null,
      armor.strength && armor.strength !== '—' ? `Forza Richiesta: ${armor.strength}` : null,
      armor.stealth && armor.stealth !== '—' ? `Furtività: ${armor.stealth}` : null,
      armor.weight ? `Peso: ${armor.weight}` : null,
      armor.cost ? `Costo: ${armor.cost}` : null,
    ].filter(Boolean);
    return {
      name: armor.name,
      type: armor.type || 'Armatura',
      rarity: armor.rarity || 'Comune',
      attunement: 'No',
      cost: armor.cost || '—',
      damage: armor.armorClass || '',
      weight: armor.weight || '',
      mastery: '',
      techType: 'defense',
      description: descParts.join('\n'),
    };
  }

  return null;
}

const DetailItem = ({ label, value }: { label: string, value?: React.ReactNode }) => {
    if (!value || value === '—' || value === '') return null;
    return <p><strong>{label}:</strong> {String(value)}</p>;
}

const isSiegeEquipmentItem = (item: any) => {
    const typeLow = (item?.type || '').toLowerCase();
    const nameLow = (item?.name || '').toLowerCase();
    return typeLow.includes('assedio') ||
           nameLow.includes('lanciabarili') ||
           nameLow.includes('manganella') ||
           nameLow.includes('trabucco') ||
           nameLow.includes('torre d\'assedio');
};

const isWeaponOrArmorItem = (item: any) => {
    const typeLow = (item?.type || '').toLowerCase();
    const nameLow = (item?.name || '').toLowerCase();
    return typeLow.includes('arma') ||
           typeLow.includes('armatura') ||
           typeLow.includes('scudo') ||
           typeLow.includes('sword') ||
           typeLow.includes('armor') ||
           typeLow.includes('shield') ||
           typeLow.includes('weapon') ||
           nameLow.includes('spada') ||
           nameLow.includes('ascia') ||
           nameLow.includes('arco') ||
           nameLow.includes('balestra') ||
           nameLow.includes('martello') ||
           nameLow.includes('pugnale') ||
           nameLow.includes('lancia') ||
           nameLow.includes('giaco') ||
           nameLow.includes('usbergo') ||
           nameLow.includes('piastre') ||
           nameLow.includes('cuoio') ||
           nameLow.includes('stocco') ||
           nameLow.includes('scimitarra') ||
           nameLow.includes('maglia') ||
           typeLow.includes('munizion') ||
           typeLow.includes('faretr') ||
           typeLow.includes('ammunition') ||
           typeLow.includes('quiver') ||
           nameLow.includes('frecci') ||
           nameLow.includes('quadrell') ||
           nameLow.includes('proiettil') ||
           nameLow.includes('cerbottana') ||
           nameLow.includes('dardo') ||
           nameLow.includes('dardi') ||
           nameLow.includes('faretr') ||
           nameLow.includes('custodia per quadrell') ||
           nameLow.includes('arrow') ||
           nameLow.includes('bolt') ||
           nameLow.includes('quiver');
};

const classifyEquipmentCategory = (item: any): 'armory' | 'magic' => {
    return isSiegeEquipmentItem(item) || isWeaponOrArmorItem(item) ? 'armory' : 'magic';
};

const magicItemSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Il nome è obbligatorio."),
  type: z.string().min(1, "Il tipo è obbligatorio."),
  rarity: z.string().min(1, "La rarità è obbligatoria."),
  attunement: z.string().optional(),
  description: z.string().min(1, "La descrizione è obbligatoria."),
  cost: z.string().optional(),
  damage: z.string().optional().nullable(),
  weight: z.string().optional().nullable(),
  mastery: z.string().optional().nullable(),
  techType: z.enum(['damage', 'defense', 'cure', 'alchemy', 'charges', 'reward', 'none']).optional(),
  imageUrl: z.string().optional().nullable(),
});

type MagicItemFormData = z.infer<typeof magicItemSchema>;

const TechTypeSelector = ({ value, onChange }: { value?: TechType, onChange: (val: TechType) => void }) => {
    const options = [
        { id: 'damage', icon: Sword, label: 'Danno' },
        { id: 'defense', icon: Shield, label: 'Difesa' },
        { id: 'cure', icon: Heart, label: 'Cura' },
        { id: 'alchemy', icon: Beaker, label: 'Pozione' },
        { id: 'charges', icon: Zap, label: 'Cariche' },
        { id: 'reward', icon: Trophy, label: 'Premio' },
        { id: 'none', icon: X, label: 'Nessuna' },
    ];

    return (
        <div className="flex flex-wrap gap-2 pt-1">
            {options.map((opt) => (
                <Button
                    key={opt.id}
                    type="button"
                    variant={value === opt.id ? 'default' : 'outline'}
                    size="sm"
                    className="h-8 px-2 flex gap-1.5"
                    onClick={() => onChange(opt.id as TechType)}
                >
                    <opt.icon className="h-3.5 w-3.5" />
                    <span className="text-[10px] uppercase font-bold">{opt.label}</span>
                </Button>
            ))}
        </div>
    );
};

export function MagicItemFormDialog({ item, campaignId, sectionMode, trigger, onSave, onLocalSaved }: { item?: Partial<MagicItem>, campaignId: string, sectionMode?: 'armory' | 'magic' | 'all', trigger: React.ReactNode, onSave: (data: MagicItemFormData & { campaignId: string; target?: string }) => Promise<any> | void, onLocalSaved?: (saved: MagicItem) => void }) {
    const [isOpen, setIsOpen] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [isCompletingAi, setIsCompletingAi] = useState(false);
    const [isEnrichingAi, setIsEnrichingAi] = useState(false);
    const [descriptionBackup, setDescriptionBackup] = useState<string | null>(null);
    const fallbackType = sectionMode === 'armory' ? 'Arma' : 'Oggetto comune';
    const [customTypeMode, setCustomTypeMode] = useState(false);
    const formId = useId();
    const { toast } = useToast();

    const orderedTypeGroups = useMemo(() => {
        if (sectionMode === 'armory') {
            return [
                ...EQUIPMENT_TYPE_GROUPS.filter((g) => g.id === 'weapons' || g.id === 'armor' || g.id === 'siege'),
                ...EQUIPMENT_TYPE_GROUPS.filter((g) => g.id === 'objects'),
            ];
        }
        return EQUIPMENT_TYPE_GROUPS;
    }, [sectionMode]);

    const form = useForm<MagicItemFormData>({
        resolver: zodResolver(magicItemSchema),
        defaultValues: {
            id: item?.id,
            name: item?.name ?? '',
            type: item?.type ?? fallbackType,
            rarity: item?.rarity ?? 'Comune',
            attunement: item?.attunement ?? 'No',
            description: item?.description ?? '',
            cost: item?.cost ?? '',
            damage: item?.damage ?? '',
            weight: item?.weight ?? '',
            mastery: item?.mastery ?? '',
            techType: item?.techType ?? 'damage',
            imageUrl: item?.imageUrl ?? '',
        },
    });

    const wasOpenRef = useRef(false);
    const initialNameRef = useRef<string>('');

    useEffect(() => {
        if (isOpen && !wasOpenRef.current) {
            initialNameRef.current = item?.name ?? '';
            const initialType = item?.type ?? fallbackType;
            form.reset({
                id: item?.id,
                name: item?.name ?? '',
                type: initialType,
                rarity: item?.rarity ?? 'Comune',
                attunement: item?.attunement ?? 'No',
                description: item?.description ?? '',
                cost: item?.cost ?? '',
                damage: item?.damage ?? '',
                weight: item?.weight ?? '',
                mastery: item?.mastery ?? '',
                techType: item?.techType ?? 'damage',
                imageUrl: item?.imageUrl ?? '',
            });
            setCustomTypeMode(Boolean(initialType && !EQUIPMENT_TYPE_VALUE_SET.has(initialType)));
            setDescriptionBackup(null);
        }
        wasOpenRef.current = isOpen;
    }, [isOpen, item, fallbackType, form]);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(true);
        const reader = new FileReader();
        reader.onload = async (event) => {
            const currentName = form.getValues('name');
            const result = await actions.uploadGenericImage(event.target?.result as string, currentName);
            if (result.success && result.data) {
                form.setValue('imageUrl', result.data.url);
                toast({ title: "Immagine caricata!" });
            } else {
                toast({ variant: 'destructive', title: "Errore caricamento", description: result.error });
            }
            setIsUploading(false);
        };
        reader.readAsDataURL(file);
    };

    const handleCompleteMissingWithAi = async () => {
        const currentValues = form.getValues();
        const trimmedName = currentValues.name?.trim() || '';
        if (!trimmedName) {
            toast({
                variant: 'destructive',
                title: 'Nome mancante',
                description: 'Inserisci almeno il nome dell’oggetto/arma/armatura prima di completare i dati.',
            });
            return;
        }

        const isEmpty = (v?: string | null) => !v || !v.trim() || v.trim() === '—' || v.trim() === '-' || v.trim().toLowerCase() === 'n/d';
        const isGenericType = (v?: string | null) =>
            isEmpty(v) || GENERIC_TYPE_DEFAULTS.has(String(v || '').trim().toLowerCase());
        const dirty = form.formState.dirtyFields;

        const applyCompletedData = (filled: Record<string, any>): number => {
            let updatedCount = 0;
            const opts = { shouldDirty: true, shouldValidate: true } as const;

            if (filled.name && String(filled.name).trim() && String(filled.name).trim().toLowerCase() === trimmedName.toLowerCase()) {
                form.setValue('name', String(filled.name).trim(), opts);
            }
            if (filled.type && (isGenericType(currentValues.type) || !dirty.type)) {
                const nextType = String(filled.type).trim();
                form.setValue('type', nextType, opts);
                setCustomTypeMode(!EQUIPMENT_TYPE_VALUE_SET.has(nextType));
                updatedCount++;
            }
            if (filled.rarity && (isEmpty(currentValues.rarity) || !dirty.rarity)) {
                form.setValue('rarity', String(filled.rarity).trim(), opts);
                updatedCount++;
            }
            if (filled.attunement && (isEmpty(currentValues.attunement) || !dirty.attunement)) {
                form.setValue('attunement', String(filled.attunement).trim(), opts);
                updatedCount++;
            }
            if (filled.cost && isEmpty(currentValues.cost)) {
                form.setValue('cost', String(filled.cost).trim(), opts);
                updatedCount++;
            }
            if (filled.damage && isEmpty(currentValues.damage)) {
                form.setValue('damage', String(filled.damage).trim(), opts);
                updatedCount++;
            }
            if (filled.weight && isEmpty(currentValues.weight)) {
                form.setValue('weight', String(filled.weight).trim(), opts);
                updatedCount++;
            }
            if (filled.mastery && isEmpty(currentValues.mastery)) {
                form.setValue('mastery', normalizeWeaponMastery(filled.mastery), opts);
                updatedCount++;
            }
            if (filled.techType && (!currentValues.techType || currentValues.techType === 'none' || !dirty.techType)) {
                form.setValue('techType', filled.techType, opts);
                updatedCount++;
            }
            if (filled.description && isEmpty(currentValues.description)) {
                form.setValue('description', String(filled.description).trim(), opts);
                updatedCount++;
            }
            return updatedCount;
        };

        // Se l'utente ha scritto solo il nome di un'arma/armatura base (es. "Scimitarra"), compila subito dal compendio locale senza attendere l'IA
        const userHasCustomDetails =
            !isEmpty(currentValues.description) ||
            !isEmpty(currentValues.damage) ||
            !isEmpty(currentValues.cost) ||
            !isEmpty(currentValues.weight) ||
            !isEmpty(currentValues.mastery);
        const localBase = !userHasCustomDetails ? findClientBaseEquipment(trimmedName) : null;
        if (localBase) {
            const count = applyCompletedData(localBase);
            if (count > 0) {
                toast({
                    title: 'Dati base caricati!',
                    description: `Compilati tutti i campi di "${localBase.name}" dal compendio 5e. Puoi modificarli liberamente prima di salvare.`,
                });
                return;
            }
        }

        setIsCompletingAi(true);
        try {
            const json = await callGenerateEquipmentAi({
                mode: 'complete',
                item: {
                    ...currentValues,
                    name: trimmedName,
                },
            });
            if (!json?.success || !json?.data) {
                throw new Error(json?.error || 'Impossibile completare i dati con l’IA.');
            }
            const updatedCount = applyCompletedData(json.data);
            if (updatedCount === 0) {
                toast({
                    variant: 'destructive',
                    title: 'Nessun campo compilato',
                    description: 'L’IA non ha restituito nuovi dati da inserire. Controlla i campi o riprova.',
                });
                return;
            }

            toast({
                title: 'Dati mancanti completati!',
                description: 'Controlla i campi compilati dall’IA (incluso il peso in Kg) e salva.',
            });
        } catch (err: any) {
            toast({
                variant: 'destructive',
                title: 'Errore IA',
                description: err?.message || 'Errore durante il completamento dei dati.',
            });
        } finally {
            setIsCompletingAi(false);
        }
    };

    const handleEnrichDescriptionWithAi = async () => {
        const currentValues = form.getValues();
        const trimmedName = currentValues.name?.trim() || '';
        const currentDesc = currentValues.description?.trim() || '';
        if (!trimmedName && !currentDesc) {
            toast({
                variant: 'destructive',
                title: 'Contenuto mancante',
                description: 'Scrivi almeno il nome o una bozza di descrizione da arricchire.',
            });
            return;
        }

        const isEmpty = (v?: string | null) => !v || !v.trim() || v.trim() === '—' || v.trim() === '-' || v.trim().toLowerCase() === 'n/d';
        const isGenericType = (v?: string | null) =>
            isEmpty(v) || GENERIC_TYPE_DEFAULTS.has(String(v || '').trim().toLowerCase());
        const dirty = form.formState.dirtyFields;
        const opts = { shouldDirty: true, shouldValidate: true } as const;

        setIsEnrichingAi(true);
        try {
            const json = await callGenerateEquipmentAi({
                mode: 'enrich',
                item: {
                    ...currentValues,
                    name: trimmedName,
                    description: currentDesc,
                },
            });
            if (!json?.success || !json?.data) {
                throw new Error(json?.error || 'Impossibile arricchire la descrizione con l’IA.');
            }
            const filled = json.data;
            setDescriptionBackup(currentValues.description ?? '');

            if (filled.name && isEmpty(currentValues.name)) form.setValue('name', String(filled.name).trim(), opts);
            if (filled.type && (isGenericType(currentValues.type) || !dirty.type)) {
                const nextType = String(filled.type).trim();
                form.setValue('type', nextType, opts);
                setCustomTypeMode(!EQUIPMENT_TYPE_VALUE_SET.has(nextType));
            }
            if (filled.rarity && (isEmpty(currentValues.rarity) || !dirty.rarity)) form.setValue('rarity', String(filled.rarity).trim(), opts);
            if (filled.attunement && (isEmpty(currentValues.attunement) || !dirty.attunement)) form.setValue('attunement', String(filled.attunement).trim(), opts);
            if (filled.cost && isEmpty(currentValues.cost)) form.setValue('cost', String(filled.cost).trim(), opts);
            if (filled.damage && isEmpty(currentValues.damage)) form.setValue('damage', String(filled.damage).trim(), opts);
            if (filled.weight && isEmpty(currentValues.weight)) form.setValue('weight', String(filled.weight).trim(), opts);
            if (filled.mastery && isEmpty(currentValues.mastery)) form.setValue('mastery', normalizeWeaponMastery(filled.mastery), opts);
            if (filled.techType && (!currentValues.techType || currentValues.techType === 'none' || !dirty.techType)) {
                form.setValue('techType', filled.techType, opts);
            }
            if (filled.description && String(filled.description).trim()) {
                form.setValue('description', String(filled.description).trim(), opts);
            }

            toast({
                title: 'Descrizione arricchita!',
                description: 'Il tuo testo è stato mantenuto e ampliato con dettagli 5e. Puoi ripristinarlo o modificarlo prima di salvare.',
            });
        } catch (err: any) {
            toast({
                variant: 'destructive',
                title: 'Errore IA',
                description: err?.message || 'Errore durante l’arricchimento della descrizione.',
            });
        } finally {
            setIsEnrichingAi(false);
        }
    };

    const handleSubmit = async (values: MagicItemFormData) => {
        const isEditingExistingCampaignItem = Boolean(values.id && item?.campaignId && item.campaignId !== 'system');
        const resolvedCampaignId = isEditingExistingCampaignItem ? item!.campaignId! : 'system';
        const prevName = initialNameRef.current.trim();
        const savePayload: MagicItemFormData & { campaignId: string; target?: string; previousName?: string } = {
            ...values,
            attunement: values.attunement ?? 'No',
            campaignId: resolvedCampaignId,
            ...(isEditingExistingCampaignItem ? {} : { target: 'system' }),
            ...(prevName ? { previousName: prevName } : {}),
        };
        const res: any = await onSave(savePayload);
        if (res && res.success === false) {
            toast({
                variant: 'destructive',
                title: 'Errore salvataggio',
                description: res.error || 'Impossibile salvare le modifiche.',
            });
            return;
        }
        const savedId = res?.data?.id || values.id;
        const savedItemRecord = {
            ...values,
            id: savedId,
            attunement: values.attunement ?? 'No',
            campaignId: resolvedCampaignId,
            source: 'created',
        } as MagicItem;
        onLocalSaved?.(savedItemRecord);
        if (typeof window !== 'undefined') {
            window.dispatchEvent(
                new CustomEvent('dnd-equipment-propagated', {
                    detail: {
                        item: savedItemRecord,
                        previousName: prevName || undefined,
                    },
                })
            );
            window.dispatchEvent(new CustomEvent('dnd-data-updated', { detail: { full: true } }));
        }
        const destCategory = classifyEquipmentCategory(values);
        const destLabel = destCategory === 'armory' ? 'Armeria' : 'Oggetti';
        const movedNotice =
            sectionMode && sectionMode !== 'all' && sectionMode !== destCategory
                ? ` Lo trovi nella sezione ${destLabel}.`
                : ` Disponibile in ${destLabel} e nella scheda.`;
        toast({
            title: 'Salvato nel database!',
            description: `"${values.name}" è stato salvato nel database unico.${movedNotice}`,
        });
        setIsOpen(false);
    };
    
    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            <DialogContent className="grid grid-rows-[auto_1fr_auto] max-h-[92dvh] p-0 sm:max-w-xl overflow-hidden">
                <DialogHeader className="shrink-0 p-6 pb-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pr-6">
                        <div>
                            <DialogTitle>{item?.id ? 'Modifica Oggetto / Arma / Armatura' : 'Nuovo Oggetto / Arma / Armatura'}</DialogTitle>
                            <DialogDescription>Inserisci i dettagli e la miniatura del tuo oggetto personalizzato.</DialogDescription>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleCompleteMissingWithAi}
                            disabled={isCompletingAi || isEnrichingAi}
                            className="shrink-0 gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs"
                            title="Popola automaticamente peso (Kg), costo, danno/CA, padronanza 5e e descrizione se mancanti"
                        >
                            {isCompletingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                            Completa dati con IA
                        </Button>
                    </div>
                </DialogHeader>
                <div className="min-h-0 overflow-y-auto overscroll-contain px-6 border-y" style={{ WebkitOverflowScrolling: 'touch' }}>
                    <Form {...form}>
                        <form id={formId} onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4 py-4">
                            <div className="flex flex-col sm:flex-row gap-4">
                                <div className="flex-1 space-y-4">
                                    <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Nome</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name="type" render={({ field }) => {
                                        const isCustomValue = customTypeMode || (Boolean(field.value) && !EQUIPMENT_TYPE_VALUE_SET.has(field.value));
                                        const selectValue = isCustomValue ? '__custom__' : (field.value || fallbackType);
                                        return (
                                            <FormItem>
                                                <FormLabel>Tipo</FormLabel>
                                                <FormControl>
                                                    <div className="space-y-2">
                                                        <select
                                                            value={selectValue}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                if (val === '__custom__') {
                                                                    setCustomTypeMode(true);
                                                                    if (EQUIPMENT_TYPE_VALUE_SET.has(field.value)) {
                                                                        field.onChange('');
                                                                    }
                                                                } else {
                                                                    setCustomTypeMode(false);
                                                                    field.onChange(val);
                                                                }
                                                            }}
                                                            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                                        >
                                                            {orderedTypeGroups.map((group) => (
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
                                                        {isCustomValue && (
                                                            <Input
                                                                placeholder="es. Arma (spada lunga), Armatura (piastre)..."
                                                                value={field.value ?? ''}
                                                                onChange={field.onChange}
                                                                onBlur={field.onBlur}
                                                                name={field.name}
                                                            />
                                                        )}
                                                    </div>
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        );
                                    }} />
                                </div>
                                <div className="w-full sm:w-32 space-y-2">
                                    <Label>Miniatura / Immagine</Label>
                                    <div className="relative aspect-square bg-muted rounded-md overflow-hidden border border-dashed flex items-center justify-center group">
                                        {form.watch('imageUrl') ? (
                                            <Image src={form.watch('imageUrl')!} alt="Anteprima" fill className="object-cover" />
                                        ) : (
                                            <ImagePlus className="h-8 w-8 text-muted-foreground" />
                                        )}
                                        <input type="file" accept="image/*" onChange={handleFileChange} className="absolute inset-0 opacity-0 cursor-pointer" disabled={isUploading} />
                                        {isUploading && <div className="absolute inset-0 bg-background/50 flex items-center justify-center"><Loader2 className="animate-spin" /></div>}
                                    </div>
                                    <Button type="button" variant="link" size="sm" className="p-0 h-auto text-[10px] w-full text-center" onClick={() => form.setValue('imageUrl', '')}>Rimuovi</Button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <FormField control={form.control} name="rarity" render={({ field }) => (<FormItem><FormLabel>Rarità</FormLabel><FormControl><Input placeholder="es. Comune, Non comune, Rara..." {...field} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="cost" render={({ field }) => (<FormItem><FormLabel>Costo</FormLabel><FormControl><Input placeholder="es. 500 mo" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                <FormField control={form.control} name="weight" render={({ field }) => (<FormItem><FormLabel>Peso (Kg)</FormLabel><FormControl><Input placeholder="es. 1,5 kg" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                            </div>
                            
                            <div className="p-4 bg-muted/30 rounded-lg space-y-4 border">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <FormField control={form.control} name="damage" render={({ field }) => (<FormItem><FormLabel>Danno / CA / Cariche</FormLabel><FormControl><Input placeholder="es. 1d8 tagliente, CA +1, 3 cariche..." {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                                    <FormField control={form.control} name="mastery" render={({ field }) => {
                                        const selectedInfo = getWeaponMasteryInfo(field.value);
                                        return (
                                            <FormItem>
                                                <FormLabel>Padronanza Arma (5e 2024)</FormLabel>
                                                <FormControl>
                                                    <select
                                                        value={field.value ?? ''}
                                                        onChange={(e) => field.onChange(e.target.value)}
                                                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                                    >
                                                        <option value="">Nessuna / Non applicabile</option>
                                                        {WEAPON_MASTERY_OPTIONS.map((opt) => (
                                                            <option key={opt.id} value={opt.label}>
                                                                {opt.label} ({opt.englishName})
                                                            </option>
                                                        ))}
                                                    </select>
                                                </FormControl>
                                                {selectedInfo && (
                                                    <p className="text-[11px] text-emerald-400/90 leading-snug pt-0.5">
                                                        {selectedInfo.shortEffect}
                                                    </p>
                                                )}
                                                <FormMessage />
                                            </FormItem>
                                        );
                                    }} />
                                </div>
                                
                                <FormField control={form.control} name="techType" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Natura dell'Effetto (Icona)</FormLabel>
                                        <FormControl>
                                            <TechTypeSelector value={field.value as any} onChange={field.onChange} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )} />
                            </div>

                            <FormField control={form.control} name="attunement" render={({ field }) => (<FormItem><FormLabel>Sintonia</FormLabel><FormControl><Input placeholder="es. Sì, No, Sì (da un mago)..." {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="description" render={({ field }) => (
                                <FormItem>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <FormLabel>Descrizione</FormLabel>
                                        <div className="flex items-center gap-1.5">
                                            {descriptionBackup !== null && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => {
                                                        form.setValue('description', descriptionBackup, { shouldDirty: true, shouldValidate: true });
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
                                                disabled={isEnrichingAi || isCompletingAi}
                                                className="h-7 px-2.5 gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-[11px]"
                                                title="Mantiene ciò che hai scritto e lo arricchisce con dettagli e statistiche D&D 5e"
                                            >
                                                {isEnrichingAi ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                                                Arricchisci con IA
                                            </Button>
                                        </div>
                                    </div>
                                    <FormControl>
                                        <Textarea
                                            className="min-h-[120px]"
                                            placeholder="Scrivi anche solo una bozza o un dettaglio: poi usa 'Arricchisci con IA' per ampliarlo senza perdere quello che hai scritto."
                                            {...field}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )} />
                        </form>
                    </Form>
                </div>
                <DialogFooter className="shrink-0 p-6 pt-4">
                    <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>Annulla</Button>
                    <Button type="submit" form={formId} disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? 'Salvataggio...' : 'Salva'}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function AiEquipmentGeneratorDialog({
    campaignId,
    sectionMode,
    onSaveItem,
    onLocalSaved,
}: {
    campaignId: string;
    sectionMode: 'armory' | 'magic' | 'all';
    onSaveItem: (data: Partial<MagicItem> & { campaignId: string; target?: string }) => Promise<any> | void;
    onLocalSaved?: (saved: MagicItem) => void;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [prompt, setPrompt] = useState('');
    const [categoryHint, setCategoryHint] = useState<'random' | 'weapon' | 'armor' | 'item'>(
        sectionMode === 'armory' ? 'weapon' : sectionMode === 'magic' ? 'item' : 'random'
    );
    const [qualityStyle, setQualityStyle] = useState<'base' | 'special'>('base');
    const [isGenerating, setIsGenerating] = useState(false);
    const [generatedPreview, setGeneratedPreview] = useState<Partial<MagicItem> | null>(null);
    const { toast } = useToast();

    useEffect(() => {
        if (isOpen) {
            setCategoryHint(sectionMode === 'armory' ? 'weapon' : sectionMode === 'magic' ? 'item' : 'random');
            setQualityStyle('base');
        }
    }, [isOpen, sectionMode]);

    const runGenerate = async (forceRandom = false) => {
        setIsGenerating(true);
        try {
            const json = await callGenerateEquipmentAi({
                mode: 'generate',
                prompt: forceRandom ? '' : prompt.trim(),
                categoryHint: forceRandom ? 'random' : categoryHint,
                sectionMode,
                styleHint: qualityStyle,
            });
            if (!json?.success || !json?.data) {
                throw new Error(json?.error || 'Impossibile generare l’equipaggiamento con l’IA.');
            }
            setGeneratedPreview(json.data);
        } catch (err: any) {
            toast({
                variant: 'destructive',
                title: 'Errore generazione IA',
                description: err?.message || 'Controlla la configurazione della chiave Gemini nella sezione Impostazioni.',
            });
        } finally {
            setIsGenerating(false);
        }
    };

    const handleConfirmSave = async () => {
        if (!generatedPreview?.name) return;
        const res: any = await onSaveItem({
            ...generatedPreview,
            campaignId: 'system',
            target: 'system',
            source: 'created',
        });
        if (res && res.success === false) {
            toast({
                variant: 'destructive',
                title: 'Errore salvataggio',
                description: res.error || 'Impossibile salvare l’oggetto generato.',
            });
            return;
        }
        onLocalSaved?.({
            ...generatedPreview,
            id: res?.data?.id || generatedPreview.id,
            campaignId: 'system',
            source: 'created',
        } as MagicItem);
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('dnd-data-updated', { detail: { full: true } }));
        }
        const destCategory = classifyEquipmentCategory(generatedPreview);
        const destLabel = destCategory === 'armory' ? 'Armeria' : 'Oggetti';
        const movedNotice =
            sectionMode !== 'all' && sectionMode !== destCategory
                ? ` Lo trovi nella sezione ${destLabel}.`
                : ` Disponibile in ${destLabel}.`;
        toast({
            title: 'Equipaggiamento creato!',
            description: `"${generatedPreview.name}" aggiunto al database unico.${movedNotice}`,
        });
        setGeneratedPreview(null);
        setPrompt('');
        setIsOpen(false);
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    className="shrink-0 gap-1.5 border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                    title="Crea un’arma, armatura o oggetto con l’IA (prompt o casuale)"
                >
                    <Sparkles className="h-4 w-4" />
                    <span className="hidden sm:inline text-xs font-bold uppercase">Crea con IA</span>
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Sparkles className="h-5 w-5 text-amber-400" />
                        Genera Arma, Armatura o Oggetto con IA
                    </DialogTitle>
                    <DialogDescription>
                        Descrivi ciò che vuoi creare oppure lascia vuoto per una generazione casuale bilanciata 5e (2024) con peso in Kg e Padronanza.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-2">
                    <div className="space-y-1.5">
                        <Label className="text-xs font-bold uppercase">Categoria</Label>
                        <div className="flex flex-wrap gap-1.5">
                            {[
                                { id: 'random', label: 'Casuale' },
                                { id: 'weapon', label: 'Arma' },
                                { id: 'armor', label: 'Armatura / Scudo' },
                                { id: 'item', label: 'Oggetto / Pozione' },
                            ].map((opt) => (
                                <Button
                                    key={opt.id}
                                    type="button"
                                    size="sm"
                                    variant={categoryHint === opt.id ? 'default' : 'outline'}
                                    onClick={() => setCategoryHint(opt.id as any)}
                                    className="h-8 text-xs"
                                >
                                    {opt.label}
                                </Button>
                            ))}
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <Label className="text-xs font-bold uppercase">Tipologia</Label>
                        <div className="flex flex-wrap gap-1.5">
                            <Button
                                type="button"
                                size="sm"
                                variant={qualityStyle === 'base' ? 'default' : 'outline'}
                                onClick={() => setQualityStyle('base')}
                                className="h-8 text-xs"
                            >
                                Base / Comune
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={qualityStyle === 'special' ? 'default' : 'outline'}
                                onClick={() => setQualityStyle('special')}
                                className="h-8 text-xs gap-1"
                            >
                                <Sparkles className="h-3 w-3" />
                                Speciale / Magico
                            </Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                            {qualityStyle === 'base'
                                ? 'Senza indicazioni speciali genera equipaggiamento standard D&D 5e (non magico, rarità Comune).'
                                : 'Genera oggetti magici, rari o con proprietà particolari.'}
                        </p>
                    </div>

                    <div className="space-y-1.5">
                        <Label className="text-xs font-bold uppercase">Prompt personalizzato (opzionale)</Label>
                        <Textarea
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder={
                                qualityStyle === 'base'
                                    ? 'Lascia vuoto per un oggetto/arma base casuale, oppure scrivi es. "scimitarra", "zaino da esploratore" o un effetto speciale...'
                                    : 'Es. Spada corta elfica che emette luce lunare e rallenta i nemici, oppure pozione alchemica per scalare pareti...'
                            }
                            className="min-h-[84px] text-sm"
                        />
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            onClick={() => runGenerate(false)}
                            disabled={isGenerating}
                            className="flex-1 gap-1.5"
                        >
                            {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                            {prompt.trim() ? 'Genera da Prompt' : 'Genera Categoria'}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => runGenerate(true)}
                            disabled={isGenerating}
                            className="gap-1.5"
                        >
                            <Dice5 className="h-4 w-4" />
                            A Caso
                        </Button>
                    </div>

                    {generatedPreview && (
                        <div className="rounded-lg border border-amber-500/35 bg-muted/30 p-3.5 space-y-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="font-bold text-sm text-amber-300">{generatedPreview.name}</p>
                                    <p className="text-muted-foreground">{generatedPreview.type}</p>
                                </div>
                                {generatedPreview.rarity && (
                                    <Badge variant="outline" className="text-[10px] uppercase">{generatedPreview.rarity}</Badge>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {generatedPreview.damage && (
                                    <Badge variant="secondary" className="font-mono text-[10px]">{generatedPreview.damage}</Badge>
                                )}
                                {generatedPreview.weight && (
                                    <Badge variant="outline" className="font-mono text-[10px] gap-1">
                                        <Scale className="h-2.5 w-2.5" />
                                        {generatedPreview.weight}
                                    </Badge>
                                )}
                                {generatedPreview.cost && (
                                    <Badge variant="outline" className="text-[10px]">{generatedPreview.cost}</Badge>
                                )}
                                {generatedPreview.mastery && (
                                    <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-300 gap-1">
                                        <Swords className="h-2.5 w-2.5" />
                                        {generatedPreview.mastery}
                                    </Badge>
                                )}
                            </div>
                            {generatedPreview.description && (
                                <p className="text-stone-300 leading-relaxed whitespace-pre-line">
                                    {generatedPreview.description}
                                </p>
                            )}
                        </div>
                    )}
                </div>

                <DialogFooter className="gap-2">
                    <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>Chiudi</Button>
                    {generatedPreview && (
                        <Button type="button" onClick={handleConfirmSave} disabled={isGenerating}>
                            Salva nell’Equipaggiamento
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

const parseCost = (costString?: string | null): number => {
    if (!costString) return 0;
    const cleanedCost = costString.replace(/[,.]/g, '').toLowerCase();
    const value = parseInt(cleanedCost, 10);
    if (isNaN(value)) return 0;

    if (cleanedCost.includes('mo')) return value * 100;
    if (cleanedCost.includes('ma')) return value * 10;
    if (cleanedCost.includes('mr') || cleanedCost.includes('pc')) return value;
    
    return value * 100; // Default a mo se non specificato
};

const rarities = ["Comune", "Non comune", "Rara", "Molto rara", "Leggendaria"];
const rarityOrder = rarities;

const TechBadge = ({ value, type }: { value?: string | null, type?: TechType }) => {
    if (!value) return null;
    let Icon = Sword;
    let colorClass = "bg-rose-500/10 text-rose-500 border-rose-500/20";
    
    switch (type) {
        case 'defense': Icon = Shield; colorClass = "bg-sky-500/10 text-sky-500 border-sky-500/20"; break;
        case 'cure': Icon = Heart; colorClass = "bg-red-500/10 text-red-500 border-red-500/20"; break;
        case 'alchemy': Icon = Beaker; colorClass = "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"; break;
        case 'charges': Icon = Zap; colorClass = "bg-amber-500/10 text-amber-500 border-amber-500/20"; break;
        case 'reward': Icon = Trophy; colorClass = "bg-amber-500/10 text-amber-500 border-amber-500/20"; break;
        case 'none': return null;
    }

    return (
        <Badge variant="secondary" className={cn("flex items-center gap-1", colorClass)}>
            <Icon className="h-3 w-3" />
            {value}
        </Badge>
    );
};

export function EquipmentDb({ armor, weapons, magicArmor, magicWeapons, allItems = [], campaignId, possessedItems, onSaveItem, onDeleteItem, onTogglePossession, mode = 'all' }: { armor: Armor[], weapons: Weapon[], magicArmor: MagicItem[], magicWeapons: MagicItem[], allItems?: MagicItem[], campaignId: string, possessedItems: string[], onSaveItem: (item: Partial<MagicItem> & { campaignId: string; target?: string }) => Promise<any> | void, onDeleteItem: (id: string) => Promise<any> | void, onTogglePossession: (itemName: string) => void, mode?: 'armory' | 'magic' | 'all' }) {
  const { isClientConnected } = useLiveSession();
  const [playerMode, setPlayerMode] = useState<boolean>(() => isPlayerMode());
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('alphabetical');
  const [showPossessed, setShowPossessed] = useState(false);
  const [selectedRarities, setSelectedRarities] = useState<string[]>([]);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'base' | 'created'>('all');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [isRarityMenuOpen, setIsRarityMenuOpen] = useState(false);
  const [isSourceMenuOpen, setIsSourceMenuOpen] = useState(false);
  const [justSavedItems, setJustSavedItems] = useState<MagicItem[]>([]);
  const canOpenMenusRef = useRef(false);
  const { toast } = useToast();

  const defaultNewItem = useMemo<Partial<MagicItem>>(
    () =>
      mode === 'armory'
        ? { type: 'Arma', rarity: 'Comune', techType: 'damage' }
        : { type: 'Oggetto comune', rarity: 'Comune', techType: 'none' },
    [mode]
  );

  const handleLocalSaved = (saved: MagicItem) => {
    const key = normalizeCompendiumName(saved.name);
    setJustSavedItems((prev) => [
      { ...saved, source: 'created' },
      ...prev.filter((i) => normalizeCompendiumName(i.name) !== key && (!saved.id || i.id !== saved.id)),
    ]);
  };

  useEffect(() => {
    if (justSavedItems.length === 0) return;
    setJustSavedItems((prev) =>
      prev.filter((localItem) => {
        const key = normalizeCompendiumName(localItem.name);
        return !allItems.some(
          (dbItem) =>
            dbItem.source === 'created' &&
            ((localItem.id && dbItem.id === localItem.id) || normalizeCompendiumName(dbItem.name) === key)
        );
      })
    );
  }, [allItems, justSavedItems.length]);

  useEffect(() => {
    const syncMode = () => setPlayerMode(isPlayerMode());
    syncMode();
    window.addEventListener('dnd-player-mode-changed', syncMode);
    return () => window.removeEventListener('dnd-player-mode-changed', syncMode);
  }, []);

  useEffect(() => {
    canOpenMenusRef.current = false;
    setIsSortMenuOpen(false);
    setIsRarityMenuOpen(false);
    setIsSourceMenuOpen(false);
    const timer = setTimeout(() => {
      canOpenMenusRef.current = true;
    }, 350);
    return () => clearTimeout(timer);
  }, [mode]);

  const handleRarityChange = (rarity: string) => {
    setSelectedRarities(prev => 
      prev.includes(rarity) 
        ? prev.filter(r => r !== rarity) 
        : [...prev, rarity]
    );
  };

  const filteredAndSortedItems = useMemo(() => {
    const uniqueMap = new Map<string, any>();

    const allCandidates = [
      ...armor.map(a => ({ ...a, itemCategory: 'armory' })),
      ...weapons.map(w => ({ ...w, itemCategory: 'armory' })),
      ...magicArmor.map(ma => ({ ...ma, itemCategory: 'armory' })),
      ...magicWeapons.map(mw => ({ ...mw, itemCategory: 'armory' })),
      ...allItems.map(i => ({
        ...i,
        itemCategory: classifyEquipmentCategory(i),
      })),
      ...justSavedItems.map(i => ({
        ...i,
        source: 'created' as const,
        _isLocalFresh: true,
        itemCategory: classifyEquipmentCategory(i),
      })),
    ];

    allCandidates.forEach(item => {
      if (!item?.name) return;
      const key = normalizeCompendiumName(item.name);
      const existing = uniqueMap.get(key);
      if (
        !existing ||
        (item as any)._isLocalFresh ||
        ((item as any).source === 'created' && existing.source !== 'created')
      ) {
        uniqueMap.set(key, item);
      }
    });

    let items = Array.from(uniqueMap.values());

    // Filter by mode
    if (mode === 'armory') {
      items = items.filter(i => i.itemCategory === 'armory');
    } else if (mode === 'magic') {
      items = items.filter(i => i.itemCategory === 'magic');
    }

    if (search) {
      const lowerCaseSearch = search.toLowerCase();
      items = items.filter(a =>
        a.name.toLowerCase().includes(lowerCaseSearch) ||
        (a.type && a.type.toLowerCase().includes(lowerCaseSearch)) ||
        (a.rarity && a.rarity.toLowerCase().includes(lowerCaseSearch)) ||
        (a.properties && a.properties.toLowerCase().includes(lowerCaseSearch)) ||
        (a.mastery && a.mastery.toLowerCase().includes(lowerCaseSearch))
      );
    }

    if (showPossessed) {
      items = items.filter(item => possessedItems.includes(item.name));
    }

    if (selectedRarities.length > 0) {
      items = items.filter(item => item.rarity && selectedRarities.includes(item.rarity));
    }

    if (sourceFilter === 'base') {
      items = items.filter(item => !('source' in item && item.source === 'created') && !('campaignId' in item && item.campaignId));
    } else if (sourceFilter === 'created') {
      items = items.filter(item => ('source' in item && item.source === 'created') || ('campaignId' in item && item.campaignId));
    }

    items.sort((a, b) => {
      switch (sortBy) {
        case 'cost-asc':
          return parseCost(a.cost) - parseCost(b.cost);
        case 'cost-desc':
          return parseCost(b.cost) - parseCost(a.cost);
        case 'rarity':
          return rarityOrder.indexOf(a.rarity) - rarityOrder.indexOf(b.rarity);
        case 'alphabetical':
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return items;
  }, [search, armor, weapons, magicArmor, magicWeapons, allItems, justSavedItems, sortBy, showPossessed, selectedRarities, possessedItems, sourceFilter, mode]);

  const filterControls = (
     <div className="space-y-4">
        <div className="flex justify-between items-center gap-2 sm:gap-3">
            <Input
              placeholder="Cerca in Armeria o negli Oggetti..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="flex-1"
            />
            {!playerMode && !isClientConnected && (
              <AiEquipmentGeneratorDialog
                campaignId={campaignId}
                sectionMode={mode}
                onSaveItem={onSaveItem}
                onLocalSaved={handleLocalSaved}
              />
            )}
            <MagicItemFormDialog
                campaignId={campaignId}
                sectionMode={mode}
                onSave={onSaveItem}
                onLocalSaved={handleLocalSaved}
                item={defaultNewItem}
                trigger={<Button size="icon" className="shrink-0" title="Aggiungi oggetto manuale"><Plus className="h-4 w-4" /></Button>}
            />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4">
            <DropdownMenu
                open={isSortMenuOpen}
                onOpenChange={(nextOpen) => {
                  if (nextOpen && !canOpenMenusRef.current) return;
                  setIsSortMenuOpen(nextOpen);
                }}
            >
                <DropdownMenuTrigger asChild>
                    <Button 
                      type="button"
                      variant="outline" 
                      size="sm" 
                      className="flex-shrink-0 text-[10px] uppercase font-bold"
                    >
                        <ArrowUp className="mr-2 h-3.5 w-3.5" /> Ordina: {
                            sortBy === 'alphabetical' ? 'Nome' :
                            sortBy === 'cost-asc' ? 'Costo Asc' :
                            sortBy === 'cost-desc' ? 'Costo Desc' : 'Rarità'
                        }
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                    <DropdownMenuRadioGroup value={sortBy} onValueChange={setSortBy}>
                        <DropdownMenuRadioItem value="alphabetical">Nome (A-Z)</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="rarity">Rarità</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="cost-asc">Costo (Crescente)</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="cost-desc">Costo (Decrescente)</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu
                open={isRarityMenuOpen}
                onOpenChange={(nextOpen) => {
                  if (nextOpen && !canOpenMenusRef.current) return;
                  setIsRarityMenuOpen(nextOpen);
                }}
            >
                <DropdownMenuTrigger asChild>
                    <Button 
                      type="button"
                      variant="outline" 
                      size="sm" 
                      className="flex-shrink-0 text-[10px] uppercase font-bold"
                    >
                        <Filter className="mr-2 h-3.5 w-3.5" /> Rarità 
                        {selectedRarities.length > 0 && <Badge variant="secondary" className="ml-2 h-4 px-1">{selectedRarities.length}</Badge>}
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                    <DropdownMenuLabel>Filtra Rarità</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {rarities.map(rarity => (
                        <DropdownMenuCheckboxItem key={rarity} checked={selectedRarities.includes(rarity)} onSelect={(e) => {e.preventDefault(); handleRarityChange(rarity);}}>
                            {rarity}
                        </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu
                open={isSourceMenuOpen}
                onOpenChange={(nextOpen) => {
                  if (nextOpen && !canOpenMenusRef.current) return;
                  setIsSourceMenuOpen(nextOpen);
                }}
            >
                <DropdownMenuTrigger asChild>
                    <Button 
                      type="button"
                      variant="outline" 
                      size="sm" 
                      className="flex-shrink-0 text-[10px] uppercase font-bold"
                    >
                        <Sparkles className="mr-2 h-3.5 w-3.5 text-amber-500" /> Origine: {
                            sourceFilter === 'all' ? 'Tutti' :
                            sourceFilter === 'base' ? 'Solo Base' : 'Solo Creati'
                        }
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                    <DropdownMenuRadioGroup value={sourceFilter} onValueChange={(val) => setSourceFilter(val as any)}>
                        <DropdownMenuRadioItem value="all">Tutti gli Oggetti</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="base">🛡️ Solo Base (SRD)</DropdownMenuRadioItem>
                        <DropdownMenuRadioItem value="created">✨ Solo Creati (Custom)</DropdownMenuRadioItem>
                    </DropdownMenuRadioGroup>
                </DropdownMenuContent>
            </DropdownMenu>

            <div className="flex items-center space-x-2">
                <Switch id="show-possessed" checked={showPossessed} onCheckedChange={setShowPossessed} className="scale-75" />
                <Label htmlFor="show-possessed" className="flex items-center gap-2 cursor-pointer text-[10px] uppercase font-bold opacity-70">
                    Solo posseduti
                </Label>
            </div>
        </div>
    </div>
  );

  return (
    <div className="w-full space-y-6">
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-xl flex items-center gap-2">
            {mode === 'magic' ? <Package className="h-5 w-5 text-amber-500" /> : <Sword className="h-5 w-5 text-amber-500" />}
            {mode === 'magic' ? 'Oggetti & Tesori' : mode === 'armory' ? 'Armeria di Campagna' : 'Armeria & Equipaggiamento'}
          </CardTitle>
          <CardDescription>
            {mode === 'magic' ? 'Visualizza e gestisci reliquie, oggetti meravigliosi, pozioni e attrezzatura varia.' : 'Visualizza e gestisci tutto l\'equipaggiamento bellico: armi, armature e strumenti d\'assedio.'}
          </CardDescription>
          <div className="pt-4">
            {filterControls}
          </div>
        </CardHeader>
        <CardContent>
          {filteredAndSortedItems.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground text-sm space-y-2 border border-dashed rounded-lg">
              <Package className="h-8 w-8 mx-auto opacity-40" />
              <p>Nessun elemento trovato con i filtri attuali.</p>
            </div>
          ) : (
            <Accordion type="single" collapsible className="w-full">
              {filteredAndSortedItems.map((item) => {
                const isArmory = item.itemCategory === 'armory';
                const TypeIcon = isArmory ? Sword : Package;
                const categoryLabel = isArmory ? 'Armeria' : 'Oggetto';
                const isArmor = ('armorClass' in item) || (item.type && item.type.toLowerCase().includes('armatura'));
                const isWeapon = ('properties' in item && 'damage' in item) || (item.type && item.type.toLowerCase().includes('arma'));
                const masteryInfo = getWeaponMasteryInfo(('mastery' in item ? item.mastery : '') as string);
                const parsedKg = parseWeightKg('weight' in item ? item.weight : undefined);
                const weightDisplay = parsedKg > 0 ? formatWeightKg(parsedKg) : (('weight' in item && item.weight) ? String(item.weight) : '');

                return (
                  <AccordionItem value={item.name} key={item.name}>
                    <AccordionPrimitive.Header className="flex items-center">
                      <AccordionPrimitive.Trigger className="flex flex-1 items-center justify-between py-4 font-medium text-left transition-all hover:underline [&[data-state=open]>svg]:rotate-180">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          {item.imageUrl && (
                            <div 
                              className="relative w-8 h-8 rounded-full overflow-hidden border border-amber-500/40 shrink-0 bg-muted cursor-pointer hover:ring-2 hover:ring-amber-500/50 transition-all"
                              title="Ingrandisci miniatura"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxImage(item.imageUrl || null);
                              }}
                            >
                              <Image src={item.imageUrl} alt={item.name} fill className="object-cover" />
                            </div>
                          )}
                          <span className="break-words pr-2">{item.name}</span>
                          <Badge variant="outline" className={cn(
                            "gap-1 px-1.5 py-0 h-5 text-[9px] uppercase",
                            isArmory ? "text-slate-400 border-slate-700" : "text-amber-400 border-amber-700 bg-amber-950/20"
                          )}>
                            <TypeIcon className="h-2.5 w-2.5" />
                            {categoryLabel}
                          </Badge>
                          {('source' in item && item.source === 'created') && <Badge variant="secondary" className="h-5 text-[9px] uppercase"><PlusCircle className="h-2.5 w-2.5 mr-1"/>Creato</Badge>}
                          {item.rarity && <Badge variant="outline" className="h-5 text-[9px] uppercase">{item.rarity}</Badge>}
                          <TechBadge value={('armorClass' in item ? item.armorClass : item.damage)} type={('techType' in item ? item.techType : (isArmor ? 'defense' : 'damage')) as any} />
                          {masteryInfo && (
                            <Badge variant="outline" className="h-5 text-[9px] uppercase gap-1 bg-emerald-500/10 text-emerald-300 border-emerald-500/30" title={masteryInfo.shortEffect}>
                              <Swords className="h-2.5 w-2.5" />
                              {masteryInfo.label}
                            </Badge>
                          )}
                          {weightDisplay && (
                            <Badge variant="outline" className="h-5 text-[9px] font-mono gap-1 text-stone-300 border-stone-600/50">
                              <Scale className="h-2.5 w-2.5 opacity-70" />
                              {weightDisplay}
                            </Badge>
                          )}
                        </div>
                        <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
                      </AccordionPrimitive.Trigger>
                      <div className="flex items-center pl-2 shrink-0">
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title="Segna come posseduto"
                            onClick={(e) => {
                                e.stopPropagation();
                                onTogglePossession(item.name);
                            }}
                        >
                            <CheckCircle className={cn('h-5 w-5', possessedItems.includes(item.name) ? 'text-foreground' : 'text-muted-foreground/60 hover:text-foreground/80')} />
                        </Button>
                        <MagicItemFormDialog
                            item={
                              'armorClass' in item // it's a base Armor
                              ? {
                                  name: item.name,
                                  type: `Armatura (${item.type.replace('Armatura ', '').replace('Scudo', 'scudo')})`,
                                  rarity: item.rarity,
                                  attunement: 'No',
                                  description: `Classe Armatura: ${item.armorClass}\nForza Richiesta: ${item.strength}\nFurtività: ${item.stealth}\nPeso: ${item.weight}`,
                                  cost: item.cost,
                                  damage: item.armorClass,
                                  weight: item.weight,
                                  techType: 'defense'
                                }
                              : ('properties' in item && 'damage' in item) // It's a base Weapon
                              ? {
                                  name: item.name,
                                  type: `Arma (${item.type.replace('Arma ', '').replace('da ', '').replace('a ', '')})`,
                                  rarity: item.rarity,
                                  attunement: 'No',
                                  description: `Danno: ${item.damage}\nProprietà: ${item.properties}\nPadronanza 5e: ${item.mastery || '—'}\nPeso: ${item.weight}`,
                                  cost: item.cost,
                                  damage: item.damage,
                                  weight: item.weight,
                                  mastery: item.mastery || '',
                                  techType: 'damage'
                                }
                              : item as MagicItem // It's already a MagicItem or Siege
                            }
                            campaignId={campaignId}
                            sectionMode={mode}
                            onSave={onSaveItem}
                            onLocalSaved={handleLocalSaved}
                            trigger={<Button variant="ghost" size="icon" className="h-8 w-8"><Pencil className="h-4 w-4" /><span className="sr-only">Modifica</span></Button>}
                        />
                        {!playerMode && !isClientConnected && (
                          <SendToBackpackDialog item={item} campaignId={campaignId} />
                        )}
                      </div>
                    </AccordionPrimitive.Header>
                    <AccordionContent>
                        <div className="flex flex-col sm:flex-row gap-6">
                          {item.imageUrl && (
                              <div 
                                className="relative w-full sm:w-48 aspect-square rounded-lg overflow-hidden border bg-muted flex-shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                                title="Clicca per ingrandire"
                                onClick={() => setLightboxImage(item.imageUrl || null)}
                              >
                                  <Image src={item.imageUrl} alt={item.name} fill className="object-cover" />
                              </div>
                          )}
                          <div className="prose prose-sm prose-invert max-w-none flex-grow">
                            <div className="space-y-2">
                              <DetailItem label="Tipo" value={item.type} />
                              <DetailItem label="Costo" value={item.cost} />
                              
                              {isArmor && 'armorClass' in item && (
                                  <>
                                    <DetailItem label="Classe Armatura" value={item.armorClass} />
                                    <DetailItem label="Forza Richiesta" value={item.strength} />
                                    <DetailItem label="Furtività" value={item.stealth} />
                                    <DetailItem label="Peso" value={weightDisplay || item.weight} />
                                  </>
                              )}

                              {isArmor && !('armorClass' in item) && (
                                  <>
                                    {item.damage && <DetailItem label="Classe Armatura" value={item.damage} />}
                                    {weightDisplay && <DetailItem label="Peso" value={weightDisplay} />}
                                    {item.attunement && item.attunement !== 'No' && <DetailItem label="Sintonia" value={item.attunement} />}
                                    <Separator className="my-2" />
                                    <MarkdownRenderer content={item.description || ''} className="text-sm font-serif" />
                                  </>
                              )}
                              
                              {isWeapon && 'damage' in item && (
                                  <>
                                    <DetailItem label="Danno" value={item.damage} />
                                    {'properties' in item && <DetailItem label="Proprietà" value={item.properties} />}
                                    {masteryInfo && (
                                      <p>
                                        <strong>Padronanza (5e):</strong>{' '}
                                        <span className="text-emerald-300 font-semibold">{masteryInfo.label}</span>
                                        {' — '}
                                        {masteryInfo.description}
                                      </p>
                                    )}
                                    <DetailItem label="Peso" value={weightDisplay || ('weight' in item ? item.weight : undefined)} />
                                    {!('properties' in item) && (
                                      <>
                                        {item.attunement && item.attunement !== 'No' && <DetailItem label="Sintonia" value={item.attunement} />}
                                        <Separator className="my-2" />
                                        <MarkdownRenderer content={item.description || ''} className="text-sm font-serif" />
                                      </>
                                    )}
                                  </>
                              )}

                              {!isArmor && !isWeapon && (
                                <>
                                  {item.damage && <DetailItem label="Effetto / Danno" value={item.damage} />}
                                  {weightDisplay && <DetailItem label="Peso" value={weightDisplay} />}
                                  {masteryInfo && (
                                    <p>
                                      <strong>Padronanza (5e):</strong>{' '}
                                      <span className="text-emerald-300 font-semibold">{masteryInfo.label}</span>
                                      {' — '}
                                      {masteryInfo.description}
                                    </p>
                                  )}
                                  {item.attunement && item.attunement !== 'No' && <DetailItem label="Sintonia" value={item.attunement} />}
                                  <Separator className="my-2" />
                                  <MarkdownRenderer content={item.description || ''} className="text-sm font-serif" />
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        {('source' in item && item.source === 'created' && item.id) && (
                          <div className="mt-4 flex flex-wrap justify-end gap-2">
                              <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                      <Button variant="destructive" size="sm"><Trash2 className="mr-2 h-4 w-4" />Elimina Oggetto</Button>
                                  </AlertDialogTrigger>
                                  <AccordionPrimitive.Content className="hidden">No content</AccordionPrimitive.Content>
                                  <AlertDialogContent>
                                      <AlertDialogHeader><AlertDialogTitle>Sei sicuro?</AlertDialogTitle><AlertDialogDescription>Questa azione è irreversibile.</AlertDialogDescription></AlertDialogHeader>
                                      <AlertDialogFooter>
                                          <AlertDialogCancel>Annulla</AlertDialogCancel>
                                          <AlertDialogAction onClick={() => {
                                            setJustSavedItems((prev) => prev.filter((j) => j.id !== item.id));
                                            onDeleteItem(item.id!);
                                          }}>Elimina</AlertDialogAction>
                                      </AlertDialogFooter>
                                  </AlertDialogContent>
                              </AlertDialog>
                          </div>
                        )}
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>
          )}
        </CardContent>
      </Card>

      {/* Lightbox Overlay */}
      {lightboxImage && (
        <div 
          className="fixed inset-0 z-[9999] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative w-full max-w-4xl aspect-square md:aspect-video">
            <Image 
              src={lightboxImage} 
              alt="Immagine ingrandita" 
              fill 
              className="object-contain"
              referrerPolicy="no-referrer"
            />
            <Button 
              variant="ghost" 
              size="icon" 
              className="absolute top-4 right-4 text-white hover:bg-white/20"
              onClick={() => setLightboxImage(null)}
            >
              <X className="h-6 w-6" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
