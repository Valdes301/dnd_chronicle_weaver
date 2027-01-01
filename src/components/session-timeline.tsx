
'use client';

import { useState, useEffect, type ChangeEvent, type FC, useMemo, useRef, useId, memo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type { Session, MagicItem, Monster, Reward, CharacterEvent, PlayerCharacter, CampaignMap } from '@/lib/types';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollText, Upload, Pencil, Trash2, Trophy, Expand, GripVertical, Search, Cog, Package, Sparkles, Loader2, Link2, RotateCcw, Shield, Sword, X, Check, Users, MessageSquare, Printer, Archive, Hash, PanelLeft, Map as MapIcon, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from './ui/skeleton';
import { cn } from '@/lib/utils';
import { MarkdownRenderer } from './ui/markdown-renderer';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import { Separator } from '@/components/ui/separator';
import { ExperimentalCardGenerator } from './experimental-card-generator';
import { MagicItemFormDialog } from './equipment-db';
import { MonsterFormDialog } from './monsters-db';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from './ui/form';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { ScrollArea } from './ui/scroll-area';
import { SidebarTrigger } from './ui/sidebar';
import { PartyXpManager } from './dnd/party-xp-manager';
import { SendToBackpackDialog } from './send-to-backpack-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { StoryMapsPanel } from './story-maps-panel';

const EditableXpInput: FC<{ 
  sessionId: string;
  initialXp: number | null;
  onUpdate: (sessionId: string, newXp: number) => Promise<void>;
}> = ({ sessionId, initialXp, onUpdate }) => {
  const [xp, setXp] = useState(initialXp || 0);

  useEffect(() => {
    setXp(initialXp || 0);
  }, [initialXp]);

  const handleBlur = () => {
    const initialValue = initialXp || 0;
    if (xp !== initialValue) {
      onUpdate(sessionId, xp);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.currentTarget.blur();
    }
  };

  return (
    <div className="relative flex items-center">
      <Trophy className="absolute left-1.5 sm:left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
      <Input
        type="number"
        value={xp}
        onChange={(e) => setXp(Number(e.target.value) || 0)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        className="h-7 sm:h-8 w-[4.5rem] sm:w-24 pl-6 sm:pl-7 pr-1 text-center text-xs sm:text-sm font-semibold bg-background/50 tabular-nums"
        aria-label="Punti Esperienza"
      />
    </div>
  );
};


const SortableSessionItem: FC<{ 
  session: Session,
  getBadgeVariant: (source: Session['source']) => 'default' | 'secondary' | 'outline',
  startEditingContent: (session: Session) => void,
  cancelEditingContent: () => void,
  handleSaveNotes: (sessionId: string) => Promise<void>,
  editingContentId: string | null,
  newNotes: string,
  setNewNotes: (notes: string) => void,
  setEditingMetadataSession: (session: Session) => void,
  setDeleteCandidateId: (id: string) => void,
  onUpdateSessionXp: (sessionId: string, xp: number) => Promise<void>,
  onToggleSessionRead: (sessionId: string) => void,
  onOpenLoot: (session: Session, initialTab?: 'storia' | 'mappe' | 'loot' | 'png') => void,
  onScanLoot: (session: Session) => void,
  onClearLoot: (sessionId: string) => void,
  onArchiveSession: (sessionId: string) => Promise<void>,
  onFocusSession: (sessionId: string) => void,
  isScanning: boolean,
  sessionMapsCount: number,
  entities?: any[],
  onEntityClick?: (entity: any) => void,
  setXpModalData: (data: { sessionId: string; xp: number } | null) => void,
}> = memo(({ 
  session, 
  getBadgeVariant, 
  startEditingContent,
  cancelEditingContent,
  handleSaveNotes,
  editingContentId, 
  newNotes,
  setNewNotes,
  setEditingMetadataSession,
  setDeleteCandidateId,
  onUpdateSessionXp,
  onToggleSessionRead,
  onOpenLoot,
  onScanLoot,
  onClearLoot,
  onArchiveSession,
  onFocusSession,
  isScanning,
  sessionMapsCount,
  entities,
  onEntityClick,
  setXpModalData
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: session.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "rounded-lg border bg-card transition-shadow",
        isDragging ? "z-10 shadow-xl" : "shadow-sm",
      )}
    >
      <AccordionItem value={session.id} className="border-b-0">
         <div className={cn("flex flex-col p-2.5 sm:p-3.5 transition-opacity", session.is_read ? 'opacity-60 hover:opacity-100' : 'opacity-100')}>
            <div className="flex items-start justify-between gap-2 w-full">
                <h4 className="font-headline text-base sm:text-lg leading-tight break-words min-w-0 flex-1">{session.title}</h4>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground shrink-0 pt-0.5">
                    <span className="whitespace-nowrap font-medium">S.{session.session_number}</span>
                    <Badge variant={getBadgeVariant(session.source)} className="capitalize text-[10px] px-1.5 py-0 h-5">{session.source === 'generated' ? 'Generata' : 'Importata'}</Badge>
                </div>
            </div>

            <div className="flex items-center justify-between gap-1 mt-2 pt-2 border-t border-border/50">
                 <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <div {...attributes} {...listeners} className="cursor-grab touch-none text-muted-foreground/50 hover:text-muted-foreground p-1 -ml-1 shrink-0">
                        <GripVertical className="h-4 w-4 sm:h-5 sm:w-5" />
                    </div>
                    <button
                        type="button"
                        aria-label="Segna come completato"
                        onClick={(e) => { 
                            e.stopPropagation(); 
                            onToggleSessionRead(session.id);
                            if (!session.is_read) {
                                // Trigger assegnazione XP se la sessione viene completata
                                setXpModalData({ sessionId: session.id, xp: session.xp_award || 0 });
                            }
                        }}
                        className={cn(
                            "h-7 w-7 sm:h-8 sm:w-8 rounded-full border transition-all flex items-center justify-center relative active:scale-95 shrink-0",
                            session.is_read 
                                ? "border-red-950 bg-gradient-to-br from-red-600 via-red-700 to-red-900 shadow-[inset_0_1px_2px_rgba(255,255,255,0.2),0_2px_4px_rgba(0,0,0,0.5)]" 
                                : "border-zinc-600 bg-zinc-900 shadow-md hover:border-amber-500/50"
                        )}
                    >
                        {session.is_read ? (
                            <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border border-black/20 flex items-center justify-center bg-red-800/30">
                                <Check className="w-2.5 h-2.5 text-red-100/50" />
                            </div>
                        ) : (
                            /* Cerchio vuoto pulito per evitare l'effetto visivo dello "0" */
                            <div className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full border border-zinc-700/50" />
                        )}
                        {/* Effetto rilievo ceralacca */}
                        <div className="absolute inset-0 rounded-full border-t border-white/10" />
                        <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-transparent via-white/5 to-transparent pointer-events-none" />
                    </button>
                    <EditableXpInput 
                        sessionId={session.id}
                        initialXp={session.xp_award}
                        onUpdate={onUpdateSessionXp}
                    />
                 </div>

                <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                    <Button
                        variant="ghost"
                        size="sm"
                        className={cn(
                            "h-8 px-1.5 sm:px-2 gap-1 text-xs",
                            sessionMapsCount > 0 ? "text-primary hover:bg-primary/10" : "text-muted-foreground hover:text-foreground"
                        )}
                        onClick={(e) => { e.stopPropagation(); onOpenLoot(session, 'mappe'); }}
                        title="Mappe della Storia"
                    >
                        <MapIcon className="h-3.5 w-3.5" />
                        {sessionMapsCount > 0 && <span className="tabular-nums font-semibold">{sessionMapsCount}</span>}
                    </Button>

                    <Button 
                        variant="ghost" 
                        size="icon" 
                        className={cn(
                            "h-8 w-8",
                            session.loot_scanned ? "text-accent hover:text-accent hover:bg-accent/10" : "text-muted-foreground hover:text-foreground"
                        )}
                        onClick={(e) => { e.stopPropagation(); onOpenLoot(session, 'loot'); }}
                        title="Scheda Storia: Oggetti, Premi e Mappe"
                    >
                        <Package className="h-4 w-4" />
                    </Button>

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => e.stopPropagation()}>
                                <Cog className="h-4 w-4" />
                                <span className="sr-only">Opzioni Sessione</span>
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {!!session.loot_scanned ? (
                                <DropdownMenuItem disabled className="text-[10px] uppercase font-bold text-accent opacity-70">
                                    <Check className="mr-2 h-3 w-3" />
                                    <span>Scansione completata</span>
                                </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuItem onSelect={() => setEditingMetadataSession(session)}>
                                <Pencil className="mr-2 h-4 w-4" />
                                <span>Modifica Titolo e Numero</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => startEditingContent(session)}>
                                <Pencil className="mr-2 h-4 w-4" />
                                <span>Modifica Contenuto</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onArchiveSession(session.id)} className="text-primary">
                                <Archive className="mr-2 h-4 w-4" />
                                <span>Archivia in Biblioteca</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => onScanLoot(session)} disabled={isScanning}>
                                {isScanning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Link2 className="mr-2 h-4 w-4" />}
                                <span>Riconnetti Entità</span>
                            </DropdownMenuItem>
                            {!!session.loot_scanned ? (
                                <DropdownMenuItem onSelect={() => onClearLoot(session.id)} className="text-accent">
                                    <X className="mr-2 h-4 w-4" />
                                    <span>Rimuovi Link</span>
                                </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => setDeleteCandidateId(session.id)} className="text-destructive focus:bg-destructive focus:text-destructive-foreground">
                                <Trash2 className="mr-2 h-4 w-4" />
                                <span>Elimina Sessione</span>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    <AccordionTrigger className="h-8 w-8 sm:h-9 sm:w-9 p-0 flex items-center justify-center hover:bg-accent rounded-md [&[data-state=open]>svg]:rotate-180 shrink-0 touch-manipulation" />
                </div>
            </div>
        </div>
          <AccordionContent>
              <div className="relative px-2.5 pb-3 sm:px-4 sm:pb-4">
                {editingContentId === session.id ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Modifica testo della sessione / cronaca</span>
                      <span className="flex items-center gap-1 text-primary"><Sparkles className="h-3 w-3" /> Formattazione automatica attiva al salvataggio</span>
                    </div>
                    <Textarea value={newNotes} onChange={(e) => setNewNotes(e.target.value)} className="min-h-[200px]" />
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" onClick={cancelEditingContent}>Annulla</Button>
                      <Button onClick={() => handleSaveNotes(session.id)}>Salva Note</Button>
                    </div>
                  </div>
                ) : (
                    <div className="relative">
                        <div className="p-4 bg-background/50 rounded-md border text-foreground/90">
                            <MarkdownRenderer 
                                content={session.notes} 
                                entities={entities}
                                onEntityClick={onEntityClick}
                                className="prose-sm sm:prose-base font-serif" 
                            />
                        </div>
                        <Button 
                            variant="ghost" 
                            size="icon" 
                            className="absolute top-2 right-2 h-8 w-8 text-muted-foreground/70 hover:text-foreground"
                            onClick={(e) => {
                                e.stopPropagation();
                                onFocusSession(session.id);
                            }}
                        >
                            <Expand className="h-4 w-4" />
                            <span className="sr-only">Schermo Intero</span>
                        </Button>
                    </div>
                )}
              </div>
          </AccordionContent>
      </AccordionItem>
    </div>
  );
});

const rewardSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "Il nome è obbligatorio."),
  description: z.string().min(1, "La descrizione è obbligatoria."),
});

type RewardFormData = z.infer<typeof rewardSchema>;

function RewardFormDialog({ reward, trigger, onSave, onDelete }: { reward: Reward, trigger: React.ReactNode, onSave: (data: RewardFormData) => Promise<void>, onDelete: (id: string) => Promise<void> }) {
    const [isOpen, setIsOpen] = useState(false);
    const formId = useId();

    const form = useForm<RewardFormData>({
        resolver: zodResolver(rewardSchema),
        defaultValues: {
            id: reward.id,
            name: reward.name,
            description: reward.description,
        },
    });

    useEffect(() => {
        if(isOpen) {
            form.reset({
                id: reward.id,
                name: reward.name,
                description: reward.description,
            });
        }
    }, [isOpen, reward, form]);

    const handleSubmit = async (values: RewardFormData) => {
        await onSave(values);
        setIsOpen(false);
    };
    
    return (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
            <DialogTrigger asChild>{trigger}</DialogTrigger>
            <DialogContent className="grid grid-rows-[auto_1fr_auto] max-h-[90vh] p-0">
                <DialogHeader className="p-6 pb-4">
                    <DialogTitle>Modifica Ricompensa Speciale</DialogTitle>
                    <DialogDescription>Correggi i dettagli del premio ricevuto dai giocatori.</DialogDescription>
                </DialogHeader>
                <ScrollArea className="px-6 border-y">
                    <Form {...form}>
                        <form id={formId} onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4 py-4">
                            <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Nome Premio</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                            <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Descrizione</FormLabel><FormControl><Textarea className="min-h-[120px]" {...field} /></FormControl><FormMessage /></FormItem>)} />
                        </form>
                    </Form>
                </ScrollArea>
                <DialogFooter className="p-6 pt-4 flex justify-between sm:justify-between items-center">
                    <Button type="button" variant="destructive" size="sm" onClick={() => onDelete(reward.id)}><Trash2 className="h-4 w-4 mr-2"/>Elimina</Button>
                    <div className="flex gap-2">
                        <Button type="button" variant="ghost" onClick={() => setIsOpen(false)}>Annulla</Button>
                        <Button type="submit" form={formId} disabled={form.formState.isSubmitting}>Salva</Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}


type SessionTimelineProps = {
  campaignId?: string;
  sessions: Session[];
  onImportSession: (notes: string, title: string) => void;
  onUpdateSessionTitle: (sessionId: string, newTitle: string) => Promise<void>;
  onUpdateSessionNumber: (sessionId: string, newNumber: number) => Promise<void>;
  onUpdateSessionNotes: (sessionId: string, newNotes: string) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onReorderSessions: (orderedIds: string[]) => Promise<void>;
  onUpdateSessionXp: (sessionId: string, newXp: number) => Promise<void>;
  onToggleSessionRead: (sessionId: string) => void;
  onClearSessionLoot: (sessionId: string) => Promise<void>;
  onFocusSession: (sessionId: string) => void;
  entities?: any[];
  onEntityClick?: (entity: any) => void;
  playerCharacters?: PlayerCharacter[];
};

export function SessionTimeline({ 
    campaignId,
    sessions, 
    onImportSession, 
    onUpdateSessionTitle, 
    onUpdateSessionNumber,
    onUpdateSessionNotes, 
    onDeleteSession, 
    onReorderSessions,
    onUpdateSessionXp,
    onToggleSessionRead,
    onClearSessionLoot,
    onFocusSession,
    entities,
    onEntityClick,
    playerCharacters = []
}: SessionTimelineProps) {
  const activeCampaignId = campaignId || sessions[0]?.campaignId || '';
  const [importNotes, setImportNotes] = useState('');
  const [importTitle, setImportTitle] = useState('');
  const [isImportDialogOpen, setImportDialogOpen] = useState(false);

  const [editingContentId, setEditingContentId] = useState<string | null>(null);
  const [newNotes, setNewNotes] = useState('');
  
  const [editingMetadataSession, setEditingMetadataSession] = useState<Session | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newNumber, setNewNumber] = useState<number>(0);
  const [isSavingMetadata, setIsSavingMetadata] = useState(false);

  const [deleteCandidateId, setDeleteCandidateId] = useState<string | null>(null);
  const [isClient, setIsClient] = useState(false);
  const [isResyncing, setIsResyncing] = useState(false);

  // Story Maps, Loot & Character Presence State
  const [campaignMaps, setCampaignMaps] = useState<CampaignMap[]>([]);
  const [isScanningId, setIsScanningId] = useState<string | null>(null);
  const [storyModalTab, setStoryModalTab] = useState<'storia' | 'mappe' | 'loot' | 'png'>('loot');
  const [inlineRewardName, setInlineRewardName] = useState('');
  const [inlineRewardDesc, setInlineRewardDesc] = useState('');
  const [isSavingInlineReward, setIsSavingInlineReward] = useState(false);
  const [lootModalData, setLootModalData] = useState<{ 
      session: Session, 
      items: MagicItem[], 
      monsters: Monster[], 
      rewards: Reward[],
      characterEvents: (CharacterEvent & { characterName: string, characterType: string })[]
  } | null>(null);
  const lootModalRef = useRef<{ session: Session } | null>(null);
  const storyModalTabRef = useRef<'storia' | 'mappe' | 'loot' | 'png'>('loot');
  lootModalRef.current = lootModalData ? { session: lootModalData.session } : null;
  storyModalTabRef.current = storyModalTab;

  // Trigger Assegnazione XP Post-Sessione
  const [xpModalData, setXpModalData] = useState<{ sessionId: string, xp: number } | null>(null);

  // State to manage the order of session IDs for dnd-kit
  const [orderedSessionIds, setOrderedSessionIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const { toast } = useToast();
  const router = useRouter();

  const refreshCampaignMaps = useCallback(async () => {
    if (!activeCampaignId) return;
    const res = await actions.getCampaignMapsAction(activeCampaignId);
    if (res.success && Array.isArray(res.data)) {
      setCampaignMaps(res.data);
    }
  }, [activeCampaignId]);

  useEffect(() => {
    void refreshCampaignMaps();
  }, [refreshCampaignMaps]);

  const mapsBySessionId = useMemo(() => {
    const map: Record<string, CampaignMap[]> = {};
    for (const m of campaignMaps) {
      if (!m.sessionId) continue;
      if (!map[m.sessionId]) map[m.sessionId] = [];
      map[m.sessionId].push(m);
    }
    return map;
  }, [campaignMaps]);

  // Sync the ordered IDs when the sessions prop changes
  useEffect(() => {
    const nextIds = sessions.map((s) => s.id).reverse();
    setOrderedSessionIds((prev) => {
      if (prev.length === nextIds.length && prev.every((id, i) => id === nextIds[i])) {
        return prev;
      }
      return nextIds;
    });
  }, [sessions]);

  // Create a map for quick lookups. This improves performance.
  const sessionsMap = useMemo(() => new Map(sessions.map(s => [s.id, s])), [sessions]);

  // Derive the sessions to display from the ordered IDs
  const displayedSessions = useMemo(() => 
    orderedSessionIds.map(id => sessionsMap.get(id)).filter(Boolean) as Session[],
    [orderedSessionIds, sessionsMap]
  );

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (editingMetadataSession) {
      setNewTitle(editingMetadataSession.title);
      setNewNumber(editingMetadataSession.session_number);
    }
  }, [editingMetadataSession]);

  const filteredDisplayedSessions = useMemo(() => {
    if (!searchQuery) {
        return displayedSessions;
    }
    const lowerCaseSearch = searchQuery.toLowerCase();
    return displayedSessions.filter(session => 
        session.title.toLowerCase().includes(lowerCaseSearch) ||
        (session.notes?.toLowerCase() ?? '').includes(lowerCaseSearch)
    );
  }, [displayedSessions, searchQuery]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // Require an 8px drag to start
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
        const oldIndex = orderedSessionIds.indexOf(active.id as string);
        const newIndex = orderedSessionIds.indexOf(over.id as string);
        
        const newOrderedIds = arrayMove(orderedSessionIds, oldIndex, newIndex);
        setOrderedSessionIds(newOrderedIds);

        // Per il DB dobbiamo inviare i numeri crescenti, quindi invertiamo la lista visuale
        const idsInAscendingOrder = [...newOrderedIds].reverse();
        await onReorderSessions(idsInAscendingOrder);
    }
  };


  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportTitle(file.name.replace(/\.[^/.]+$/, ''));
    if (file.type === 'text/plain') {
      const text = await file.text();
      setImportNotes(text);
    } else {
      console.warn('Unsupported file type:', file.type);
      setImportNotes(`File non supportato: ${file.name}. Per favore usa un file .txt.`);
    }
  };

  const handleImport = async () => {
    if (importNotes.trim()) {
      await onImportSession(importNotes, importTitle);
      setImportNotes('');
      setImportTitle('');
      setImportDialogOpen(false);
      router.refresh(); 
    }
  };

  const startEditingContent = useCallback((session: Session) => {
    setEditingContentId(session.id);
    setNewNotes(session.notes ?? '');
  }, []);

  const cancelEditingContent = useCallback(() => {
    setEditingContentId(null);
    setNewNotes('');
  }, []);
  
  const handleSaveNotes = async (sessionId: string) => {
    if (newNotes.trim() && sessionId) {
      await onUpdateSessionNotes(sessionId, newNotes);
      cancelEditingContent();
      router.refresh();
    }
  };

  const handleSaveNewMetadata = async () => {
    if (!editingMetadataSession) return;
    setIsSavingMetadata(true);
    try {
        const res = await actions.updateSessionMetadata(editingMetadataSession.id, newTitle, newNumber);
        if (res.success) {
            toast({ title: "Metadati Aggiornati!" });
            setEditingMetadataSession(null);
            router.refresh(); 
        } else throw new Error(res.error || "Errore sconosciuto");
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Errore', description: e.message });
    } finally {
        setIsSavingMetadata(false);
    }
  };

  const confirmDelete = async () => {
    if (deleteCandidateId) {
      await onDeleteSession(deleteCandidateId);
      setDeleteCandidateId(null);
      router.refresh();
    }
  };

  const handleResyncNumbers = async () => {
    if (!sessions[0]?.campaignId) return;
    setIsResyncing(true);
    try {
        const res = await actions.resyncSessionNumbers(sessions[0].campaignId);
        if (res.success) {
            toast({ title: "Numerazione Ripristinata!", description: "Tutte le storie sono state rinumerate correttamente." });
            router.refresh(); 
        } else throw new Error("Errore durante il ripristino.");
    } catch (e: any) {
        toast({ variant: 'destructive', title: "Errore", description: e.message });
    } finally {
        setIsResyncing(false);
    }
  };

  const handleScanLoot = useCallback(async (session: Session) => {
    setIsScanningId(session.id);
    try {
        const result = await actions.linkExistingQuestsToEntitiesAction(session.campaignId, session.id);
        if (result.success) {
            toast({ title: "Entità Riconnesse!", description: (result as any).message || "Riconnessione completata con successo." });
            router.refresh();
        } else {
            throw new Error(result.error || "Errore sconosciuto.");
        }
    } catch (e: any) {
        toast({ variant: "destructive", title: "Errore Scansione", description: e.message });
    } finally {
        setIsScanningId(null);
    }
  }, [router, toast]);

  const pcNameSet = useMemo(() => {
    const names = new Set<string>();
    for (const pc of playerCharacters) {
      if (pc?.name) names.add(pc.name.trim().toLowerCase());
      if (pc?.sheetData) {
        try {
          const parsed = JSON.parse(pc.sheetData);
          const sheetName = parsed?.header?.characterName;
          if (typeof sheetName === 'string' && sheetName.trim()) {
            names.add(sheetName.trim().toLowerCase());
          }
        } catch {}
      }
    }
    return names;
  }, [playerCharacters]);

  const handleOpenLoot = useCallback(async (session: Session, initialTab: 'storia' | 'mappe' | 'loot' | 'png' = 'loot') => {
    setStoryModalTab(initialTab);
    try {
        const result = await actions.getSessionLoot(session.id);
        if (result.success && result.data) {
            const rawEvents = Array.isArray(result.data.characterEvents) ? result.data.characterEvents : [];
            const filteredEvents = rawEvents.filter((ev: any) => {
                const charType = String(ev?.characterType || '').trim().toLowerCase();
                const charName = String(ev?.characterName || '').trim().toLowerCase();
                if (charType === 'pc') return false;
                if (charName && pcNameSet.has(charName)) return false;
                return true;
            });
            setLootModalData({ session, ...result.data, characterEvents: filteredEvents });
        } else {
            setLootModalData({ session, items: [], monsters: [], rewards: [], characterEvents: [] });
        }
    } catch (e: any) {
        toast({ variant: "destructive", title: "Errore caricamento", description: e.message });
    }
  }, [toast, pcNameSet]);

  const handleSaveInlineReward = async () => {
    if (!lootModalData || !inlineRewardName.trim()) return;
    setIsSavingInlineReward(true);
    try {
      const res = await actions.quickSaveRewardAction(
        activeCampaignId || lootModalData.session.campaignId,
        inlineRewardName.trim(),
        inlineRewardDesc.trim() || 'Ricompensa speciale della storia.',
        lootModalData.session.id
      );
      if (res.success) {
        setInlineRewardName('');
        setInlineRewardDesc('');
        toast({ title: 'Premio aggiunto alla storia!' });
        await handleOpenLoot(lootModalData.session, 'loot');
      } else {
        throw new Error(res.error || 'Errore salvataggio premio.');
      }
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Errore', description: e.message });
    } finally {
      setIsSavingInlineReward(false);
    }
  };

  useEffect(() => {
    const onEquipmentPropagated = () => {
      if (lootModalRef.current) {
        void handleOpenLoot(lootModalRef.current.session, storyModalTabRef.current);
      }
    };
    window.addEventListener('dnd-equipment-propagated', onEquipmentPropagated);
    return () => window.removeEventListener('dnd-equipment-propagated', onEquipmentPropagated);
  }, [handleOpenLoot]);

  const handleSaveItemFromLoot = async (itemData: Partial<MagicItem> & { campaignId: string }) => {
    const result = await actions.saveMagicItem(itemData);
    if (result.success) {
        toast({ title: "Oggetto Aggiornato!" });
        if (lootModalData) handleOpenLoot(lootModalData.session, 'loot');
    }
    return result;
  };

  const handleSaveMonsterFromLoot = async (monsterData: any & { campaignId: string }) => {
    const result = await actions.saveMonster(monsterData);
    if (result.success) {
        toast({ title: "Mostro Aggiornato!" });
        if (lootModalData) handleOpenLoot(lootModalData.session, 'png');
    }
  };

  const handleSaveRewardFromLoot = async (rewardData: RewardFormData) => {
    const result = await actions.updateReward(rewardData);
    if (result.success) {
        toast({ title: "Ricompensa Aggiornata!" });
        if (lootModalData) handleOpenLoot(lootModalData.session, 'loot');
    }
  };

  const handleDeleteRewardFromLoot = async (id: string) => {
    const result = await actions.deleteReward(id);
    if (result.success) {
        toast({ title: "Ricompensa Rimossa" });
        if (lootModalData) handleOpenLoot(lootModalData.session, 'loot');
    }
  };

  const handleArchiveSingleSession = async (sessionId: string) => {
      const result = await actions.archiveSingleSession(sessionId);
      if (result.success) {
          toast({ title: "Sessione Archiviata", description: "La scena è stata spostata nella Biblioteca." });
          router.refresh();
      } else {
          toast({ variant: "destructive", title: "Errore", description: result.error });
      }
  };

  const getBadgeVariant = (source: Session['source']) => {
    switch (source) {
      case 'generated': return 'default';
      case 'imported': return 'secondary';
      default: return 'outline';
    }
  };

  const rewardCards = useMemo(() => {
    if (!lootModalData?.rewards) return [];
    return lootModalData.rewards.map(r => ({
        name: r.name,
        type: 'Ricompensa',
        rarity: 'Speciale',
        description: r.description,
        cost: '—',
        techType: 'reward' as any,
    }));
  }, [lootModalData?.rewards]);

  const allLootItemsForGenerator = useMemo(() => {
    if (!lootModalData) return [];
    return [...lootModalData.items, ...rewardCards] as any[];
  }, [lootModalData, rewardCards]);
  
  const timelineContent = sessions.length > 0 ? (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={orderedSessionIds} strategy={verticalListSortingStrategy}>
            <Accordion type="single" collapsible className="w-full space-y-2">
                {filteredDisplayedSessions.map((session) => (
                  <SortableSessionItem
                    key={session.id}
                    session={session}
                    getBadgeVariant={getBadgeVariant}
                    editingContentId={editingContentId}
                    startEditingContent={startEditingContent}
                    cancelEditingContent={cancelEditingContent}
                    handleSaveNotes={handleSaveNotes}
                    newNotes={newNotes}
                    setNewNotes={setNewNotes}
                    setEditingMetadataSession={setEditingMetadataSession}
                    setDeleteCandidateId={setDeleteCandidateId}
                    onUpdateSessionXp={onUpdateSessionXp}
                    onToggleSessionRead={onToggleSessionRead}
                    onScanLoot={handleScanLoot}
                    onOpenLoot={handleOpenLoot}
                    onClearLoot={onClearSessionLoot}
                    onArchiveSession={handleArchiveSingleSession}
                    onFocusSession={onFocusSession}
                    isScanning={isScanningId === session.id}
                    sessionMapsCount={(mapsBySessionId[session.id] || []).length}
                    entities={entities}
                    onEntityClick={onEntityClick}
                    setXpModalData={setXpModalData}
                  />
                ))}
            </Accordion>
        </SortableContext>
    </DndContext>
  ) : (
    <div className="text-center py-16 text-muted-foreground border-2 border-dashed rounded-lg">
      <ScrollText className="mx-auto h-12 w-12" />
      <p className="mt-4 font-semibold">La tua avventura deve ancora iniziare.</p>
      <p className="text-sm">Genera o importa la tua prima sessione per iniziare!</p>
    </div>
  );

  if (!isClient) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="font-headline flex items-center text-2xl">
            <ScrollText className="mr-2" /> Cronologia della Storia
          </CardTitle>
          <CardDescription>La cronologia completa della tua campagna.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card className="h-full">
        <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-2">
            <CardTitle className="font-headline flex items-center text-2xl">
              <ScrollText className="mr-2" /> Cronologia della Storia
            </CardTitle>
            <CardDescription>La cronologia completa della tua campagna. Puoi trascinare le sessioni per riordinarle.</CardDescription>
        </CardHeader>
        <div className="px-3 pb-3 sm:px-6 sm:pb-4">
            <div className="flex items-center gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input 
                        placeholder="Cerca nella cronologia..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10"
                    />
                </div>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0">
                            <Cog className="h-5 w-5" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => setImportDialogOpen(true)}>
                            <Upload className="mr-2 h-4 w-4" />
                            <span>Importa Storia</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleResyncNumbers} disabled={isResyncing}>
                            {isResyncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : <Hash className="mr-2 h-4 w-4" />}
                            <span>Riassegna Numeri</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </div>
        <CardContent className="px-3 pb-4 sm:px-6 sm:pb-6">
          {timelineContent}
        </CardContent>
      </Card>

      {/* DIALOG IMPORTAZIONE */}
      <Dialog open={isImportDialogOpen} onOpenChange={setImportDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="font-headline text-2xl">Importa Note</DialogTitle>
              <DialogDescription>Incolla le note o carica un file di testo (.txt).</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <Input type="file" accept=".txt" onChange={handleFileChange} className="text-sm" />
              <Input placeholder="Titolo Sessione (opzionale)" value={importTitle} onChange={(e) => setImportTitle(e.target.value)} />
              <Textarea placeholder="Incolla qui le tue note o carica un file per popolarle..." className="min-h-[200px] resize-y" value={importNotes} onChange={(e) => setImportNotes(e.target.value)} />
            </div>
            <DialogFooter>
              <Button onClick={handleImport}>Importa nella Cronologia</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

      {/* SCHEDA COMPLETA STORIA: TESTI, MAPPE, OGGETTI & PREMI, PNG */}
      <Dialog open={!!lootModalData} onOpenChange={(open) => !open && setLootModalData(null)}>
          <DialogContent className="max-w-[95vw] w-full max-h-[95vh] overflow-hidden flex flex-col p-0">
              <DialogHeader className="p-4 sm:p-6 pb-3 border-b border-border/60 shrink-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pr-8">
                      <div>
                          <DialogTitle className="font-headline text-xl sm:text-2xl flex items-center gap-2">
                              <ScrollText className="h-5 w-5 text-primary shrink-0" />
                              <span className="truncate">{lootModalData?.session.title}</span>
                          </DialogTitle>
                          <DialogDescription className="text-xs">
                              Sessione {lootModalData?.session.session_number} · {lootModalData?.session.xp_award || 0} PX · Storia, mappe, oggetti e premi in un&apos;unica scheda.
                          </DialogDescription>
                      </div>
                  </div>
              </DialogHeader>
              
              {lootModalData && (
                <Tabs
                  value={storyModalTab}
                  onValueChange={(v) => setStoryModalTab(v as 'storia' | 'mappe' | 'loot' | 'png')}
                  className="flex-1 flex flex-col min-h-0"
                >
                  <div className="px-4 sm:px-6 pt-3 shrink-0">
                    <TabsList className="grid grid-cols-4 w-full">
                      <TabsTrigger value="storia" className="text-xs">Storia</TabsTrigger>
                      <TabsTrigger value="mappe" className="text-xs">
                        Mappe ({(mapsBySessionId[lootModalData.session.id] || []).length})
                      </TabsTrigger>
                      <TabsTrigger value="loot" className="text-xs">
                        Oggetti ({lootModalData.items.length + lootModalData.rewards.length})
                      </TabsTrigger>
                      <TabsTrigger value="png" className="text-xs">
                        PNG ({lootModalData.characterEvents.length + lootModalData.monsters.length})
                      </TabsTrigger>
                    </TabsList>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                    <TabsContent value="storia" className="mt-0 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-muted-foreground tabular-nums">
                          PX Assegnati: <strong className="text-foreground">{lootModalData.session.xp_award || 0}</strong>
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1.5"
                          onClick={() => {
                            const s = lootModalData.session;
                            setLootModalData(null);
                            onFocusSession(s.id);
                          }}
                        >
                          <Expand className="h-3.5 w-3.5" /> Schermo Intero
                        </Button>
                      </div>
                      <div className="p-4 sm:p-6 rounded-lg border bg-background/60">
                        <MarkdownRenderer
                          content={lootModalData.session.notes || 'Nessuna nota narrativa registrata.'}
                          entities={entities}
                          onEntityClick={onEntityClick}
                          className="prose-sm sm:prose-base font-serif"
                        />
                      </div>
                    </TabsContent>

                    <TabsContent value="mappe" className="mt-0 space-y-4">
                      <StoryMapsPanel
                        campaignId={activeCampaignId || lootModalData.session.campaignId}
                        sessionId={lootModalData.session.id}
                        storyTitle={lootModalData.session.title}
                        storyText={lootModalData.session.notes || ''}
                        defaultAiPrompt={`Mappa per "${lootModalData.session.title}". ${(lootModalData.session.notes || '').slice(0, 320)}`}
                        maps={mapsBySessionId[lootModalData.session.id] || []}
                        onMapsChange={(nextSessionMaps) => {
                          const sid = lootModalData.session.id;
                          setCampaignMaps((prev) => {
                            const others = prev.filter((m) => m.sessionId !== sid && !nextSessionMaps.some((nm) => nm.id === m.id));
                            return [...nextSessionMaps, ...others];
                          });
                        }}
                        onRefreshParent={() => void refreshCampaignMaps()}
                      />
                    </TabsContent>

                    <TabsContent value="loot" className="mt-0 space-y-6">
                      {/* Aggiungi Premio Rapido */}
                      <div className="rounded-lg border border-border/70 bg-background/50 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                            <Trophy className="h-4 w-4" /> Aggiungi Premio / Ricompensa a questa Storia
                          </h4>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs gap-1"
                            disabled={isScanningId === lootModalData.session.id}
                            onClick={() => void handleScanLoot(lootModalData.session)}
                          >
                            {isScanningId === lootModalData.session.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Link2 className="h-3.5 w-3.5" />
                            )}
                            Riconnetti Entità
                          </Button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
                          <Input
                            placeholder="Nome premio o tesoro..."
                            value={inlineRewardName}
                            onChange={(e) => setInlineRewardName(e.target.value)}
                            className="h-9 text-xs"
                          />
                          <Input
                            placeholder="Descrizione..."
                            value={inlineRewardDesc}
                            onChange={(e) => setInlineRewardDesc(e.target.value)}
                            className="h-9 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={isSavingInlineReward || !inlineRewardName.trim()}
                            onClick={() => void handleSaveInlineReward()}
                            className="h-9 text-xs gap-1 whitespace-nowrap"
                          >
                            {isSavingInlineReward ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                            Salva Premio
                          </Button>
                        </div>
                      </div>

                      {/* Oggetti Rilevati */}
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                          <Sword className="h-4 w-4" /> Oggetti ({lootModalData.items.length})
                        </h4>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {lootModalData.items.map(item => (
                            <div key={item.id} className="flex items-center justify-between gap-2 p-3 rounded-lg border bg-muted/20 group hover:bg-muted/30 transition-colors">
                              {onEntityClick ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onEntityClick({
                                      id: item.id,
                                      name: item.name,
                                      type: 'MagicItem',
                                      description: item.description || '',
                                      stats: item,
                                    })
                                  }
                                  className="flex flex-col min-w-0 flex-1 text-left cursor-pointer hover:text-primary transition-colors"
                                >
                                  <span className="font-bold text-sm truncate">{item.name}</span>
                                  <span className="text-[10px] text-muted-foreground uppercase">
                                    {[item.type, item.damage, item.rarity].filter(Boolean).join(' · ')}
                                  </span>
                                </button>
                              ) : (
                                <div className="flex flex-col min-w-0">
                                  <span className="font-bold text-sm truncate">{item.name}</span>
                                  <span className="text-[10px] text-muted-foreground uppercase">
                                    {[item.type, item.damage, item.rarity].filter(Boolean).join(' · ')}
                                  </span>
                                </div>
                              )}
                              <div className="flex items-center gap-1 shrink-0">
                                <SendToBackpackDialog
                                  item={item}
                                  campaignId={lootModalData.session.campaignId}
                                  playerCharacters={playerCharacters}
                                />
                                <MagicItemFormDialog 
                                  item={item} 
                                  campaignId={lootModalData.session.campaignId} 
                                  onSave={handleSaveItemFromLoot}
                                  trigger={<Button variant="ghost" size="icon" className="h-8 w-8"><Pencil className="h-4 w-4"/></Button>}
                                />
                              </div>
                            </div>
                          ))}
                          {lootModalData.items.length === 0 && (
                            <p className="text-xs text-muted-foreground italic col-span-full">Nessun oggetto collegato a questa storia.</p>
                          )}
                        </div>
                      </div>

                      <Separator />

                      {/* Ricompense Speciali */}
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                          <Trophy className="h-4 w-4" /> Ricompense Speciali ({lootModalData.rewards.length})
                        </h4>
                        {lootModalData.rewards.length === 0 ? (
                          <p className="text-xs text-muted-foreground italic">Nessuna ricompensa aggiunta finora.</p>
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {lootModalData.rewards.map((r, i) => (
                              <div key={r.id || i} className="p-4 rounded-xl border bg-muted/30 relative group overflow-hidden flex flex-col min-h-[130px]">
                                <div className="absolute top-2 right-2 flex items-center gap-1 z-10">
                                  <SendToBackpackDialog
                                    item={{
                                      name: r.name,
                                      type: 'Ricompensa',
                                      rarity: 'Speciale',
                                      description: r.description,
                                      category: 'gear',
                                    }}
                                    campaignId={lootModalData.session.campaignId}
                                    playerCharacters={playerCharacters}
                                    className="h-7 w-7"
                                  />
                                  <RewardFormDialog 
                                    reward={r}
                                    onSave={handleSaveRewardFromLoot}
                                    onDelete={handleDeleteRewardFromLoot}
                                    trigger={<Button variant="ghost" size="icon" className="h-7 w-7"><Pencil className="h-3 w-3" /></Button>}
                                  />
                                </div>
                                <div className="font-headline font-bold text-lg text-primary mb-1.5 pr-16">{r.name}</div>
                                <p className="text-xs text-muted-foreground leading-relaxed italic flex-grow">&quot;{r.description}&quot;</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <Separator />

                      {/* Generatore Carte Complete */}
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                          <Printer className="h-4 w-4" /> Generatore Handout (Carte Fronte-Retro)
                        </h4>
                        <div className="rounded-xl border bg-background overflow-hidden p-4 sm:p-6">
                          <ExperimentalCardGenerator 
                            allItems={allLootItemsForGenerator} 
                            dbSpells={[]} 
                            initialSelection={[
                              ...lootModalData.items.map(i => ({ name: i.name, type: 'item' as const })),
                              ...rewardCards.map(r => ({ name: r.name, type: 'item' as const }))
                            ]}
                          />
                        </div>
                      </div>
                    </TabsContent>

                    <TabsContent value="png" className="mt-0 space-y-6">
                      <div className="space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                          <Users className="h-4 w-4" /> Personaggi e Azioni Rilevate ({lootModalData.characterEvents.length})
                        </h4>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {lootModalData.characterEvents.map((ev, i) => (
                            <div key={i} className="p-4 rounded-xl border bg-primary/5 flex flex-col gap-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-sm text-primary truncate">{ev.characterName}</span>
                                <span className="text-[10px] uppercase text-muted-foreground shrink-0">{ev.characterType}</span>
                              </div>
                              <p className="text-xs italic leading-relaxed text-muted-foreground">&quot;{ev.eventDescription}&quot;</p>
                            </div>
                          ))}
                          {lootModalData.characterEvents.length === 0 && (
                            <p className="text-xs text-muted-foreground italic p-4 border border-dashed rounded-lg col-span-full">
                              Nessuna azione specifica dei personaggi collegata a questa sessione.
                            </p>
                          )}
                        </div>
                      </div>

                      <Separator />

                      <div className="space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-widest text-rose-500 flex items-center gap-2">
                          <Shield className="h-4 w-4" /> Creature Rilevate ({lootModalData.monsters.length})
                        </h4>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {lootModalData.monsters.map(monster => (
                            <div key={monster.id} className="flex items-center justify-between p-3 rounded-lg border bg-muted/20 group hover:bg-muted/30 transition-colors">
                              <div className="flex flex-col min-w-0">
                                <span className="font-bold text-sm truncate">{monster.name}</span>
                                <span className="text-[10px] text-muted-foreground uppercase tabular-nums">CA {monster.armorClass} · PF {monster.hitPoints}</span>
                              </div>
                              <MonsterFormDialog 
                                monster={monster} 
                                campaignId={lootModalData.session.campaignId} 
                                onSave={handleSaveMonsterFromLoot}
                                trigger={<Button variant="ghost" size="icon" className="h-8 w-8"><Pencil className="h-4 w-4"/></Button>}
                              />
                            </div>
                          ))}
                          {lootModalData.monsters.length === 0 && (
                            <p className="text-xs text-muted-foreground italic col-span-full">Nessuna creatura rilevata.</p>
                          )}
                        </div>
                      </div>
                    </TabsContent>
                  </div>
                </Tabs>
              )}
          </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteCandidateId} onOpenChange={(isOpen) => !isOpen && setDeleteCandidateId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sei assolutamente sicuro?</AlertDialogTitle>
            <AlertDialogDescription>
              Questa azione è irreversibile. La sessione verrà eliminata definitivamente dalla cronologia della tua campagna.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setDeleteCandidateId(null)}>Annulla</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className={buttonVariants({ variant: "destructive" })}>Sì, elimina</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!editingMetadataSession} onOpenChange={(isOpen) => !isOpen && setEditingMetadataSession(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modifica Metadati Sessione</DialogTitle>
            <DialogDescription>
              Aggiorna il titolo o il numero per questa sessione della cronologia.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="session-num-input" className="text-right">
                Numero
              </Label>
              <Input
                id="session-num-input"
                type="number"
                value={newNumber}
                onChange={(e) => setNewNumber(parseInt(e.target.value) || 0)}
                className="col-span-3"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4">
              <Label htmlFor="session-title-input" className="text-right">
                Titolo
              </Label>
              <Input
                id="session-title-input"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="col-span-3"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setEditingMetadataSession(null)} disabled={isSavingMetadata}>Annulla</Button>
            <Button type="submit" onClick={handleSaveNewMetadata} disabled={isSavingMetadata}>
                {isSavingMetadata ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Salva Modifiche
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!xpModalData} onOpenChange={(open) => !open && setXpModalData(null)}>
        <DialogContent className="max-w-4xl w-[96vw] p-0 overflow-hidden border-none bg-transparent shadow-none">
          <DialogHeader className="sr-only">
            <DialogTitle>Assegnazione PX Sessione</DialogTitle>
            <DialogDescription>Assegna i Punti Esperienza di fine sessione ai personaggi giocanti.</DialogDescription>
          </DialogHeader>
          <div className="relative w-full h-full">
            {xpModalData && (
              <PartyXpManager 
                campaignId={sessions[0]?.campaignId || ''}
                playerCharacters={playerCharacters}
                initialBaseXp={xpModalData.xp}
                initialReason={`Completamento sessione: ${sessionsMap.get(xpModalData.sessionId)?.title || ''}`}
                isModal
                onPcsUpdated={() => {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(new CustomEvent('dnd-data-updated'));
                  }
                  router.refresh();
                }}
                onClose={() => setXpModalData(null)}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
