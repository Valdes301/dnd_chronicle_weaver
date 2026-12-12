'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  FolderOpen,
  Loader2,
  Map as MapIcon,
  Pencil,
  Plus,
  Sparkles,
  Unlink,
  Wand2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import { fetchBootstrapData } from '@/lib/platform/actions-adapter';
import type { Armor, CampaignMap, MagicItem, Npc, Weapon } from '@/lib/types';
import { MapGenerator } from '@/components/map-generator';
import {
  buildCompactKnownEntities,
  buildSavedProjectFromBlueprint,
  generateProceduralDungeonLayout,
  shouldUseProceduralDungeonLayout,
  splitMasterOnlySvg,
} from '@/components/map-studio/ai-blueprint-renderer';
import type { SavedMapProjectData, StoryMapSuggestion } from '@/components/map-studio/types';

interface StoryMapsPanelProps {
  campaignId: string;
  sessionId?: string | null;
  storyTitle?: string;
  storyText?: string;
  campaignSetting?: string;
  defaultAiPrompt?: string;
  npcs?: Npc[];
  items?: MagicItem[];
  weapons?: Weapon[];
  armor?: Armor[];
  magicWeapons?: MagicItem[];
  magicArmor?: MagicItem[];
  maps: CampaignMap[];
  onMapsChange: (maps: CampaignMap[]) => void;
  onRefreshParent?: () => void;
}

interface StudioDraftConfig {
  title?: string;
  mapType?: 'Dungeon' | 'Città' | 'Regionale';
  complexity?: 'Semplice' | 'Dettagliata';
  prompt?: string;
}

async function rasterizeSingleSvg(svgString: string, width = 1600, height = 1120): Promise<string> {
  if (!svgString.trim()) return '';
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Impossibile rasterizzare la mappa SVG generata.'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function rasterizeSvgSuggestion(svgString: string): Promise<{
  structureLayerDataUrl: string;
  secretsLayerDataUrl: string;
  thumbnailDataUrl: string;
}> {
  const { publicSvg, secretsSvg } = splitMasterOnlySvg(svgString);
  const structureLayerDataUrl = await rasterizeSingleSvg(publicSvg, 1600, 1120);
  const secretsLayerDataUrl = secretsSvg ? await rasterizeSingleSvg(secretsSvg, 1600, 1120) : '';

  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 480;
  thumbCanvas.height = 336;
  const tctx = thumbCanvas.getContext('2d');
  if (tctx) {
    tctx.fillStyle = '#efe2c3';
    tctx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);
    const drawUrl = async (dataUrl: string) => {
      if (!dataUrl) return;
      await new Promise<void>((resolve) => {
        const im = new Image();
        im.onload = () => {
          tctx.drawImage(im, 0, 0, thumbCanvas.width, thumbCanvas.height);
          resolve();
        };
        im.onerror = () => resolve();
        im.src = dataUrl;
      });
    };
    await drawUrl(structureLayerDataUrl);
    await drawUrl(secretsLayerDataUrl);
  }

  return {
    structureLayerDataUrl,
    secretsLayerDataUrl,
    thumbnailDataUrl: thumbCanvas.toDataURL('image/webp', 0.72),
  };
}

export function StoryMapsPanel({
  campaignId,
  sessionId,
  storyTitle,
  storyText,
  campaignSetting,
  defaultAiPrompt,
  npcs: propNpcs,
  items: propItems,
  weapons: propWeapons,
  armor: propArmor,
  magicWeapons: propMagicWeapons,
  magicArmor: propMagicArmor,
  maps,
  onMapsChange,
  onRefreshParent,
}: StoryMapsPanelProps) {
  const { toast } = useToast();
  const [studioOpen, setStudioOpen] = useState(false);
  const [editingMap, setEditingMap] = useState<CampaignMap | null>(null);
  const [studioDraft, setStudioDraft] = useState<StudioDraftConfig | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [archiveMaps, setArchiveMaps] = useState<CampaignMap[]>([]);
  const [isLoadingArchive, setIsLoadingArchive] = useState(false);

  // Entità campagna (prop o caricamento pigro via bootstrap per collegare PNG/Oggetti ai pin)
  const [fetchedNpcs, setFetchedNpcs] = useState<Npc[]>([]);
  const [fetchedItems, setFetchedItems] = useState<MagicItem[]>([]);
  const [fetchedWeapons, setFetchedWeapons] = useState<Weapon[]>([]);
  const [fetchedArmor, setFetchedArmor] = useState<Armor[]>([]);
  const [fetchedMagicWeapons, setFetchedMagicWeapons] = useState<MagicItem[]>([]);
  const [fetchedMagicArmor, setFetchedMagicArmor] = useState<MagicItem[]>([]);

  // Story-to-Map AI analyzer state
  const [isAnalyzingStory, setIsAnalyzingStory] = useState(false);
  const [suggestions, setSuggestions] = useState<StoryMapSuggestion[]>([]);
  const [generatingSuggestionIdx, setGeneratingSuggestionIdx] = useState<number | null>(null);
  const [generatedIndices, setGeneratedIndices] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (propNpcs && propItems && propWeapons && propArmor) return;
    let active = true;
    void fetchBootstrapData(campaignId)
      .then((res) => {
        if (!active || !res?.success || !res?.data) return;
        if (Array.isArray(res.data.npcs)) setFetchedNpcs(res.data.npcs);
        if (Array.isArray(res.data.allItems)) setFetchedItems(res.data.allItems);
        if (Array.isArray(res.data.allWeapons)) setFetchedWeapons(res.data.allWeapons);
        if (Array.isArray(res.data.allArmor)) setFetchedArmor(res.data.allArmor);
        if (Array.isArray(res.data.magicWeapons)) setFetchedMagicWeapons(res.data.magicWeapons);
        if (Array.isArray(res.data.magicArmor)) setFetchedMagicArmor(res.data.magicArmor);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [campaignId, propNpcs, propItems, propWeapons, propArmor]);

  const effectiveNpcs = propNpcs ?? fetchedNpcs;
  const effectiveItems = propItems ?? fetchedItems;
  const effectiveWeapons = propWeapons ?? fetchedWeapons;
  const effectiveArmor = propArmor ?? fetchedArmor;
  const effectiveMagicWeapons = propMagicWeapons ?? fetchedMagicWeapons;
  const effectiveMagicArmor = propMagicArmor ?? fetchedMagicArmor;

  const loadArchive = useCallback(async () => {
    setIsLoadingArchive(true);
    try {
      const res = await actions.getCampaignMapsAction(campaignId);
      if (res.success && Array.isArray(res.data)) {
        setArchiveMaps(res.data);
      }
    } finally {
      setIsLoadingArchive(false);
    }
  }, [campaignId]);

  useEffect(() => {
    if (pickerOpen) {
      void loadArchive();
    }
  }, [pickerOpen, loadArchive]);

  const handleOpenCreate = () => {
    setEditingMap(null);
    setStudioDraft({
      title: storyTitle ? `Mappa - ${storyTitle}` : undefined,
      prompt: defaultAiPrompt,
    });
    setStudioOpen(true);
  };

  const handleOpenEdit = (map: CampaignMap) => {
    setStudioDraft(null);
    setEditingMap(map);
    setStudioOpen(true);
  };

  const handleOpenSuggestionInStudio = (suggestion: StoryMapSuggestion) => {
    setEditingMap(null);
    setStudioDraft({
      title: suggestion.title,
      mapType: suggestion.mapType,
      complexity: suggestion.complexity,
      prompt: suggestion.prompt,
    });
    setStudioOpen(true);
  };

  const handleAnalyzeStoryForMaps = async () => {
    const sourceText = (storyText || defaultAiPrompt || '').trim();
    if (!sourceText) {
      toast({
        variant: 'destructive',
        title: 'Testo storia mancante',
        description: 'Scrivi o genera prima la storia per poter proporre le mappe adatte.',
      });
      return;
    }

    setIsAnalyzingStory(true);
    setGeneratedIndices(new Set());
    try {
      const knownEntities = buildCompactKnownEntities({
        npcs: effectiveNpcs,
        items: effectiveItems,
        weapons: effectiveWeapons,
        armor: effectiveArmor,
        magicWeapons: effectiveMagicWeapons,
        magicArmor: effectiveMagicArmor,
        hintText: sourceText,
      });

      const res = await actions.suggestStoryMapsAction({
        storyTitle: storyTitle || undefined,
        storyText: sourceText,
        campaignSetting: campaignSetting || undefined,
        knownEntities,
      });
      if (res.success && Array.isArray(res.data?.suggestions)) {
        setSuggestions(res.data.suggestions);
        toast({
          title: 'Analisi completata',
          description: `L'IA ha proposto ${res.data.suggestions.length} mappe per questa storia.`,
        });
      } else {
        throw new Error(res.error || 'Impossibile analizzare la storia.');
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore Analisi Mappe IA',
        description: err?.message || 'Riprova tra qualche istante.',
      });
    } finally {
      setIsAnalyzingStory(false);
    }
  };

  const handleGenerateSuggestedMapNow = async (
    suggestion: StoryMapSuggestion,
    idx: number
  ) => {
    setGeneratingSuggestionIdx(idx);
    try {
      const knownEntities = buildCompactKnownEntities({
        npcs: effectiveNpcs,
        items: effectiveItems,
        weapons: effectiveWeapons,
        armor: effectiveArmor,
        magicWeapons: effectiveMagicWeapons,
        magicArmor: effectiveMagicArmor,
        hintText: `${storyText || ''} ${suggestion.prompt}`,
      });

      const proceduralLayout = shouldUseProceduralDungeonLayout(
        suggestion.prompt,
        suggestion.mapType,
        false
      )
        ? generateProceduralDungeonLayout(suggestion.complexity, suggestion.prompt)
        : undefined;

      const genRes = await actions.generateMapAction({
        prompt: suggestion.prompt,
        mapType: suggestion.mapType,
        complexity: suggestion.complexity,
        mode: 'blueprint',
        proceduralLayout,
        knownEntities,
      });
      if (!genRes?.success || (!genRes?.data?.blueprint && !genRes?.data?.svgString)) {
        throw new Error(genRes?.error || 'Generazione mappa IA non riuscita.');
      }

      let project: SavedMapProjectData;
      let thumbnailDataUrl: string;

      if (genRes.data.blueprint) {
        const built = buildSavedProjectFromBlueprint(genRes.data.blueprint, {
          prompt: suggestion.prompt,
          mapType: suggestion.mapType,
          npcs: effectiveNpcs,
          items: effectiveItems,
          weapons: effectiveWeapons,
          armor: effectiveArmor,
          magicWeapons: effectiveMagicWeapons,
          magicArmor: effectiveMagicArmor,
        });
        project = built.project;
        thumbnailDataUrl = built.thumbnailDataUrl;
      } else {
        const svgRaster = await rasterizeSvgSuggestion(genRes.data.svgString);
        thumbnailDataUrl = svgRaster.thumbnailDataUrl;
        project = {
          version: 2,
          width: 1600,
          height: 1120,
          backgroundColor: '#efe2c3',
          visualStyle: 'parchment',
          layers: [
            {
              id: 'layer-terrain',
              name: 'Terreno & Sfondo',
              kind: 'terrain',
              visible: true,
              locked: false,
              opacity: 1,
              imageDataUrl: '',
            },
            {
              id: 'layer-water',
              name: 'Acqua & Fiumi',
              kind: 'water',
              visible: true,
              locked: false,
              opacity: 1,
              imageDataUrl: '',
            },
            {
              id: 'layer-structure',
              name: 'Mura & Strutture',
              kind: 'structure',
              visible: true,
              locked: false,
              opacity: 1,
              imageDataUrl: svgRaster.structureLayerDataUrl,
            },
            {
              id: 'layer-foliage',
              name: 'Vegetazione & Dettagli',
              kind: 'foliage',
              visible: true,
              locked: false,
              opacity: 1,
              imageDataUrl: '',
            },
            {
              id: 'layer-secrets',
              name: 'Segreti Master',
              kind: 'secrets',
              visible: true,
              locked: false,
              opacity: 1,
              imageDataUrl: svgRaster.secretsLayerDataUrl,
            },
          ],
          stamps: [],
          pins: [],
          grid: {
            type: 'square',
            size: 48,
            color: '#1e293b',
            opacity: 0.25,
            metersPerCell: 1.5,
          },
          fogEnabled: false,
          fogDataUrl: null,
          prompt: suggestion.prompt,
          mapType: suggestion.mapType,
        };
      }

      const saveRes = await actions.saveCampaignMapAction({
        campaignId,
        sessionId: sessionId !== undefined ? sessionId : undefined,
        title: suggestion.title.trim() || 'Mappa della Storia',
        category: suggestion.mapType,
        width: 1600,
        height: 1120,
        projectData: JSON.stringify(project),
        thumbnailDataUrl,
      });

      if (!saveRes?.success || !saveRes?.data) {
        throw new Error(saveRes?.error || 'Errore nel salvataggio della mappa generata.');
      }

      onMapsChange([saveRes.data, ...maps.filter((m) => m.id !== saveRes.data.id)]);
      setGeneratedIndices((prev) => new Set(prev).add(idx));
      onRefreshParent?.();
      toast({
        title: 'Mappa generata e collegata',
        description: `"${saveRes.data.title}" è pronta! Clicca "Studio" per aggiungere PNG, scrigni o note.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore generazione mappa',
        description: err?.message || 'Impossibile creare la mappa.',
      });
    } finally {
      setGeneratingSuggestionIdx(null);
    }
  };

  const handleMapSavedInStudio = (savedMap: CampaignMap) => {
    const exists = maps.some((m) => m.id === savedMap.id);
    const updated = exists
      ? maps.map((m) => (m.id === savedMap.id ? savedMap : m))
      : [savedMap, ...maps];
    onMapsChange(updated);
    setEditingMap(savedMap);
    onRefreshParent?.();
  };

  const handleLinkExisting = async (map: CampaignMap) => {
    if (sessionId) {
      const res = await actions.linkCampaignMapToSessionAction(map.id, sessionId);
      if (!res.success) {
        toast({
          variant: 'destructive',
          title: 'Errore collegamento',
          description: res.error || 'Impossibile collegare la mappa.',
        });
        return;
      }
    }
    if (!maps.some((m) => m.id === map.id)) {
      onMapsChange([{ ...map, sessionId: sessionId || null }, ...maps]);
    }
    setPickerOpen(false);
    onRefreshParent?.();
    toast({ title: 'Mappa collegata alla storia' });
  };

  const handleUnlink = async (mapId: string) => {
    if (sessionId) {
      const res = await actions.linkCampaignMapToSessionAction(mapId, null);
      if (!res.success) {
        toast({
          variant: 'destructive',
          title: 'Errore',
          description: res.error || 'Impossibile scollegare la mappa.',
        });
        return;
      }
    }
    onMapsChange(maps.filter((m) => m.id !== mapId));
    onRefreshParent?.();
    toast({ title: 'Mappa scollegata dalla storia' });
  };

  const attachedIds = new Set(maps.map((m) => m.id));
  const availableToLink = archiveMaps.filter((m) => !attachedIds.has(m.id));
  const hasStoryToAnalyze = Boolean((storyText || defaultAiPrompt || '').trim());

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapIcon className="w-4 h-4 text-primary shrink-0" />
          <h4 className="text-sm font-semibold text-foreground">
            Mappe della Storia ({maps.length})
          </h4>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {hasStoryToAnalyze && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isAnalyzingStory}
              className="h-8 text-xs gap-1.5 whitespace-nowrap border border-primary/40 bg-primary/10 text-primary hover:bg-primary/20"
              onClick={() => void handleAnalyzeStoryForMaps()}
            >
              {isAnalyzingStory ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isAnalyzingStory ? 'Analisi storia...' : 'Proponi Mappe con IA'}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5 whitespace-nowrap"
            onClick={() => setPickerOpen(true)}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Archivio
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 text-xs gap-1.5 whitespace-nowrap"
            onClick={handleOpenCreate}
          >
            <Plus className="w-3.5 h-3.5" />
            Crea Mappa
          </Button>
        </div>
      </div>

      {/* Proposte Mappe generate dall'IA analizzando la storia */}
      {suggestions.length > 0 && (
        <div className="rounded-xl border border-primary/35 bg-primary/5 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Wand2 className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-semibold text-foreground">
                Mappe Proposte dall&apos;IA per questa Storia ({suggestions.length})
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-muted-foreground"
              onClick={() => setSuggestions([])}
              title="Chiudi proposte"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {suggestions.map((sug, idx) => {
              const isDone = generatedIndices.has(idx);
              const isBusy = generatingSuggestionIdx === idx;
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-border/80 bg-card/85 p-2.5 space-y-2 flex flex-col justify-between"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Input
                        value={sug.title}
                        onChange={(e) =>
                          setSuggestions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, title: e.target.value } : item
                            )
                          )
                        }
                        className="h-7 text-xs font-semibold bg-background/70"
                      />
                      <div className="flex items-center gap-1 shrink-0">
                        <Badge variant="secondary" className="text-[10px]">
                          {sug.mapType}
                        </Badge>
                        <Badge variant="outline" className="text-[10px]">
                          {sug.complexity}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-snug">
                      {sug.reason}
                    </p>
                    <Textarea
                      value={sug.prompt}
                      onChange={(e) =>
                        setSuggestions((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, prompt: e.target.value } : item
                          )
                        )
                      }
                      rows={2}
                      className="text-[11px] bg-background/70 resize-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-[11px] gap-1"
                      onClick={() => handleOpenSuggestionInStudio(sug)}
                    >
                      <Pencil className="w-3 h-3" /> Personalizza in Studio
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={generatingSuggestionIdx !== null}
                      variant={isDone ? 'secondary' : 'default'}
                      className="h-7 text-[11px] gap-1"
                      onClick={() => void handleGenerateSuggestedMapNow(sug, idx)}
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : isDone ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Wand2 className="w-3 h-3" />
                      )}
                      {isBusy ? 'Generazione...' : isDone ? 'Rigenera' : 'Genera Subito'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {maps.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/70 bg-background/40 p-4 text-center text-xs text-muted-foreground">
          Nessuna mappa collegata a questa storia. Usa{' '}
          {hasStoryToAnalyze ? (
            <>
              <strong>Proponi Mappe con IA</strong> oppure{' '}
            </>
          ) : null}
          <strong>Crea Mappa</strong> per disegnarla o generarla, oppure collegala dall&apos;archivio.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {maps.map((m) => (
            <div
              key={m.id}
              className="rounded-lg border border-border/70 bg-card/70 overflow-hidden flex flex-col"
            >
              <div className="relative h-32 bg-slate-950 flex items-center justify-center overflow-hidden">
                {m.thumbnailDataUrl ? (
                  <img
                    src={m.thumbnailDataUrl}
                    alt={m.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <MapIcon className="w-8 h-8 text-muted-foreground/40" />
                )}
                <Badge variant="secondary" className="absolute top-2 left-2 text-[10px]">
                  {m.category}
                </Badge>
              </div>
              <div className="p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{m.title}</p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {m.width}×{m.height} px
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs gap-1"
                    onClick={() => handleOpenEdit(m)}
                  >
                    <Pencil className="w-3 h-3" />
                    Studio
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => void handleUnlink(m.id)}
                    title="Scollega dalla storia"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dialog Studio Mappe Integrato */}
      <Dialog open={studioOpen} onOpenChange={setStudioOpen}>
        <DialogContent className="max-w-[96vw] w-full max-h-[94vh] overflow-y-auto p-3 sm:p-5">
          <DialogHeader className="pb-2">
            <DialogTitle className="text-base sm:text-lg flex items-center gap-2">
              <MapIcon className="w-4 h-4 text-primary" />
              {editingMap ? `Modifica Mappa: ${editingMap.title}` : studioDraft?.title || 'Nuova Mappa per la Storia'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Genera con IA o disegna a mano: al salvataggio la mappa resterà collegata a questa storia.
            </DialogDescription>
          </DialogHeader>
          <MapGenerator
            campaignId={campaignId}
            sessionId={sessionId ?? null}
            initialMap={editingMap}
            initialAiPrompt={!editingMap ? studioDraft?.prompt || defaultAiPrompt : undefined}
            initialTitle={!editingMap ? studioDraft?.title : undefined}
            initialMapType={!editingMap ? studioDraft?.mapType : undefined}
            initialComplexity={!editingMap ? studioDraft?.complexity : undefined}
            npcs={effectiveNpcs}
            items={effectiveItems}
            weapons={effectiveWeapons}
            armor={effectiveArmor}
            magicWeapons={effectiveMagicWeapons}
            magicArmor={effectiveMagicArmor}
            embedded
            onMapSaved={handleMapSavedInStudio}
          />
        </DialogContent>
      </Dialog>

      {/* Dialog Scelta Mappa dall'Archivio */}
      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-w-2xl max-h-[82vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Collega Mappa dall&apos;Archivio</DialogTitle>
            <DialogDescription>
              Seleziona una mappa già esistente della campagna per associarla a questa storia.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto py-2">
            {isLoadingArchive ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : availableToLink.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Nessun&apos;altra mappa disponibile in archivio. Usa &quot;Crea Mappa&quot; per crearne una nuova.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {availableToLink.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-lg border border-border/70 bg-background/50 overflow-hidden flex flex-col"
                  >
                    <div className="relative h-28 bg-slate-950 flex items-center justify-center overflow-hidden">
                      {m.thumbnailDataUrl ? (
                        <img
                          src={m.thumbnailDataUrl}
                          alt={m.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <MapIcon className="w-7 h-7 text-muted-foreground/40" />
                      )}
                      <Badge variant="secondary" className="absolute top-2 left-2 text-[10px]">
                        {m.category}
                      </Badge>
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{m.title}</p>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {m.width}×{m.height} px
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 text-xs shrink-0"
                        onClick={() => void handleLinkExisting(m)}
                      >
                        Collega
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
