'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  Gem,
  Grid,
  List,
  Loader2,
  Lock,
  Map as MapIcon,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Sword,
  User,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { cn, normalizeCompendiumName, safeJsonParse } from '@/lib/utils';
import type {
  Armor,
  CampaignMap,
  MagicItem,
  Npc,
  NpcDetails,
  Weapon,
} from '@/lib/types';
import { drawMapStamp } from '@/components/map-studio/stamps';
import { PIN_CATEGORY_META } from '@/components/map-studio/studio-sidebar';
import type {
  GridSettings,
  MapLayerMeta,
  MapPin as StudioMapPin,
  MapStamp,
  PinCategory,
  SavedMapProjectData,
  VisualStyle,
} from '@/components/map-studio/types';

export type NarrationSidebarTab = 'mappe' | 'oggetti' | 'png';
export type NarrationObjectSubTab = 'all' | 'item' | 'weapon' | 'armor';

const PIN_COLORS: Record<PinCategory, string> = {
  room: '#2563eb',
  trap: '#dc2626',
  treasure: '#d97706',
  npc: '#059669',
  item: '#0d9488',
  weapon: '#e11d48',
  armor: '#4f46e5',
  note: '#ca8a04',
  secret: '#9333ea',
  clue: '#0284c7',
};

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

function drawPinGlyph(
  ctx: CanvasRenderingContext2D,
  category: PinCategory,
  pinNumber: number
) {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (category) {
    case 'treasure': {
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-8, -2, 16, 9, 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.moveTo(-8, -2);
      ctx.quadraticCurveTo(0, -10, 8, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-5, -5.5, 2, 12.5);
      ctx.fillRect(3, -5.5, 2, 12.5);
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'npc': {
      ctx.beginPath();
      ctx.arc(0, -4.5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-7, 7);
      ctx.quadraticCurveTo(-7, 1, 0, 1);
      ctx.quadraticCurveTo(7, 1, 7, 7);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'item': {
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, -1);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, -1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-7, -1);
      ctx.lineTo(7, -1);
      ctx.moveTo(0, -8);
      ctx.lineTo(0, 8);
      ctx.stroke();
      break;
    }
    case 'weapon': {
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(2.4, -6);
      ctx.lineTo(2, 4);
      ctx.lineTo(-2, 4);
      ctx.lineTo(-2.4, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-5.5, 3.5, 11, 2.2);
      ctx.fillRect(-1.3, 5.5, 2.6, 4);
      ctx.beginPath();
      ctx.arc(0, 10, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'armor': {
      ctx.beginPath();
      ctx.moveTo(-6.5, -7);
      ctx.lineTo(6.5, -7);
      ctx.lineTo(6.5, 0);
      ctx.quadraticCurveTo(6.5, 7, 0, 9.5);
      ctx.quadraticCurveTo(-6.5, 7, -6.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.5)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(0, 7);
      ctx.moveTo(-4, -1.5);
      ctx.lineTo(4, -1.5);
      ctx.stroke();
      break;
    }
    case 'note': {
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(3, -8);
      ctx.lineTo(6.5, -4.5);
      ctx.lineTo(6.5, 8);
      ctx.lineTo(-6, 8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-3.5, -2.5);
      ctx.lineTo(3.5, -2.5);
      ctx.moveTo(-3.5, 1);
      ctx.lineTo(3.5, 1);
      ctx.moveTo(-3.5, 4.5);
      ctx.lineTo(1.5, 4.5);
      ctx.stroke();
      break;
    }
    case 'trap': {
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(8, 7);
      ctx.lineTo(-8, 7);
      ctx.closePath();
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.font = '900 10px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 2);
      break;
    }
    case 'secret': {
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.quadraticCurveTo(0, -6.5, 8, 0);
      ctx.quadraticCurveTo(0, 6.5, -8, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'clue': {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-1.5, -1.5, 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2.5, 2.5);
      ctx.lineTo(7, 7);
      ctx.stroke();
      break;
    }
    case 'room':
    default: {
      ctx.font = '700 12px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(pinNumber), 0, 0.5);
      break;
    }
  }
  ctx.restore();
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (src.startsWith('http://') || src.startsWith('https://')) {
      try {
        if (typeof window !== 'undefined' && new URL(src).origin !== window.location.origin) {
          img.crossOrigin = 'anonymous';
        }
      } catch {
        // ignore URL parse error
      }
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function parseMapProjectData(map: CampaignMap): SavedMapProjectData | null {
  const raw = safeJsonParse<Partial<SavedMapProjectData>>(map.projectData, null as any);
  if (!raw || typeof raw !== 'object') return null;
  const width = Number(raw.width) || Number(map.width) || 1600;
  const height = Number(raw.height) || Number(map.height) || 1120;
  const layers: Array<MapLayerMeta & { imageDataUrl: string }> = Array.isArray(raw.layers)
    ? raw.layers
    : [];
  const stamps: MapStamp[] = Array.isArray(raw.stamps) ? raw.stamps : [];
  const pins: StudioMapPin[] = Array.isArray(raw.pins) ? raw.pins : [];
  const grid: GridSettings = raw.grid || {
    type: 'none',
    size: 48,
    color: '#1e293b',
    opacity: 0.25,
    metersPerCell: 1.5,
  };
  const visualStyle: VisualStyle = raw.visualStyle || 'standard';

  return {
    version: 2,
    width,
    height,
    backgroundColor: raw.backgroundColor || '#f5efe0',
    visualStyle,
    layers,
    stamps,
    pins,
    grid,
    fogEnabled: Boolean(raw.fogEnabled),
    fogDataUrl: raw.fogDataUrl || null,
    prompt: raw.prompt,
    mapType: raw.mapType,
  };
}

function buildOverlayEntityFromNpc(npc: Npc) {
  const details = safeJsonParse<Partial<NpcDetails>>(npc.details, {});
  return {
    id: npc.id,
    name: npc.name,
    type: 'Npc',
    race: npc.race,
    alignment: npc.alignment,
    gender: npc.gender,
    age: npc.age,
    status: npc.status,
    description:
      details.appearance || details.occupation || npc.role || npc.race || 'Personaggio della campagna.',
    stats: details,
    details,
  };
}

function buildOverlayEntityFromMagicItem(item: MagicItem, fallbackType: 'MagicItem' | 'Weapon' | 'Armor' = 'MagicItem') {
  const entityType =
    fallbackType === 'MagicItem'
      ? isWeaponItem(item)
        ? 'Weapon'
        : isArmorItem(item)
          ? 'Armor'
          : 'MagicItem'
      : fallbackType;
  return {
    id: item.id,
    name: item.name,
    type: entityType,
    description: item.description || '',
    stats: item,
  };
}

function buildOverlayEntityFromWeapon(w: Weapon) {
  const summary = [
    w.type,
    w.damage ? `Danni: ${w.damage}` : '',
    w.properties ? `Proprietà: ${w.properties}` : '',
    w.mastery ? `Padronanza: ${w.mastery}` : '',
    w.weight ? `Peso: ${w.weight}` : '',
    w.cost ? `Costo: ${w.cost}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  return {
    id: w.id || `weapon:${w.name}`,
    name: w.name,
    type: 'Weapon',
    description: summary || 'Arma dell\'armeria.',
    stats: {
      ...w,
      type: w.type || 'Arma',
      rarity: w.rarity || 'Comune',
      description: summary,
    },
  };
}

function buildOverlayEntityFromArmor(a: Armor) {
  const summary = [
    a.type,
    a.armorClass ? `CA: ${a.armorClass}` : '',
    a.strength ? `Forza: ${a.strength}` : '',
    a.stealth ? `Furtività: ${a.stealth}` : '',
    a.weight ? `Peso: ${a.weight}` : '',
    a.cost ? `Costo: ${a.cost}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  return {
    id: a.id || `armor:${a.name}`,
    name: a.name,
    type: 'Armor',
    description: summary || 'Armatura / scudo dell\'armeria.',
    stats: {
      ...a,
      type: a.type || 'Armatura',
      rarity: a.rarity || 'Comune',
      description: summary,
    },
  };
}

function matchPinToEntity(
  pin: StudioMapPin,
  npcs: Npc[],
  items: MagicItem[],
  weapons: Weapon[],
  armor: Armor[],
  magicWeapons: MagicItem[],
  magicArmor: MagicItem[]
): any | null {
  const normTitle = normalizeCompendiumName(pin.title);

  // Explicit entityType/entityId match first
  if (pin.entityType === 'npc' || pin.category === 'npc') {
    const found = npcs.find(
      (n) =>
        (pin.entityId && n.id === pin.entityId) ||
        normalizeCompendiumName(n.name) === normTitle
    );
    if (found) return buildOverlayEntityFromNpc(found);
  }

  if (pin.entityType === 'weapon' || pin.category === 'weapon') {
    const mw = magicWeapons.find(
      (i) =>
        (pin.entityId && i.id === pin.entityId) ||
        normalizeCompendiumName(i.name) === normTitle
    );
    if (mw) return buildOverlayEntityFromMagicItem(mw, 'Weapon');
    const w = weapons.find(
      (i) =>
        (pin.entityId && i.id === pin.entityId) ||
        normalizeCompendiumName(i.name) === normTitle
    );
    if (w) return buildOverlayEntityFromWeapon(w);
  }

  if (pin.entityType === 'armor' || pin.category === 'armor') {
    const ma = magicArmor.find(
      (i) =>
        (pin.entityId && i.id === pin.entityId) ||
        normalizeCompendiumName(i.name) === normTitle
    );
    if (ma) return buildOverlayEntityFromMagicItem(ma, 'Armor');
    const a = armor.find(
      (i) =>
        (pin.entityId && i.id === pin.entityId) ||
        normalizeCompendiumName(i.name) === normTitle
    );
    if (a) return buildOverlayEntityFromArmor(a);
  }

  if (pin.entityType === 'item' || pin.category === 'item' || pin.category === 'treasure') {
    const it = items.find(
      (i) =>
        (pin.entityId && i.id === pin.entityId) ||
        normalizeCompendiumName(i.name) === normTitle
    );
    if (it) return buildOverlayEntityFromMagicItem(it, 'MagicItem');
  }

  return null;
}

export interface ReadOnlyMapViewerModalProps {
  map: CampaignMap | null;
  open: boolean;
  onClose: () => void;
  onOpenEntity: (entity: any) => void;
  suppressEscape?: boolean;
  npcs: Npc[];
  items: MagicItem[];
  weapons: Weapon[];
  armor: Armor[];
  magicWeapons: MagicItem[];
  magicArmor: MagicItem[];
}

export function ReadOnlyMapViewerModal({
  map,
  open,
  onClose,
  onOpenEntity,
  suppressEscape = false,
  npcs,
  items,
  weapons,
  armor,
  magicWeapons,
  magicArmor,
}: ReadOnlyMapViewerModalProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layerImgCacheRef = useRef<Map<string, HTMLImageElement | null>>(new Map());
  const fogImgRef = useRef<HTMLImageElement | null>(null);
  const fallbackImgRef = useRef<HTMLImageElement | null>(null);
  const pinImgCacheRef = useRef<Map<string, HTMLImageElement | null>>(new Map());

  const [assetsReadyTick, setAssetsReadyTick] = useState(0);
  const [isLoadingMapAssets, setIsLoadingMapAssets] = useState(false);

  // View-only toggles
  const [showMasterSecrets, setShowMasterSecrets] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showFog, setShowFog] = useState(true);
  const [showPins, setShowPins] = useState(true);
  const [showPinList, setShowPinList] = useState(false);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  // Pan & zoom state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const panRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  zoomRef.current = zoom;
  panRef.current = pan;

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    originPanX: 0,
    originPanY: 0,
    moved: false,
  });

  const touchesRef = useRef<Map<number, { clientX: number; clientY: number }>>(new Map());
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startPanX: number;
    startPanY: number;
  }>({
    active: false,
    startDist: 1,
    startZoom: 1,
    startMidX: 0,
    startMidY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  const project = useMemo(() => (map ? parseMapProjectData(map) : null), [map]);
  const width = project?.width || Number(map?.width) || 1600;
  const height = project?.height || Number(map?.height) || 1120;

  const hasSecrets = useMemo(() => {
    if (!project) return false;
    return (
      project.layers.some((l) => l.kind === 'secrets') ||
      project.stamps.some((s) => s.masterOnly) ||
      project.pins.some((p) => p.masterOnly)
    );
  }, [project]);

  const hasGrid = Boolean(project?.grid && project.grid.type !== 'none' && project.grid.size >= 12);
  const hasFog = Boolean(project?.fogEnabled && project?.fogDataUrl);

  const visiblePins = useMemo(() => {
    if (!project) return [];
    return project.pins
      .filter((p) => showMasterSecrets || !p.masterOnly)
      .sort((a, b) => (a.number || 0) - (b.number || 0));
  }, [project, showMasterSecrets]);

  const selectedPin = useMemo(
    () => visiblePins.find((p) => p.id === selectedPinId) || null,
    [visiblePins, selectedPinId]
  );

  const matchedSelectedEntity = useMemo(() => {
    if (!selectedPin) return null;
    return matchPinToEntity(
      selectedPin,
      npcs,
      items,
      weapons,
      armor,
      magicWeapons,
      magicArmor
    );
  }, [selectedPin, npcs, items, weapons, armor, magicWeapons, magicArmor]);

  const fitMapToViewport = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const vw = vp.clientWidth;
    const vh = vp.clientHeight;
    if (vw <= 0 || vh <= 0) return;
    const pad = 24;
    const nextZoom = Math.max(
      0.15,
      Math.min(1.5, Number(Math.min((vw - pad) / width, (vh - pad) / height).toFixed(3)))
    );
    setZoom(nextZoom);
    setPan({ x: 0, y: 0 });
  }, [width, height]);

  // Reset state & preload images when a map opens
  useEffect(() => {
    if (!open || !map) return;

    setSelectedPinId(null);
    setShowPinList(false);
    setShowMasterSecrets(true);
    setShowGrid(true);
    setShowFog(true);
    setShowPins(true);

    layerImgCacheRef.current.clear();
    pinImgCacheRef.current.clear();
    fogImgRef.current = null;
    fallbackImgRef.current = null;

    let cancelled = false;
    setIsLoadingMapAssets(true);

    const loadAll = async () => {
      const tasks: Array<Promise<void>> = [];

      if (project && project.layers.length > 0) {
        for (const layer of project.layers) {
          if (!layer.imageDataUrl) continue;
          tasks.push(
            loadImageElement(layer.imageDataUrl).then((img) => {
              if (!cancelled) layerImgCacheRef.current.set(layer.id, img);
            })
          );
        }
        if (project.fogDataUrl) {
          tasks.push(
            loadImageElement(project.fogDataUrl).then((img) => {
              if (!cancelled) fogImgRef.current = img;
            })
          );
        }
      } else if (map.thumbnailDataUrl) {
        tasks.push(
          loadImageElement(map.thumbnailDataUrl).then((img) => {
            if (!cancelled) fallbackImgRef.current = img;
          })
        );
      }

      if (project) {
        for (const pin of project.pins) {
          const url = pin.imageUrl?.trim();
          if (!url) continue;
          tasks.push(
            loadImageElement(url).then((img) => {
              if (!cancelled) pinImgCacheRef.current.set(url, img);
            })
          );
        }
      }

      await Promise.all(tasks);
      if (!cancelled) {
        setIsLoadingMapAssets(false);
        setAssetsReadyTick((t) => t + 1);
      }
    };

    void loadAll();
    const raf = requestAnimationFrame(() => fitMapToViewport());

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [open, map, project, fitMapToViewport]);

  // Refit on window resize while open
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      // Keep zoom sane if viewport shrinks drastically
      const vp = viewportRef.current;
      if (!vp) return;
      if (vp.clientWidth > 0 && vp.clientHeight > 0 && zoomRef.current < 0.16) {
        fitMapToViewport();
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open, fitMapToViewport]);

  // Lock body scroll & Escape handler
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (suppressEscape) return;
      if (e.key === 'Escape') {
        if (selectedPinId) {
          setSelectedPinId(null);
        } else {
          onClose();
        }
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(3.5, Number((z * 1.18).toFixed(3))));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(0.15, Number((z / 1.18).toFixed(3))));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, suppressEscape, selectedPinId]);

  // Composite render (read-only)
  useEffect(() => {
    if (!open || !map) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const visualStyle: VisualStyle = project?.visualStyle || 'standard';
    ctx.save();
    ctx.clearRect(0, 0, width, height);

    let bg = project?.backgroundColor || '#f5efe0';
    if (visualStyle === 'parchment') bg = '#efe2c3';
    else if (visualStyle === 'blueprint') bg = '#0b2c4d';
    else if (visualStyle === 'night') bg = '#111318';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    if (visualStyle === 'parchment') {
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        width * 0.15,
        width / 2,
        height / 2,
        width * 0.72
      );
      grad.addColorStop(0, 'rgba(255,250,235,0.22)');
      grad.addColorStop(1, 'rgba(130,95,45,0.22)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    if (project && project.layers.length > 0) {
      const hideMaster = !showMasterSecrets;
      for (const layer of project.layers) {
        if (!layer.visible) continue;
        if (hideMaster && layer.kind === 'secrets') continue;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity ?? 1));
        if (visualStyle === 'blueprint') {
          ctx.filter = 'contrast(1.1) saturate(0.7)';
        } else if (visualStyle === 'night') {
          ctx.filter = 'brightness(0.84) contrast(1.08)';
        }

        const layerImg = layerImgCacheRef.current.get(layer.id);
        if (layerImg) {
          ctx.drawImage(layerImg, 0, 0, width, height);
        }

        for (const st of project.stamps) {
          if (st.layerId !== layer.id) continue;
          if (hideMaster && st.masterOnly) continue;
          drawMapStamp(ctx, st, false);
        }
        ctx.restore();
      }

      const layerIds = new Set(project.layers.map((l) => l.id));
      for (const st of project.stamps) {
        if (!layerIds.has(st.layerId)) {
          if (hideMaster && st.masterOnly) continue;
          drawMapStamp(ctx, st, false);
        }
      }
    } else if (fallbackImgRef.current) {
      ctx.drawImage(fallbackImgRef.current, 0, 0, width, height);
    }

    // Optional Grid Overlay
    if (showGrid && project?.grid && project.grid.type !== 'none' && project.grid.size >= 12) {
      const g = project.grid;
      ctx.save();
      ctx.globalAlpha = Math.max(0.03, Math.min(0.95, g.opacity));
      ctx.strokeStyle = g.color || '#1e293b';
      ctx.lineWidth = 1;
      if (g.type === 'square') {
        const step = g.size;
        ctx.beginPath();
        for (let x = step; x < width; x += step) {
          ctx.moveTo(x + 0.5, 0);
          ctx.lineTo(x + 0.5, height);
        }
        for (let y = step; y < height; y += step) {
          ctx.moveTo(0, y + 0.5);
          ctx.lineTo(width, y + 0.5);
        }
        ctx.stroke();
      } else if (g.type === 'hex') {
        const r = g.size * 0.58;
        const hexH = Math.sqrt(3) * r;
        const horizStep = r * 1.5;
        ctx.beginPath();
        let col = 0;
        for (let x = r; x < width + r; x += horizStep, col++) {
          const yOffset = col % 2 === 1 ? hexH / 2 : 0;
          for (let y = yOffset; y < height + hexH; y += hexH) {
            for (let k = 0; k < 6; k++) {
              const a = (Math.PI / 3) * k;
              const vx = x + r * Math.cos(a);
              const vy = y + r * Math.sin(a);
              if (k === 0) ctx.moveTo(vx, vy);
              else ctx.lineTo(vx, vy);
            }
            ctx.closePath();
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Optional Fog of War
    if (showFog && project?.fogEnabled && fogImgRef.current) {
      ctx.save();
      ctx.globalAlpha = showMasterSecrets ? 0.58 : 0.98;
      ctx.drawImage(fogImgRef.current, 0, 0, width, height);
      ctx.restore();
    }

    // Pins (read-only)
    if (showPins && project) {
      for (const pin of visiblePins) {
        const isSelected = pin.id === selectedPinId;
        const fill = PIN_COLORS[pin.category] || '#2563eb';
        const imgUrl = pin.imageUrl?.trim() || '';
        const r = imgUrl ? 20 : 17;

        ctx.save();
        ctx.translate(pin.x, pin.y);

        // Shadow
        ctx.beginPath();
        ctx.arc(2, 4, r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fill();

        // Circle
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();

        let drewImage = false;
        if (imgUrl) {
          const img = pinImgCacheRef.current.get(imgUrl);
          if (img && img.complete && img.naturalWidth > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
            ctx.clip();
            const targetSize = (r - 1.5) * 2;
            const scale = Math.max(
              targetSize / img.naturalWidth,
              targetSize / img.naturalHeight
            );
            const dw = img.naturalWidth * scale;
            const dh = img.naturalHeight * scale;
            ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
            ctx.restore();
            drewImage = true;
          }
        }

        // Outer ring
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.lineWidth = isSelected ? 4 : 2.2;
        ctx.strokeStyle = isSelected ? '#f59e0b' : '#ffffff';
        ctx.stroke();

        if (!drewImage) {
          drawPinGlyph(ctx, pin.category, pin.number);
        }

        // Compact number badge
        if (pin.category !== 'room' || drewImage) {
          ctx.beginPath();
          ctx.arc(r * 0.72, r * 0.72, 7.5, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = '700 8.5px ui-sans-serif, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(pin.number), r * 0.72, r * 0.72 + 0.4);
        }

        if (pin.masterOnly && showMasterSecrets) {
          ctx.beginPath();
          ctx.arc(r * 0.72, -r * 0.72, 5.2, 0, Math.PI * 2);
          ctx.fillStyle = '#f59e0b';
          ctx.fill();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        ctx.restore();
      }
    }

    ctx.restore();
  }, [
    open,
    map,
    project,
    width,
    height,
    assetsReadyTick,
    showMasterSecrets,
    showGrid,
    showFog,
    showPins,
    visiblePins,
    selectedPinId,
  ]);

  const hitTestPin = useCallback(
    (clientX: number, clientY: number): StudioMapPin | null => {
      if (!showPins || visiblePins.length === 0) return null;
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const mapX = ((clientX - rect.left) / rect.width) * width;
      const mapY = ((clientY - rect.top) / rect.height) * height;
      const hitRadius = Math.max(24, 30 / Math.max(0.35, zoomRef.current));

      for (let i = visiblePins.length - 1; i >= 0; i--) {
        const pin = visiblePins[i];
        const dist = Math.hypot(mapX - pin.x, mapY - pin.y);
        if (dist <= hitRadius) return pin;
      }
      return null;
    },
    [showPins, visiblePins, width, height]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      touchesRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
      if (touchesRef.current.size === 2) {
        const pts = Array.from(touchesRef.current.values());
        const dist = Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY) || 1;
        const midX = (pts[0].clientX + pts[1].clientX) / 2;
        const midY = (pts[0].clientY + pts[1].clientY) / 2;
        pinchRef.current = {
          active: true,
          startDist: dist,
          startZoom: zoomRef.current,
          startMidX: midX,
          startMidY: midY,
          startPanX: panRef.current.x,
          startPanY: panRef.current.y,
        };
        dragRef.current.active = false;
        return;
      }
    }

    if (e.pointerType === 'mouse' && e.button !== 0) return;

    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originPanX: panRef.current.x,
      originPanY: panRef.current.y,
      moved: false,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && touchesRef.current.has(e.pointerId)) {
      touchesRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
      if (pinchRef.current.active && touchesRef.current.size >= 2) {
        const pts = Array.from(touchesRef.current.values());
        const dist = Math.hypot(pts[1].clientX - pts[0].clientX, pts[1].clientY - pts[0].clientY) || 1;
        const midX = (pts[0].clientX + pts[1].clientX) / 2;
        const midY = (pts[0].clientY + pts[1].clientY) / 2;
        const ratio = dist / pinchRef.current.startDist;
        const nextZoom = Math.max(0.15, Math.min(3.5, Number((pinchRef.current.startZoom * ratio).toFixed(3))));
        setZoom(nextZoom);
        setPan({
          x: pinchRef.current.startPanX + (midX - pinchRef.current.startMidX),
          y: pinchRef.current.startPanY + (midY - pinchRef.current.startMidY),
        });
        return;
      }
    }

    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
    setPan({
      x: dragRef.current.originPanX + dx,
      y: dragRef.current.originPanY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      touchesRef.current.delete(e.pointerId);
      if (touchesRef.current.size < 2) {
        pinchRef.current.active = false;
      }
    }

    if (dragRef.current.active && dragRef.current.pointerId === e.pointerId) {
      const wasTap = !dragRef.current.moved;
      dragRef.current.active = false;
      if (wasTap) {
        const hit = hitTestPin(e.clientX, e.clientY);
        if (hit) {
          setSelectedPinId((prev) => (prev === hit.id ? null : hit.id));
        } else {
          setSelectedPinId(null);
        }
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.15, Math.min(3.5, Number((z * factor).toFixed(3)))));
  };

  const focusPin = (pin: StudioMapPin) => {
    setSelectedPinId(pin.id);
    setShowPins(true);
    const nextZoom = Math.max(zoomRef.current, 0.85);
    setZoom(nextZoom);
    const offsetX = (width / 2 - pin.x) * nextZoom;
    const offsetY = (height / 2 - pin.y) * nextZoom;
    setPan({ x: offsetX, y: offsetY });
  };

  if (!open || !map) return null;

  return (
    <div
      className="fixed inset-0 z-[1200] bg-stone-950/97 backdrop-blur-sm flex flex-col select-none animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={`Visualizzazione mappa: ${map.title}`}
    >
      {/* Barra superiore sola lettura */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-primary/20 bg-background/95 shadow-lg">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
            <MapIcon className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-sm sm:text-base font-headline font-semibold truncate text-foreground">
                {map.title}
              </h2>
              <Badge
                variant="outline"
                className="shrink-0 text-[9px] uppercase tracking-wider gap-1 border-amber-500/40 text-amber-300 bg-amber-950/40 px-1.5 py-0"
              >
                <Lock className="h-2.5 w-2.5" />
                Solo Lettura
              </Badge>
            </div>
            <p className="text-[10px] text-muted-foreground truncate">
              {map.category || 'Mappa'} • {width}×{height} px
              {visiblePins.length > 0 ? ` • ${visiblePins.length} segnalini` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-wrap justify-end">
          {hasGrid && (
            <Button
              type="button"
              size="sm"
              variant={showGrid ? 'secondary' : 'ghost'}
              className="h-8 px-2 text-xs gap-1"
              onClick={() => setShowGrid((v) => !v)}
              title="Mostra/nascondi griglia"
            >
              <Grid className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Griglia</span>
            </Button>
          )}
          {hasFog && (
            <Button
              type="button"
              size="sm"
              variant={showFog ? 'secondary' : 'ghost'}
              className="h-8 px-2 text-xs gap-1"
              onClick={() => setShowFog((v) => !v)}
              title="Mostra/nascondi nebbia"
            >
              <Cloud className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Nebbia</span>
            </Button>
          )}
          {hasSecrets && (
            <Button
              type="button"
              size="sm"
              variant={showMasterSecrets ? 'secondary' : 'ghost'}
              className={cn(
                'h-8 px-2 text-xs gap-1',
                showMasterSecrets && 'border border-purple-500/40 bg-purple-950/50 text-purple-200'
              )}
              onClick={() => setShowMasterSecrets((v) => !v)}
              title="Mostra/nascondi segreti Master"
            >
              {showMasterSecrets ? (
                <Eye className="h-3.5 w-3.5" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">Segreti</span>
            </Button>
          )}
          {project && project.pins.length > 0 && (
            <>
              <Button
                type="button"
                size="sm"
                variant={showPins ? 'secondary' : 'ghost'}
                className="h-8 px-2 text-xs gap-1"
                onClick={() => setShowPins((v) => !v)}
                title="Mostra/nascondi segnalini"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Pin</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={showPinList ? 'default' : 'outline'}
                className="h-8 px-2 text-xs gap-1"
                onClick={() => setShowPinList((v) => !v)}
                title="Indice segnalini"
              >
                <List className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Indice</span>
                <span className="tabular-nums text-[10px] opacity-80">({visiblePins.length})</span>
              </Button>
            </>
          )}

          <div className="h-5 w-px bg-border mx-0.5 hidden sm:block" />

          <div className="flex items-center bg-muted/40 rounded-md border border-border/70">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-7"
              onClick={() => setZoom((z) => Math.max(0.15, Number((z / 1.2).toFixed(3))))}
              aria-label="Riduci zoom"
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="text-[11px] font-mono tabular-nums px-1 min-w-[40px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-7"
              onClick={() => setZoom((z) => Math.min(3.5, Number((z * 1.2).toFixed(3))))}
              aria-label="Aumenta zoom"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-8 w-7"
              onClick={fitMapToViewport}
              title="Adatta allo schermo"
              aria-label="Adatta allo schermo"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </Button>
          </div>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="h-8 w-8 rounded-full border border-border/70 bg-background/60 hover:bg-destructive/20 hover:text-destructive ml-1"
            onClick={onClose}
            aria-label="Chiudi mappa"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Viewport interattivo (solo pan, zoom e click sui pin) */}
      <div
        ref={viewportRef}
        className="relative flex-1 overflow-hidden touch-none cursor-grab active:cursor-grabbing bg-[radial-gradient(circle_at_center,rgba(30,27,24,0.9),rgba(10,10,10,1))]"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
        >
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            className="block rounded-md shadow-2xl border border-stone-700/80"
            style={{ width: `${width}px`, height: `${height}px` }}
          />
        </div>

        {isLoadingMapAssets && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/45 pointer-events-none">
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-background/90 border border-primary/30 shadow-xl">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="text-xs font-semibold">Caricamento mappa...</span>
            </div>
          </div>
        )}

        {/* Suggerimento discreto */}
        {!selectedPin && !showPinList && (
          <div className="pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-black/65 border border-white/10 text-[10px] text-stone-300">
            Trascina per spostare • Pizzica o rotella per zoom
            {visiblePins.length > 0 ? ' • Tocca un segnalino per leggere i dettagli' : ''}
          </div>
        )}

        {/* Pannello Indice Segnalini */}
        {showPinList && (
          <div
            className="absolute top-3 right-3 bottom-3 w-[min(90vw,300px)] rounded-xl border border-primary/25 bg-background/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden"
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-3 py-2 border-b border-border/60">
              <span className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" /> Segnalini ({visiblePins.length})
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-6 w-6"
                onClick={() => setShowPinList(false)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {visiblePins.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">
                  Nessun segnalino visibile su questa mappa.
                </p>
              ) : (
                visiblePins.map((pin) => {
                  const meta = PIN_CATEGORY_META[pin.category] || {
                    label: pin.category,
                    colorClass: 'bg-blue-600',
                  };
                  const active = pin.id === selectedPinId;
                  return (
                    <button
                      key={pin.id}
                      type="button"
                      onClick={() => focusPin(pin)}
                      className={cn(
                        'w-full text-left p-2 rounded-lg border transition-colors flex items-start gap-2',
                        active
                          ? 'border-primary bg-primary/15'
                          : 'border-border/50 bg-muted/20 hover:bg-muted/50'
                      )}
                    >
                      <span
                        className={cn(
                          'shrink-0 h-5 w-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center mt-0.5',
                          meta.colorClass
                        )}
                      >
                        {pin.number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-semibold truncate">{pin.title}</span>
                          {pin.masterOnly && (
                            <span className="h-2 w-2 rounded-full bg-amber-400 shrink-0" title="Solo Master" />
                          )}
                        </div>
                        <p className="text-[10px] text-muted-foreground truncate">
                          {meta.label}
                          {pin.entityMeta ? ` • ${pin.entityMeta}` : ''}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Scheda read-only del segnalino selezionato */}
        {selectedPin && (
          <div
            className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-[380px] max-h-[55dvh] rounded-xl border border-primary/35 bg-background/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden"
            onPointerDown={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 p-3 border-b border-border/60">
              <div className="flex items-start gap-2.5 min-w-0">
                {selectedPin.imageUrl ? (
                  <img
                    src={selectedPin.imageUrl}
                    alt={selectedPin.title}
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 rounded-lg object-cover border border-border shrink-0"
                  />
                ) : (
                  <span
                    className={cn(
                      'h-8 w-8 rounded-full text-xs font-bold text-white flex items-center justify-center shrink-0 mt-0.5',
                      PIN_CATEGORY_META[selectedPin.category]?.colorClass || 'bg-blue-600'
                    )}
                  >
                    {selectedPin.number}
                  </span>
                )}
                <div className="min-w-0">
                  <h3 className="text-sm font-headline font-semibold text-foreground leading-tight break-words">
                    {selectedPin.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                      {PIN_CATEGORY_META[selectedPin.category]?.label || selectedPin.category}
                    </Badge>
                    {selectedPin.masterOnly && (
                      <Badge
                        variant="outline"
                        className="text-[9px] px-1.5 py-0 border-amber-500/50 text-amber-300 bg-amber-950/40"
                      >
                        Solo Master
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 shrink-0"
                onClick={() => setSelectedPinId(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="p-3 overflow-y-auto space-y-2.5 text-xs text-foreground/90">
              {selectedPin.entityMeta && (
                <p className="text-[11px] font-medium text-primary/90">{selectedPin.entityMeta}</p>
              )}
              {selectedPin.content ? (
                <p className="whitespace-pre-wrap leading-relaxed font-serif text-[13px]">
                  {selectedPin.content}
                </p>
              ) : (
                <p className="text-muted-foreground italic">Nessuna nota aggiuntiva per questo segnalino.</p>
              )}
              {matchedSelectedEntity && (
                <Button
                  type="button"
                  size="sm"
                  className="w-full gap-1.5 h-8 text-xs mt-1"
                  onClick={() => onOpenEntity(matchedSelectedEntity)}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Apri Scheda Completa
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export interface StoryNarrationSidebarContentProps {
  activeTab: NarrationSidebarTab;
  onTabChange: (tab: NarrationSidebarTab) => void;
  sessionId?: string | null;
  maps: CampaignMap[];
  isLoadingMaps: boolean;
  onOpenMapReadOnly: (map: CampaignMap) => void;
  npcs: Npc[];
  items: MagicItem[];
  weapons: Weapon[];
  armor: Armor[];
  magicWeapons: MagicItem[];
  magicArmor: MagicItem[];
  isLoadingEntities: boolean;
  onOpenEntity: (entity: any) => void;
  onClose: () => void;
}

export function StoryNarrationSidebarContent({
  activeTab,
  onTabChange,
  sessionId,
  maps,
  isLoadingMaps,
  onOpenMapReadOnly,
  npcs,
  items,
  weapons,
  armor,
  magicWeapons,
  magicArmor,
  isLoadingEntities,
  onOpenEntity,
  onClose,
}: StoryNarrationSidebarContentProps) {
  const [mapScope, setMapScope] = useState<'session' | 'all'>('session');
  const [objectSubTab, setObjectSubTab] = useState<NarrationObjectSubTab>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const sessionMaps = useMemo(
    () => (sessionId ? maps.filter((m) => m.sessionId === sessionId) : []),
    [maps, sessionId]
  );

  // Auto-switch to "Tutte" if current story has no linked maps yet
  useEffect(() => {
    if (isLoadingMaps) return;
    if (sessionMaps.length === 0 && maps.length > 0) {
      setMapScope('all');
    } else if (sessionMaps.length > 0) {
      setMapScope('session');
    }
  }, [sessionId, sessionMaps.length, maps.length, isLoadingMaps]);

  const displayedMaps = useMemo(() => {
    const base = mapScope === 'session' ? sessionMaps : maps;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (m) =>
        (m.title || '').toLowerCase().includes(q) ||
        (m.category || '').toLowerCase().includes(q)
    );
  }, [mapScope, sessionMaps, maps, searchQuery]);

  const normalizedObjects = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      key: string;
      kind: 'item' | 'weapon' | 'armor';
      name: string;
      badge: string;
      meta: string;
      description: string;
      imageUrl?: string | null;
      entity: any;
    }> = [];

    const pushItem = (
      kind: 'item' | 'weapon' | 'armor',
      name: string,
      badge: string,
      meta: string,
      description: string,
      entity: any,
      imageUrl?: string | null
    ) => {
      const k = `${kind}:${normalizeCompendiumName(name)}`;
      if (!name || seen.has(k)) return;
      seen.add(k);
      list.push({
        key: k,
        kind,
        name,
        badge,
        meta,
        description,
        imageUrl,
        entity,
      });
    };

    for (const mw of magicWeapons) {
      pushItem(
        'weapon',
        mw.name,
        mw.rarity || 'Magica',
        [mw.type, mw.damage].filter(Boolean).join(' • '),
        mw.description || '',
        buildOverlayEntityFromMagicItem(mw, 'Weapon'),
        mw.thumbnailUrl || mw.imageUrl
      );
    }

    for (const ma of magicArmor) {
      pushItem(
        'armor',
        ma.name,
        ma.rarity || 'Magica',
        [ma.type, ma.cost].filter(Boolean).join(' • '),
        ma.description || '',
        buildOverlayEntityFromMagicItem(ma, 'Armor'),
        ma.thumbnailUrl || ma.imageUrl
      );
    }

    for (const it of items) {
      const k: 'item' | 'weapon' | 'armor' = isWeaponItem(it)
        ? 'weapon'
        : isArmorItem(it)
          ? 'armor'
          : 'item';
      pushItem(
        k,
        it.name,
        it.rarity || 'Comune',
        [it.type, it.damage, it.cost].filter(Boolean).join(' • '),
        it.description || '',
        buildOverlayEntityFromMagicItem(it, k === 'weapon' ? 'Weapon' : k === 'armor' ? 'Armor' : 'MagicItem'),
        it.thumbnailUrl || it.imageUrl
      );
    }

    for (const w of weapons) {
      pushItem(
        'weapon',
        w.name,
        w.rarity || 'Armeria',
        [w.type, w.damage, w.cost].filter(Boolean).join(' • '),
        [w.properties, w.mastery].filter(Boolean).join(' • '),
        buildOverlayEntityFromWeapon(w)
      );
    }

    for (const a of armor) {
      pushItem(
        'armor',
        a.name,
        a.rarity || 'Armeria',
        [a.type, a.armorClass ? `CA ${a.armorClass}` : '', a.cost].filter(Boolean).join(' • '),
        [a.strength ? `Forza ${a.strength}` : '', a.stealth].filter(Boolean).join(' • '),
        buildOverlayEntityFromArmor(a)
      );
    }

    list.sort((a, b) => a.name.localeCompare(b.name, 'it'));
    return list;
  }, [items, magicWeapons, magicArmor, weapons, armor]);

  const filteredObjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return normalizedObjects.filter((entry) => {
      if (objectSubTab !== 'all' && entry.kind !== objectSubTab) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.meta.toLowerCase().includes(q) ||
        entry.badge.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q)
      );
    });
  }, [normalizedObjects, objectSubTab, searchQuery]);

  const filteredNpcs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return npcs
      .map((n) => {
        const d = safeJsonParse<Partial<NpcDetails>>(n.details, {});
        return {
          raw: n,
          details: d,
          imageUrl: d.imageUrl || null,
          meta: [n.race, d.occupation || n.role, n.status].filter(Boolean).join(' • '),
          summary: d.appearance || d.personality || d.encounterHook || '',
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
      .sort((a, b) => a.raw.name.localeCompare(b.raw.name, 'it'));
  }, [npcs, searchQuery]);

  return (
    <div className="flex flex-col h-full bg-background/95 backdrop-blur-md">
      {/* Header sidebar */}
      <div className="shrink-0 flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border/70">
        <span className="text-xs font-bold uppercase tracking-wider text-primary">
          Strumenti Narrazione
        </span>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7 rounded-full"
          onClick={onClose}
          aria-label="Chiudi pannello laterale"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Main 3 Tabs */}
      <div className="shrink-0 grid grid-cols-3 gap-1 p-2 border-b border-border/60 bg-muted/20">
        <Button
          type="button"
          size="sm"
          variant={activeTab === 'mappe' ? 'default' : 'ghost'}
          className="h-8 text-xs gap-1 px-1.5"
          onClick={() => {
            onTabChange('mappe');
            setSearchQuery('');
          }}
        >
          <MapIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Mappe</span>
          <span className="text-[10px] opacity-75 tabular-nums">({maps.length})</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === 'oggetti' ? 'default' : 'ghost'}
          className="h-8 text-xs gap-1 px-1.5"
          onClick={() => {
            onTabChange('oggetti');
            setSearchQuery('');
          }}
        >
          <Gem className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Oggetti</span>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === 'png' ? 'default' : 'ghost'}
          className="h-8 text-xs gap-1 px-1.5"
          onClick={() => {
            onTabChange('png');
            setSearchQuery('');
          }}
        >
          <Users className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">PNG</span>
          <span className="text-[10px] opacity-75 tabular-nums">({npcs.length})</span>
        </Button>
      </div>

      {/* Search & Sub-filters */}
      <div className="shrink-0 p-2.5 space-y-2 border-b border-border/50">
        <div className="relative">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'mappe'
                ? 'Cerca mappe...'
                : activeTab === 'oggetti'
                  ? 'Cerca oggetti, armi, armature...'
                  : 'Cerca PNG...'
            }
            className="h-8 pl-8 pr-7 text-xs bg-background/60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Pulisci ricerca"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {activeTab === 'mappe' && (
          <div className="grid grid-cols-2 gap-1">
            <Button
              type="button"
              size="sm"
              variant={mapScope === 'session' ? 'secondary' : 'ghost'}
              className="h-7 text-[11px] px-2"
              onClick={() => setMapScope('session')}
            >
              Questa Storia ({sessionMaps.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mapScope === 'all' ? 'secondary' : 'ghost'}
              className="h-7 text-[11px] px-2"
              onClick={() => setMapScope('all')}
            >
              Tutte ({maps.length})
            </Button>
          </div>
        )}

        {activeTab === 'oggetti' && (
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'all', label: 'Tutti', icon: Gem },
                { id: 'item', label: 'Oggetti', icon: Gem },
                { id: 'weapon', label: 'Armi', icon: Sword },
                { id: 'armor', label: 'Armat.', icon: Shield },
              ] as const
            ).map((sub) => (
              <Button
                key={sub.id}
                type="button"
                size="sm"
                variant={objectSubTab === sub.id ? 'secondary' : 'ghost'}
                className="h-7 text-[10px] px-1"
                onClick={() => setObjectSubTab(sub.id)}
              >
                {sub.label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 space-y-2">
        {activeTab === 'mappe' && (
          <>
            {isLoadingMaps ? (
              <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="text-xs">Caricamento mappe...</span>
              </div>
            ) : displayedMaps.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-5 text-center text-xs text-muted-foreground space-y-2">
                <MapIcon className="h-7 w-7 mx-auto opacity-30" />
                <p>
                  {mapScope === 'session'
                    ? 'Nessuna mappa collegata a questa storia.'
                    : 'Nessuna mappa trovata nella campagna.'}
                </p>
                {mapScope === 'session' && maps.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => setMapScope('all')}
                  >
                    Mostra tutte le mappe ({maps.length})
                  </Button>
                )}
              </div>
            ) : (
              displayedMaps.map((m) => {
                const parsed = parseMapProjectData(m);
                const pinCount = parsed?.pins.length || 0;
                const isLinked = Boolean(sessionId && m.sessionId === sessionId);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpenMapReadOnly(m)}
                    className="w-full text-left rounded-lg border border-border/70 bg-card/70 hover:border-primary/60 hover:bg-primary/5 transition-all overflow-hidden group"
                  >
                    <div className="relative h-28 bg-stone-950 flex items-center justify-center overflow-hidden">
                      {m.thumbnailDataUrl ? (
                        <img
                          src={m.thumbnailDataUrl}
                          alt={m.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        <MapIcon className="h-8 w-8 text-muted-foreground/30" />
                      )}
                      <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                        <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                          {m.category || 'Mappa'}
                        </Badge>
                        {isLinked && (
                          <Badge className="text-[9px] px-1.5 py-0 bg-emerald-600/90 text-white">
                            Collegata
                          </Badge>
                        )}
                      </div>
                      <Badge
                        variant="outline"
                        className="absolute bottom-1.5 right-1.5 text-[9px] px-1.5 py-0 bg-black/75 border-amber-500/40 text-amber-200 gap-1"
                      >
                        <Eye className="h-2.5 w-2.5" />
                        Apri
                      </Badge>
                    </div>
                    <div className="p-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate text-foreground">
                          {m.title}
                        </p>
                        <p className="text-[10px] text-muted-foreground tabular-nums">
                          {m.width || parsed?.width || 1600}×{m.height || parsed?.height || 1120} px
                          {pinCount > 0 ? ` • ${pinCount} pin` : ''}
                        </p>
                      </div>
                      <Lock className="h-3.5 w-3.5 text-muted-foreground/60 shrink-0" />
                    </div>
                  </button>
                );
              })
            )}
          </>
        )}

        {activeTab === 'oggetti' && (
          <>
            {isLoadingEntities ? (
              <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="text-xs">Caricamento oggetti...</span>
              </div>
            ) : filteredObjects.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                Nessun oggetto trovato con questo filtro.
              </div>
            ) : (
              filteredObjects.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => onOpenEntity(entry.entity)}
                  className="w-full text-left rounded-lg border border-border/60 bg-card/60 hover:border-primary/50 hover:bg-primary/5 transition-colors p-2 flex items-start gap-2.5"
                >
                  {entry.imageUrl ? (
                    <img
                      src={entry.imageUrl}
                      alt={entry.name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-md object-cover border border-border shrink-0"
                    />
                  ) : (
                    <div
                      className={cn(
                        'h-9 w-9 rounded-md border flex items-center justify-center shrink-0 mt-0.5',
                        entry.kind === 'weapon'
                          ? 'bg-rose-950/40 border-rose-500/30 text-rose-300'
                          : entry.kind === 'armor'
                            ? 'bg-indigo-950/40 border-indigo-500/30 text-indigo-300'
                            : 'bg-teal-950/40 border-teal-500/30 text-teal-300'
                      )}
                    >
                      {entry.kind === 'weapon' ? (
                        <Sword className="h-4 w-4" />
                      ) : entry.kind === 'armor' ? (
                        <Shield className="h-4 w-4" />
                      ) : (
                        <Gem className="h-4 w-4" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-xs font-semibold text-foreground leading-tight break-words">
                        {entry.name}
                      </span>
                      <Badge variant="outline" className="text-[9px] px-1.5 py-0 shrink-0">
                        {entry.badge}
                      </Badge>
                    </div>
                    {entry.meta && (
                      <p className="text-[10px] text-primary/80 truncate mt-0.5">{entry.meta}</p>
                    )}
                    {entry.description && (
                      <p className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5">
                        {entry.description}
                      </p>
                    )}
                  </div>
                </button>
              ))
            )}
          </>
        )}

        {activeTab === 'png' && (
          <>
            {isLoadingEntities ? (
              <div className="flex flex-col items-center justify-center py-10 gap-2 text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
                <span className="text-xs">Caricamento PNG...</span>
              </div>
            ) : filteredNpcs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-5 text-center text-xs text-muted-foreground">
                Nessun PNG trovato con questo filtro.
              </div>
            ) : (
              filteredNpcs.map((entry) => (
                <button
                  key={entry.raw.id || entry.raw.name}
                  type="button"
                  onClick={() => onOpenEntity(buildOverlayEntityFromNpc(entry.raw))}
                  className="w-full text-left rounded-lg border border-border/60 bg-card/60 hover:border-primary/50 hover:bg-primary/5 transition-colors p-2 flex items-start gap-2.5"
                >
                  {entry.imageUrl ? (
                    <img
                      src={entry.imageUrl}
                      alt={entry.raw.name}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-full object-cover border border-emerald-500/40 shrink-0"
                    />
                  ) : (
                    <div className="h-9 w-9 rounded-full bg-emerald-950/40 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
                      <User className="h-4 w-4 text-emerald-300" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-xs font-semibold text-foreground leading-tight break-words">
                        {entry.raw.name}
                      </span>
                      {entry.details.attitude && (
                        <Badge variant="secondary" className="text-[9px] px-1.5 py-0 shrink-0">
                          {entry.details.attitude}
                        </Badge>
                      )}
                    </div>
                    {entry.meta && (
                      <p className="text-[10px] text-emerald-400/90 truncate mt-0.5">
                        {entry.meta}
                      </p>
                    )}
                    {entry.summary && (
                      <p className="text-[10px] text-muted-foreground line-clamp-2 mt-0.5">
                        {entry.summary}
                      </p>
                    )}
                  </div>
                </button>
              ))
            )}
          </>
        )}
      </div>
    </div>
  );
}
