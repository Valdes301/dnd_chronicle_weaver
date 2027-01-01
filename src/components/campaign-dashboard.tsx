'use client';

import { useState, useEffect, useMemo } from 'react';
import type { Armor, CampaignMap, CampaignWithRelations, MagicItem, Npc, Session, Weapon } from '@/lib/types';
import { SessionTimeline } from './session-timeline';
import { WorldDb } from './world-db';
import { Button } from './ui/button';
import { BookMarked, Loader2, Sparkles, Pencil, Check, Archive, Compass } from 'lucide-react';
import { 
    AlertDialog, 
    AlertDialogAction, 
    AlertDialogCancel, 
    AlertDialogContent, 
    AlertDialogDescription, 
    AlertDialogFooter, 
    AlertDialogHeader, 
    AlertDialogTitle, 
    AlertDialogTrigger 
} from "./ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Label } from './ui/label';
import { Input } from './ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from './ui/card';
import * as actions from '@/lib/platform/client-actions';
import { fetchBootstrapData } from '@/lib/platform/actions-adapter';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { Badge } from './ui/badge';
import { cn, normalizeCompendiumName } from '@/lib/utils';
import { MarkdownRenderer } from './ui/markdown-renderer';
import { EntityOverlay } from './entity-overlay';
import {
  ReadOnlyMapViewerModal,
  StoryNarrationSidebarContent,
  type NarrationSidebarTab,
} from './story-narration-companion';

type CampaignDashboardProps = {
  campaign: CampaignWithRelations;
  sessions: Session[];
  onImportSession: (notes: string, title: string) => void;
  onSummarizeCampaign: () => Promise<void>;
  isSummarizing: boolean;
  onUpdateSessionTitle: (sessionId: string, title: string) => Promise<void>;
  onUpdateSessionNumber: (sessionId: string, num: number) => Promise<void>;
  onUpdateSessionNotes: (sessionId: string, notes: string) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onReorderSessions: (orderedIds: string[]) => Promise<void>;
  onUpdateSessionXp: (sessionId: string, xp: number) => Promise<void>;
  onToggleSessionRead: (sessionId: string) => Promise<void>;
  onClearSessionLoot: (sessionId: string) => Promise<void>;
  onFocusSession?: (sessionId: string) => void;
  onNavigateToQuestCreator?: () => void;
};

export function CampaignDashboard({
  campaign,
  sessions,
  onImportSession,
  onSummarizeCampaign,
  isSummarizing,
  onUpdateSessionTitle,
  onUpdateSessionNumber,
  onUpdateSessionNotes,
  onDeleteSession,
  onReorderSessions,
  onUpdateSessionXp,
  onToggleSessionRead,
  onClearSessionLoot,
  onNavigateToQuestCreator,
}: CampaignDashboardProps) {
  const [isArchiving, setIsArchiving] = useState(false);
  const [isEditingHeader, setIsEditingHeader] = useState(false);
  const [tempLabel, setTempLabel] = useState(campaign.active_arc_label || 'Arco Narrativo Attivo');
  const [tempTitle, setTempTitle] = useState(campaign.activeArc?.title || 'Atto Iniziale');
  const [isSavingHeader, setIsSavingHeader] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [focusedSessionId, setFocusedSessionId] = useState<string | null>(null);
  const [selectedEntity, setSelectedEntity] = useState<any>(null);

  // Narration companion state (only active inside focusedSession view)
  const [companionOpen, setCompanionOpen] = useState(false);
  const [companionTab, setCompanionTab] = useState<NarrationSidebarTab>('mappe');
  const [campaignMaps, setCampaignMaps] = useState<CampaignMap[]>([]);
  const [isLoadingMaps, setIsLoadingMaps] = useState(false);
  const [viewerMap, setViewerMap] = useState<CampaignMap | null>(null);

  const [fetchedNpcs, setFetchedNpcs] = useState<Npc[] | null>(null);
  const [fetchedItems, setFetchedItems] = useState<MagicItem[] | null>(null);
  const [fetchedWeapons, setFetchedWeapons] = useState<Weapon[]>([]);
  const [fetchedArmor, setFetchedArmor] = useState<Armor[]>([]);
  const [fetchedMagicWeapons, setFetchedMagicWeapons] = useState<MagicItem[]>([]);
  const [fetchedMagicArmor, setFetchedMagicArmor] = useState<MagicItem[]>([]);
  const [localItemUpdates, setLocalItemUpdates] = useState<Array<{ item: MagicItem; previousName?: string }>>([]);
  const [isLoadingEntities, setIsLoadingEntities] = useState(false);

  const { toast } = useToast();
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setLocalItemUpdates([]);
  }, [campaign.id]);

  // Load maps and full compendium lazily when entering fullscreen story mode
  useEffect(() => {
    if (!focusedSessionId) return;
    let active = true;

    setIsLoadingMaps(true);
    void actions
      .getCampaignMapsAction(campaign.id)
      .then((res) => {
        if (!active) return;
        if (res?.success && Array.isArray(res.data)) {
          setCampaignMaps(res.data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingMaps(false);
      });

    setIsLoadingEntities(true);
    void fetchBootstrapData(campaign.id)
      .then((res) => {
        if (!active || !res?.success || !res?.data) return;
        if (Array.isArray(res.data.npcs)) setFetchedNpcs(res.data.npcs);
        if (Array.isArray(res.data.allItems)) setFetchedItems(res.data.allItems);
        if (Array.isArray(res.data.allWeapons)) setFetchedWeapons(res.data.allWeapons);
        if (Array.isArray(res.data.allArmor)) setFetchedArmor(res.data.allArmor);
        if (Array.isArray(res.data.magicWeapons)) setFetchedMagicWeapons(res.data.magicWeapons);
        if (Array.isArray(res.data.magicArmor)) setFetchedMagicArmor(res.data.magicArmor);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingEntities(false);
      });

    return () => {
      active = false;
    };
  }, [focusedSessionId, campaign.id]);

  // Close mobile narration drawer on Escape when neither map viewer nor entity overlay is open
  useEffect(() => {
    if (!companionOpen || viewerMap || selectedEntity) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 1024) {
        setCompanionOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [companionOpen, viewerMap, selectedEntity]);

  // Listen for single-row top bar narration controls (Mappe / Oggetti / PNG / Back)
  useEffect(() => {
    const handleToggleTab = (e: Event) => {
      const tab = (e as CustomEvent)?.detail?.tab as NarrationSidebarTab | undefined;
      if (!tab) return;
      if (companionOpen && companionTab === tab) {
        setCompanionOpen(false);
      } else {
        setCompanionTab(tab);
        setCompanionOpen(true);
      }
    };
    const handleExit = () => {
      setFocusedSessionId(null);
      setCompanionOpen(false);
      setViewerMap(null);
    };
    window.addEventListener('dnd-story-focus-toggle-tab', handleToggleTab);
    window.addEventListener('dnd-story-focus-exit', handleExit);
    return () => {
      window.removeEventListener('dnd-story-focus-toggle-tab', handleToggleTab);
      window.removeEventListener('dnd-story-focus-exit', handleExit);
    };
  }, [companionOpen, companionTab]);

  const handleSaveEntity = async (
    entity: any,
    options?: { isEdit?: boolean; previousName?: string }
  ): Promise<{ success: boolean; updatedEntity?: any; error?: string }> => {
      try {
          if (entity.type === 'Monster') {
              const result = await actions.saveMonster({
                  ...entity.stats,
                  name: entity.name,
                  description: entity.description,
                  campaignId: campaign.id,
              });
              if (result?.success) {
                  toast({ title: "Entità salvata nel Database" });
                  setSelectedEntity(null);
                  if (typeof window !== 'undefined') {
                      window.dispatchEvent(new CustomEvent('dnd-data-updated', { detail: { full: true } }));
                  }
                  router.refresh();
                  return { success: true };
              }
              throw new Error(result?.error || "Errore durante il salvataggio.");
          }

          if (entity.type === 'MagicItem' || entity.type === 'Weapon' || entity.type === 'Armor') {
              const stats = entity.stats || {};
              const rawId = entity.id || stats.id;
              const isSyntheticBaseId =
                  typeof rawId === 'string' &&
                  (rawId.startsWith('weapon:') || rawId.startsWith('armor:'));
              const isSystemOverride =
                  isSyntheticBaseId ||
                  stats.source === 'base' ||
                  stats.campaignId === 'system' ||
                  stats.target === 'system';

              const realId = isSyntheticBaseId ? undefined : rawId || undefined;
              const targetScope = isSystemOverride ? 'system' : 'campaign';
              const resolvedCampaignId = isSystemOverride
                  ? 'system'
                  : (stats.campaignId || campaign.id);
              const previousName =
                  options?.previousName?.trim() ||
                  (typeof stats.name === 'string' ? stats.name.trim() : undefined) ||
                  (typeof entity.name === 'string' ? entity.name.trim() : undefined);

              const itemPayload: Record<string, any> = {
                  ...(realId ? { id: realId } : {}),
                  campaignId: resolvedCampaignId,
                  target: targetScope,
                  name: String(stats.name || entity.name || 'Oggetto').trim(),
                  type: String(
                      stats.type ||
                      (entity.type === 'Weapon'
                          ? 'Arma'
                          : entity.type === 'Armor'
                            ? 'Armatura'
                            : 'Oggetto meraviglioso')
                  ).trim(),
                  rarity: String(stats.rarity || 'Comune').trim(),
                  attunement: stats.attunement ?? 'No',
                  cost: stats.cost || 'N/D',
                  damage: stats.damage ?? stats.armorClass ?? '',
                  weight: stats.weight || '',
                  mastery: stats.mastery || '',
                  properties: stats.properties || '',
                  ...(stats.armorClass !== undefined ? { armorClass: stats.armorClass } : {}),
                  ...(stats.strength !== undefined ? { strength: stats.strength } : {}),
                  ...(stats.stealth !== undefined ? { stealth: stats.stealth } : {}),
                  techType:
                      stats.techType ||
                      (entity.type === 'Armor' ? 'defense' : entity.type === 'Weapon' ? 'damage' : 'none'),
                  description: String(entity.description ?? stats.description ?? '').trim(),
                  imageUrl: stats.imageUrl ?? entity.imageUrl ?? null,
                  thumbnailUrl: stats.thumbnailUrl ?? stats.imageUrl ?? entity.imageUrl ?? null,
                  source: 'created',
                  ...(previousName ? { previousName } : {}),
              };

              const result = await actions.saveMagicItem(itemPayload);
              if (!result?.success) {
                  throw new Error(result?.error || "Errore durante il salvataggio.");
              }

              const savedId = result?.data?.id || realId || `item_${Date.now()}`;
              const savedItemRecord: MagicItem & Record<string, any> = {
                  ...stats,
                  ...itemPayload,
                  id: savedId,
                  source: 'created',
              };

              const prevNorm = previousName ? normalizeCompendiumName(previousName) : '';
              const nextNorm = normalizeCompendiumName(savedItemRecord.name);
              const matchesSavedOrPrev = (entry: any) => {
                  if (!entry) return false;
                  if (realId && entry.id === realId) return true;
                  if (entry.id === savedId) return true;
                  const entryNorm = normalizeCompendiumName(entry.name);
                  return Boolean(entryNorm && (entryNorm === nextNorm || (prevNorm && entryNorm === prevNorm)));
              };

              const nextTypeLow = (savedItemRecord.type || '').toLowerCase();
              const isSavedWeapon =
                  nextTypeLow.includes('arma') ||
                  nextTypeLow.includes('weapon') ||
                  nextTypeLow.includes('spada') ||
                  nextTypeLow.includes('arco');
              const isSavedArmor =
                  nextTypeLow.includes('armatura') ||
                  nextTypeLow.includes('scudo') ||
                  nextTypeLow.includes('armor') ||
                  nextTypeLow.includes('shield');

              setLocalItemUpdates((prev) => [
                  { item: savedItemRecord as MagicItem, previousName },
                  ...prev.filter((p) => !matchesSavedOrPrev(p.item)),
              ]);

              setFetchedItems((prev) =>
                  prev ? [savedItemRecord as MagicItem, ...prev.filter((x) => !matchesSavedOrPrev(x))] : prev
              );
              setFetchedWeapons((prev) => prev.filter((x) => !matchesSavedOrPrev(x)));
              setFetchedArmor((prev) => prev.filter((x) => !matchesSavedOrPrev(x)));
              setFetchedMagicWeapons((prev) => {
                  const cleaned = prev.filter((x) => !matchesSavedOrPrev(x));
                  return isSavedWeapon ? [savedItemRecord as MagicItem, ...cleaned] : cleaned;
              });
              setFetchedMagicArmor((prev) => {
                  const cleaned = prev.filter((x) => !matchesSavedOrPrev(x));
                  return isSavedArmor ? [savedItemRecord as MagicItem, ...cleaned] : cleaned;
              });

              if (typeof window !== 'undefined') {
                  window.dispatchEvent(
                      new CustomEvent('dnd-equipment-propagated', {
                          detail: { item: savedItemRecord, previousName },
                      })
                  );
                  window.dispatchEvent(new CustomEvent('dnd-data-updated', { detail: { full: true } }));
              }

              if (options?.isEdit) {
                  const nextEntityType = isSavedWeapon ? 'Weapon' : isSavedArmor ? 'Armor' : 'MagicItem';
                  const updatedOverlayEntity = {
                      ...entity,
                      id: savedId,
                      name: savedItemRecord.name,
                      type: nextEntityType,
                      description: savedItemRecord.description,
                      stats: savedItemRecord,
                  };
                  setSelectedEntity(updatedOverlayEntity);
                  toast({
                      title: "Oggetto aggiornato!",
                      description: "Le modifiche sono state salvate e applicate alle schede dei giocatori.",
                  });
                  router.refresh();
                  return { success: true, updatedEntity: updatedOverlayEntity };
              }

              toast({ title: "Entità salvata nel Database" });
              setSelectedEntity(null);
              router.refresh();
              return { success: true };
          }

          return { success: false, error: "Tipo di entità non supportato per il salvataggio." };
      } catch (e: any) {
          const message = e?.message || "Errore durante il salvataggio.";
          toast({ variant: 'destructive', title: "Errore", description: message });
          return { success: false, error: message };
      }
  };

  const handleArchive = async () => {
    if (!campaign.activeArc) return;
    setIsArchiving(true);
    try {
        const res = await actions.archiveActiveArc(campaign.id, campaign.activeArc.id);
        if (res.success) {
            toast({
                title: "Arco Narrativo Archiviato!",
                description: `Le sessioni sono state spostate nella Biblioteca delle Cronache.`,
            });
            router.refresh();
        } else throw new Error(res.error || 'Errore durante l\'archiviazione');
    } catch (e: any) {
        toast({ variant: 'destructive', title: "Errore", description: e.message });
    } finally {
        setIsArchiving(false);
    }
  };

  const handleSaveHeader = async () => {
    if (!campaign.activeArc) return;
    setIsSavingHeader(true);
    try {
        const res = await actions.updateActiveArcInfo(campaign.id, campaign.activeArc.id, tempTitle, tempLabel);
        if (res.success) {
            toast({ title: "Intestazione Aggiornata!" });
            setIsEditingHeader(false);
            router.refresh();
        } else throw new Error(res.error || 'Errore durante il salvataggio');
    } catch (e: any) {
        toast({ variant: 'destructive', title: "Errore", description: e.message });
    } finally {
        setIsSavingHeader(false);
    }
  };

  const allCampaignEntities = useMemo(() => {
    const ents: any[] = [];
    
    // Add NPCs
    (campaign.npcs || []).forEach(npc => {
      try {
        const details = typeof npc.details === 'string' ? JSON.parse(npc.details) : npc.details;
        ents.push({
          id: npc.id,
          name: npc.name,
          type: 'Npc',
          race: npc.race,
          alignment: npc.alignment,
          gender: npc.gender,
          age: npc.age,
          status: npc.status,
          description: details.appearance || details.role || npc.race || 'Personaggio della campagna.',
          stats: details,
          details: details // Ensure both are present
        });
      } catch (e) {
        ents.push({ id: npc.id, name: npc.name, type: 'Npc', description: npc.race || 'Personaggio della campagna.' });
      }
    });

    // Add Magic Items (merged with optimistic local edits)
    let mergedCampaignItems = [...(campaign.magicItems || [])];
    for (let i = localItemUpdates.length - 1; i >= 0; i--) {
      const upd = localItemUpdates[i];
      const prevNorm = upd.previousName ? normalizeCompendiumName(upd.previousName) : '';
      const nextNorm = normalizeCompendiumName(upd.item.name);
      mergedCampaignItems = mergedCampaignItems.filter((x) => {
        if (!x) return false;
        if (upd.item.id && x.id === upd.item.id) return false;
        const xNorm = normalizeCompendiumName(x.name);
        return !(xNorm && (xNorm === nextNorm || (prevNorm && xNorm === prevNorm)));
      });
      mergedCampaignItems.unshift(upd.item);
    }
    mergedCampaignItems.forEach(item => {
      ents.push({
        id: item.id,
        name: item.name,
        type: 'MagicItem',
        description: item.description,
        stats: item
      });
    });

    // Add Monsters
    (campaign.monsters || []).forEach(monster => {
      ents.push({
        id: monster.id,
        name: monster.name,
        type: 'Monster',
        description: monster.description || 'Creatura del bestiario.',
        stats: monster
      });
    });

    return ents;
  }, [campaign.npcs, campaign.magicItems, campaign.monsters, localItemUpdates]);

  const focusedSession = sessions.find(s => s.id === focusedSessionId);
  const effectiveNpcs = fetchedNpcs ?? campaign.npcs ?? [];
  const effectiveItems = useMemo(() => {
    const base = fetchedItems ?? campaign.magicItems ?? [];
    if (localItemUpdates.length === 0) return base;
    let merged = [...base];
    for (let i = localItemUpdates.length - 1; i >= 0; i--) {
      const upd = localItemUpdates[i];
      const prevNorm = upd.previousName ? normalizeCompendiumName(upd.previousName) : '';
      const nextNorm = normalizeCompendiumName(upd.item.name);
      merged = merged.filter((x) => {
        if (!x) return false;
        if (upd.item.id && x.id === upd.item.id) return false;
        const xNorm = normalizeCompendiumName(x.name);
        return !(xNorm && (xNorm === nextNorm || (prevNorm && xNorm === prevNorm)));
      });
      merged.unshift(upd.item);
    }
    return merged;
  }, [fetchedItems, campaign.magicItems, localItemUpdates]);
  const linkedMapCount = useMemo(
    () =>
      focusedSession
        ? campaignMaps.filter((m) => m.sessionId === focusedSession.id).length
        : 0,
    [campaignMaps, focusedSession]
  );

  // Sync fullscreen narration toolbar state to the app's single sticky top bar
  useEffect(() => {
    const active = Boolean(focusedSession);
    const mapCount = linkedMapCount > 0 ? linkedMapCount : campaignMaps.length;
    window.dispatchEvent(
      new CustomEvent('dnd-story-focus-state', {
        detail: {
          active,
          open: companionOpen,
          tab: companionTab,
          mapCount,
        },
      })
    );
  }, [focusedSession, companionOpen, companionTab, linkedMapCount, campaignMaps.length]);

  useEffect(() => {
    return () => {
      window.dispatchEvent(
        new CustomEvent('dnd-story-focus-state', {
          detail: { active: false, open: false, tab: 'mappe', mapCount: 0 },
        })
      );
    };
  }, []);

  if (!mounted) return null;

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-full overflow-x-clip">
        <EntityOverlay 
            entity={selectedEntity} 
            open={!!selectedEntity} 
            onOpenChange={(open) => !open && setSelectedEntity(null)}
            onSave={handleSaveEntity}
            campaignId={campaign.id}
            playerCharacters={campaign.playerCharacters}
        />
        <ReadOnlyMapViewerModal
            map={viewerMap}
            open={!!viewerMap}
            onClose={() => setViewerMap(null)}
            onOpenEntity={setSelectedEntity}
            suppressEscape={!!selectedEntity}
            npcs={effectiveNpcs}
            items={effectiveItems}
            weapons={fetchedWeapons}
            armor={fetchedArmor}
            magicWeapons={fetchedMagicWeapons}
            magicArmor={fetchedMagicArmor}
        />
      {focusedSession ? (
        <div className="animate-in fade-in slide-in-from-left-4 duration-300 max-w-full">
            {/* Area lettura + Sidebar destra ancorata su desktop */}
            <div className="flex flex-col lg:flex-row items-start gap-4 max-w-full">
                <Card className="flex-1 min-w-0 w-full border-primary/20 bg-card/40 shadow-2xl overflow-hidden">
                    <CardHeader className="border-b border-border/50 pb-5 pt-6">
                        <div className="flex flex-col items-center text-center space-y-2">
                            <Badge variant="outline" className="uppercase tracking-[0.2em] text-[9px] py-0.5 px-3 border-primary/20 text-primary/60">
                                Sessione {focusedSession.session_number}
                            </Badge>
                            <CardTitle className="font-headline text-2xl sm:text-3xl md:text-5xl text-foreground leading-tight tracking-tight max-w-5xl px-2">
                                {focusedSession.title}
                            </CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-6 md:p-8 lg:p-12 bg-muted/5">
                        <div className="max-w-5xl mx-auto py-1">
                            <MarkdownRenderer 
                                content={focusedSession.notes} 
                                entities={allCampaignEntities}
                                onEntityClick={setSelectedEntity}
                                className="leading-relaxed text-foreground/90 font-serif text-sm md:text-base"
                            />
                        </div>
                    </CardContent>
                    <CardFooter className="justify-center border-t border-border/50 py-5 bg-background/20">
                         <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-widest opacity-30">Fine della Cronaca selezionata</p>
                    </CardFooter>
                </Card>

                {/* Sidebar laterale destra ancorata (desktop) */}
                {companionOpen && (
                    <aside className="hidden lg:flex flex-col w-[340px] xl:w-[380px] shrink-0 sticky top-[56px] h-[calc(100dvh-76px)] rounded-xl border border-primary/25 shadow-2xl overflow-hidden">
                        <StoryNarrationSidebarContent
                            activeTab={companionTab}
                            onTabChange={setCompanionTab}
                            sessionId={focusedSession.id}
                            maps={campaignMaps}
                            isLoadingMaps={isLoadingMaps}
                            onOpenMapReadOnly={(m) => setViewerMap(m)}
                            npcs={effectiveNpcs}
                            items={effectiveItems}
                            weapons={fetchedWeapons}
                            armor={fetchedArmor}
                            magicWeapons={fetchedMagicWeapons}
                            magicArmor={fetchedMagicArmor}
                            isLoadingEntities={isLoadingEntities}
                            onOpenEntity={setSelectedEntity}
                            onClose={() => setCompanionOpen(false)}
                        />
                    </aside>
                )}
            </div>

            {/* Drawer laterale destro slide-over (mobile / tablet) */}
            {companionOpen && (
                <div className="lg:hidden fixed inset-0 z-[1100] flex justify-end animate-in fade-in duration-150">
                    <div
                        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
                        onClick={() => setCompanionOpen(false)}
                    />
                    <aside className="relative z-10 w-[90vw] max-w-[380px] h-full border-l border-primary/30 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
                        <StoryNarrationSidebarContent
                            activeTab={companionTab}
                            onTabChange={setCompanionTab}
                            sessionId={focusedSession.id}
                            maps={campaignMaps}
                            isLoadingMaps={isLoadingMaps}
                            onOpenMapReadOnly={(m) => {
                                setCompanionOpen(false);
                                setViewerMap(m);
                            }}
                            npcs={effectiveNpcs}
                            items={effectiveItems}
                            weapons={fetchedWeapons}
                            armor={fetchedArmor}
                            magicWeapons={fetchedMagicWeapons}
                            magicArmor={fetchedMagicArmor}
                            isLoadingEntities={isLoadingEntities}
                            onOpenEntity={setSelectedEntity}
                            onClose={() => setCompanionOpen(false)}
                        />
                    </aside>
                </div>
            )}
        </div>
      ) : (
        <>
      <div className="flex flex-col items-center justify-center text-center group">
          <div className="flex flex-col items-center gap-3 w-full">
              <div className="h-10 w-10 rounded-full bg-accent/20 flex items-center justify-center shadow-lg shadow-accent/10 border border-accent/20">
                  <BookMarked className="h-5 w-5 text-accent" />
              </div>
              <div className="space-y-2 max-w-2xl px-4 relative">
                  <div className="flex items-center justify-center gap-2">
                    <h2 className="font-headline text-2xl md:text-3xl text-foreground/90 leading-tight">
                        {campaign.active_arc_label || 'Arco Narrativo Attivo'}
                    </h2>
                    <Button variant="ghost" size="icon" className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity absolute -right-8 top-0.5" onClick={() => setIsEditingHeader(true)}>
                        <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <p className="text-[10px] md:text-xs text-muted-foreground uppercase font-bold tracking-[0.25em] leading-relaxed">
                      {campaign.activeArc?.title || 'Atto Iniziale'}
                  </p>
              </div>
          </div>
          <div className="w-20 h-px bg-border/50 mt-4" />
      </div>

      <Dialog open={isEditingHeader} onOpenChange={setIsEditingHeader}>
          <DialogContent className="w-[95vw] max-w-md">
              <DialogHeader>
                  <DialogTitle>Personalizza Intestazione</DialogTitle>
                  <DialogDescription>Modifica le scritte che appaiono nel box dell'arco narrativo attivo.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                  <div className="space-y-2">
                      <Label>Testo Superiore (Etichetta)</Label>
                      <Input value={tempLabel} onChange={(e) => setTempLabel(e.target.value)} placeholder="es. Arco Narrativo Attivo" />
                  </div>
                  <div className="space-y-2">
                      <Label>Nome dell'Atto / Capitolo</Label>
                      <Input value={tempTitle} onChange={(e) => setTempTitle(e.target.value)} placeholder="es. Atto Iniziale" />
                  </div>
              </div>
              <DialogFooter>
                  <Button variant="ghost" onClick={() => setIsEditingHeader(false)}>Annulla</Button>
                  <Button onClick={handleSaveHeader} disabled={isSavingHeader}>
                      {isSavingHeader ? <Loader2 className="h-4 w-4 animate-spin mr-2"/> : <Check className="h-4 w-4 mr-2"/>}
                      Salva Modifiche
                  </Button>
              </DialogFooter>
          </DialogContent>
      </Dialog>

      {/* Header rapido con CTA per Creazione Nuova Quest */}
      {onNavigateToQuestCreator && (
        <div className="flex justify-end max-w-5xl mx-auto">
          <Button
            onClick={onNavigateToQuestCreator}
            size="sm"
            className="gap-2 bg-amber-600 hover:bg-amber-500 text-stone-950 font-semibold shadow-md"
          >
            <Compass className="h-4 w-4" />
            Crea Nuova Quest
          </Button>
        </div>
      )}

      {/* Cronologia delle Sessioni / Cronache */}
      <SessionTimeline 
        campaignId={campaign.id}
        sessions={sessions} 
        onImportSession={onImportSession}
        onUpdateSessionTitle={onUpdateSessionTitle}
        onUpdateSessionNumber={onUpdateSessionNumber}
        onUpdateSessionXp={onUpdateSessionXp}
        onUpdateSessionNotes={onUpdateSessionNotes}
        onDeleteSession={onDeleteSession}
        onReorderSessions={onReorderSessions}
        onToggleSessionRead={onToggleSessionRead}
        onClearSessionLoot={onClearSessionLoot}
        onFocusSession={(id) => setFocusedSessionId(id)}
        entities={allCampaignEntities}
        onEntityClick={setSelectedEntity}
        playerCharacters={campaign.playerCharacters}
      />

      {/* Conclusione ed Archiviazione Capitolo */}
      <Card className="border-accent/20 bg-accent/5 overflow-hidden shadow-sm">
          <CardHeader className="pb-4">
              <CardTitle className="text-xl font-headline flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-accent" /> Concludi Capitolo Attuale
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                  Sposta tutte le sessioni attuali nella Biblioteca delle Cronache. Potrai generare la sintesi leggendaria successivamente.
              </p>
          </CardHeader>
          <CardFooter className="bg-accent/5 border-t border-accent/10 py-4">
            <AlertDialog>
                <AlertDialogTrigger asChild>
                    <Button variant="default" className="w-full gap-2 shadow-lg shadow-accent/20 h-11" disabled={sessions.length === 0 || isArchiving}>
                        {isArchiving ? <Loader2 className="h-4 w-4 animate-spin"/> : <Archive className="h-4 w-4" />}
                        Archivia Capitolo
                    </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="w-[95vw] max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Concludere questo capitolo?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Le {sessions.length} sessioni attuali verranno spostate nella Biblioteca delle Cronache. La Dashboard tornerà pulita per il prossimo arco narrativo.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Annulla</AlertDialogCancel>
                        <AlertDialogAction onClick={handleArchive}>Procedi all'Archiviazione</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
          </CardFooter>
      </Card>

      {/* Sintesi e World DB */}
      <WorldDb
        campaign={campaign}
        onSummarize={onSummarizeCampaign}
        isSummarizing={isSummarizing}
      />
        </>
      )}
    </div>
  );
}
