'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUp,
  Circle,
  Cloud,
  Eraser,
  Eye,
  EyeOff,
  Gem,
  Grid,
  Hand,
  Layers,
  Lock,
  MapPin,
  Paintbrush,
  PaintBucket,
  Palette,
  PenTool,
  Pipette,
  Plus,
  RotateCw,
  Ruler,
  Shield,
  Slash,
  SlidersHorizontal,
  Square,
  Stamp,
  StickyNote,
  Sun,
  Sword,
  Trash2,
  Type,
  Unlock,
  User,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { BRUSH_PRESETS, FANTASY_SWATCHES } from './brushes';
import { STAMP_PRESETS, drawMapStamp } from './stamps';
import type {
  BrushCategory,
  BrushConfig,
  GridSettings,
  MapLayerMeta,
  MapPin as StudioMapPin,
  MapStamp,
  MapTool,
  PinCategory,
  PressureCurve,
  StampCategory,
  StampKind,
  TabletSettings,
  VisualStyle,
} from './types';

export type StudioSidebarTab = 'disegna' | 'livelli' | 'timbri' | 'griglia' | 'pin';

export const STUDIO_TOOL_ITEMS: Array<{
  id: MapTool;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'brush', label: 'Pennello', icon: Paintbrush },
  { id: 'eraser', label: 'Gomma', icon: Eraser },
  { id: 'fill', label: 'Secchiello', icon: PaintBucket },
  { id: 'line', label: 'Linea', icon: Slash },
  { id: 'rect', label: 'Rettangolo', icon: Square },
  { id: 'ellipse', label: 'Cerchio', icon: Circle },
  { id: 'stamp', label: 'Timbri', icon: Stamp },
  { id: 'text', label: 'Testo', icon: Type },
  { id: 'pin', label: 'Segnalino', icon: MapPin },
  { id: 'fog-hide', label: 'Copri Nebbia', icon: Cloud },
  { id: 'fog-reveal', label: 'Svela Nebbia', icon: Sun },
  { id: 'ruler', label: 'Righello 5e', icon: Ruler },
  { id: 'eyedropper', label: 'Contagocce', icon: Pipette },
  { id: 'pan', label: 'Sposta Vista', icon: Hand },
];

const BRUSH_CATEGORIES: Array<{ id: 'all' | BrushCategory; label: string }> = [
  { id: 'all', label: 'Tutti' },
  { id: 'terreno', label: 'Terreni' },
  { id: 'acqua', label: 'Acqua' },
  { id: 'rocce', label: 'Rocce' },
  { id: 'piante', label: 'Piante' },
  { id: 'architettura', label: 'Mura' },
];

const STAMP_CATEGORIES: Array<{ id: StampCategory; label: string }> = [
  { id: 'natura', label: 'Natura' },
  { id: 'dungeon', label: 'Dungeon' },
  { id: 'arredo', label: 'Arredo' },
  { id: 'cartografia', label: 'Mappa' },
];

export const PIN_CATEGORY_META: Record<PinCategory, { label: string; colorClass: string }> = {
  room: { label: 'Stanza / Luogo', colorClass: 'bg-blue-600' },
  npc: { label: 'PNG', colorClass: 'bg-emerald-600' },
  treasure: { label: 'Tesoro (Scrigno)', colorClass: 'bg-amber-600' },
  item: { label: 'Oggetto', colorClass: 'bg-teal-600' },
  weapon: { label: 'Arma', colorClass: 'bg-rose-600' },
  armor: { label: 'Armatura', colorClass: 'bg-indigo-600' },
  note: { label: 'Nota a Comparsa', colorClass: 'bg-yellow-600' },
  trap: { label: 'Trappola', colorClass: 'bg-red-600' },
  secret: { label: 'Segreto', colorClass: 'bg-purple-600' },
  clue: { label: 'Indizio', colorClass: 'bg-sky-600' },
};

function renderPinMiniIcon(category: PinCategory) {
  switch (category) {
    case 'npc':
      return <User className="h-3 w-3" />;
    case 'treasure':
      return <Gem className="h-3 w-3 text-amber-200" />;
    case 'item':
      return <Gem className="h-3 w-3" />;
    case 'weapon':
      return <Sword className="h-3 w-3" />;
    case 'armor':
      return <Shield className="h-3 w-3" />;
    case 'note':
      return <StickyNote className="h-3 w-3" />;
    default:
      return null;
  }
}

function StampMiniPreview({ kind, color }: { kind: StampKind; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 56, 56);
    drawMapStamp(
      ctx,
      {
        kind,
        x: 28,
        y: 28,
        scale: 0.72,
        rotation: 0,
        opacity: 1,
        color,
      },
      false
    );
  }, [kind, color]);

  return <canvas ref={ref} width={56} height={56} className="w-10 h-10 shrink-0" />;
}

interface MapStudioSidebarProps {
  activeTab: StudioSidebarTab;
  onTabChange: (tab: StudioSidebarTab) => void;
  tool: MapTool;
  onSelectTool: (tool: MapTool) => void;
  brush: BrushConfig;
  setBrush: React.Dispatch<React.SetStateAction<BrushConfig>>;
  tablet: TabletSettings;
  setTablet: React.Dispatch<React.SetStateAction<TabletSettings>>;
  layers: MapLayerMeta[];
  activeLayerId: string;
  setActiveLayerId: (id: string) => void;
  onAddLayer: () => void;
  onMergeLayerDown: () => void;
  onClearActiveLayer: () => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onToggleLayerVisibility: (id: string) => void;
  onToggleLayerLock: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onLayerOpacity: (id: string, opacity: number) => void;
  stamps: MapStamp[];
  setStamps: React.Dispatch<React.SetStateAction<MapStamp[]>>;
  selectedStampId: string | null;
  setSelectedStampId: (id: string | null) => void;
  activeStampKind: StampKind;
  stampScale: number;
  setStampScale: (v: number) => void;
  stampRotation: number;
  setStampRotation: React.Dispatch<React.SetStateAction<number>>;
  stampOpacity: number;
  setStampOpacity: (v: number) => void;
  stampColor: string;
  setStampColor: (v: string) => void;
  onSelectStampPreset: (kind: StampKind) => void;
  visualStyle: VisualStyle;
  setVisualStyle: (v: VisualStyle) => void;
  backgroundColor: string;
  setBackgroundColor: (v: string) => void;
  grid: GridSettings;
  setGrid: React.Dispatch<React.SetStateAction<GridSettings>>;
  fogEnabled: boolean;
  setFogEnabled: (v: boolean) => void;
  onCoverAllFog: () => void;
  onClearAllFog: () => void;
  pins: StudioMapPin[];
  setPins: React.Dispatch<React.SetStateAction<StudioMapPin[]>>;
  selectedPinId: string | null;
  setSelectedPinId: (id: string | null) => void;
  onPlaceCenterPin: (presetTab?: 'database' | 'free' | 'treasure' | 'note' | 'npc' | 'item' | 'weapon' | 'armor') => void;
  onMarkDirty: () => void;
}

export function MapStudioSidebar({
  activeTab,
  onTabChange,
  tool,
  onSelectTool,
  brush,
  setBrush,
  tablet,
  setTablet,
  layers,
  activeLayerId,
  setActiveLayerId,
  onAddLayer,
  onMergeLayerDown,
  onClearActiveLayer,
  onMoveLayer,
  onToggleLayerVisibility,
  onToggleLayerLock,
  onDeleteLayer,
  onLayerOpacity,
  stamps,
  setStamps,
  selectedStampId,
  setSelectedStampId,
  activeStampKind,
  stampScale,
  setStampScale,
  stampRotation,
  setStampRotation,
  stampOpacity,
  setStampOpacity,
  stampColor,
  setStampColor,
  onSelectStampPreset,
  visualStyle,
  setVisualStyle,
  backgroundColor,
  setBackgroundColor,
  grid,
  setGrid,
  fogEnabled,
  setFogEnabled,
  onCoverAllFog,
  onClearAllFog,
  pins,
  setPins,
  selectedPinId,
  setSelectedPinId,
  onPlaceCenterPin,
  onMarkDirty,
}: MapStudioSidebarProps) {
  const [brushCategory, setBrushCategory] = useState<'all' | BrushCategory>('all');
  const [stampCategory, setStampCategory] = useState<StampCategory>('natura');
  const [showTabletPanel, setShowTabletPanel] = useState<boolean>(false);
  const [pinMainSection, setPinMainSection] = useState<'database' | 'treasure' | 'note'>('database');
  const [pinDbSubSection, setPinDbSubSection] = useState<'npc' | 'item' | 'weapon' | 'armor'>('npc');

  const filteredBrushes = useMemo(() => {
    if (brushCategory === 'all') return BRUSH_PRESETS;
    return BRUSH_PRESETS.filter((b) => b.category === brushCategory);
  }, [brushCategory]);

  const filteredStamps = useMemo(
    () => STAMP_PRESETS.filter((s) => s.category === stampCategory),
    [stampCategory]
  );

  const selectedStamp = useMemo(
    () => stamps.find((s) => s.id === selectedStampId) || null,
    [stamps, selectedStampId]
  );

  const selectedPin = useMemo(
    () => pins.find((p) => p.id === selectedPinId) || null,
    [pins, selectedPinId]
  );

  const activeLayer = useMemo(
    () => layers.find((l) => l.id === activeLayerId) || layers[0],
    [layers, activeLayerId]
  );

  const activeBrushPreset = BRUSH_PRESETS.find((b) => b.id === brush.id);

  const selectBrushPreset = (presetId: BrushConfig['id']) => {
    const preset = BRUSH_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setBrush((prev) => ({
      ...prev,
      id: preset.id,
      size: preset.defaultSize,
      spacing: preset.defaultSpacing,
      scatter: preset.defaultScatter,
      opacity: preset.defaultOpacity,
      color: preset.defaultColor,
      secondaryColor: preset.defaultSecondary,
    }));
    if (
      tool !== 'brush' &&
      tool !== 'line' &&
      tool !== 'rect' &&
      tool !== 'ellipse' &&
      tool !== 'fill'
    ) {
      onSelectTool('brush');
    }
  };

  return (
    <Tabs
      value={activeTab}
      onValueChange={(v) => onTabChange(v as StudioSidebarTab)}
      className="w-full flex flex-col flex-1 min-h-0"
    >
      <TabsList className="grid w-full grid-cols-5 mb-3 shrink-0">
        <TabsTrigger value="disegna" className="text-[11px] px-1">
          Disegna
        </TabsTrigger>
        <TabsTrigger value="livelli" className="text-[11px] px-1">
          Livelli
        </TabsTrigger>
        <TabsTrigger value="timbri" className="text-[11px] px-1">
          Timbri
        </TabsTrigger>
        <TabsTrigger value="griglia" className="text-[11px] px-1">
          Griglia
        </TabsTrigger>
        <TabsTrigger value="pin" className="text-[11px] px-1">
          Pin ({pins.length})
        </TabsTrigger>
      </TabsList>

      {/* TAB DISEGNA: STRUMENTI, PENNELLI MATERICI, COLORE & TAVOLETTA */}
      <TabsContent value="disegna" className="space-y-3 mt-0 flex-1 overflow-y-auto pr-1">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Strumenti
            </span>
            <span className="text-xs font-medium text-primary">
              {STUDIO_TOOL_ITEMS.find((t) => t.id === tool)?.label}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {STUDIO_TOOL_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tool === item.id;
              return (
                <Button
                  key={item.id}
                  type="button"
                  variant={active ? 'default' : 'outline'}
                  size="icon"
                  className={cn('h-8 w-full', !active && 'bg-background/40 border-border/60')}
                  title={item.label}
                  onClick={() => onSelectTool(item.id)}
                >
                  <Icon className="h-3.5 w-3.5" />
                </Button>
              );
            })}
          </div>
        </div>

        {(tool === 'brush' ||
          tool === 'eraser' ||
          tool === 'fill' ||
          tool === 'line' ||
          tool === 'rect' ||
          tool === 'ellipse') && (
          <div className="space-y-3 pt-2 border-t border-border/50">
            {tool === 'brush' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Pennelli Materici
                  </span>
                  <span className="text-[11px] text-muted-foreground truncate max-w-[130px]">
                    {activeBrushPreset?.label}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {BRUSH_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setBrushCategory(cat.id)}
                      className={cn(
                        'px-2 py-0.5 rounded text-[11px] font-medium border transition-colors',
                        brushCategory === cat.id
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-background/40 text-muted-foreground border-border/60 hover:text-foreground'
                      )}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                  {filteredBrushes.map((preset) => {
                    const active = brush.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => selectBrushPreset(preset.id)}
                        title={preset.description}
                        className={cn(
                          'flex items-center gap-2 rounded-md border px-2 py-1.5 text-left transition-colors',
                          active
                            ? 'border-primary bg-primary/15 text-foreground'
                            : 'border-border/60 bg-background/40 text-muted-foreground hover:text-foreground hover:border-border'
                        )}
                      >
                        <span className="flex items-center -space-x-1 shrink-0" aria-hidden="true">
                          {preset.swatchColors.map((sw, idx) => (
                            <span
                              key={idx}
                              className="h-3 w-3 rounded-full border border-black/40"
                              style={{ backgroundColor: sw }}
                            />
                          ))}
                        </span>
                        <span className="text-[11px] font-medium truncate">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-2.5 pt-2 border-t border-border/50">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Dimensione</span>
                  <span className="font-mono tabular-nums">{brush.size} px</span>
                </div>
                <Slider
                  min={2}
                  max={200}
                  step={1}
                  value={[brush.size]}
                  onValueChange={([v]) => setBrush((b) => ({ ...b, size: v }))}
                />
                <div className="flex gap-1 pt-0.5">
                  {[6, 16, 36, 64, 110].map((px) => (
                    <button
                      key={px}
                      type="button"
                      onClick={() => setBrush((b) => ({ ...b, size: px }))}
                      className="flex-1 rounded border border-border/60 bg-background/40 py-0.5 text-[10px] font-mono tabular-nums hover:border-primary/60"
                    >
                      {px}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Opacità</span>
                  <span className="font-mono tabular-nums">{Math.round(brush.opacity * 100)}%</span>
                </div>
                <Slider
                  min={5}
                  max={100}
                  step={1}
                  value={[Math.round(brush.opacity * 100)]}
                  onValueChange={([v]) => setBrush((b) => ({ ...b, opacity: v / 100 }))}
                />
              </div>

              {tool === 'brush' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-muted-foreground">Durezza</span>
                        <span className="font-mono tabular-nums">{Math.round(brush.hardness * 100)}%</span>
                      </div>
                      <Slider
                        min={10}
                        max={100}
                        step={5}
                        value={[Math.round(brush.hardness * 100)]}
                        onValueChange={([v]) => setBrush((b) => ({ ...b, hardness: v / 100 }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-muted-foreground">Spaziatura</span>
                        <span className="font-mono tabular-nums">{Math.round(brush.spacing * 100)}%</span>
                      </div>
                      <Slider
                        min={8}
                        max={120}
                        step={2}
                        value={[Math.round(brush.spacing * 100)]}
                        onValueChange={([v]) => setBrush((b) => ({ ...b, spacing: v / 100 }))}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-muted-foreground">Dispersione</span>
                        <span className="font-mono tabular-nums">{Math.round(brush.scatter * 100)}%</span>
                      </div>
                      <Slider
                        min={0}
                        max={100}
                        step={5}
                        value={[Math.round(brush.scatter * 100)]}
                        onValueChange={([v]) => setBrush((b) => ({ ...b, scatter: v / 100 }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-muted-foreground">Variazione</span>
                        <span className="font-mono tabular-nums">{Math.round(brush.jitterSize * 100)}%</span>
                      </div>
                      <Slider
                        min={0}
                        max={70}
                        step={5}
                        value={[Math.round(brush.jitterSize * 100)]}
                        onValueChange={([v]) => setBrush((b) => ({ ...b, jitterSize: v / 100 }))}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <Label htmlFor="studio-jitter-rot" className="text-xs text-muted-foreground cursor-pointer">
                      Rotazione organica tratto
                    </Label>
                    <Switch
                      id="studio-jitter-rot"
                      checked={brush.jitterRotation}
                      onCheckedChange={(v) => setBrush((b) => ({ ...b, jitterRotation: v }))}
                      className="scale-75"
                    />
                  </div>
                </>
              )}
            </div>

            {tool !== 'eraser' && (
              <div className="space-y-2 pt-2 border-t border-border/50">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="color"
                        value={brush.color}
                        onChange={(e) => setBrush((b) => ({ ...b, color: e.target.value }))}
                        className="h-7 w-7 rounded border border-border bg-transparent cursor-pointer"
                      />
                      <span className="text-muted-foreground">Primario</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                      <input
                        type="color"
                        value={brush.secondaryColor}
                        onChange={(e) => setBrush((b) => ({ ...b, secondaryColor: e.target.value }))}
                        className="h-7 w-7 rounded border border-border bg-transparent cursor-pointer"
                      />
                      <span className="text-muted-foreground">Secondario</span>
                    </label>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title="Scambia colori"
                    onClick={() =>
                      setBrush((b) => ({
                        ...b,
                        color: b.secondaryColor,
                        secondaryColor: b.color,
                      }))
                    }
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="grid grid-cols-9 gap-1">
                  {FANTASY_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setBrush((b) => ({ ...b, color: hex }))}
                      className={cn(
                        'h-5 w-full rounded border transition-transform hover:scale-105',
                        brush.color.toLowerCase() === hex.toLowerCase()
                          ? 'border-white ring-1 ring-primary'
                          : 'border-black/40'
                      )}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 border-t border-border/50 space-y-2">
              <button
                type="button"
                onClick={() => setShowTabletPanel((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <PenTool className="h-3.5 w-3.5 text-primary" />
                  Tavoletta Grafica & Stilo
                </span>
                <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
              </button>

              {showTabletPanel && (
                <div className="space-y-2 rounded-md border border-border/60 bg-background/40 p-2.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="studio-p-size" className="text-xs cursor-pointer">
                      Pressione → Dimensione
                    </Label>
                    <Switch
                      id="studio-p-size"
                      checked={tablet.pressureSize}
                      onCheckedChange={(v) => setTablet((t) => ({ ...t, pressureSize: v }))}
                      className="scale-75"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="studio-p-opacity" className="text-xs cursor-pointer">
                      Pressione → Opacità
                    </Label>
                    <Switch
                      id="studio-p-opacity"
                      checked={tablet.pressureOpacity}
                      onCheckedChange={(v) => setTablet((t) => ({ ...t, pressureOpacity: v }))}
                      className="scale-75"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="studio-p-tilt" className="text-xs cursor-pointer">
                      Dinamica Inclinazione (Tilt)
                    </Label>
                    <Switch
                      id="studio-p-tilt"
                      checked={tablet.tiltDynamics}
                      onCheckedChange={(v) => setTablet((t) => ({ ...t, tiltDynamics: v }))}
                      className="scale-75"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="studio-p-palm" className="text-xs cursor-pointer">
                      Solo Penna (Palm Rejection)
                    </Label>
                    <Switch
                      id="studio-p-palm"
                      checked={tablet.palmRejection}
                      onCheckedChange={(v) => setTablet((t) => ({ ...t, palmRejection: v }))}
                      className="scale-75"
                    />
                  </div>

                  <div className="space-y-1 pt-1">
                    <span className="text-[11px] text-muted-foreground">Curva Pressione</span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'soft', label: 'Morbida' },
                          { id: 'linear', label: 'Lineare' },
                          { id: 'firm', label: 'Decisa' },
                        ] as Array<{ id: PressureCurve; label: string }>
                      ).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setTablet((t) => ({ ...t, pressureCurve: c.id }))}
                          className={cn(
                            'rounded border py-1 text-[11px] font-medium transition-colors',
                            tablet.pressureCurve === c.id
                              ? 'bg-primary text-primary-foreground border-primary'
                              : 'bg-background/50 border-border/60 text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-muted-foreground">Stabilizzazione Tratto</span>
                      <span className="font-mono tabular-nums">{Math.round(tablet.smoothing * 100)}%</span>
                    </div>
                    <Slider
                      min={0}
                      max={85}
                      step={5}
                      value={[Math.round(tablet.smoothing * 100)]}
                      onValueChange={([v]) => setTablet((t) => ({ ...t, smoothing: v / 100 }))}
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-muted-foreground">Diametro Minimo Stilo</span>
                      <span className="font-mono tabular-nums">{Math.round(tablet.minSizeRatio * 100)}%</span>
                    </div>
                    <Slider
                      min={10}
                      max={80}
                      step={5}
                      value={[Math.round(tablet.minSizeRatio * 100)]}
                      onValueChange={([v]) => setTablet((t) => ({ ...t, minSizeRatio: v / 100 }))}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {(tool === 'fog-hide' || tool === 'fog-reveal') && (
          <div className="space-y-3 pt-2 border-t border-border/50">
            <p className="text-xs text-muted-foreground">
              {tool === 'fog-hide'
                ? 'Dipingi sulla mappa per nascondere aree ai giocatori.'
                : 'Passa il pennello sulla nebbia per svelare stanze e corridoi.'}
            </p>
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">Raggio Pennello Nebbia</span>
                <span className="font-mono tabular-nums">{brush.size} px</span>
              </div>
              <Slider
                min={16}
                max={200}
                step={4}
                value={[brush.size]}
                onValueChange={([v]) => setBrush((b) => ({ ...b, size: v }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={onCoverAllFog}
              >
                Copri Tutto
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={onClearAllFog}
              >
                Svela Tutto
              </Button>
            </div>
          </div>
        )}

        {(tool === 'stamp' ||
          tool === 'text' ||
          tool === 'pin' ||
          tool === 'ruler' ||
          tool === 'eyedropper' ||
          tool === 'pan') && (
          <div className="space-y-2 pt-2 border-t border-border/50 text-xs text-muted-foreground">
            {tool === 'stamp' && (
              <p>
                Tocca la tela per posizionare il timbro selezionato oppure trascina un timbro esistente. Apri la scheda <strong className="text-foreground">Timbri</strong> per scegliere i simboli.
              </p>
            )}
            {tool === 'text' && (
              <p>
                Tocca la mappa per aggiungere un&apos;etichetta fissa o una <strong className="text-foreground">Nota a comparsa</strong>. Tocca un segnalino esistente per aprire/chiudere la sua nota.
              </p>
            )}
            {tool === 'pin' && (
              <p>
                Tocca la mappa per piazzare un segnalino (<strong className="text-foreground">PNG con foto</strong>, <strong className="text-foreground">Scrigno</strong>, <strong className="text-foreground">Oggetti/Armi</strong> o <strong className="text-foreground">Nota a comparsa</strong>).
              </p>
            )}
            {tool === 'ruler' && (
              <p>
                Trascina tra due punti sulla mappa per misurare la distanza reale ({grid.metersPerCell} m / cella).
              </p>
            )}
            {tool === 'eyedropper' && (
              <p>
                Tocca un punto della mappa per prelevare il colore esatto.
              </p>
            )}
            {tool === 'pan' && (
              <p>
                Trascina per spostarti sulla mappa o usa due dita / rotellina per lo zoom.
              </p>
            )}
          </div>
        )}
      </TabsContent>

      {/* TAB LIVELLI */}
      <TabsContent value="livelli" className="space-y-3 mt-0 flex-1 overflow-y-auto pr-1">
        <div className="flex items-center justify-between gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-xs gap-1 flex-1"
            onClick={onAddLayer}
          >
            <Plus className="h-3.5 w-3.5" /> Nuovo Livello
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-7 w-7"
            title="Unisci livello attivo con quello sottostante"
            disabled={layers.findIndex((l) => l.id === activeLayerId) <= 0}
            onClick={onMergeLayerDown}
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-7 w-7"
            title="Svuota contenuto del livello attivo"
            disabled={activeLayer?.locked}
            onClick={onClearActiveLayer}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="space-y-1.5">
          {[...layers].reverse().map((layer) => {
            const isActive = layer.id === activeLayerId;
            const idxInOriginal = layers.findIndex((l) => l.id === layer.id);
            return (
              <div
                key={layer.id}
                onClick={() => setActiveLayerId(layer.id)}
                className={cn(
                  'rounded-md border p-2 cursor-pointer transition-colors space-y-1.5',
                  isActive
                    ? 'border-primary bg-primary/10'
                    : 'border-border/60 bg-background/40 hover:border-border'
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Layers className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    <span className="text-xs font-medium truncate">{layer.name}</span>
                    {layer.kind === 'secrets' && (
                      <Badge variant="outline" className="h-4 px-1 text-[10px] border-amber-500/50 text-amber-400">
                        Master
                      </Badge>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-0.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      disabled={idxInOriginal >= layers.length - 1}
                      onClick={() => onMoveLayer(layer.id, 'up')}
                      title="Sposta su"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      disabled={idxInOriginal <= 0}
                      onClick={() => onMoveLayer(layer.id, 'down')}
                      title="Sposta giù"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => onToggleLayerVisibility(layer.id)}
                      title={layer.visible ? 'Nascondi livello' : 'Mostra livello'}
                    >
                      {layer.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-muted-foreground" />}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => onToggleLayerLock(layer.id)}
                      title={layer.locked ? 'Sblocca livello' : 'Blocca livello'}
                    >
                      {layer.locked ? <Lock className="h-3 w-3 text-amber-500" /> : <Unlock className="h-3 w-3 text-muted-foreground" />}
                    </Button>
                    {layer.kind === 'custom' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6 text-destructive"
                        onClick={() => onDeleteLayer(layer.id)}
                        title="Elimina livello"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                </div>

                {isActive && (
                  <div
                    className="flex items-center gap-2 pt-0.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] text-muted-foreground w-14">Opacità</span>
                    <Slider
                      min={0}
                      max={100}
                      step={5}
                      value={[Math.round(layer.opacity * 100)]}
                      onValueChange={([v]) => onLayerOpacity(layer.id, v / 100)}
                    />
                    <span className="text-[11px] font-mono tabular-nums w-8 text-right">
                      {Math.round(layer.opacity * 100)}%
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </TabsContent>

      {/* TAB TIMBRI */}
      <TabsContent value="timbri" className="space-y-3 mt-0 flex-1 overflow-y-auto pr-1">
        {selectedStamp && (
          <div className="rounded-md border border-primary/40 bg-primary/10 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Timbro Selezionato</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-destructive"
                onClick={() => {
                  setStamps((prev) => prev.filter((s) => s.id !== selectedStamp.id));
                  setSelectedStampId(null);
                  onMarkDirty();
                }}
                title="Elimina timbro"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>

            {selectedStamp.kind === 'text-label' && (
              <Input
                value={selectedStamp.label || ''}
                onChange={(e) =>
                  setStamps((prev) =>
                    prev.map((s) =>
                      s.id === selectedStamp.id ? { ...s, label: e.target.value } : s
                    )
                  )
                }
                className="h-7 text-xs bg-background/70"
              />
            )}

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span>Scala</span>
                <span className="font-mono tabular-nums">{selectedStamp.scale.toFixed(2)}x</span>
              </div>
              <Slider
                min={30}
                max={350}
                step={5}
                value={[Math.round(selectedStamp.scale * 100)]}
                onValueChange={([v]) =>
                  setStamps((prev) =>
                    prev.map((s) =>
                      s.id === selectedStamp.id ? { ...s, scale: v / 100 } : s
                    )
                  )
                }
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span>Rotazione</span>
                <span className="font-mono tabular-nums">{Math.round(selectedStamp.rotation)}°</span>
              </div>
              <Slider
                min={-180}
                max={180}
                step={5}
                value={[Math.round(selectedStamp.rotation)]}
                onValueChange={([v]) =>
                  setStamps((prev) =>
                    prev.map((s) =>
                      s.id === selectedStamp.id ? { ...s, rotation: v } : s
                    )
                  )
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                <input
                  type="color"
                  value={selectedStamp.color}
                  onChange={(e) =>
                    setStamps((prev) =>
                      prev.map((s) =>
                        s.id === selectedStamp.id ? { ...s, color: e.target.value } : s
                      )
                    )
                  }
                  className="h-6 w-6 rounded border border-border bg-transparent cursor-pointer"
                />
                Colore
              </label>
              <div className="flex items-center gap-1.5">
                <Label htmlFor="studio-sel-stamp-master" className="text-[11px] cursor-pointer">
                  Solo Master
                </Label>
                <Switch
                  id="studio-sel-stamp-master"
                  checked={Boolean(selectedStamp.masterOnly)}
                  onCheckedChange={(v) =>
                    setStamps((prev) =>
                      prev.map((s) =>
                        s.id === selectedStamp.id ? { ...s, masterOnly: v } : s
                      )
                    )
                  }
                  className="scale-75"
                />
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-4 gap-1">
          {STAMP_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setStampCategory(cat.id)}
              className={cn(
                'rounded border py-1 text-[11px] font-medium transition-colors',
                stampCategory === cat.id
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background/40 border-border/60 text-muted-foreground hover:text-foreground'
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-1.5 max-h-56 overflow-y-auto pr-1">
          {filteredStamps.map((preset) => {
            const active = activeStampKind === preset.kind && tool === 'stamp';
            return (
              <button
                key={preset.kind}
                type="button"
                onClick={() => onSelectStampPreset(preset.kind)}
                className={cn(
                  'flex flex-col items-center justify-center gap-1 rounded-md border p-1.5 transition-colors',
                  active
                    ? 'border-primary bg-primary/15 text-foreground'
                    : 'border-border/60 bg-background/40 text-muted-foreground hover:text-foreground hover:border-border'
                )}
              >
                <StampMiniPreview kind={preset.kind} color={preset.defaultColor} />
                <span className="text-[10px] font-medium text-center leading-tight line-clamp-1">
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-2 pt-2 border-t border-border/50">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Parametri Nuovo Timbro
          </span>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-muted-foreground">Scala</span>
              <span className="font-mono tabular-nums">{stampScale.toFixed(2)}x</span>
            </div>
            <Slider
              min={30}
              max={300}
              step={5}
              value={[Math.round(stampScale * 100)]}
              onValueChange={([v]) => setStampScale(v / 100)}
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-muted-foreground">Rotazione</span>
              <span className="font-mono tabular-nums">{stampRotation}°</span>
            </div>
            <div className="flex items-center gap-2">
              <Slider
                min={-180}
                max={180}
                step={15}
                value={[stampRotation]}
                onValueChange={([v]) => setStampRotation(v)}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-6 w-6 shrink-0"
                onClick={() => setStampRotation((r) => (r + 45 > 180 ? r - 315 : r + 45))}
                title="Ruota +45°"
              >
                <RotateCw className="h-3 w-3" />
              </Button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="color"
                value={stampColor}
                onChange={(e) => setStampColor(e.target.value)}
                className="h-6 w-6 rounded border border-border bg-transparent cursor-pointer"
              />
              <span className="text-muted-foreground">Tinta</span>
            </label>
            <div className="flex items-center gap-2 w-32">
              <span className="text-[11px] text-muted-foreground">Opacità</span>
              <Slider
                min={20}
                max={100}
                step={5}
                value={[Math.round(stampOpacity * 100)]}
                onValueChange={([v]) => setStampOpacity(v / 100)}
              />
            </div>
          </div>
        </div>
      </TabsContent>

      {/* TAB GRIGLIA & STILE */}
      <TabsContent value="griglia" className="space-y-3.5 mt-0 flex-1 overflow-y-auto pr-1">
        <div className="space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5" /> Stile & Sfondo Tela
          </span>
          <Select
            value={visualStyle}
            onValueChange={(v: VisualStyle) => {
              setVisualStyle(v);
              onMarkDirty();
            }}
          >
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="parchment">Pergamena Antica</SelectItem>
              <SelectItem value="standard">Standard Carta</SelectItem>
              <SelectItem value="blueprint">Blueprint Tecnico</SelectItem>
              <SelectItem value="night">Notturno / Sotterraneo</SelectItem>
            </SelectContent>
          </Select>

          {visualStyle === 'standard' && (
            <label className="flex items-center justify-between text-xs pt-1 cursor-pointer">
              <span className="text-muted-foreground">Colore base sfondo</span>
              <input
                type="color"
                value={backgroundColor}
                onChange={(e) => {
                  setBackgroundColor(e.target.value);
                  onMarkDirty();
                }}
                className="h-7 w-10 rounded border border-border bg-transparent cursor-pointer"
              />
            </label>
          )}
        </div>

        <div className="space-y-2.5 pt-2.5 border-t border-border/50">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Grid className="h-3.5 w-3.5" /> Griglia Tattica
          </span>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'none', label: 'Nessuna' },
                { id: 'square', label: 'Quadretti' },
                { id: 'hex', label: 'Esagoni' },
              ] as const
            ).map((gt) => (
              <button
                key={gt.id}
                type="button"
                onClick={() => {
                  setGrid((g) => ({ ...g, type: gt.id }));
                  onMarkDirty();
                }}
                className={cn(
                  'rounded border py-1 text-[11px] font-medium transition-colors',
                  grid.type === gt.id
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background/40 border-border/60 text-muted-foreground hover:text-foreground'
                )}
              >
                {gt.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Dimensione Cella</span>
              <span className="font-mono tabular-nums">{grid.size} px</span>
            </div>
            <Slider
              min={24}
              max={140}
              step={4}
              value={[grid.size]}
              onValueChange={([v]) => {
                setGrid((g) => ({ ...g, size: v }));
                onMarkDirty();
              }}
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">Opacità Griglia</span>
              <span className="font-mono tabular-nums">{Math.round(grid.opacity * 100)}%</span>
            </div>
            <Slider
              min={5}
              max={90}
              step={5}
              value={[Math.round(grid.opacity * 100)]}
              onValueChange={([v]) => {
                setGrid((g) => ({ ...g, opacity: v / 100 }));
                onMarkDirty();
              }}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="color"
                value={grid.color}
                onChange={(e) => {
                  setGrid((g) => ({ ...g, color: e.target.value }));
                  onMarkDirty();
                }}
                className="h-6 w-6 rounded border border-border bg-transparent cursor-pointer"
              />
              <span className="text-muted-foreground">Colore</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">Scala (m):</span>
              <Input
                type="number"
                min={0.5}
                max={5000}
                step={0.5}
                value={grid.metersPerCell}
                onChange={(e) =>
                  setGrid((g) => ({
                    ...g,
                    metersPerCell: Math.max(0.5, Number(e.target.value) || 1.5),
                  }))
                }
                className="h-7 w-16 text-xs font-mono tabular-nums"
              />
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-2.5 border-t border-border/50">
          <div className="flex items-center justify-between">
            <Label htmlFor="studio-fog-toggle" className="text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <Cloud className="h-3.5 w-3.5" /> Nebbia di Guerra
            </Label>
            <Switch
              id="studio-fog-toggle"
              checked={fogEnabled}
              onCheckedChange={(v) => {
                setFogEnabled(v);
                onMarkDirty();
              }}
              className="scale-75"
            />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={onCoverAllFog}
            >
              Copri Tutto
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={onClearAllFog}
            >
              Svela Tutto
            </Button>
          </div>
        </div>
      </TabsContent>

      {/* TAB PIN & NOTE */}
      <TabsContent value="pin" className="space-y-3 mt-0 flex-1 overflow-y-auto pr-1">
        <div className="space-y-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Seleziona Categoria Segnalino
          </span>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={() => {
                setPinMainSection('database');
              }}
              className={cn(
                'py-1.5 px-2 rounded-md text-xs font-semibold border transition-colors text-center',
                pinMainSection === 'database'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background/50 text-muted-foreground border-border/70 hover:text-foreground'
              )}
            >
              Database
            </button>
            <button
              type="button"
              onClick={() => {
                setPinMainSection('treasure');
                onPlaceCenterPin('treasure');
              }}
              className={cn(
                'py-1.5 px-2 rounded-md text-xs font-semibold border transition-colors text-center',
                pinMainSection === 'treasure'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background/50 text-muted-foreground border-border/70 hover:text-foreground'
              )}
            >
              Scrigno
            </button>
            <button
              type="button"
              onClick={() => {
                setPinMainSection('note');
                onPlaceCenterPin('note');
              }}
              className={cn(
                'py-1.5 px-2 rounded-md text-xs font-semibold border transition-colors text-center',
                pinMainSection === 'note'
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background/50 text-muted-foreground border-border/70 hover:text-foreground'
              )}
            >
              Note
            </button>
          </div>

          {pinMainSection === 'database' && (
            <div className="grid grid-cols-4 gap-1 pt-1">
              {(
                [
                  { id: 'npc', label: 'PNG' },
                  { id: 'item', label: 'Oggetti' },
                  { id: 'weapon', label: 'Armi' },
                  { id: 'armor', label: 'Armature' },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setPinDbSubSection(sub.id);
                    onPlaceCenterPin(sub.id);
                  }}
                  className={cn(
                    'py-1 px-1 rounded text-[11px] font-medium border transition-colors text-center truncate',
                    pinDbSubSection === sub.id
                      ? 'bg-secondary text-secondary-foreground border-primary/60 font-semibold'
                      : 'bg-background/40 text-muted-foreground border-border/60 hover:text-foreground'
                  )}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}

          <p className="text-[11px] text-muted-foreground leading-snug pt-1">
            Tocca la mappa con lo strumento Segnalino o Sposta per posizionare l&apos;elemento. Trascina i PIN sulla mappa per spostarli. Tocca un PIN per aprire la sua nota.
          </p>
        </div>

        {selectedPin && (
          <div className="rounded-md border border-primary/40 bg-primary/10 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {selectedPin.imageUrl && (
                  <img
                    src={selectedPin.imageUrl}
                    alt={selectedPin.title}
                    className="h-7 w-7 rounded-full object-cover border border-primary/40 shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <span className="text-xs font-semibold block truncate">
                    Segnalino #{selectedPin.number}
                  </span>
                  {selectedPin.entityMeta && (
                    <span className="text-[10px] text-muted-foreground block truncate">
                      {selectedPin.entityMeta}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {selectedPin.imageUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground"
                    title="Rimuovi foto segnalino"
                    onClick={() => {
                      setPins((prev) =>
                        prev.map((p) => (p.id === selectedPin.id ? { ...p, imageUrl: null } : p))
                      );
                      onMarkDirty();
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-destructive"
                  onClick={() => {
                    setPins((prev) => prev.filter((p) => p.id !== selectedPin.id));
                    setSelectedPinId(null);
                    onMarkDirty();
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <Input
              value={selectedPin.title}
              onChange={(e) => {
                setPins((prev) =>
                  prev.map((p) => (p.id === selectedPin.id ? { ...p, title: e.target.value } : p))
                );
                onMarkDirty();
              }}
              className="h-7 text-xs bg-background/70"
              placeholder="Titolo stanza, PNG, oggetto o nota..."
            />
            <Textarea
              value={selectedPin.content}
              onChange={(e) => {
                setPins((prev) =>
                  prev.map((p) => (p.id === selectedPin.id ? { ...p, content: e.target.value } : p))
                );
                onMarkDirty();
              }}
              rows={3}
              className="text-xs bg-background/70 resize-none"
              placeholder="Note a comparsa, CD trappole, contenuto scrigno..."
            />
            <div className="flex items-center justify-between gap-2">
              <Select
                value={selectedPin.category}
                onValueChange={(v: PinCategory) => {
                  setPins((prev) =>
                    prev.map((p) => (p.id === selectedPin.id ? { ...p, category: v } : p))
                  );
                  onMarkDirty();
                }}
              >
                <SelectTrigger className="h-7 w-32 text-xs">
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

              <div className="flex items-center gap-1.5">
                <Label htmlFor="studio-sel-pin-master" className="text-[11px] cursor-pointer">
                  Solo Master
                </Label>
                <Switch
                  id="studio-sel-pin-master"
                  checked={selectedPin.masterOnly}
                  onCheckedChange={(v) => {
                    setPins((prev) =>
                      prev.map((p) => (p.id === selectedPin.id ? { ...p, masterOnly: v } : p))
                    );
                    onMarkDirty();
                  }}
                  className="scale-75"
                />
              </div>
            </div>
          </div>
        )}

        <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
          {pins.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">
              Nessun segnalino inserito. Seleziona lo strumento Segnalino e tocca la mappa.
            </p>
          ) : (
            pins.map((pin) => {
              const meta = PIN_CATEGORY_META[pin.category] || PIN_CATEGORY_META.room;
              const active = pin.id === selectedPinId;
              const miniIcon = renderPinMiniIcon(pin.category);
              return (
                <div
                  key={pin.id}
                  onClick={() => setSelectedPinId(pin.id)}
                  className={cn(
                    'flex items-start gap-2 rounded-md border p-2 cursor-pointer transition-colors',
                    active
                      ? 'border-primary bg-primary/10'
                      : 'border-border/60 bg-background/40 hover:border-border'
                  )}
                >
                  {pin.imageUrl ? (
                    <div className="relative h-7 w-7 shrink-0 mt-0.5">
                      <img
                        src={pin.imageUrl}
                        alt={pin.title}
                        className="h-7 w-7 rounded-full object-cover border border-border"
                      />
                      <span
                        className={cn(
                          'absolute -top-1 -right-1 flex h-3.5 min-w-3.5 px-0.5 items-center justify-center rounded-full text-[9px] font-bold text-white',
                          meta.colorClass
                        )}
                      >
                        {pin.number}
                      </span>
                    </div>
                  ) : (
                    <span
                      className={cn(
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white mt-0.5',
                        meta.colorClass
                      )}
                      title={meta.label}
                    >
                      {miniIcon || pin.number}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-medium truncate">
                        #{pin.number} {pin.title}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <Badge variant="secondary" className="h-4 px-1 text-[9px]">
                          {meta.label.split(' ')[0]}
                        </Badge>
                        {pin.masterOnly && (
                          <Badge variant="outline" className="h-4 px-1 text-[10px] border-amber-500/50 text-amber-400">
                            DM
                          </Badge>
                        )}
                      </div>
                    </div>
                    {pin.entityMeta && (
                      <p className="text-[10px] text-primary/90 truncate">{pin.entityMeta}</p>
                    )}
                    {pin.content && (
                      <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                        {pin.content}
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </TabsContent>
    </Tabs>
  );
}
