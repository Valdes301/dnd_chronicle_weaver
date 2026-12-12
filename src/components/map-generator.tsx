'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eraser,
  FilePlus,
  FolderOpen,
  Hand,
  Loader2,
  Map as MapIcon,
  MapPin,
  Maximize,
  Paintbrush,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  Ruler,
  Save,
  Sparkles,
  Stamp,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import * as actions from '@/lib/platform/client-actions';
import { fetchBootstrapData } from '@/lib/platform/actions-adapter';
import type { Armor, CampaignMap, MagicItem, Npc, Weapon, WorldLocation } from '@/lib/types';
import { cn, safeJsonParse } from '@/lib/utils';
import { BRUSH_PRESETS } from './map-studio/brushes';
import { STAMP_PRESETS } from './map-studio/stamps';
import {
  buildCompactKnownEntities,
  generateProceduralDungeonLayout,
  renderAiBlueprintToStudioAssets,
  shouldUseProceduralDungeonLayout,
  splitMasterOnlySvg,
} from './map-studio/ai-blueprint-renderer';
import {
  MapCanvasWorkspace,
  type MapWorkspaceHandle,
} from './map-studio/canvas-workspace';
import {
  PinEntityPicker,
  type PickedPinEntity,
  type PinSourceTab,
  type DatabaseSubTab,
} from './map-studio/pin-entity-picker';
import {
  MapStudioSidebar,
  PIN_CATEGORY_META,
  STUDIO_TOOL_ITEMS,
  type StudioSidebarTab,
} from './map-studio/studio-sidebar';
import type {
  BrushConfig,
  GridSettings,
  MapLayerMeta,
  MapPin as StudioMapPin,
  MapStamp,
  MapTool,
  PinCategory,
  PinEntityType,
  SavedMapProjectData,
  StampKind,
  TabletSettings,
  VisualStyle,
} from './map-studio/types';

export interface MapGeneratorProps {
  campaignId?: string;
  sessionId?: string | null;
  initialMap?: CampaignMap | null;
  initialAiPrompt?: string;
  initialTitle?: string;
  initialMapType?: 'Dungeon' | 'Città' | 'Regionale';
  initialComplexity?: 'Semplice' | 'Dettagliata';
  npcs?: Npc[];
  items?: MagicItem[];
  weapons?: Weapon[];
  armor?: Armor[];
  magicWeapons?: MagicItem[];
  magicArmor?: MagicItem[];
  embedded?: boolean;
  onMapSaved?: (map: CampaignMap) => void;
}

const DEFAULT_LAYERS: MapLayerMeta[] = [
  { id: 'layer-terrain', name: 'Terreno & Sfondo', kind: 'terrain', visible: true, locked: false, opacity: 1 },
  { id: 'layer-water', name: 'Acqua & Fiumi', kind: 'water', visible: true, locked: false, opacity: 1 },
  { id: 'layer-structure', name: 'Mura & Strutture', kind: 'structure', visible: true, locked: false, opacity: 1 },
  { id: 'layer-foliage', name: 'Vegetazione & Dettagli', kind: 'foliage', visible: true, locked: false, opacity: 1 },
  { id: 'layer-secrets', name: 'Segreti Master', kind: 'secrets', visible: true, locked: false, opacity: 1 },
];

const CANVAS_DIMENSIONS = [
  { id: 'standard', label: 'Standard 1600×1120', width: 1600, height: 1120 },
  { id: 'hd', label: 'Ampia HD 2000×1400', width: 2000, height: 1400 },
  { id: 'vertical', label: 'Verticale 1400×1800', width: 1400, height: 1800 },
];

const QUICK_CANVAS_TOOLS: Array<{
  id: MapTool;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'brush', label: 'Pennello', icon: Paintbrush },
  { id: 'eraser', label: 'Gomma', icon: Eraser },
  { id: 'stamp', label: 'Timbri', icon: Stamp },
  { id: 'pin', label: 'Segnalino', icon: MapPin },
  { id: 'ruler', label: 'Righello', icon: Ruler },
  { id: 'pan', label: 'Sposta', icon: Hand },
];

export function MapGenerator({
  campaignId,
  sessionId,
  initialMap,
  initialAiPrompt,
  initialTitle,
  initialMapType,
  initialComplexity,
  npcs: propNpcs,
  items: propItems,
  weapons: propWeapons,
  armor: propArmor,
  magicWeapons: propMagicWeapons,
  magicArmor: propMagicArmor,
  embedded = false,
  onMapSaved,
}: MapGeneratorProps) {
  const { toast } = useToast();
  const workspaceRef = useRef<MapWorkspaceHandle>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const sketchInputRef = useRef<HTMLInputElement>(null);
  const loadedInitialIdRef = useRef<string | null>(null);

  // Project metadata & persistence
  const [currentMapId, setCurrentMapId] = useState<string | null>(initialMap?.id || null);
  const [mapTitle, setMapTitle] = useState<string>(
    initialMap?.title || initialTitle || 'Mappa Senza Titolo'
  );
  const [mapCategory, setMapCategory] = useState<string>(
    initialMap?.category || initialMapType || 'Dungeon'
  );
  const [canvasSize, setCanvasSize] = useState<{ width: number; height: number }>({
    width: initialMap?.width || 1600,
    height: initialMap?.height || 1120,
  });
  const [backgroundColor, setBackgroundColor] = useState<string>('#efe2c3');
  const [visualStyle, setVisualStyle] = useState<VisualStyle>('parchment');
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [savedMaps, setSavedMaps] = useState<CampaignMap[]>([]);
  const [isArchiveOpen, setIsArchiveOpen] = useState<boolean>(false);
  const [isLoadingArchive, setIsLoadingArchive] = useState<boolean>(false);

  // Expandable Right Sidebar: visible & floating by default on desktop (lg+), slide-over Sheet on mobile
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState<boolean>(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const [studioTab, setStudioTab] = useState<StudioSidebarTab>('disegna');
  const [touchPageScrollMode, setTouchPageScrollMode] = useState<boolean>(false);

  // Tools, Brushes & Graphic Tablet
  const [tool, setTool] = useState<MapTool>('brush');
  const [brush, setBrush] = useState<BrushConfig>(() => {
    const first = BRUSH_PRESETS[0];
    return {
      id: first.id,
      size: first.defaultSize,
      opacity: first.defaultOpacity,
      hardness: 0.7,
      spacing: first.defaultSpacing,
      scatter: first.defaultScatter,
      jitterSize: 0.25,
      jitterRotation: true,
      color: first.defaultColor,
      secondaryColor: first.defaultSecondary,
    };
  });

  const [tablet, setTablet] = useState<TabletSettings>({
    pressureSize: true,
    pressureOpacity: true,
    pressureCurve: 'soft',
    tiltDynamics: true,
    smoothing: 0.35,
    palmRejection: false,
    minSizeRatio: 0.22,
  });
  const [pointerTelemetry, setPointerTelemetry] = useState<{
    pointerType: string;
    pressure: number;
    x: number;
    y: number;
  }>({ pointerType: 'mouse', pressure: 0, x: 0, y: 0 });

  // Layers
  const [layers, setLayers] = useState<MapLayerMeta[]>(DEFAULT_LAYERS);
  const [activeLayerId, setActiveLayerId] = useState<string>('layer-terrain');

  // Stamps & Text Labels
  const [activeStampKind, setActiveStampKind] = useState<StampKind>('tree-oak');
  const [stampScale, setStampScale] = useState<number>(1.0);
  const [stampRotation, setStampRotation] = useState<number>(0);
  const [stampOpacity, setStampOpacity] = useState<number>(1);
  const [stampColor, setStampColor] = useState<string>('#2d5c2a');
  const [stamps, setStamps] = useState<MapStamp[]>([]);
  const [selectedStampId, setSelectedStampId] = useState<string | null>(null);

  // Text label / popup note modal
  const [textModalOpen, setTextModalOpen] = useState<boolean>(false);
  const [textMode, setTextMode] = useState<'label' | 'note'>('label');
  const [pendingTextCoord, setPendingTextCoord] = useState<{ x: number; y: number } | null>(null);
  const [textLabelValue, setTextLabelValue] = useState<string>('');
  const [textNoteContent, setTextNoteContent] = useState<string>('');
  const [textFontSize, setTextFontSize] = useState<number>(28);
  const [textColor, setTextColor] = useState<string>('#f8fafc');
  const [textMasterOnly, setTextMasterOnly] = useState<boolean>(false);

  // Pins & Notes
  const [pins, setPins] = useState<StudioMapPin[]>([]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState<boolean>(false);
  const [pendingPinCoord, setPendingPinCoord] = useState<{ x: number; y: number } | null>(null);
  const [pinTitleInput, setPinTitleInput] = useState<string>('');
  const [pinContentInput, setPinContentInput] = useState<string>('');
  const [pinCategoryInput, setPinCategoryInput] = useState<PinCategory>('room');
  const [pinMasterOnlyInput, setPinMasterOnlyInput] = useState<boolean>(false);
  const [pinImageUrlInput, setPinImageUrlInput] = useState<string | null>(null);
  const [pinEntityTypeInput, setPinEntityTypeInput] = useState<PinEntityType | undefined>(undefined);
  const [pinEntityIdInput, setPinEntityIdInput] = useState<string | null>(null);
  const [pinEntityMetaInput, setPinEntityMetaInput] = useState<string | null>(null);
  const [pinSourceTab, setPinSourceTab] = useState<PinSourceTab>('database');
  const [activeDatabaseSubTab, setActiveDatabaseSubTab] = useState<DatabaseSubTab>('npc');

  // Campaign entities for PinEntityPicker (fallback fetch + immediate local creation cache)
  const [fetchedNpcs, setFetchedNpcs] = useState<Npc[]>([]);
  const [fetchedItems, setFetchedItems] = useState<MagicItem[]>([]);
  const [fetchedWeapons, setFetchedWeapons] = useState<Weapon[]>([]);
  const [fetchedArmor, setFetchedArmor] = useState<Armor[]>([]);
  const [fetchedMagicWeapons, setFetchedMagicWeapons] = useState<MagicItem[]>([]);
  const [fetchedMagicArmor, setFetchedMagicArmor] = useState<MagicItem[]>([]);
  const [extraCreatedNpcs, setExtraCreatedNpcs] = useState<Npc[]>([]);
  const [extraCreatedMagicItems, setExtraCreatedMagicItems] = useState<MagicItem[]>([]);

  // Grid & Fog & View
  const [grid, setGrid] = useState<GridSettings>({
    type: 'square',
    size: 48,
    color: '#1e293b',
    opacity: 0.25,
    metersPerCell: 1.5,
  });
  const [fogEnabled, setFogEnabled] = useState<boolean>(false);
  const [playerPreviewMode, setPlayerPreviewMode] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(embedded ? 0.52 : 0.62);
  const [historyState, setHistoryState] = useState<{ canUndo: boolean; canRedo: boolean }>({
    canUndo: false,
    canRedo: false,
  });

  // New map dialog
  const [newMapDialogOpen, setNewMapDialogOpen] = useState<boolean>(false);
  const [newMapPresetSize, setNewMapPresetSize] = useState<string>('standard');
  const [newMapBaseStyle, setNewMapBaseStyle] = useState<VisualStyle>('parchment');

  // Immediate AI Quick Panel (expanded by default when starting fresh)
  const [aiPanelExpanded, setAiPanelExpanded] = useState<boolean>(!initialMap);
  const [aiPrompt, setAiPrompt] = useState<string>(initialAiPrompt || '');
  const [aiMapType, setAiMapType] = useState<'Dungeon' | 'Città' | 'Regionale'>(
    initialMapType || 'Dungeon'
  );
  const [aiComplexity, setAiComplexity] = useState<'Semplice' | 'Dettagliata'>(
    initialComplexity || 'Dettagliata'
  );
  const [aiOutputMode, setAiOutputMode] = useState<'blueprint' | 'svg'>('blueprint');
  const [aiSketchDataUri, setAiSketchDataUri] = useState<string | null>(null);
  const [aiTargetLayerId] = useState<string>('layer-structure');
  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);
  const [lastAiSvg, setLastAiSvg] = useState<string | null>(null);
  const [worldLocations, setWorldLocations] = useState<WorldLocation[]>([]);

  const isMobileViewport = () =>
    typeof window !== 'undefined' && window.innerWidth < 1024;

  const toggleStudioSidebar = (targetTab?: StudioSidebarTab) => {
    if (targetTab) {
      setStudioTab(targetTab);
    }
    if (isMobileViewport()) {
      setMobileSidebarOpen((prev) => (targetTab ? true : !prev));
    } else {
      setDesktopSidebarOpen((prev) => (targetTab ? true : !prev));
    }
  };

  useEffect(() => {
    if (initialAiPrompt) {
      setAiPrompt(initialAiPrompt);
    }
  }, [initialAiPrompt]);

  useEffect(() => {
    if (!initialMap && initialTitle) {
      setMapTitle(initialTitle);
    }
  }, [initialMap, initialTitle]);

  useEffect(() => {
    if (!initialMap && initialMapType) {
      setAiMapType(initialMapType);
      setMapCategory(initialMapType);
    }
  }, [initialMap, initialMapType]);

  useEffect(() => {
    if (!initialMap && initialComplexity) {
      setAiComplexity(initialComplexity);
    }
  }, [initialMap, initialComplexity]);

  // Load saved maps & world locations & fallback campaign entities
  const refreshSavedMaps = useCallback(async () => {
    setIsLoadingArchive(true);
    try {
      const res = await actions.getCampaignMapsAction(campaignId);
      if (res.success && Array.isArray(res.data)) {
        setSavedMaps(res.data);
      }
    } finally {
      setIsLoadingArchive(false);
    }
  }, [campaignId]);

  const loadCampaignEntities = useCallback(async () => {
    if (propNpcs && propItems && propWeapons && propArmor) return;
    try {
      const res = await fetchBootstrapData(campaignId);
      if (res?.success && res?.data) {
        if (Array.isArray(res.data.npcs)) setFetchedNpcs(res.data.npcs);
        if (Array.isArray(res.data.allItems)) setFetchedItems(res.data.allItems);
        if (Array.isArray(res.data.allWeapons)) setFetchedWeapons(res.data.allWeapons);
        if (Array.isArray(res.data.allArmor)) setFetchedArmor(res.data.allArmor);
        if (Array.isArray(res.data.magicWeapons)) setFetchedMagicWeapons(res.data.magicWeapons);
        if (Array.isArray(res.data.magicArmor)) setFetchedMagicArmor(res.data.magicArmor);
      }
    } catch {
      // ignore fallback errors
    }
  }, [campaignId, propNpcs, propItems, propWeapons, propArmor]);

  useEffect(() => {
    void refreshSavedMaps();
    void loadCampaignEntities();
    const loadLocs = async () => {
      const res = await actions.getAllWorldLocationsAction(campaignId);
      if (res.success && Array.isArray(res.data)) {
        setWorldLocations(res.data);
      }
    };
    void loadLocs();
  }, [campaignId, refreshSavedMaps, loadCampaignEntities]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onRefresh = () => {
      void loadCampaignEntities();
    };
    window.addEventListener('dnd-bootstrap-reload', onRefresh);
    window.addEventListener('dnd-data-updated', onRefresh);
    return () => {
      window.removeEventListener('dnd-bootstrap-reload', onRefresh);
      window.removeEventListener('dnd-data-updated', onRefresh);
    };
  }, [loadCampaignEntities]);

  const effectiveNpcs = useMemo(() => {
    const base = propNpcs ?? fetchedNpcs;
    if (extraCreatedNpcs.length === 0) return base;
    const map = new Map<string, Npc>();
    for (const n of extraCreatedNpcs) map.set(n.id, n);
    for (const n of base) if (!map.has(n.id)) map.set(n.id, n);
    return Array.from(map.values());
  }, [propNpcs, fetchedNpcs, extraCreatedNpcs]);

  const effectiveItems = useMemo(() => {
    const base = propItems ?? fetchedItems;
    if (extraCreatedMagicItems.length === 0) return base;
    const map = new Map<string, MagicItem>();
    for (const item of extraCreatedMagicItems) {
      map.set(item.id || item.name, item);
    }
    for (const item of base) {
      const k = item.id || item.name;
      if (!map.has(k)) map.set(k, item);
    }
    return Array.from(map.values());
  }, [propItems, fetchedItems, extraCreatedMagicItems]);

  const effectiveWeapons = propWeapons ?? fetchedWeapons;
  const effectiveArmor = propArmor ?? fetchedArmor;
  const effectiveMagicWeapons = propMagicWeapons ?? fetchedMagicWeapons;
  const effectiveMagicArmor = propMagicArmor ?? fetchedMagicArmor;

  // Delete selected stamp/pin with Delete/Backspace key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedStampId) {
          e.preventDefault();
          setStamps((prev) => prev.filter((s) => s.id !== selectedStampId));
          setSelectedStampId(null);
          setIsDirty(true);
        } else if (selectedPinId) {
          e.preventDefault();
          setPins((prev) => prev.filter((p) => p.id !== selectedPinId));
          setSelectedPinId(null);
          setIsDirty(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedStampId, selectedPinId]);

  const activeLayer = useMemo(
    () => layers.find((l) => l.id === activeLayerId) || layers[0],
    [layers, activeLayerId]
  );

  const selectStampPreset = (kind: StampKind) => {
    const preset = STAMP_PRESETS.find((s) => s.kind === kind);
    if (!preset) return;
    setActiveStampKind(kind);
    setStampScale(preset.defaultScale);
    setStampColor(preset.defaultColor);
    setTool('stamp');
    setTouchPageScrollMode(false);
  };

  // Layer actions
  const handleAddLayer = () => {
    const id = `layer-${Date.now()}`;
    const newLayer: MapLayerMeta = {
      id,
      name: `Livello ${layers.length + 1}`,
      kind: 'custom',
      visible: true,
      locked: false,
      opacity: 1,
    };
    setLayers((prev) => [...prev, newLayer]);
    setActiveLayerId(id);
    workspaceRef.current?.addLayerBuffer(id);
    setIsDirty(true);
  };

  const handleToggleLayerVisibility = (id: string) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
    setIsDirty(true);
  };

  const handleToggleLayerLock = (id: string) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, locked: !l.locked } : l)));
  };

  const handleLayerOpacity = (id: string, opacity: number) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, opacity } : l)));
    setIsDirty(true);
  };

  const handleMoveLayer = (id: string, dir: 'up' | 'down') => {
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      if (idx === -1) return prev;
      const target = dir === 'up' ? idx + 1 : idx - 1;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    setIsDirty(true);
  };

  const handleDeleteLayer = (id: string) => {
    if (layers.length <= 1) {
      toast({ variant: 'destructive', title: 'Impossibile eliminare', description: 'Serve almeno un livello attivo.' });
      return;
    }
    const next = layers.filter((l) => l.id !== id);
    setLayers(next);
    setStamps((prev) => prev.filter((s) => s.layerId !== id));
    if (activeLayerId === id) {
      setActiveLayerId(next[0].id);
    }
    workspaceRef.current?.removeLayerBuffer(id);
    setIsDirty(true);
  };

  // Pin & Text handlers
  const handlePlacePinRequest = (
    x: number,
    y: number,
    presetTab: PinSourceTab | DatabaseSubTab | 'free' = 'database'
  ) => {
    setMobileSidebarOpen(false);
    setPendingPinCoord({ x, y });
    const nextNum = pins.length > 0 ? Math.max(...pins.map((p) => p.number)) + 1 : 1;

    if (presetTab === 'treasure') {
      setPinSourceTab('treasure');
      setPinTitleInput(`Scrigno #${nextNum}`);
      setPinCategoryInput('treasure');
    } else if (presetTab === 'note') {
      setPinSourceTab('note');
      setPinTitleInput(`Nota #${nextNum}`);
      setPinCategoryInput('note');
    } else if (
      presetTab === 'npc' ||
      presetTab === 'item' ||
      presetTab === 'weapon' ||
      presetTab === 'armor'
    ) {
      setPinSourceTab('database');
      setActiveDatabaseSubTab(presetTab);
      setPinCategoryInput(presetTab);
      const labels: Record<DatabaseSubTab, string> = {
        npc: `PNG #${nextNum}`,
        item: `Oggetto #${nextNum}`,
        weapon: `Arma #${nextNum}`,
        armor: `Armatura #${nextNum}`,
      };
      setPinTitleInput(labels[presetTab]);
    } else {
      setPinSourceTab('database');
      setPinTitleInput(`Segnalino #${nextNum}`);
      setPinCategoryInput(activeDatabaseSubTab);
    }
    setPinContentInput('');
    setPinImageUrlInput(null);
    setPinEntityTypeInput(undefined);
    setPinEntityIdInput(null);
    setPinEntityMetaInput(null);
    setPinMasterOnlyInput(activeLayer?.kind === 'secrets');
    setPinModalOpen(true);
  };

  const handleSelectPinEntity = (picked: PickedPinEntity) => {
    setPinTitleInput(picked.title);
    setPinContentInput(picked.content);
    setPinCategoryInput(picked.category);
    setPinImageUrlInput(picked.imageUrl || null);
    setPinEntityTypeInput(picked.entityType);
    setPinEntityIdInput(picked.entityId || null);
    setPinEntityMetaInput(picked.entityMeta || null);
  };

  const handlePickAndCloseEntity = (picked: PickedPinEntity) => {
    const coord = pendingPinCoord || { x: canvasSize.width / 2, y: canvasSize.height / 2 };
    const nextNum = pins.length > 0 ? Math.max(...pins.map((p) => p.number)) + 1 : 1;
    const newPin: StudioMapPin = {
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      number: nextNum,
      title: picked.title.trim() || `Area ${nextNum}`,
      content: picked.content.trim(),
      x: coord.x,
      y: coord.y,
      category: picked.category,
      masterOnly: activeLayer?.kind === 'secrets',
      imageUrl: picked.imageUrl || null,
      entityType: picked.entityType,
      entityId: picked.entityId || null,
      entityMeta: picked.entityMeta || null,
    };
    setPins((prev) => [...prev, newPin]);
    setSelectedPinId(newPin.id);
    setPinModalOpen(false);
    setPendingPinCoord(null);
    setTool('pan');
    setIsDirty(true);
    toast({
      title: 'Segnalino posizionato',
      description: `"${newPin.title}" aggiunto alla mappa.`,
    });
  };

  const handleConfirmPin = () => {
    if (!pendingPinCoord) return;
    const nextNum = pins.length > 0 ? Math.max(...pins.map((p) => p.number)) + 1 : 1;
    const newPin: StudioMapPin = {
      id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      number: nextNum,
      title: pinTitleInput.trim() || `Area ${nextNum}`,
      content: pinContentInput.trim(),
      x: pendingPinCoord.x,
      y: pendingPinCoord.y,
      category: pinCategoryInput,
      masterOnly: pinMasterOnlyInput,
      imageUrl: pinImageUrlInput || null,
      entityType: pinEntityTypeInput,
      entityId: pinEntityIdInput || null,
      entityMeta: pinEntityMetaInput || null,
    };
    setPins((prev) => [...prev, newPin]);
    setSelectedPinId(newPin.id);
    setPinModalOpen(false);
    setPendingPinCoord(null);
    setTool('pan');
    setIsDirty(true);
  };

  const handlePlaceTextRequest = (x: number, y: number) => {
    setPendingTextCoord({ x, y });
    setTextMode('label');
    setTextLabelValue('');
    setTextNoteContent('');
    setTextFontSize(28);
    setTextColor(visualStyle === 'parchment' ? '#291d0e' : '#f8fafc');
    setTextMasterOnly(activeLayer?.kind === 'secrets');
    setTextModalOpen(true);
  };

  const handleConfirmText = () => {
    if (!pendingTextCoord) {
      setTextModalOpen(false);
      return;
    }
    if (textMode === 'note') {
      const nextNum = pins.length > 0 ? Math.max(...pins.map((p) => p.number)) + 1 : 1;
      const title = textLabelValue.trim() || `Nota #${nextNum}`;
      const content = textNoteContent.trim() || textLabelValue.trim();
      if (!title && !content) {
        setTextModalOpen(false);
        return;
      }
      const newPin: StudioMapPin = {
        id: `pin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        number: nextNum,
        title,
        content,
        x: pendingTextCoord.x,
        y: pendingTextCoord.y,
        category: 'note',
        masterOnly: textMasterOnly,
      };
      setPins((prev) => [...prev, newPin]);
      setSelectedPinId(newPin.id);
      setTextModalOpen(false);
      setPendingTextCoord(null);
      setIsDirty(true);
      return;
    }

    if (!textLabelValue.trim()) {
      setTextModalOpen(false);
      return;
    }
    const newStamp: MapStamp = {
      id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      kind: 'text-label',
      layerId: activeLayerId,
      x: pendingTextCoord.x,
      y: pendingTextCoord.y,
      scale: 1,
      rotation: 0,
      opacity: 1,
      color: textColor,
      label: textLabelValue.trim(),
      fontSize: textFontSize,
      masterOnly: textMasterOnly,
    };
    setStamps((prev) => [...prev, newStamp]);
    setSelectedStampId(newStamp.id);
    setTextModalOpen(false);
    setPendingTextCoord(null);
    setIsDirty(true);
  };

  // Persistence: Save / Load / Delete / Duplicate
  const applySavedMapToWorkspace = useCallback(async (mapItem: CampaignMap, silent = false) => {
    const parsed = safeJsonParse<SavedMapProjectData | null>(mapItem.projectData, null);
    if (!parsed) {
      if (!silent) {
        toast({
          variant: 'destructive',
          title: 'Dati non validi',
          description: 'Il progetto della mappa risulta corrotto.',
        });
      }
      return;
    }
    setCurrentMapId(mapItem.id);
    setMapTitle(mapItem.title);
    setMapCategory(mapItem.category || 'Dungeon');
    setCanvasSize({
      width: parsed.width || mapItem.width || 1600,
      height: parsed.height || mapItem.height || 1120,
    });
    setBackgroundColor(parsed.backgroundColor || '#efe2c3');
    setVisualStyle(parsed.visualStyle || 'parchment');
    const restoredLayers: MapLayerMeta[] =
      Array.isArray(parsed.layers) && parsed.layers.length > 0
        ? parsed.layers.map(({ imageDataUrl: _img, ...meta }) => meta)
        : DEFAULT_LAYERS;
    setLayers(restoredLayers);
    setActiveLayerId(restoredLayers[0].id);
    setStamps(Array.isArray(parsed.stamps) ? parsed.stamps : []);
    setPins(Array.isArray(parsed.pins) ? parsed.pins : []);
    if (parsed.grid) setGrid(parsed.grid);
    setFogEnabled(Boolean(parsed.fogEnabled));
    setSelectedStampId(null);
    setSelectedPinId(null);
    if (parsed.prompt) setAiPrompt(parsed.prompt);

    setTimeout(async () => {
      await workspaceRef.current?.loadProject(parsed);
      setIsDirty(false);
    }, 45);

    setIsArchiveOpen(false);
    if (!silent) {
      toast({ title: 'Mappa caricata', description: `"${mapItem.title}" pronta per la modifica.` });
    }
  }, [toast]);

  useEffect(() => {
    if (initialMap && loadedInitialIdRef.current !== initialMap.id) {
      loadedInitialIdRef.current = initialMap.id;
      setAiPanelExpanded(false);
      void applySavedMapToWorkspace(initialMap, true);
    }
  }, [initialMap, applySavedMapToWorkspace]);

  const handleSaveMap = async (asCopy = false) => {
    if (!workspaceRef.current) return;
    setIsSaving(true);
    try {
      const serialized = workspaceRef.current.serializeProject();
      serialized.prompt = aiPrompt.trim() || undefined;
      serialized.mapType = aiMapType;
      const thumb = workspaceRef.current.exportThumbnailDataUrl();
      const payload = {
        id: asCopy ? undefined : currentMapId || undefined,
        campaignId: campaignId || 'global',
        sessionId: sessionId !== undefined ? sessionId : undefined,
        title: asCopy ? `${mapTitle} (Copia)` : mapTitle.trim() || 'Mappa Senza Titolo',
        category: mapCategory,
        width: canvasSize.width,
        height: canvasSize.height,
        projectData: JSON.stringify(serialized),
        thumbnailDataUrl: thumb,
      };
      const res = await actions.saveCampaignMapAction(payload);
      if (res.success && res.data) {
        setCurrentMapId(res.data.id);
        if (asCopy) setMapTitle(res.data.title);
        setIsDirty(false);
        await refreshSavedMaps();
        onMapSaved?.(res.data);
        toast({
          title: 'Mappa salvata',
          description: sessionId
            ? `"${res.data.title}" salvata e collegata alla storia.`
            : `"${res.data.title}" salvata nell'archivio campagna.`,
        });
      } else {
        throw new Error(res.error || 'Errore durante il salvataggio della mappa.');
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Errore salvataggio', description: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleLoadSavedMap = async (mapItem: CampaignMap) => {
    try {
      await applySavedMapToWorkspace(mapItem, false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Errore caricamento',
        description: err?.message || 'Impossibile aprire la mappa.',
      });
    }
  };

  const handleDeleteSavedMap = async (id: string) => {
    const res = await actions.deleteCampaignMapAction(id);
    if (res.success) {
      if (currentMapId === id) setCurrentMapId(null);
      await refreshSavedMaps();
      toast({ title: 'Mappa eliminata' });
    } else {
      toast({ variant: 'destructive', title: 'Errore', description: res.error || 'Impossibile eliminare.' });
    }
  };

  const handleCreateNewMap = async () => {
    const dim = CANVAS_DIMENSIONS.find((d) => d.id === newMapPresetSize) || CANVAS_DIMENSIONS[0];
    setCurrentMapId(null);
    setMapTitle('Nuova Mappa');
    setCanvasSize({ width: dim.width, height: dim.height });
    setVisualStyle(newMapBaseStyle);
    setBackgroundColor(
      newMapBaseStyle === 'parchment'
        ? '#efe2c3'
        : newMapBaseStyle === 'blueprint'
          ? '#0b2c4d'
          : newMapBaseStyle === 'night'
            ? '#111318'
            : '#f8fafc'
    );
    setLayers(DEFAULT_LAYERS);
    setActiveLayerId(DEFAULT_LAYERS[0].id);
    setStamps([]);
    setPins([]);
    setSelectedStampId(null);
    setSelectedPinId(null);
    setFogEnabled(false);
    setNewMapDialogOpen(false);
    setTimeout(async () => {
      await workspaceRef.current?.loadProject({
        width: dim.width,
        height: dim.height,
        layers: DEFAULT_LAYERS.map((l) => ({ ...l, imageDataUrl: '' })),
        fogDataUrl: null,
      });
      workspaceRef.current?.resetView();
      setZoom(0.65);
      setIsDirty(false);
    }, 40);
    toast({ title: 'Nuova tela creata', description: `${dim.width}×${dim.height} px` });
  };

  // Import image / SVG file onto active layer
  const handleImportImageToLayer = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !workspaceRef.current) return;
    if (activeLayer?.locked) {
      toast({ variant: 'destructive', title: 'Livello bloccato', description: 'Sblocca il livello attivo prima di importare.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const result = ev.target?.result as string;
      if (!result) return;
      try {
        if (file.type === 'image/svg+xml') {
          const text = await file.text();
          await workspaceRef.current?.drawSvgToLayer(activeLayerId, text);
        } else {
          await workspaceRef.current?.drawImageToLayer(activeLayerId, result, true);
        }
        setIsDirty(true);
        toast({ title: 'Immagine importata', description: `Applicata su "${activeLayer?.name || 'Livello'}".` });
      } catch (err: any) {
        toast({ variant: 'destructive', title: 'Errore importazione', description: err?.message });
      }
    };
    reader.readAsDataURL(file);
  };

  // Export PNG
  const handleExportPng = (options: { playerOnly?: boolean; scale?: number }) => {
    const dataUrl = workspaceRef.current?.exportPngDataUrl(options);
    if (!dataUrl) {
      toast({ variant: 'destructive', title: 'Errore esportazione', description: 'Impossibile generare il file PNG.' });
      return;
    }
    const link = document.createElement('a');
    const safeName = (mapTitle || 'mappa').toLowerCase().replace(/[^a-z0-9-_]+/gi, '-');
    link.download = `${safeName}${options.playerOnly ? '-giocatori' : '-master'}.png`;
    link.href = dataUrl;
    link.click();
    toast({
      title: 'Esportazione completata',
      description: options.playerOnly ? 'Esportata versione per i Giocatori (senza segreti).' : 'Esportata versione completa Master.',
    });
  };

  // Immediate AI Map Generator (Blueprint multi-layer + Procedural Dungeon + Real DB Pins + SVG fallback)
  const handleGenerateAiBase = async () => {
    if (!aiPrompt.trim() && !aiSketchDataUri) {
      toast({
        variant: 'destructive',
        title: 'Dati mancanti',
        description: 'Inserisci una descrizione o carica uno schizzo.',
      });
      return;
    }
    setIsGeneratingAi(true);
    try {
      const knownEntities = buildCompactKnownEntities({
        npcs: effectiveNpcs,
        items: effectiveItems,
        weapons: effectiveWeapons,
        armor: effectiveArmor,
        magicWeapons: effectiveMagicWeapons,
        magicArmor: effectiveMagicArmor,
        hintText: aiPrompt,
      });

      const proceduralLayout =
        aiOutputMode === 'blueprint' &&
        shouldUseProceduralDungeonLayout(aiPrompt, aiMapType, Boolean(aiSketchDataUri))
          ? generateProceduralDungeonLayout(aiComplexity, aiPrompt)
          : undefined;

      const res = await actions.generateMapAction({
        prompt: aiPrompt,
        photoDataUri: aiSketchDataUri || undefined,
        mapType: aiMapType,
        complexity: aiComplexity,
        mode: aiOutputMode,
        proceduralLayout,
        knownEntities,
      });

      if (!res?.success || (!res?.data?.blueprint && !res?.data?.svgString)) {
        throw new Error(res?.error || 'Generazione non riuscita.');
      }

      setMapCategory(aiMapType);
      if (mapTitle === 'Mappa Senza Titolo' || mapTitle === 'Nuova Mappa') {
        const bpTitle = res.data?.blueprint?.title?.trim();
        const shortTitle =
          bpTitle ||
          aiPrompt
            .trim()
            .replace(/^mappa di\s+/i, '')
            .split(/[.,;\n]/)[0]
            .trim()
            .slice(0, 42);
        if (shortTitle) setMapTitle(shortTitle);
      }

      if (res.data?.blueprint) {
        const manualPins = pins.filter((p) => !p.id.startsWith('ai-'));
        const nextPinNum = manualPins.length > 0 ? Math.max(...manualPins.map((p) => p.number)) + 1 : 1;
        const rendered = renderAiBlueprintToStudioAssets(res.data.blueprint, {
          width: canvasSize.width,
          height: canvasSize.height,
          startingPinNumber: nextPinNum,
          npcs: effectiveNpcs,
          items: effectiveItems,
          weapons: effectiveWeapons,
          armor: effectiveArmor,
          magicWeapons: effectiveMagicWeapons,
          magicArmor: effectiveMagicArmor,
        });

        setVisualStyle(rendered.visualStyle);
        setBackgroundColor(rendered.backgroundColor);
        await workspaceRef.current?.applyLayerDataUrls(rendered.layerDataUrls, true);

        const manualStamps = stamps.filter((s) => !s.id.startsWith('ai-'));
        setStamps([...manualStamps, ...rendered.stamps]);
        setPins([...manualPins, ...rendered.pins]);
        setLastAiSvg(null);
        setIsDirty(true);

        if (isMobileViewport()) {
          setAiPanelExpanded(false);
        }
        const linkedCount = rendered.pins.filter((p) => p.entityId || p.entityType).length;
        toast({
          title: 'Mappa Studio IA generata',
          description: `Creati ${rendered.stamps.length} timbri/etichette e ${rendered.pins.length} segnalini${
            linkedCount > 0 ? ` (${linkedCount} dal Database)` : ''
          }. Tutto modificabile nei rispettivi livelli!`,
        });
      } else if (res.data?.svgString) {
        setLastAiSvg(res.data.svgString);
        const { publicSvg, secretsSvg } = splitMasterOnlySvg(res.data.svgString);
        await workspaceRef.current?.drawSvgToLayer(aiTargetLayerId, publicSvg);
        if (secretsSvg) {
          await workspaceRef.current?.drawSvgToLayer('layer-secrets', secretsSvg);
        }
        setIsDirty(true);
        if (isMobileViewport()) {
          setAiPanelExpanded(false);
        }
        toast({
          title: 'Mappa SVG IA generata',
          description: secretsSvg
            ? 'Applicata su sfondo trasparente con segreti isolati su "Segreti Master".'
            : 'Puoi salvarla o rifinirla con Strumenti Studio.',
        });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Errore IA', description: err.message });
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleDownloadLastSvg = () => {
    if (!lastAiSvg) return;
    const blob = new Blob([lastAiSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(mapTitle || 'mappa').toLowerCase().replace(/[^a-z0-9-_]+/gi, '-')}-base.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const applyLocationToAi = (locId: string) => {
    const loc = worldLocations.find((l) => l.id === locId);
    if (!loc) return;
    const details = safeJsonParse(loc.details, { sight: '', pointsOfInterest: [] });
    const text = `Mappa di ${loc.name}. Descrizione visiva: ${details.sight || ''}. Punti chiave: ${
      Array.isArray(details.pointsOfInterest) ? details.pointsOfInterest.join(', ') : ''
    }.`;
    setAiPrompt(text);
  };

  const renderStudioSidebar = () => (
    <MapStudioSidebar
      activeTab={studioTab}
      onTabChange={setStudioTab}
      tool={tool}
      onSelectTool={(nextTool) => {
        setTool(nextTool);
        setTouchPageScrollMode(false);
      }}
      brush={brush}
      setBrush={setBrush}
      tablet={tablet}
      setTablet={setTablet}
      layers={layers}
      activeLayerId={activeLayerId}
      setActiveLayerId={setActiveLayerId}
      onAddLayer={handleAddLayer}
      onMergeLayerDown={() => workspaceRef.current?.mergeLayerDown(activeLayerId)}
      onClearActiveLayer={() => workspaceRef.current?.clearLayer(activeLayerId)}
      onMoveLayer={handleMoveLayer}
      onToggleLayerVisibility={handleToggleLayerVisibility}
      onToggleLayerLock={handleToggleLayerLock}
      onDeleteLayer={handleDeleteLayer}
      onLayerOpacity={handleLayerOpacity}
      stamps={stamps}
      setStamps={setStamps}
      selectedStampId={selectedStampId}
      setSelectedStampId={setSelectedStampId}
      activeStampKind={activeStampKind}
      stampScale={stampScale}
      setStampScale={setStampScale}
      stampRotation={stampRotation}
      setStampRotation={setStampRotation}
      stampOpacity={stampOpacity}
      setStampOpacity={setStampOpacity}
      stampColor={stampColor}
      setStampColor={setStampColor}
      onSelectStampPreset={selectStampPreset}
      visualStyle={visualStyle}
      setVisualStyle={setVisualStyle}
      backgroundColor={backgroundColor}
      setBackgroundColor={setBackgroundColor}
      grid={grid}
      setGrid={setGrid}
      fogEnabled={fogEnabled}
      setFogEnabled={setFogEnabled}
      onCoverAllFog={() => {
        setFogEnabled(true);
        workspaceRef.current?.coverAllFog();
      }}
      onClearAllFog={() => workspaceRef.current?.clearAllFog()}
      pins={pins}
      setPins={setPins}
      selectedPinId={selectedPinId}
      setSelectedPinId={setSelectedPinId}
      onPlaceCenterPin={(presetTab = 'database') => {
        const wasMobileOpen = mobileSidebarOpen;
        setMobileSidebarOpen(false);
        const openNow = () => {
          handlePlacePinRequest(canvasSize.width / 2, canvasSize.height / 2, presetTab);
        };
        if (wasMobileOpen) {
          setTimeout(openNow, 90);
        } else {
          openNow();
        }
      }}
      onMarkDirty={() => setIsDirty(true)}
    />
  );

  return (
    <div
      className={cn(
        'relative flex flex-col gap-3 w-full transition-[padding] duration-200',
        !embedded && desktopSidebarOpen && 'lg:pr-[356px]'
      )}
    >
      {/* PULSANTE ICONA FLOTTANTE SEMPRE VISIBILE SU TUTTA LA PAGINA PER APRIRE/CHIUDERE LA SIDEBAR */}
      {!embedded && (
        <Button
          type="button"
          size="icon"
          variant={desktopSidebarOpen || mobileSidebarOpen ? 'default' : 'outline'}
          onClick={() => toggleStudioSidebar()}
          title="Apri / Chiudi Strumenti Studio"
          aria-label="Apri o chiudi pannello strumenti studio"
          className={cn(
            'fixed top-1/2 -translate-y-1/2 z-40 h-11 w-11 rounded-full shadow-2xl border transition-all duration-200',
            'right-2.5',
            desktopSidebarOpen
              ? 'lg:right-[358px]'
              : 'lg:right-3',
            !(desktopSidebarOpen || mobileSidebarOpen) &&
              'bg-card/95 backdrop-blur-md border-primary/50 text-primary hover:bg-primary hover:text-primary-foreground'
          )}
        >
          {desktopSidebarOpen || mobileSidebarOpen ? (
            <PanelRightClose className="h-5 w-5" />
          ) : (
            <PanelRightOpen className="h-5 w-5" />
          )}
        </Button>
      )}

      {/* BARRA SUPERIORE DELLO STUDIO (ORDINATA E SIMMETRICA SU PC E SMARTPHONE) */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-border/70 bg-card/85 p-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
          <Input
            value={mapTitle}
            onChange={(e) => {
              setMapTitle(e.target.value);
              setIsDirty(true);
            }}
            placeholder="Titolo mappa..."
            className="h-9 min-w-0 w-full text-sm font-medium bg-background/60"
          />
          <Select
            value={mapCategory}
            onValueChange={(v) => {
              setMapCategory(v);
              setIsDirty(true);
            }}
          >
            <SelectTrigger className="h-9 w-[112px] sm:w-36 text-xs bg-background/60">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Dungeon">Dungeon</SelectItem>
              <SelectItem value="Città">Città</SelectItem>
              <SelectItem value="Regionale">Regionale</SelectItem>
              <SelectItem value="Combattimento">Combattimento</SelectItem>
              <SelectItem value="Interno">Interno</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1.5 rounded-md border border-border/60 bg-background/50 px-2 h-9 shrink-0">
            <Label htmlFor="player-preview-switch" className="text-xs cursor-pointer whitespace-nowrap">
              {playerPreviewMode ? 'Giocatori' : 'Master'}
            </Label>
            <Switch
              id="player-preview-switch"
              checked={playerPreviewMode}
              onCheckedChange={setPlayerPreviewMode}
              className="scale-75"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          <Button
            type="button"
            variant={aiPanelExpanded ? 'secondary' : 'outline'}
            size="sm"
            className="h-9 gap-1.5 text-xs whitespace-nowrap justify-center"
            onClick={() => setAiPanelExpanded((v) => !v)}
          >
            <Wand2 className="h-3.5 w-3.5 text-primary shrink-0" />
            <span>Crea con IA</span>
            {aiPanelExpanded ? <ChevronUp className="h-3 w-3 shrink-0" /> : <ChevronDown className="h-3 w-3 shrink-0" />}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs whitespace-nowrap justify-center"
            onClick={() => setNewMapDialogOpen(true)}
          >
            <FilePlus className="h-3.5 w-3.5 shrink-0" />
            <span>Nuova</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs whitespace-nowrap justify-center"
            onClick={() => {
              void refreshSavedMaps();
              setIsArchiveOpen(true);
            }}
          >
            <FolderOpen className="h-3.5 w-3.5 shrink-0" />
            <span>Archivio</span>
            <Badge variant="secondary" className="h-4 px-1 text-[10px] tabular-nums">
              {savedMaps.length}
            </Badge>
          </Button>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*,.svg"
            onChange={handleImportImageToLayer}
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs whitespace-nowrap justify-center"
            onClick={() => imageInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5 shrink-0" />
            <span>Importa</span>
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5 text-xs whitespace-nowrap justify-center w-full"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Esporta</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => handleExportPng({ playerOnly: false, scale: 2 })}>
                PNG Alta Definizione 2x (Master)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => handleExportPng({ playerOnly: true, scale: 2 })}>
                PNG Alta Definizione 2x (Solo Giocatori)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => handleExportPng({ playerOnly: false, scale: 1 })}>
                PNG Standard 1x (Master)
              </DropdownMenuItem>
              {lastAiSvg && (
                <DropdownMenuItem onSelect={handleDownloadLastSvg}>
                  Scarica SVG Base IA
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            type="button"
            size="sm"
            disabled={isSaving}
            onClick={() => void handleSaveMap(false)}
            className="h-9 gap-1.5 text-xs whitespace-nowrap justify-center"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" /> : <Save className="h-3.5 w-3.5 shrink-0" />}
            <span>{isDirty ? 'Salva*' : 'Salva'}</span>
          </Button>
        </div>
      </div>

      {/* SCHEDA IMMEDIATA: CREA CON IA */}
      {aiPanelExpanded && (
        <div className="rounded-lg border border-primary/35 bg-card/90 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary shrink-0" />
              <h3 className="text-sm font-semibold">Generazione Rapida con IA</h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {worldLocations.length > 0 && (
                <Select onValueChange={applyLocationToAi}>
                  <SelectTrigger className="h-8 w-auto text-xs px-2.5 bg-background/60">
                    <SelectValue placeholder="Da Mondo..." />
                  </SelectTrigger>
                  <SelectContent>
                    {worldLocations.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <input
                ref={sketchInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (ev) => setAiSketchDataUri(ev.target?.result as string);
                  reader.readAsDataURL(file);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5 whitespace-nowrap"
                onClick={() => sketchInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                {aiSketchDataUri ? 'Cambia Schizzo' : 'Carica Schizzo'}
              </Button>
              {aiSketchDataUri && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs text-destructive px-2"
                  onClick={() => setAiSketchDataUri(null)}
                >
                  Rimuovi
                </Button>
              )}
            </div>
          </div>

          <Textarea
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            rows={2}
            placeholder="Descrivi la mappa da creare (es. Un tempio sommerso con navata centrale, colonne spezzate e altare ad est)..."
            disabled={isGeneratingAi}
            className="w-full text-sm bg-background/60 resize-y min-h-[64px]"
          />

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground block">Tipo</Label>
                <Select
                  value={aiMapType}
                  onValueChange={(v: 'Dungeon' | 'Città' | 'Regionale') => setAiMapType(v)}
                >
                  <SelectTrigger className="h-9 w-full sm:w-32 text-xs bg-background/60">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Dungeon">Dungeon</SelectItem>
                    <SelectItem value="Città">Città</SelectItem>
                    <SelectItem value="Regionale">Regionale</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground block">Dettaglio</Label>
                <Select
                  value={aiComplexity}
                  onValueChange={(v: 'Semplice' | 'Dettagliata') => setAiComplexity(v)}
                >
                  <SelectTrigger className="h-9 w-full sm:w-32 text-xs bg-background/60">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Semplice">Semplice</SelectItem>
                    <SelectItem value="Dettagliata">Dettagliata</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1 col-span-2 sm:col-span-1">
                <Label className="text-[11px] text-muted-foreground block">Motore IA</Label>
                <Select
                  value={aiOutputMode}
                  onValueChange={(v: 'blueprint' | 'svg') => setAiOutputMode(v)}
                >
                  <SelectTrigger className="h-9 w-full sm:w-44 text-xs bg-background/60">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="blueprint">Studio Multi-Livello (Consigliato)</SelectItem>
                    <SelectItem value="svg">Solo Tratto SVG (Trasparente)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => void handleGenerateAiBase()}
              disabled={isGeneratingAi}
              className="w-full sm:w-auto h-9 px-5 gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {isGeneratingAi ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Wand2 className="h-3.5 w-3.5" />
              )}
              {isGeneratingAi ? 'Generazione...' : 'Genera Mappa con IA'}
            </Button>
          </div>
        </div>
      )}

      {/* AREA DI LAVORO PRINCIPALE: CANVAS + SIDEBAR DESTRA FLOTTANTE */}
      <div
        className={cn(
          'grid grid-cols-1 gap-3 items-stretch',
          embedded && desktopSidebarOpen && 'lg:grid-cols-[minmax(0,1fr)_340px]'
        )}
      >

        {/* CANVAS CENTRALE PULITO */}
        <section className="flex flex-col rounded-lg border border-border/70 bg-card/80 overflow-hidden">
          {/* Barra comandi rapidi canvas */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-background/60 px-2.5 py-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {QUICK_CANVAS_TOOLS.map((qt) => {
                const Icon = qt.icon;
                const active = tool === qt.id;
                return (
                  <Button
                    key={qt.id}
                    type="button"
                    variant={active ? 'default' : 'ghost'}
                    size="sm"
                    className="h-8 px-2 gap-1 text-xs shrink-0"
                    onClick={() => {
                      setTool(qt.id);
                      if (['brush', 'eraser', 'stamp', 'pin', 'ruler', 'pan'].includes(qt.id)) {
                        setTouchPageScrollMode(false);
                      }
                      if (qt.id === 'stamp') toggleStudioSidebar('timbri');
                    }}
                    title={qt.label}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{qt.label}</span>
                  </Button>
                );
              })}

              {/* Switch rapido mobile: Scorri pagina vs Disegna sulla tela */}
              <div className="flex lg:hidden items-center rounded-md border border-border/70 bg-muted/60 p-0.5 ml-1">
                <button
                  type="button"
                  onClick={() => setTouchPageScrollMode(true)}
                  className={cn(
                    'px-2 py-1 text-[11px] font-semibold rounded transition-colors',
                    touchPageScrollMode
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Scorri
                </button>
                <button
                  type="button"
                  onClick={() => setTouchPageScrollMode(false)}
                  className={cn(
                    'px-2 py-1 text-[11px] font-semibold rounded transition-colors',
                    !touchPageScrollMode
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  Disegna
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={!historyState.canUndo}
                onClick={() => workspaceRef.current?.undo()}
                title="Annulla (Ctrl+Z)"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8"
                disabled={!historyState.canRedo}
                onClick={() => workspaceRef.current?.redo()}
                title="Ripeti (Ctrl+Y)"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </Button>
              <div className="h-4 w-px bg-border mx-1" />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setZoom((z) => Math.max(0.2, Number((z - 0.15).toFixed(2))))}
                title="Riduci Zoom"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="text-xs font-medium tabular-nums w-10 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.15).toFixed(2))))}
                title="Aumenta Zoom"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => {
                  workspaceRef.current?.resetView();
                  if (!isMobileViewport()) {
                    setZoom(embedded ? 0.52 : 0.62);
                  }
                }}
                title="Centra Vista"
              >
                <Maximize className="h-3.5 w-3.5" />
              </Button>
              {embedded && (
                <Button
                  type="button"
                  variant={desktopSidebarOpen || mobileSidebarOpen ? 'default' : 'outline'}
                  size="icon"
                  className="h-8 w-8 ml-1"
                  onClick={() => toggleStudioSidebar()}
                  title="Apri / Chiudi Strumenti Studio"
                >
                  {desktopSidebarOpen || mobileSidebarOpen ? (
                    <PanelRightClose className="h-3.5 w-3.5" />
                  ) : (
                    <PanelRightOpen className="h-3.5 w-3.5" />
                  )}
                </Button>
              )}
            </div>
          </div>

          <div
            className={cn(
              'relative w-full',
              embedded ? 'min-h-[340px] h-[48vh]' : 'min-h-[360px] h-[54vh] lg:h-[700px]'
            )}
          >
            <MapCanvasWorkspace
              ref={workspaceRef}
              width={canvasSize.width}
              height={canvasSize.height}
              backgroundColor={backgroundColor}
              visualStyle={visualStyle}
              tool={tool}
              brush={brush}
              tablet={tablet}
              layers={layers}
              activeLayerId={activeLayerId}
              stamps={stamps}
              activeStampKind={activeStampKind}
              stampScale={stampScale}
              stampRotation={stampRotation}
              stampOpacity={stampOpacity}
              stampColor={stampColor}
              selectedStampId={selectedStampId}
              onSelectStamp={(id) => {
                setSelectedStampId(id);
                if (id) setSelectedPinId(null);
              }}
              onAddStamp={(st) => setStamps((prev) => [...prev, st])}
              onUpdateStamp={(id, patch) =>
                setStamps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
              }
              pins={pins}
              selectedPinId={selectedPinId}
              onSelectPin={(id) => {
                setSelectedPinId(id);
                if (id) setSelectedStampId(null);
              }}
              onPlacePin={handlePlacePinRequest}
              onMovePin={(id, x, y) =>
                setPins((prev) => prev.map((p) => (p.id === id ? { ...p, x, y } : p)))
              }
              onPlaceTextRequest={handlePlaceTextRequest}
              onPickColor={(hex) => {
                setBrush((b) => ({ ...b, color: hex }));
                setTool('brush');
                toast({ title: 'Colore prelevato', description: hex });
              }}
              grid={grid}
              fogEnabled={fogEnabled}
              playerPreviewMode={playerPreviewMode}
              zoom={zoom}
              onZoomChange={setZoom}
              onHistoryStateChange={(canUndo, canRedo) => setHistoryState({ canUndo, canRedo })}
              onPointerTelemetry={setPointerTelemetry}
              onDirtyChange={() => setIsDirty(true)}
              onRestoreHistoryData={(restoredStamps, restoredPins, restoredLayers) => {
                setStamps(restoredStamps);
                setPins(restoredPins);
                if (restoredLayers.length > 0) {
                  setLayers(restoredLayers);
                }
              }}
              onEditPin={(id) => {
                setSelectedPinId(id);
                toggleStudioSidebar('pin');
              }}
              touchScrollMode={touchPageScrollMode}
            />
          </div>

          {/* Barra informativa inferiore compatta */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-background/60 px-3 py-1.5 text-[11px] text-muted-foreground">
            <div className="flex flex-wrap items-center gap-3 tabular-nums">
              <span>
                Tela: <strong className="text-foreground">{canvasSize.width}×{canvasSize.height} px</strong>
              </span>
              <span>
                Livello: <strong className="text-foreground">{activeLayer?.name || '—'}</strong>
              </span>
              <span className="hidden sm:inline">
                Pos: <strong className="text-foreground">{pointerTelemetry.x}, {pointerTelemetry.y}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 tabular-nums">
              <span>{STUDIO_TOOL_ITEMS.find((t) => t.id === tool)?.label}</span>
              <span className="text-border">|</span>
              <span className="lg:hidden">
                {touchPageScrollMode ? 'Scorri pagina' : 'Tocca: Disegna • 2 dita: Zoom'}
              </span>
              <span className="hidden lg:inline">Spazio + Trascina: Sposta</span>
            </div>
          </div>
        </section>

        {/* SIDEBAR DESTRA FLOTTANTE SEMPRE VISIBILE SU DESKTOP (lg+) */}
        {desktopSidebarOpen && (
          <aside
            className={cn(
              'hidden lg:flex flex-col rounded-xl border border-border/80 bg-card/95 backdrop-blur-md p-3 overflow-hidden shadow-2xl',
              embedded
                ? 'max-h-[756px]'
                : 'fixed top-16 bottom-4 right-3 w-[340px] z-30'
            )}
          >
            {renderStudioSidebar()}
          </aside>
        )}
      </div>

      {/* SIDEBAR DESTRA SLIDE-OVER PER SMARTPHONE / TABLET (< lg) */}
      <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
        <SheetContent side="right" className="w-[92vw] sm:w-[400px] p-3 flex flex-col">
          <SheetHeader className="pb-2 pr-8 text-left shrink-0">
            <SheetTitle className="text-sm font-semibold">Strumenti Studio Mappe</SheetTitle>
            <SheetDescription className="text-xs">
              Pennelli, livelli, timbri, griglia e segnalini.
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 min-h-0 flex flex-col">
            {renderStudioSidebar()}
          </div>
        </SheetContent>
      </Sheet>

      {/* DIALOG NUOVA MAPPA */}
      <Dialog open={newMapDialogOpen} onOpenChange={setNewMapDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nuova Mappa Cartografica</DialogTitle>
            <DialogDescription>
              Scegli formato della tela e stile visivo iniziale.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Risoluzione Tela</Label>
              <Select value={newMapPresetSize} onValueChange={setNewMapPresetSize}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CANVAS_DIMENSIONS.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Stile Visivo</Label>
              <Select
                value={newMapBaseStyle}
                onValueChange={(v: VisualStyle) => setNewMapBaseStyle(v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="parchment">Pergamena Antica</SelectItem>
                  <SelectItem value="standard">Carta Chiara</SelectItem>
                  <SelectItem value="blueprint">Blueprint Tecnico</SelectItem>
                  <SelectItem value="night">Notturno / Grotta</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNewMapDialogOpen(false)}>
              Annulla
            </Button>
            <Button onClick={() => void handleCreateNewMap()}>
              <Check className="mr-1.5 h-4 w-4" /> Crea Tela
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG TESTO / NOTA A COMPARSA */}
      <Dialog open={textModalOpen} onOpenChange={setTextModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {textMode === 'note' ? 'Aggiungi Nota a Comparsa' : 'Aggiungi Etichetta Mappa'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => setTextMode('label')}
                className={cn(
                  'rounded-md py-1.5 text-xs font-semibold transition-colors',
                  textMode === 'label'
                    ? 'bg-background text-primary shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Etichetta Fissa
              </button>
              <button
                type="button"
                onClick={() => setTextMode('note')}
                className={cn(
                  'rounded-md py-1.5 text-xs font-semibold transition-colors',
                  textMode === 'note'
                    ? 'bg-background text-primary shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Nota a Comparsa
              </button>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">
                {textMode === 'note' ? 'Titolo Nota' : 'Testo / Toponimo'}
              </Label>
              <Input
                value={textLabelValue}
                onChange={(e) => setTextLabelValue(e.target.value)}
                placeholder={
                  textMode === 'note'
                    ? 'es. Iscrizione sulla Porta'
                    : 'es. Boschi di Neverwinter'
                }
                autoFocus
              />
            </div>

            {textMode === 'note' ? (
              <div className="space-y-1">
                <Label className="text-xs">Testo Nota (appare al tocco)</Label>
                <Textarea
                  value={textNoteContent}
                  onChange={(e) => setTextNoteContent(e.target.value)}
                  rows={3}
                  placeholder="Scrivi il testo che comparirà e scomparirà toccando il segnalino nota..."
                />
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Dimensione ({textFontSize} px)</Label>
                  <Slider
                    min={14}
                    max={72}
                    step={2}
                    value={[textFontSize]}
                    onValueChange={([v]) => setTextFontSize(v)}
                  />
                </div>
                <label className="flex items-center justify-between text-xs pt-4 cursor-pointer">
                  <span>Colore</span>
                  <input
                    type="color"
                    value={textColor}
                    onChange={(e) => setTextColor(e.target.value)}
                    className="h-7 w-10 rounded border border-border bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            )}

            <div className="flex items-center justify-between">
              <Label htmlFor="txt-master" className="text-xs cursor-pointer">
                Visibile solo al Master
              </Label>
              <Switch
                id="txt-master"
                checked={textMasterOnly}
                onCheckedChange={setTextMasterOnly}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setTextModalOpen(false)}>
              Annulla
            </Button>
            <Button onClick={handleConfirmText}>
              {textMode === 'note' ? 'Inserisci Nota' : 'Inserisci Etichetta'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG SEGNALINO / ENTITÀ / SCRIGNO / NOTA */}
      <Dialog open={pinModalOpen} onOpenChange={setPinModalOpen}>
        <DialogContent className="max-w-lg max-h-[88vh] flex flex-col overflow-hidden p-4 sm:p-6">
          <DialogHeader className="shrink-0">
            <DialogTitle>Nuovo Segnalino / Entità Mappa</DialogTitle>
            <DialogDescription className="text-xs">
              Scegli un PNG (con foto), un oggetto, un&apos;arma/armatura, uno scrigno o crea un nuovo elemento al momento e salvalo nella sua sezione.
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto pr-1 space-y-3 py-1">
            <PinEntityPicker
              campaignId={campaignId}
              npcs={effectiveNpcs}
              items={effectiveItems}
              weapons={effectiveWeapons}
              armor={effectiveArmor}
              magicWeapons={effectiveMagicWeapons}
              magicArmor={effectiveMagicArmor}
              activeSourceTab={pinSourceTab}
              onSourceTabChange={setPinSourceTab}
              activeDatabaseSubTab={activeDatabaseSubTab}
              onDatabaseSubTabChange={(sub) => {
                setActiveDatabaseSubTab(sub);
                setPinCategoryInput(sub);
              }}
              selectedImageUrl={pinImageUrlInput}
              onImageUrlChange={setPinImageUrlInput}
              onSelectEntity={handleSelectPinEntity}
              onSelectAndClose={handlePickAndCloseEntity}
              onEntityCreated={({ kind, npc, magicItem }) => {
                if (kind === 'npc' && npc) {
                  setExtraCreatedNpcs((prev) => [npc, ...prev.filter((x) => x.id !== npc.id)]);
                } else if (magicItem) {
                  setExtraCreatedMagicItems((prev) => [
                    magicItem,
                    ...prev.filter((x) => x.id !== magicItem.id),
                  ]);
                }
              }}
            />

            <div className="border-t border-border/60 pt-3 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Titolo Segnalino</Label>
                  <Input
                    value={pinTitleInput}
                    onChange={(e) => setPinTitleInput(e.target.value)}
                    placeholder="es. Altare Profanato o Nome PNG"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Categoria / Icona</Label>
                  <Select
                    value={pinCategoryInput}
                    onValueChange={(v: PinCategory) => setPinCategoryInput(v)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(PIN_CATEGORY_META).map(([k, meta]) => (
                        <SelectItem key={k} value={k}>
                          {meta.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {pinEntityMetaInput && (
                <p className="text-[11px] text-primary font-medium">
                  Collegato: {pinEntityMetaInput}
                </p>
              )}
              <div className="space-y-1">
                <Label className="text-xs">
                  Note a Comparsa (appaiono e scompaiono al tocco)
                </Label>
                <Textarea
                  value={pinContentInput}
                  onChange={(e) => setPinContentInput(e.target.value)}
                  rows={3}
                  placeholder="Scrivi note, dialoghi, CD trappole o contenuto dello scrigno..."
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="pin-master" className="text-xs cursor-pointer">
                  Nascondi in Vista Giocatori (Solo Master)
                </Label>
                <Switch
                  id="pin-master"
                  checked={pinMasterOnlyInput}
                  onCheckedChange={setPinMasterOnlyInput}
                />
              </div>
            </div>
          </div>
          <DialogFooter className="shrink-0 pt-2 border-t border-border/50 flex-row justify-end gap-2">
            <Button variant="ghost" onClick={() => setPinModalOpen(false)}>
              Annulla
            </Button>
            <Button onClick={handleConfirmPin}>Salva Segnalino</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG ARCHIVIO MAPPE SALVATE */}
      <Dialog open={isArchiveOpen} onOpenChange={setIsArchiveOpen}>
        <DialogContent className="max-w-3xl max-h-[82vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Archivio Mappe della Campagna</DialogTitle>
            <DialogDescription>
              Apri, duplica o elimina le mappe salvate nel database della campagna.
            </DialogDescription>
          </DialogHeader>

          <div className="flex items-center justify-between gap-2 pb-2 border-b border-border/50">
            <span className="text-xs text-muted-foreground">
              {savedMaps.length} {savedMaps.length === 1 ? 'mappa salvata' : 'mappe salvate'}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs gap-1"
              onClick={() => void handleSaveMap(true)}
            >
              <Copy className="h-3.5 w-3.5" /> Salva Corrente come Copia
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto py-2">
            {isLoadingArchive ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : savedMaps.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                <MapIcon className="h-10 w-10 mb-2 opacity-40" />
                <p className="text-sm font-medium">Nessuna mappa salvata in archivio</p>
                <p className="text-xs mt-1">Usa il pulsante Salva nella barra in alto per conservare il lavoro corrente.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedMaps.map((m) => (
                  <div
                    key={m.id}
                    className={cn(
                      'flex flex-col rounded-lg border bg-background/50 overflow-hidden',
                      currentMapId === m.id ? 'border-primary' : 'border-border/70'
                    )}
                  >
                    <div className="relative h-36 bg-slate-950 flex items-center justify-center overflow-hidden">
                      {m.thumbnailDataUrl ? (
                        <img
                          src={m.thumbnailDataUrl}
                          alt={m.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <MapIcon className="h-8 w-8 text-muted-foreground/40" />
                      )}
                      <Badge variant="secondary" className="absolute top-2 left-2 text-[10px]">
                        {m.category}
                      </Badge>
                    </div>
                    <div className="p-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-sm font-medium truncate">{m.title}</h4>
                        <p className="text-[11px] text-muted-foreground tabular-nums">
                          {m.width}×{m.height} px
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          onClick={() => void handleLoadSavedMap(m)}
                        >
                          Apri
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-destructive"
                          onClick={() => void handleDeleteSavedMap(m.id)}
                          title="Elimina"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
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
