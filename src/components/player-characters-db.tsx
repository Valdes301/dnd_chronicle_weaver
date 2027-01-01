'use client';

import { useState, useEffect, useId, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import * as actions from '@/lib/platform/client-actions';
import type { PlayerCharacter, Skill, CharacterEvent } from '@/lib/types';
import { useLiveSession } from '@/lib/live-sync/live-session-context';
import { pcMatchesPolicy } from '@/lib/live-sync/payload-filter';
import { isPlayerMode } from '@/lib/pin-storage';
import { Button } from '@/components/ui/button';
import { CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from './ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Plus, Trash2, Pencil, ImagePlus, Loader2, History, User2, Star, Sparkles, Target, Fingerprint, ChevronDown, BookOpen, Heart, GripVertical, Check, Swords, Crown, ArrowRight } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from './ui/badge';
import { ScrollArea } from './ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import { UnifiedCharacterSheet } from './character-sheet/unified-character-sheet';
import { ClassTemplateIcon } from './character-sheet/class-selection-screen';
import { CLASS_TEMPLATES, createDefaultSheetDataForClass, getClassTemplateById } from '@/lib/class-templates';
import { DND5E_LEVEL_XP, resolvePcLevelAndXp } from '@/lib/dnd5e-xp';
import { Label } from './ui/label';
import { cn, scheduleScrollToTop } from '@/lib/utils';
import { Separator } from './ui/separator';
import { Accordion, AccordionContent, AccordionItem } from '@/components/ui/accordion';
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

const numericField = z.preprocess((val) => {
  if (val === "" || val === undefined || val === null) return null;
  const num = Number(val);
  return isNaN(num) ? undefined : num;
}, z.number().nullable().optional());

const characterSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Il nome è obbligatorio."),
  race: z.string().optional().nullable(),
  class: z.string().optional().nullable(),
  archetype: z.string().optional().nullable(),
  level: numericField,
  hitPoints: numericField,
  armorClass: numericField,
  strength: numericField,
  dexterity: numericField,
  constitution: numericField,
  intelligence: numericField,
  wisdom: numericField,
  charisma: numericField,
  background: z.string().optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  spells: z.string().optional().nullable(),
  traits: z.string().optional().nullable(),
  ideals: z.string().optional().nullable(),
  bonds: z.string().optional().nullable(),
  flaws: z.string().optional().nullable(),
});

type CharacterFormData = z.infer<typeof characterSchema>;

function AssetBrowser({ onSelect, currentUrl }: { onSelect: (url: string) => void, currentUrl?: string | null }) {
    const [assets, setAssets] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        actions.listAssetsAction().then(res => {
            if (res.success && res.data) setAssets(res.data);
            setIsLoading(false);
        });
    }, []);

    if (isLoading) return <div className="flex justify-center p-4"><Loader2 className="animate-spin h-5 w-5" /></div>;

    return (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-4">
            {assets.map(asset => (
                <div 
                    key={asset.name} 
                    onClick={() => onSelect(asset.url)}
                    className={cn(
                        "relative aspect-square rounded-md overflow-hidden border-2 cursor-pointer transition-all hover:scale-105",
                        currentUrl === asset.url ? "border-primary ring-2 ring-primary/20" : "border-transparent opacity-60 hover:opacity-100"
                    )}
                >
                    <img src={asset.url} alt={asset.name} className="h-full w-full object-cover" />
                    {currentUrl === asset.url && <div className="absolute inset-0 bg-primary/20 flex items-center justify-center"><Check className="text-white h-6 w-6 drop-shadow-md" /></div>}
                </div>
            ))}
            {assets.length === 0 && <p className="text-[10px] text-muted-foreground italic col-span-full">Nessuna immagine caricata nel server.</p>}
        </div>
    );
}

async function compressImageFileToDataUri(file: File, maxDim = 512): Promise<string> {
    const rawDataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ''));
        r.onerror = () => reject(new Error('Errore lettura file immagine'));
        r.readAsDataURL(file);
    });
    if (typeof window === 'undefined' || typeof Image === 'undefined') return rawDataUrl;
    return await new Promise<string>((resolve) => {
        const img = new Image();
        img.onload = () => {
            const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                resolve(rawDataUrl);
                return;
            }
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => resolve(rawDataUrl);
        img.src = rawDataUrl;
    });
}

const CharacterFormDialog = ({ character, onSave, onDelete, trigger, campaignId, defaultCharacterName, isLiveClient }: { character?: PlayerCharacter, onSave: (data: CharacterFormData & { campaignId: string; sheetData?: string; experiencePoints?: number }) => Promise<boolean>, onDelete?: (id: string) => void, trigger: React.ReactNode, campaignId: string, defaultCharacterName?: string, isLiveClient?: boolean }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [showLibrary, setShowLibrary] = useState(false);
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>('ranger');
    const { toast } = useToast();
    
    const formId = character?.id ? `form-edit-${character.id}` : 'form-new-character';
    
    const statTranslations: Record<string, string> = {
        strength: 'FOR', dexterity: 'DES', constitution: 'COS', intelligence: 'INT', wisdom: 'SAG', charisma: 'CAR',
    };
    
    const toStatInt = (v: number | string | null | undefined, fallback: number): number => {
        if (typeof v === 'number') return Number.isFinite(v) ? v : fallback;
        if (typeof v === 'string') {
            const n = parseInt(v, 10);
            return Number.isFinite(n) ? n : fallback;
        }
        return fallback;
    };

    const form = useForm<CharacterFormData>({
        resolver: zodResolver(characterSchema) as any,
        defaultValues: {
            id: character?.id,
            name: character?.name ?? defaultCharacterName ?? '',
            race: character?.race ?? '',
            class: character?.class ?? '',
            archetype: character?.archetype ?? '',
            level: character?.level ?? 1,
            armorClass: toStatInt(character?.armorClass, 10),
            hitPoints: toStatInt(character?.hitPoints, 10),
            strength: character?.strength ?? 10,
            dexterity: character?.dexterity ?? 10,
            constitution: character?.constitution ?? 10,
            intelligence: character?.intelligence ?? 10,
            wisdom: character?.wisdom ?? 10,
            charisma: character?.charisma ?? 10,
            imageUrl: character?.imageUrl ?? '',
            background: character?.background ?? '',
            traits: character?.traits ?? '',
            ideals: character?.ideals ?? '',
            bonds: character?.bonds ?? '',
            flaws: character?.flaws ?? '',
            spells: character?.spells ?? '',
        },
    });

    useEffect(() => {
        if(isOpen) {
            setShowLibrary(false);
            if (character) {
                form.reset({
                    ...character,
                    imageUrl: character.imageUrl || '',
                } as any);
            } else {
                const defaultTpl = CLASS_TEMPLATES[0];
                setSelectedTemplateId(defaultTpl.id);
                const defaults = createDefaultSheetDataForClass(defaultTpl.id);
                const prefill = defaultCharacterName || (typeof window !== 'undefined' ? localStorage.getItem('dnd_player_character_name') || '' : '');
                form.reset({
                    name: prefill,
                    race: '',
                    class: defaultTpl.className,
                    archetype: '',
                    level: 1,
                    armorClass: defaults.armorClass,
                    hitPoints: defaults.hp.max,
                    strength: defaults.stats.strength,
                    dexterity: defaults.stats.dexterity,
                    constitution: defaults.stats.constitution,
                    intelligence: defaults.stats.intelligence,
                    wisdom: defaults.stats.wisdom,
                    charisma: defaults.stats.charisma,
                    imageUrl: '', background: '', traits: '', ideals: '', bonds: '', flaws: '', spells: ''
                });
            }
        }
    }, [isOpen, character, defaultCharacterName, form]);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setIsUploading(true);
        try {
            const compressedDataUri = await compressImageFileToDataUri(file, isLiveClient ? 512 : 900);
            if (isLiveClient) {
                form.setValue('imageUrl', compressedDataUri);
                toast({ title: "Ritratto pronto per l'invio al Master!" });
            } else {
                const currentName = form.getValues('name');
                const result = await actions.uploadGenericImage(compressedDataUri, currentName);
                if (result.success && result.data) {
                    form.setValue('imageUrl', result.data.url);
                    toast({ title: "Ritratto caricato!" });
                } else {
                    form.setValue('imageUrl', compressedDataUri);
                    toast({ title: "Ritratto allegato!" });
                }
            }
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Errore caricamento ritratto', description: err?.message });
        } finally {
            setIsUploading(false);
        }
    };

    const handleActualSubmit = async (values: CharacterFormData) => {
        const targetLvl = Math.max(1, Math.min(20, Number(values.level) || 1));
        const floorXp = DND5E_LEVEL_XP[targetLvl] ?? 0;
        const resolvedXp = character?.id
            ? Math.max(Number(character.experiencePoints ?? 0), floorXp)
            : floorXp;

        let sheetDataPayload: string | undefined = undefined;
        if (!character?.id) {
            const templated = createDefaultSheetDataForClass(selectedTemplateId, {
                ...values,
                level: targetLvl,
                experiencePoints: resolvedXp,
            });
            templated.classLocked = true;
            if (values.class && values.class.trim()) {
                templated.header.className = values.class.trim().toUpperCase();
            }
            sheetDataPayload = JSON.stringify(templated);
        }
        const success = await onSave({
            ...values,
            level: targetLvl,
            experiencePoints: resolvedXp,
            campaignId,
            ...(sheetDataPayload ? { sheetData: sheetDataPayload } : {}),
        });
        if (success) {
            setIsOpen(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            <DialogContent className="sm:max-w-4xl max-h-[95vh] overflow-hidden flex flex-col p-0 outline-none border-primary/20">
                <DialogHeader className="p-6 border-b bg-muted/10 text-left">
                    <DialogTitle className="font-headline text-2xl">{character ? 'Modifica Eroe' : 'Nuovo Eroe'}</DialogTitle>
                    <DialogDescription className="sr-only">Modulo per inserire o modificare i dettagli del personaggio giocante.</DialogDescription>
                </DialogHeader>
                <div className="flex-1 overflow-y-auto px-6 py-4">
                    <Form {...form}>
                        <form id={formId} onSubmit={form.handleSubmit(handleActualSubmit)} className="space-y-6">
                            <div className="flex flex-col md:flex-row gap-6">
                                <div className="w-full md:w-48 space-y-2 shrink-0 flex flex-col items-center">
                                    <Label>Ritratto</Label>
                                    <div className="relative h-40 w-40 rounded-full overflow-hidden border-2 border-dashed flex items-center justify-center bg-muted shadow-lg">
                                        {form.watch('imageUrl') ? (
                                            <img src={form.watch('imageUrl')!} alt="Avatar" className="h-full w-full object-cover" />
                                        ) : (
                                            <div className="text-center p-4 opacity-40">
                                                <ImagePlus className="h-10 w-10 mx-auto mb-2" />
                                                <p className="text-[10px]">Tocca per caricare</p>
                                            </div>
                                        )}
                                        <input type="file" accept="image/*" onChange={handleFileChange} className="absolute inset-0 opacity-0 cursor-pointer" disabled={isUploading} />
                                        {isUploading && <div className="absolute inset-0 bg-background/50 flex items-center justify-center"><Loader2 className="animate-spin text-primary" /></div>}
                                    </div>
                                    <div className="flex gap-2">
                                        {!isLiveClient && (
                                            <Button variant="link" type="button" size="sm" className="p-0 h-auto text-[10px]" onClick={() => setShowLibrary(!showLibrary)}>
                                                {showLibrary ? "Chiudi Libreria" : "Libreria Server"}
                                            </Button>
                                        )}
                                        <Button variant="link" type="button" size="sm" className="p-0 h-auto text-[10px] text-destructive" onClick={() => form.setValue('imageUrl', '')}>Rimuovi</Button>
                                    </div>

                                    {!isLiveClient && showLibrary && (
                                        <ScrollArea className="h-40 w-full rounded border bg-background p-2 mt-2">
                                            <AssetBrowser 
                                                currentUrl={form.watch('imageUrl')} 
                                                onSelect={(url) => { form.setValue('imageUrl', url); setShowLibrary(false); }} 
                                            />
                                        </ScrollArea>
                                    )}
                                </div>
                                <div className="flex-1 space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Nome</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage/></FormItem>)} />
                                        <FormField control={form.control} name="race" render={({ field }) => (<FormItem><FormLabel>Razza</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage/></FormItem>)} />
                                    </div>
                                    {!character?.id && (
                                        <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/5 p-2.5">
                                            <Label className="text-xs font-semibold text-primary block">
                                                Scegli Scheda Classe (bloccata dopo il salvataggio)
                                            </Label>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                                {CLASS_TEMPLATES.map((tpl) => {
                                                    const isSelected = selectedTemplateId === tpl.id;
                                                    return (
                                                        <button
                                                            key={tpl.id}
                                                            type="button"
                                                            onClick={() => {
                                                                setSelectedTemplateId(tpl.id);
                                                                const defaults = createDefaultSheetDataForClass(tpl.id);
                                                                form.setValue('class', tpl.className);
                                                                form.setValue('armorClass', defaults.armorClass);
                                                                form.setValue('hitPoints', defaults.hp.max);
                                                                form.setValue('strength', defaults.stats.strength);
                                                                form.setValue('dexterity', defaults.stats.dexterity);
                                                                form.setValue('constitution', defaults.stats.constitution);
                                                                form.setValue('intelligence', defaults.stats.intelligence);
                                                                form.setValue('wisdom', defaults.stats.wisdom);
                                                                form.setValue('charisma', defaults.stats.charisma);
                                                            }}
                                                            className={cn(
                                                                'rounded-lg border p-2 text-left transition-all cursor-pointer flex items-center gap-2',
                                                                isSelected
                                                                    ? 'border-primary bg-primary/15 ring-1 ring-primary/40'
                                                                    : 'border-border/70 bg-background/70 hover:border-primary/50'
                                                            )}
                                                        >
                                                            <ClassTemplateIcon iconName={tpl.iconName} className="h-4 w-4 shrink-0" />
                                                            <div className="min-w-0">
                                                                <span className="block text-xs font-bold text-foreground truncate">
                                                                    {tpl.label}
                                                                </span>
                                                                <span className="block text-[10px] text-muted-foreground font-mono">
                                                                    {tpl.hitDie} · {tpl.primaryStats}
                                                                </span>
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                    <div className="grid grid-cols-2 gap-4">
                                        <FormField control={form.control} name="class" render={({ field }) => (<FormItem><FormLabel>Classe Base{character?.id ? ' (bloccata)' : ''}</FormLabel><FormControl><Input {...field} value={field.value || ''} disabled={Boolean(character?.id)} /></FormControl><FormMessage/></FormItem>)} />
                                        <FormField control={form.control} name="archetype" render={({ field }) => (<FormItem><FormLabel>Archetipo / Sottoclasse</FormLabel><FormControl><Input {...field} value={field.value || ''} /></FormControl><FormMessage/></FormItem>)} />
                                    </div>
                                    <div className="grid grid-cols-3 gap-4">
                                        <FormField control={form.control} name="level" render={({ field }) => (<FormItem><FormLabel>Livello</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage/></FormItem>)} />
                                        <FormField control={form.control} name="armorClass" render={({ field }) => (<FormItem><FormLabel>CA</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage/></FormItem>)} />
                                        <FormField control={form.control} name="hitPoints" render={({ field }) => (<FormItem><FormLabel>PF Massimi</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage/></FormItem>)} />
                                    </div>
                                    <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                                        {Object.entries(statTranslations).map(([key, label]) => (
                                            <FormField key={key} control={form.control} name={key as any} render={({ field }) => (
                                                <FormItem><FormLabel className="text-[10px]">{label}</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} className="h-8 text-center px-1" /></FormControl><FormMessage/></FormItem>
                                            )} />
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <Separator />

                            <div className="grid md:grid-cols-2 gap-6">
                                <FormField control={form.control} name="background" render={({ field }) => (<FormItem><FormLabel>Passato / Background</FormLabel><FormControl><Textarea className="min-h-[100px] text-xs" {...field} value={field.value || ''} /></FormControl><FormMessage/></FormItem>)} />
                                <FormField control={form.control} name="spells" render={({ field }) => (<FormItem><FormLabel>Incantesimi / Capacità Speciali</FormLabel><FormControl><Textarea className="min-h-[100px] text-xs" {...field} value={field.value || ''} /></FormControl><FormMessage/></FormItem>)} />
                                <FormField control={form.control} name="traits" render={({ field }) => (<FormItem><FormLabel>Tratti di Personalità</FormLabel><FormControl><Textarea className="min-h-[80px] text-xs" {...field} value={field.value || ''} /></FormControl><FormMessage/></FormItem>)} />
                                <FormField control={form.control} name="ideals" render={({ field }) => (<FormItem><FormLabel>Ideali</FormLabel><FormControl><Textarea className="min-h-[80px] text-xs" {...field} value={field.value || ''} /></FormControl><FormMessage/></FormItem>)} />
                                <FormField control={form.control} name="bonds" render={({ field }) => (<FormItem><FormLabel>Legami</FormLabel><FormControl><Textarea className="min-h-[80px] text-xs" {...field} value={field.value || ''} /></FormControl><FormMessage/></FormItem>)} />
                                <FormField control={form.control} name="flaws" render={({ field }) => (<FormItem><FormLabel>Difetti</FormLabel><FormControl><Textarea className="min-h-[80px] text-xs" {...field} value={field.value || ''} /></FormControl><FormMessage/></FormItem>)} />
                            </div>
                        </form>
                    </Form>
                </div>
                <DialogFooter className="p-6 border-t bg-muted/20 flex flex-row items-center justify-between">
                    <div className="flex items-center">
                        {character?.id && onDelete && (
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="destructive" size="sm" className="gap-2">
                                        <Trash2 className="h-4 w-4" /> Elimina
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Eliminare {character.name}?</AlertDialogTitle>
                                        <AlertDialogDescription>Questa azione è definitiva e rimuoverà l'eroe dalla campagna.</AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Annulla</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => { if (character.id) onDelete(character.id); setIsOpen(false); }} className="bg-destructive text-destructive-foreground">Sì, elimina</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <Button variant="ghost" type="button" onClick={() => setIsOpen(false)}>Annulla</Button>
                        <Button type="submit" form={formId} disabled={form.formState.isSubmitting || isUploading}>
                            {form.formState.isSubmitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" /> Salvataggio...</> : 'Salva Eroe'}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

function SortablePcHistoryItem({ ev }: { ev: any }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: ev.id });
    const style = { transform: CSS.Transform.toString(transform), transition };

    return (
        <div 
            ref={setNodeRef} 
            style={style} 
            className={cn(
                "text-[11px] border-l-2 border-primary/30 pl-3 py-1 mb-3 last:mb-0 text-left bg-background/20 rounded-r-md transition-shadow relative group/ev",
                isDragging ? "z-50 shadow-lg border-primary" : ""
            )}
        >
            <div className="flex items-center gap-2 mb-1">
                <div {...attributes} {...listeners} className="cursor-grab touch-none p-1 text-muted-foreground/40 hover:text-primary opacity-0 group-hover/ev:opacity-100 transition-opacity">
                    <GripVertical className="h-2.5 w-2.5" />
                </div>
                <div className="font-bold opacity-60 text-[9px] uppercase">Sessione {ev.sessionNumber}</div>
            </div>
            <p className="italic leading-relaxed text-foreground/80">"{ev.eventDescription}"</p>
        </div>
    );
}

export function PlayerCharactersDb({ campaignId, initialCharacters, compendia, onNavigateToSection, onSave, onDelete, onCharactersUpdated }: any) {
    const {
        isClientConnected,
        isWebRtcHostActive,
        isNearbyHostActive,
        broadcastSnapshotToAll,
        clientPolicy,
        playerCharacterName,
        setPlayerCharacterName,
        submitPlayerCharacterToMaster,
        localDeviceId,
    } = useLiveSession();

    const [playerMode, setPlayerModeState] = useState<boolean>(() => isPlayerMode());
    const [viewingHistory, setViewingHistory] = useState<string | null>(null);
    const [historyData, setHistoryData] = useState<any[]>([]);
    const [isLoadingHistory, setIsLoadingHistory] = useState(false);
    const [expandedIds, setExpandedIds] = useState<string[]>([]);
    const [selectedSheetCharId, setSelectedSheetCharId] = useState<string | null>(null);
    const [isCreatingGuidedSheet, setIsCreatingGuidedSheet] = useState<boolean>(false);
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const router = useRouter();
    const { toast } = useToast();

    useEffect(() => {
        return scheduleScrollToTop(scrollContainerRef.current, true);
    }, [selectedSheetCharId, isCreatingGuidedSheet, playerMode]);

    useEffect(() => {
        setPlayerModeState(isPlayerMode());
        const onModeChange = (e: any) => {
            if (typeof e?.detail?.isPlayerMode === 'boolean') {
                setPlayerModeState(e.detail.isPlayerMode);
            } else {
                setPlayerModeState(isPlayerMode());
            }
        };
        window.addEventListener('dnd-player-mode-changed', onModeChange);
        return () => window.removeEventListener('dnd-player-mode-changed', onModeChange);
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        window.dispatchEvent(new CustomEvent('dnd-fast-pc-sync', { detail: { active: true } }));
        return () => {
            window.dispatchEvent(new CustomEvent('dnd-fast-pc-sync', { detail: { active: false } }));
        };
    }, []);

    const visibleCharacters = useMemo(() => {
        const list = Array.isArray(initialCharacters) ? initialCharacters : [];
        if (!playerMode) return list;
        if (isClientConnected && clientPolicy) {
            return list.filter((c: any) => pcMatchesPolicy(c, clientPolicy));
        }
        const devId = localDeviceId || (typeof window !== 'undefined' ? localStorage.getItem('dnd_device_id') || '' : '');
        const charName = playerCharacterName || (typeof window !== 'undefined' ? localStorage.getItem('dnd_player_character_name') || '' : '');
        return list.filter((c: any) =>
            pcMatchesPolicy(c, {
                deviceId: devId,
                deviceName: '',
                mode: 'player',
                isBlocked: false,
                useCustomViews: false,
                blockedViews: [],
                blockedNpcs: [],
                blockedLocations: [],
                blockedBehavior: 'hide',
                characterName: charName,
            })
        );
    }, [clientPolicy, initialCharacters, isClientConnected, localDeviceId, playerCharacterName, playerMode]);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const handleLocalSave = async (data: any) => {
        try {
            const devId = localDeviceId || (typeof window !== 'undefined' ? localStorage.getItem('dnd_device_id') || '' : '');
            const payload = {
                ...data,
                ...(playerMode || isClientConnected ? { ownerDeviceId: data.ownerDeviceId || devId || undefined } : {}),
            };

            if (isClientConnected) {
                const res = await submitPlayerCharacterToMaster(payload);
                if (res?.success) {
                    if (payload.name) setPlayerCharacterName(payload.name);
                    toast({
                        title: "Scheda inviata al Master!",
                        description: "Il tuo PG è stato registrato e apparirà nella Bacheca del tavolo.",
                    });
                    return true;
                } else {
                    toast({ variant: 'destructive', title: "Errore invio al Master", description: res?.error || "Riprova." });
                    return false;
                }
            }

            const res = await onSave(payload);
            if (res?.success) {
                if (playerMode && payload.name) {
                    setPlayerCharacterName(payload.name);
                }
                if (isWebRtcHostActive || isNearbyHostActive) {
                    setTimeout(() => {
                        void broadcastSnapshotToAll();
                    }, 150);
                }
                window.dispatchEvent(new CustomEvent('dnd-data-updated'));
                if (onCharactersUpdated) onCharactersUpdated();
                toast({
                    title: playerMode ? "Scheda Salvata e Sincronizzata" : "Personaggio Salvato",
                    description: playerMode ? "La tua scheda è visibile sulla Bacheca del Master." : undefined,
                });
                router.refresh();
                return true;
            } else {
                toast({ variant: 'destructive', title: "Errore nel salvataggio", description: res?.error || "Errore imprevisto" });
                return false;
            }
        } catch (err: any) {
            toast({ variant: 'destructive', title: "Errore di connessione", description: err?.message || "Impossibile contattare il server. Riprova." });
            return false;
        }
    };

    const handleLocalDelete = async (id: string) => {
        try {
            const res = await onDelete(id);
            if (res?.success) {
                if (selectedSheetCharId === id) {
                    setSelectedSheetCharId(null);
                }
                if (isWebRtcHostActive || isNearbyHostActive) {
                    setTimeout(() => {
                        void broadcastSnapshotToAll();
                    }, 150);
                }
                window.dispatchEvent(new CustomEvent('dnd-data-updated'));
                if (onCharactersUpdated) onCharactersUpdated();
                toast({ title: "Personaggio Eliminato" });
                router.refresh();
            } else {
                toast({ variant: 'destructive', title: "Errore nell'eliminazione", description: res?.error || "Errore imprevisto" });
            }
        } catch (err: any) {
            toast({ variant: 'destructive', title: "Errore di connessione", description: err?.message || "Impossibile contattare il server." });
        }
    };

    const loadHistory = async (pcId: string) => {
        setIsLoadingHistory(true); 
        setViewingHistory(pcId);
        try { 
            const res = await actions.getCharacterHistory(pcId); 
            if (res.success && res.data) setHistoryData(res.data); 
        } catch (err) {
            console.error("Errore caricamento cronologia PG:", err);
        } finally { 
            setIsLoadingHistory(false); 
        }
    };

    const handleDragEnd = async (event: DragEndEvent) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            const oldIndex = historyData.findIndex(h => h.id === active.id);
            const newIndex = historyData.findIndex(h => h.id === over.id);
            const newHistory = arrayMove(historyData, oldIndex, newIndex);
            setHistoryData(newHistory);
            try {
                await actions.reorderCharacterEvents(newHistory.map(h => h.id));
                toast({ title: "Ordine aggiornato" });
            } catch (err: any) {
                toast({ variant: 'destructive', title: "Errore salvataggio ordine", description: err?.message || "Riprova." });
            }
        }
    };

    const activeInlineChar = useMemo(() => {
        if (selectedSheetCharId) {
            return visibleCharacters.find((c: PlayerCharacter) => c.id === selectedSheetCharId) || null;
        }
        return null;
    }, [selectedSheetCharId, visibleCharacters]);

    const isMasterViewingSheet = !playerMode && Boolean(isCreatingGuidedSheet || activeInlineChar);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        window.dispatchEvent(
            new CustomEvent('dnd-pc-sheet-focus', { detail: { active: isMasterViewingSheet } })
        );
        return () => {
            window.dispatchEvent(
                new CustomEvent('dnd-pc-sheet-focus', { detail: { active: false } })
            );
        };
    }, [isMasterViewingSheet]);

    useEffect(() => {
        if (typeof window === 'undefined' || !isMasterViewingSheet) return;
        const onExitSheet = () => {
            setSelectedSheetCharId(null);
            setIsCreatingGuidedSheet(false);
        };
        window.addEventListener('dnd-pc-sheet-exit', onExitSheet);
        return () => window.removeEventListener('dnd-pc-sheet-exit', onExitSheet);
    }, [isMasterViewingSheet]);

    if (playerMode) {
        const playerChar = activeInlineChar || visibleCharacters[0] || null;
        return (
            <div ref={scrollContainerRef} style={{ overflowAnchor: 'none' }}>
                <UnifiedCharacterSheet
                    character={playerChar}
                    campaignId={campaignId}
                    defaultCharacterName={playerCharacterName}
                    partyCharacters={visibleCharacters.length > 1 ? visibleCharacters : undefined}
                    onSelectCharacter={(pc) => setSelectedSheetCharId(pc.id || null)}
                    compendia={compendia}
                    onNavigateToSection={onNavigateToSection}
                    onCompendiaUpdated={() => {
                        if (onCharactersUpdated) onCharactersUpdated();
                        else router.refresh();
                    }}
                    onCharacterUpdated={(updated) => {
                        if (updated?.id) setSelectedSheetCharId(updated.id);
                        if (onCharactersUpdated) onCharactersUpdated();
                        else router.refresh();
                    }}
                />
            </div>
        );
    }

    if (isCreatingGuidedSheet) {
        return (
            <div ref={scrollContainerRef} style={{ overflowAnchor: 'none' }}>
                <UnifiedCharacterSheet
                    character={null}
                    campaignId={campaignId}
                    defaultCharacterName={playerMode ? playerCharacterName : undefined}
                    onBackToParty={() => setIsCreatingGuidedSheet(false)}
                    compendia={compendia}
                    onNavigateToSection={onNavigateToSection}
                    onCompendiaUpdated={() => {
                        if (onCharactersUpdated) onCharactersUpdated();
                        else router.refresh();
                    }}
                    onCharacterUpdated={(updated) => {
                        setIsCreatingGuidedSheet(false);
                        if (updated?.id) setSelectedSheetCharId(updated.id);
                        if (onCharactersUpdated) onCharactersUpdated();
                        else router.refresh();
                    }}
                />
            </div>
        );
    }

    if (activeInlineChar) {
        return (
            <div ref={scrollContainerRef} style={{ overflowAnchor: 'none' }}>
                <UnifiedCharacterSheet
                    character={activeInlineChar}
                    campaignId={campaignId}
                    onBackToParty={() => setSelectedSheetCharId(null)}
                    partyCharacters={visibleCharacters}
                    onSelectCharacter={(pc) => setSelectedSheetCharId(pc.id || null)}
                    compendia={compendia}
                    onNavigateToSection={onNavigateToSection}
                    onCompendiaUpdated={() => {
                        if (onCharactersUpdated) onCharactersUpdated();
                        else router.refresh();
                    }}
                    onCharacterUpdated={() => {
                        if (onCharactersUpdated) onCharactersUpdated();
                        else router.refresh();
                    }}
                />
            </div>
        );
    }

    return (
        <div ref={scrollContainerRef} className="space-y-6" style={{ overflowAnchor: 'none' }}>
            <div className="flex flex-wrap justify-between items-center gap-3">
                <div>
                    <h2 className="font-headline text-3xl">
                        Eroi della Cronaca
                    </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        type="button"
                        size="sm"
                        onClick={() => setIsCreatingGuidedSheet(true)}
                        className="gap-2 shadow-lg"
                    >
                        <Swords className="h-4 w-4" /> Scegli Classe &amp; Crea Scheda
                    </Button>
                    <CharacterFormDialog
                        onSave={handleLocalSave}
                        onDelete={handleLocalDelete}
                        campaignId={campaignId}
                        defaultCharacterName={playerMode ? playerCharacterName : undefined}
                        isLiveClient={isClientConnected}
                        trigger={<Button size="sm" variant="outline" className="gap-2"><Plus className="h-4 w-4" /> Nuovo PG Rapido</Button>}
                    />
                </div>
            </div>

            {visibleCharacters.length === 0 ? (
                <div className="p-8 rounded-2xl border border-dashed border-amber-500/35 bg-card/40 text-center space-y-4">
                    <div className="mx-auto h-12 w-12 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center text-primary">
                        <User2 className="h-6 w-6" />
                    </div>
                    <div className="space-y-1 max-w-md mx-auto">
                        <p className="font-headline text-lg font-bold text-foreground">
                            {playerMode
                                ? playerCharacterName
                                    ? `Crea la scheda di ${playerCharacterName}`
                                    : 'Nessuna scheda personale ancora creata'
                                : 'Nessun Personaggio Giocante in questa campagna'}
                        </p>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                            {playerMode
                                ? 'Scegli la tua classe e compila la scheda eroe: verrà inviata al Dungeon Master e apparirà automaticamente nella Bacheca della Taverna.'
                                : 'Scegli una classe per creare una nuova scheda PG oppure attendi che i giocatori connessi inviino la propria dal loro dispositivo.'}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => setIsCreatingGuidedSheet(true)}
                            className="gap-2 shadow-md"
                        >
                            <Swords className="h-4 w-4" />
                            {playerMode && playerCharacterName ? `Scegli Classe per ${playerCharacterName}` : 'Scegli Classe & Crea Scheda'}
                        </Button>
                        <CharacterFormDialog
                            onSave={handleLocalSave}
                            onDelete={handleLocalDelete}
                            campaignId={campaignId}
                            defaultCharacterName={playerMode ? playerCharacterName : undefined}
                            isLiveClient={isClientConnected}
                            trigger={
                                <Button size="sm" variant="outline" className="gap-2">
                                    <Plus className="h-4 w-4" />
                                    Creazione Rapida
                                </Button>
                            }
                        />
                    </div>
                </div>
            ) : (
            <Accordion type="multiple" value={expandedIds} onValueChange={setExpandedIds} className="grid gap-4 md:grid-cols-2">
                {visibleCharacters.map((char: any) => {
                    const resolved = resolvePcLevelAndXp(char);
                    const pendingLvl = resolved.pendingLevelUp;
                    return (
                    <AccordionItem
                        key={char.id}
                        value={char.id}
                        className={cn(
                            "border rounded-xl bg-card/40 overflow-hidden flex flex-col group transition-all relative",
                            pendingLvl
                                ? "border-amber-400/70 shadow-[0_0_20px_-6px_rgba(245,158,11,0.4)] hover:border-amber-300"
                                : "hover:border-primary/50 border-border/50"
                        )}
                    >
                        <div className="p-4 pb-2">
                            <div className="flex items-center gap-4">
                                <div className="h-14 w-14 rounded-full overflow-hidden border bg-muted shrink-0 relative shadow-inner">
                                    {char.imageUrl ? (
                                        <img src={char.imageUrl} alt={char.name} className="h-full w-full object-cover" />
                                    ) : (
                                        <div className="absolute inset-0 flex items-center justify-center opacity-10">
                                            <User2 className="h-8 w-8" />
                                        </div>
                                    )}
                                </div>
                                
                                <AccordionPrimitive.Header className="flex-1 min-w-0 flex items-center">
                                    <AccordionPrimitive.Trigger className="flex flex-1 items-center justify-between py-0 hover:no-underline group/trigger text-left">
                                        <div className="flex-1 min-w-0 flex items-center gap-2">
                                            <div className="flex-1 min-w-0">
                                                <CardTitle className="font-headline text-xl text-primary truncate leading-tight">{char.name}</CardTitle>
                                                <div className="flex flex-wrap gap-1 mt-1 items-center justify-start">
                                                    {char.race && <Badge variant="outline" className="text-[9px] h-auto py-0.5 px-2 leading-tight text-center">{char.race}</Badge>}
                                                    {char.class && <Badge variant="secondary" className="text-[9px] h-auto py-0.5 px-2 uppercase leading-tight text-center">{char.class}</Badge>}
                                                    {char.archetype && (
                                                        <Badge variant="secondary" className="text-[9px] h-auto py-0.5 px-2 uppercase bg-primary/20 text-primary border-primary/30 leading-tight text-center">
                                                            {char.archetype}
                                                        </Badge>
                                                    )}
                                                    {pendingLvl ? (
                                                        <Badge className="bg-gradient-to-r from-amber-400 to-yellow-300 text-stone-950 border-amber-200 text-[9px] h-auto py-0.5 px-2 font-extrabold leading-tight inline-flex items-center gap-1 shadow-sm">
                                                            <Crown className="h-2.5 w-2.5" />
                                                            <span>Liv. {pendingLvl.fromLevel}</span>
                                                            <ArrowRight className="h-2.5 w-2.5" />
                                                            <span>{resolved.level}</span>
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="outline" className="text-[9px] h-auto py-0.5 px-2 leading-tight text-center">Liv. {resolved.level}</Badge>
                                                    )}
                                                    <Badge variant="outline" className="text-[9px] h-auto py-0.5 px-2 leading-tight text-center border-amber-500/30 text-amber-200 bg-amber-950/20">
                                                        {resolved.xp.toLocaleString('it-IT')} PX
                                                    </Badge>
                                                </div>
                                            </div>
                                            <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200 text-muted-foreground/50 group-data-[state=open]/trigger:rotate-180" />
                                        </div>
                                    </AccordionPrimitive.Trigger>
                                </AccordionPrimitive.Header>
                            </div>

                            <div className="absolute bottom-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                                <CharacterFormDialog 
                                    character={char} 
                                    onSave={handleLocalSave} 
                                    onDelete={isClientConnected ? undefined : handleLocalDelete}
                                    campaignId={campaignId}
                                    defaultCharacterName={playerMode ? playerCharacterName : undefined}
                                    isLiveClient={isClientConnected}
                                    trigger={<Button variant="ghost" size="icon" className="h-8 w-8 bg-background/80 border shadow-md hover:bg-primary hover:text-primary-foreground"><Pencil className="h-4 w-4" /></Button>} 
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-2 mt-4">
                                <div className="bg-primary/5 rounded p-1.5 text-center border border-border/50">
                                    <span className="text-[8px] uppercase font-bold text-muted-foreground block">Punti Ferita</span>
                                    <span className="text-sm font-bold text-red-500">{char.hitPoints ?? '—'}</span>
                                </div>
                                <div className="bg-primary/5 rounded p-1.5 text-center border border-border/50">
                                    <span className="text-[8px] uppercase font-bold text-muted-foreground block">Classe Armatura</span>
                                    <span className="text-sm font-bold text-sky-500">{char.armorClass ?? '—'}</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 mt-3">
                                {[
                                    { label: 'FOR', val: char.strength },
                                    { label: 'DES', val: char.dexterity },
                                    { label: 'COS', val: char.constitution },
                                    { label: 'INT', val: char.intelligence },
                                    { label: 'SAG', val: char.wisdom },
                                    { label: 'CAR', val: char.charisma }
                                ].map((s) => (
                                    <div key={s.label} className="bg-muted/30 rounded py-1 px-1 text-center border border-border/30">
                                        <span className="text-[7px] font-bold text-muted-foreground block leading-none mb-0.5">{s.label}</span>
                                        <span className="text-[11px] font-semibold leading-none">{s.val ?? '—'}</span>
                                    </div>
                                ))}
                            </div>

                            <div className="mt-3 pt-2 border-t border-border/30">
                                <Button 
                                    type="button"
                                    size="sm" 
                                    variant="outline"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedSheetCharId(char.id);
                                    }}
                                    className={cn(
                                        "w-full h-8 px-2.5 text-xs font-semibold gap-1.5 justify-center shadow-sm",
                                        pendingLvl
                                            ? "border-amber-400/70 text-amber-200 bg-amber-950/50 hover:bg-amber-900/60 hover:text-amber-100"
                                            : "border-emerald-600/40 text-emerald-300 bg-emerald-950/40 hover:bg-emerald-900/60 hover:text-emerald-100"
                                    )}
                                >
                                    <ClassTemplateIcon
                                        iconName={getClassTemplateById(undefined, char.class).iconName}
                                        className="h-3.5 w-3.5 shrink-0"
                                    />
                                    <span>
                                        {pendingLvl ? `Scheda Completa · Aggiorna al Liv. ${resolved.level}!` : 'Scheda Completa'}
                                    </span>
                                </Button>
                            </div>
                        </div>

                        <AccordionContent className="p-4 pt-4 border-t bg-muted/5 space-y-6">
                            {!!char.background && (
                                <div className="space-y-1">
                                    <span className="text-[9px] font-bold uppercase text-primary/70 flex items-center gap-1"><BookOpen className="h-2.5 w-2.5" /> Background</span>
                                    <p className="text-xs text-muted-foreground italic leading-relaxed text-left">{char.background}</p>
                                </div>
                            )}

                            {!!char.spells && (
                                <div className="space-y-1">
                                    <span className="text-[9px] font-bold uppercase text-accent/70 flex items-center gap-1"><Sparkles className="h-2.5 w-2.5" /> Capacità e Magie</span>
                                    <div className="text-xs text-foreground/80 leading-relaxed text-left whitespace-pre-wrap">{char.spells}</div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {!!char.traits && (
                                    <div className="bg-primary/5 p-2 rounded-md border border-primary/10">
                                        <span className="text-[9px] font-bold uppercase text-primary/70 flex items-center gap-1"><Fingerprint className="h-2.5 w-2.5" /> Tratti</span>
                                        <p className="text-[11px] italic text-left leading-tight text-muted-foreground">"{char.traits}"</p>
                                    </div>
                                )}
                                {!!char.ideals && (
                                    <div className="bg-accent/5 p-2 rounded-md border border-accent/10">
                                        <span className="text-[9px] font-bold uppercase text-accent/70 flex items-center gap-1"><Star className="h-2.5 w-2.5" /> Ideale</span>
                                        <p className="text-[11px] italic text-left leading-tight text-muted-foreground">"{char.ideals}"</p>
                                    </div>
                                )}
                                {!!char.bonds && (
                                    <div className="bg-emerald-500/5 p-2 rounded-md border border-emerald-500/10">
                                        <span className="text-[9px] font-bold uppercase text-emerald-500/70 flex items-center gap-1"><Heart className="h-2.5 w-2.5" /> Legame</span>
                                        <p className="text-[11px] italic text-left leading-tight text-muted-foreground">"{char.bonds}"</p>
                                    </div>
                                )}
                                {!!char.flaws && (
                                    <div className="bg-destructive/5 p-2 rounded-md border border-destructive/10">
                                        <span className="text-[9px] font-bold uppercase text-destructive/70 flex items-center gap-1"><Target className="h-2.5 w-2.5" /> Difetto</span>
                                        <p className="text-[11px] italic text-left leading-tight text-muted-foreground">"{char.flaws}"</p>
                                    </div>
                                )}
                            </div>

                            <Separator />

                            <div className="space-y-4">
                                <div className="flex justify-between items-center">
                                    <h4 className="flex items-center gap-2 text-sm font-bold uppercase text-primary"><History className="h-4 w-4" /> Cronaca delle Gesta</h4>
                                    <Button variant="ghost" size="sm" className="h-7 text-[10px] uppercase font-bold" onClick={() => viewingHistory === char.id ? setViewingHistory(null) : loadHistory(char.id)}>
                                        {viewingHistory === char.id ? "Chiudi" : "Espandi Diario"}
                                    </Button>
                                </div>
                                
                                {viewingHistory === char.id && (
                                    <ScrollArea className="h-48 rounded-lg bg-background/50 border p-3">
                                        {isLoadingHistory ? (
                                            <div className="flex justify-center p-4"><Loader2 className="animate-spin h-5 w-5" /></div>
                                        ) : historyData.length > 0 ? (
                                            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                                                <SortableContext items={historyData.map(h => h.id)} strategy={verticalListSortingStrategy}>
                                                    <div className="space-y-1">
                                                        {historyData.map((ev) => (
                                                            <SortablePcHistoryItem key={ev.id} ev={ev} />
                                                        ))}
                                                    </div>
                                                </SortableContext>
                                            </DndContext>
                                        ) : (
                                            <p className="text-center text-[10px] text-muted-foreground py-10 italic">Nessun evento registrato per questo eroe.</p>
                                        )}
                                    </ScrollArea>
                                )}
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                    );
                })}
            </Accordion>
            )}

        </div>
    );
}
