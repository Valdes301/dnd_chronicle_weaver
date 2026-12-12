'use client';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pencil, X } from 'lucide-react';
import { applyPressureCurve, floodFillCanvas, renderBrushDab } from './brushes';
import { drawMapStamp } from './stamps';
import type {
  BrushConfig,
  GridSettings,
  MapLayerMeta,
  MapPin,
  MapStamp,
  MapTool,
  SavedMapProjectData,
  StampKind,
  TabletSettings,
  VisualStyle,
} from './types';

export interface WorkspaceHistorySnapshot {
  layers: Array<MapLayerMeta & { imageDataUrl: string }>;
  stamps: MapStamp[];
  pins: MapPin[];
  fogDataUrl: string | null;
}

export interface MapWorkspaceHandle {
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  resetView: () => void;
  clearLayer: (layerId: string) => void;
  mergeLayerDown: (layerId: string) => void;
  removeLayerBuffer: (layerId: string) => void;
  addLayerBuffer: (layerId: string) => void;
  drawImageToLayer: (layerId: string, dataUrl: string, fitContain?: boolean) => Promise<void>;
  drawSvgToLayer: (layerId: string, svgString: string) => Promise<void>;
  applyLayerDataUrls: (layerDataUrls: Record<string, string>, replaceBaseLayers?: boolean) => Promise<void>;
  coverAllFog: () => void;
  clearAllFog: () => void;
  exportPngDataUrl: (options?: { playerOnly?: boolean; scale?: number }) => string | null;
  exportThumbnailDataUrl: () => string | null;
  serializeProject: () => Partial<SavedMapProjectData>;
  loadProject: (data: Partial<SavedMapProjectData>) => Promise<void>;
  getActivePointerType: () => string;
}

interface MapCanvasWorkspaceProps {
  width: number;
  height: number;
  backgroundColor: string;
  visualStyle: VisualStyle;
  tool: MapTool;
  brush: BrushConfig;
  tablet: TabletSettings;
  layers: MapLayerMeta[];
  activeLayerId: string;
  stamps: MapStamp[];
  activeStampKind: StampKind;
  stampScale: number;
  stampRotation: number;
  stampOpacity: number;
  stampColor: string;
  selectedStampId: string | null;
  onSelectStamp: (id: string | null) => void;
  onAddStamp: (stamp: MapStamp) => void;
  onUpdateStamp: (id: string, patch: Partial<MapStamp>) => void;
  pins: MapPin[];
  selectedPinId: string | null;
  onSelectPin: (id: string | null) => void;
  onPlacePin: (x: number, y: number) => void;
  onMovePin: (id: string, x: number, y: number) => void;
  onPlaceTextRequest: (x: number, y: number) => void;
  onPickColor: (hex: string) => void;
  grid: GridSettings;
  fogEnabled: boolean;
  playerPreviewMode: boolean;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onHistoryStateChange?: (canUndo: boolean, canRedo: boolean) => void;
  onPointerTelemetry?: (info: { pointerType: string; pressure: number; x: number; y: number }) => void;
  onDirtyChange?: () => void;
  onRestoreHistoryData?: (stamps: MapStamp[], pins: MapPin[], layers: MapLayerMeta[]) => void;
  onEditPin?: (id: string) => void;
  touchScrollMode?: boolean;
}

function createMulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

const PIN_COLORS: Record<MapPin['category'], string> = {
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

const PIN_CATEGORY_LABELS: Record<MapPin['category'], string> = {
  room: 'Stanza / Area',
  trap: 'Trappola',
  treasure: 'Tesoro (Scrigno)',
  npc: 'PNG',
  item: 'Oggetto',
  weapon: 'Arma',
  armor: 'Armatura',
  note: 'Nota',
  secret: 'Segreto',
  clue: 'Indizio',
};

function drawPinCategoryGlyph(
  ctx: CanvasRenderingContext2D,
  category: MapPin['category'],
  pinNumber: number
) {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (category) {
    case 'treasure': {
      // Scrigno dorato per i tesori
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-8, -2, 16, 9, 2);
      ctx.fill();
      ctx.stroke();

      // Coperchio arcuato dello scrigno
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.moveTo(-8, -2);
      ctx.quadraticCurveTo(0, -10, 8, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bande dorate e serratura
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-5, -5.5, 2, 12.5);
      ctx.fillRect(3, -5.5, 2, 12.5);
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'npc': {
      // Testa + busto PNG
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
      // Gemma / ampolla sfaccettata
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
      // Spada diagonale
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
      // Guardia
      ctx.fillRect(-5.5, 3.5, 11, 2.2);
      // Elsa e pomolo
      ctx.fillRect(-1.3, 5.5, 2.6, 4);
      ctx.beginPath();
      ctx.arc(0, 10, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'armor': {
      // Scudo araldico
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
      // Foglietto nota con angolo piegato e righe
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
      // Triangolo pericolo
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
      // Occhio segreto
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
      // Lente di ingrandimento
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

export const MapCanvasWorkspace = forwardRef<MapWorkspaceHandle, MapCanvasWorkspaceProps>(
  function MapCanvasWorkspace(props, ref) {
    const {
      width,
      height,
      backgroundColor,
      visualStyle,
      tool,
      brush,
      tablet,
      layers,
      activeLayerId,
      stamps,
      activeStampKind,
      stampScale,
      stampRotation,
      stampOpacity,
      stampColor,
      selectedStampId,
      onSelectStamp,
      onAddStamp,
      onUpdateStamp,
      pins,
      selectedPinId,
      onSelectPin,
      onPlacePin,
      onMovePin,
      onPlaceTextRequest,
      onPickColor,
      grid,
      fogEnabled,
      playerPreviewMode,
      zoom,
      onZoomChange,
      onHistoryStateChange,
      onPointerTelemetry,
      onDirtyChange,
      onRestoreHistoryData,
      onEditPin,
      touchScrollMode = false,
    } = props;

    const viewportRef = useRef<HTMLDivElement>(null);
    const displayCanvasRef = useRef<HTMLCanvasElement>(null);
    const layerBuffersRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
    const fogBufferRef = useRef<HTMLCanvasElement | null>(null);
    const previewBufferRef = useRef<HTMLCanvasElement | null>(null);
    const preStrokeBufferRef = useRef<{ layerId: string; isFog: boolean; data: ImageData } | null>(null);
    const pinImageCacheRef = useRef<Map<string, HTMLImageElement | 'loading' | 'error'>>(new Map());
    const renderCompositeRef = useRef<() => void>(() => {});
    const didAutoFitRef = useRef<boolean>(false);

    const historyRef = useRef<WorkspaceHistorySnapshot[]>([]);
    const historyIndexRef = useRef<number>(-1);

    const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [spacePressed, setSpacePressed] = useState(false);
    const [cursorPos, setCursorPos] = useState<{ x: number; y: number; visible: boolean }>({
      x: 0,
      y: 0,
      visible: false,
    });
    const [rulerState, setRulerState] = useState<{
      active: boolean;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    } | null>(null);
    const [activeNotePinId, setActiveNotePinId] = useState<string | null>(null);

    useEffect(() => {
      if (!activeNotePinId) return;
      const found = pins.find((p) => p.id === activeNotePinId);
      if (!found || (playerPreviewMode && found.masterOnly)) {
        setActiveNotePinId(null);
      }
    }, [pins, playerPreviewMode, activeNotePinId]);

    const lastPenActiveMsRef = useRef<number>(0);
    const activePointerTypeRef = useRef<string>('mouse');

    const activeTouchesRef = useRef<Map<number, { clientX: number; clientY: number }>>(new Map());
    const pinchSessionRef = useRef<{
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

    const drawSessionRef = useRef<{
      active: boolean;
      pointerId: number;
      mode: 'stroke' | 'shape' | 'pan' | 'drag-stamp' | 'drag-pin' | 'ruler' | null;
      lastX: number;
      lastY: number;
      smoothX: number;
      smoothY: number;
      startX: number;
      startY: number;
      panStartClientX: number;
      panStartClientY: number;
      panOriginX: number;
      panOriginY: number;
      distCarry: number;
      targetId?: string;
      hitPinId?: string;
      seed: number;
    }>({
      active: false,
      pointerId: -1,
      mode: null,
      lastX: 0,
      lastY: 0,
      smoothX: 0,
      smoothY: 0,
      startX: 0,
      startY: 0,
      panStartClientX: 0,
      panStartClientY: 0,
      panOriginX: 0,
      panOriginY: 0,
      distCarry: 0,
      hitPinId: undefined,
      seed: 1337,
    });

    const getOrCreateBuffer = useCallback(
      (layerId: string): HTMLCanvasElement => {
        let canvas = layerBuffersRef.current.get(layerId);
        if (!canvas) {
          canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          layerBuffersRef.current.set(layerId, canvas);
        } else if (canvas.width !== width || canvas.height !== height) {
          const tmp = document.createElement('canvas');
          tmp.width = width;
          tmp.height = height;
          const tctx = tmp.getContext('2d');
          tctx?.drawImage(canvas, 0, 0);
          canvas.width = width;
          canvas.height = height;
          canvas.getContext('2d')?.drawImage(tmp, 0, 0);
        }
        return canvas;
      },
      [width, height]
    );

    const getFogBuffer = useCallback((): HTMLCanvasElement => {
      if (!fogBufferRef.current) {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        fogBufferRef.current = c;
      } else if (fogBufferRef.current.width !== width || fogBufferRef.current.height !== height) {
        const tmp = document.createElement('canvas');
        tmp.width = width;
        tmp.height = height;
        tmp.getContext('2d')?.drawImage(fogBufferRef.current, 0, 0);
        fogBufferRef.current.width = width;
        fogBufferRef.current.height = height;
        fogBufferRef.current.getContext('2d')?.drawImage(tmp, 0, 0);
      }
      return fogBufferRef.current;
    }, [width, height]);

    const getPreviewBuffer = useCallback((): HTMLCanvasElement => {
      if (!previewBufferRef.current) {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        previewBufferRef.current = c;
      } else if (
        previewBufferRef.current.width !== width ||
        previewBufferRef.current.height !== height
      ) {
        previewBufferRef.current.width = width;
        previewBufferRef.current.height = height;
      }
      return previewBufferRef.current;
    }, [width, height]);

    // Ensure every layer meta has a buffer
    useEffect(() => {
      for (const layer of layers) {
        getOrCreateBuffer(layer.id);
      }
      getFogBuffer();
      getPreviewBuffer();
    }, [layers, getOrCreateBuffer, getFogBuffer, getPreviewBuffer]);

    // Auto-fit initial zoom to container on narrow/mobile screens
    useEffect(() => {
      if (didAutoFitRef.current) return;
      const vp = viewportRef.current;
      if (!vp) return;
      const vw = vp.clientWidth;
      const vh = vp.clientHeight;
      if (vw > 0 && vh > 0) {
        didAutoFitRef.current = true;
        if (vw < width * zoom || vh < height * zoom) {
          const fit = Math.max(
            0.18,
            Math.min(0.95, Number(Math.min((vw - 20) / width, (vh - 20) / height).toFixed(2)))
          );
          onZoomChange(fit);
        }
      }
    }, [width, height, zoom, onZoomChange]);

    const drawGridOverlay = useCallback(
      (ctx: CanvasRenderingContext2D) => {
        if (grid.type === 'none' || grid.size < 12) return;
        ctx.save();
        ctx.globalAlpha = Math.max(0.03, Math.min(0.95, grid.opacity));
        ctx.strokeStyle = grid.color || '#1e293b';
        ctx.lineWidth = 1;

        if (grid.type === 'square') {
          const step = grid.size;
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
        } else if (grid.type === 'hex') {
          const r = grid.size * 0.58;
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
      },
      [grid, width, height]
    );

    const drawAllPins = useCallback(
      (ctx: CanvasRenderingContext2D, hideMaster: boolean) => {
        for (const pin of pins) {
          if (hideMaster && pin.masterOnly) continue;
          const isSelected = !hideMaster && (pin.id === selectedPinId || pin.id === activeNotePinId);
          const fill = PIN_COLORS[pin.category] || '#2563eb';
          const imgUrl = pin.imageUrl?.trim() || '';
          const r = imgUrl ? 19 : 16;

          ctx.save();
          ctx.translate(pin.x, pin.y);
          // Drop shadow
          ctx.beginPath();
          ctx.arc(2, 4, r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.fill();

          // Base circle
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();

          let drewImage = false;
          if (imgUrl) {
            const cached = pinImageCacheRef.current.get(imgUrl);
            if (cached instanceof HTMLImageElement && cached.complete && cached.naturalWidth > 0) {
              ctx.save();
              ctx.beginPath();
              ctx.arc(0, 0, r - 1.5, 0, Math.PI * 2);
              ctx.clip();
              const targetSize = (r - 1.5) * 2;
              const scale = Math.max(
                targetSize / cached.naturalWidth,
                targetSize / cached.naturalHeight
              );
              const dw = cached.naturalWidth * scale;
              const dh = cached.naturalHeight * scale;
              ctx.drawImage(cached, -dw / 2, -dh / 2, dw, dh);
              ctx.restore();
              drewImage = true;
            } else if (!cached) {
              pinImageCacheRef.current.set(imgUrl, 'loading');
              const img = new Image();
              if (imgUrl.startsWith('http://') || imgUrl.startsWith('https://')) {
                try {
                  if (typeof window !== 'undefined' && new URL(imgUrl).origin !== window.location.origin) {
                    img.crossOrigin = 'anonymous';
                  }
                } catch {}
              }
              img.onload = () => {
                pinImageCacheRef.current.set(imgUrl, img);
                renderCompositeRef.current();
              };
              img.onerror = () => {
                pinImageCacheRef.current.set(imgUrl, 'error');
              };
              img.src = imgUrl;
            }
          }

          // Outer ring
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.lineWidth = isSelected ? 3.5 : 2.2;
          ctx.strokeStyle = isSelected ? '#38bdf8' : '#ffffff';
          ctx.stroke();

          if (!drewImage) {
            drawPinCategoryGlyph(ctx, pin.category, pin.number);
          }

          // Numero compatto in basso a destra per categorie non-'room' o con immagine
          if (pin.category !== 'room' || drewImage) {
            ctx.beginPath();
            ctx.arc(r * 0.72, r * 0.72, 7, 0, Math.PI * 2);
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

          if (pin.masterOnly && !hideMaster) {
            ctx.beginPath();
            ctx.arc(r * 0.72, -r * 0.72, 5, 0, Math.PI * 2);
            ctx.fillStyle = '#f59e0b';
            ctx.fill();
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }

          ctx.restore();
        }
      },
      [pins, selectedPinId, activeNotePinId]
    );

    const renderComposite = useCallback(
      (
        targetCtx?: CanvasRenderingContext2D,
        opts?: { playerOnly?: boolean; skipOverlay?: boolean }
      ) => {
        const canvas = displayCanvasRef.current;
        const ctx = targetCtx || canvas?.getContext('2d');
        if (!ctx) return;

        const hideMaster = opts?.playerOnly ?? playerPreviewMode;

        ctx.save();
        ctx.clearRect(0, 0, width, height);

        // Sfondo base
        let bg = backgroundColor || '#f5efe0';
        if (visualStyle === 'parchment') bg = '#efe2c3';
        else if (visualStyle === 'blueprint') bg = '#0b2c4d';
        else if (visualStyle === 'night') bg = '#111318';
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, width, height);

        // Sottile grana carta se pergamena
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

        // Layer stack + Stamps bound to layers
        const previewCanvas = previewBufferRef.current;
        for (const layer of layers) {
          if (!layer.visible) continue;
          if (hideMaster && layer.kind === 'secrets') continue;

          const buf = layerBuffersRef.current.get(layer.id);
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
          if (visualStyle === 'blueprint') {
            ctx.filter = 'contrast(1.1) saturate(0.7)';
          } else if (visualStyle === 'night') {
            ctx.filter = 'brightness(0.84) contrast(1.08)';
          }
          if (buf) {
            ctx.drawImage(buf, 0, 0);
          }
          if (!opts?.skipOverlay && layer.id === activeLayerId && previewCanvas) {
            ctx.drawImage(previewCanvas, 0, 0);
          }

          // Timbri di questo livello
          for (const st of stamps) {
            if (st.layerId !== layer.id) continue;
            if (hideMaster && st.masterOnly) continue;
            drawMapStamp(ctx, st, !opts?.skipOverlay && st.id === selectedStampId);
          }
          ctx.restore();
        }

        // Timbri senza livello valido (fallback in cima)
        const layerIds = new Set(layers.map((l) => l.id));
        for (const st of stamps) {
          if (!layerIds.has(st.layerId)) {
            if (hideMaster && st.masterOnly) continue;
            drawMapStamp(ctx, st, !opts?.skipOverlay && st.id === selectedStampId);
          }
        }

        // Griglia tattica
        drawGridOverlay(ctx);

        // Fog of War
        if (fogEnabled && fogBufferRef.current) {
          ctx.save();
          ctx.globalAlpha = hideMaster ? 0.98 : 0.58;
          ctx.drawImage(fogBufferRef.current, 0, 0);
          ctx.restore();
        }

        // Pin & Note
        drawAllPins(ctx, hideMaster);

        // Righello attivo
        if (!opts?.skipOverlay && rulerState && rulerState.active) {
          const { x1, y1, x2, y2 } = rulerState;
          const distPx = Math.hypot(x2 - x1, y2 - y1);
          const cellPx = Math.max(12, grid.size || 48);
          const cells = distPx / cellPx;
          const meters = cells * (grid.metersPerCell || 1.5);
          ctx.save();
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([8, 5]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.setLineDash([]);

          [
            [x1, y1],
            [x2, y2],
          ].forEach(([px, py]) => {
            ctx.beginPath();
            ctx.arc(px, py, 5, 0, Math.PI * 2);
            ctx.fillStyle = '#f59e0b';
            ctx.fill();
            ctx.strokeStyle = '#18181b';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          });

          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2 - 14;
          const label = `${meters.toFixed(1)} m (${cells.toFixed(1)} quad.)`;
          ctx.font = '700 13px ui-monospace, monospace';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.beginPath();
          ctx.roundRect(midX - tw / 2 - 8, midY - 12, tw + 16, 24, 6);
          ctx.fill();
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#fef3c7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, midX, midY);
          ctx.restore();
        }

        ctx.restore();
      },
      [
        width,
        height,
        backgroundColor,
        visualStyle,
        layers,
        activeLayerId,
        stamps,
        selectedStampId,
        drawGridOverlay,
        fogEnabled,
        playerPreviewMode,
        drawAllPins,
        rulerState,
        grid.size,
        grid.metersPerCell,
      ]
    );

    useEffect(() => {
      renderCompositeRef.current = () => renderComposite();
      renderComposite();
    }, [renderComposite]);

    // History Snapshot push
    const pushHistorySnapshot = useCallback(() => {
      const snap: WorkspaceHistorySnapshot = {
        layers: layers.map((l) => ({
          ...l,
          imageDataUrl: getOrCreateBuffer(l.id).toDataURL('image/png'),
        })),
        stamps: stamps.map((s) => ({ ...s })),
        pins: pins.map((p) => ({ ...p })),
        fogDataUrl: fogBufferRef.current ? fogBufferRef.current.toDataURL('image/png') : null,
      };
      const truncated = historyRef.current.slice(0, historyIndexRef.current + 1);
      truncated.push(snap);
      if (truncated.length > 25) truncated.shift();
      historyRef.current = truncated;
      historyIndexRef.current = truncated.length - 1;
      onHistoryStateChange?.(
        historyIndexRef.current > 0,
        historyIndexRef.current < historyRef.current.length - 1
      );
    }, [layers, stamps, pins, getOrCreateBuffer, onHistoryStateChange]);

    // Init baseline history snapshot once mounted
    useEffect(() => {
      if (historyRef.current.length === 0 && layers.length > 0) {
        pushHistorySnapshot();
      }
    }, [layers.length, pushHistorySnapshot]);

    const applyHistorySnapshot = useCallback(
      async (snap: WorkspaceHistorySnapshot) => {
        await Promise.all(
          snap.layers.map(
            (sl) =>
              new Promise<void>((resolve) => {
                const buf = getOrCreateBuffer(sl.id);
                const bctx = buf.getContext('2d');
                bctx?.clearRect(0, 0, width, height);
                if (!sl.imageDataUrl) {
                  resolve();
                  return;
                }
                const img = new Image();
                img.onload = () => {
                  bctx?.drawImage(img, 0, 0);
                  resolve();
                };
                img.onerror = () => resolve();
                img.src = sl.imageDataUrl;
              })
          )
        );
        if (snap.fogDataUrl) {
          await new Promise<void>((resolve) => {
            const fog = getFogBuffer();
            const fctx = fog.getContext('2d');
            fctx?.clearRect(0, 0, width, height);
            const img = new Image();
            img.onload = () => {
              fctx?.drawImage(img, 0, 0);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = snap.fogDataUrl!;
          });
        }
        onRestoreHistoryData?.(
          snap.stamps,
          snap.pins,
          snap.layers.map(({ imageDataUrl: _unused, ...meta }) => meta)
        );
        renderComposite();
      },
      [getOrCreateBuffer, getFogBuffer, width, height, onRestoreHistoryData, renderComposite]
    );

    const handleUndo = useCallback(() => {
      if (historyIndexRef.current <= 0) return;
      historyIndexRef.current -= 1;
      const snap = historyRef.current[historyIndexRef.current];
      if (snap) {
        void applyHistorySnapshot(snap);
      }
      onHistoryStateChange?.(
        historyIndexRef.current > 0,
        historyIndexRef.current < historyRef.current.length - 1
      );
    }, [applyHistorySnapshot, onHistoryStateChange]);

    const handleRedo = useCallback(() => {
      if (historyIndexRef.current >= historyRef.current.length - 1) return;
      historyIndexRef.current += 1;
      const snap = historyRef.current[historyIndexRef.current];
      if (snap) {
        void applyHistorySnapshot(snap);
      }
      onHistoryStateChange?.(
        historyIndexRef.current > 0,
        historyIndexRef.current < historyRef.current.length - 1
      );
    }, [applyHistorySnapshot, onHistoryStateChange]);

    // Keyboard shortcuts: Space for pan, Ctrl+Z / Ctrl+Y for Undo/Redo
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable)
        ) {
          return;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          setSpacePressed(true);
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          handleRedo();
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') setSpacePressed(false);
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
    }, [handleUndo, handleRedo]);

    // Coordinate conversion from PointerEvent to canvas pixel space
    const clientToCanvas = useCallback(
      (clientX: number, clientY: number) => {
        const canvas = displayCanvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        const scaleX = width / Math.max(1, rect.width);
        const scaleY = height / Math.max(1, rect.height);
        return {
          x: (clientX - rect.left) * scaleX,
          y: (clientY - rect.top) * scaleY,
        };
      },
      [width, height]
    );

    const paintSegment = useCallback(
      (
        ctx: CanvasRenderingContext2D,
        x0: number,
        y0: number,
        x1: number,
        y1: number,
        rawPressure: number,
        tiltX: number,
        tiltY: number,
        isEraser: boolean,
        isFogTool: 'fog-hide' | 'fog-reveal' | null
      ) => {
        const sess = drawSessionRef.current;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const dist = Math.hypot(dx, dy);
        const angle = dist > 0.2 ? Math.atan2(dy, dx) : 0;

        const curvedP = applyPressureCurve(rawPressure, tablet.pressureCurve);
        const sizeFactor =
          tablet.pressureSize && !isFogTool
            ? tablet.minSizeRatio + (1 - tablet.minSizeRatio) * curvedP
            : 1;
        const alphaFactor = tablet.pressureOpacity && !isFogTool ? 0.15 + 0.85 * curvedP : 1;

        const effectiveDiameter = Math.max(2, brush.size * sizeFactor);
        const radius = effectiveDiameter * 0.5;
        const stepPx = Math.max(1.5, effectiveDiameter * (isEraser || isFogTool ? 0.14 : brush.spacing));

        const rand = createMulberry32(sess.seed++);

        if (isFogTool) {
          ctx.save();
          ctx.globalCompositeOperation =
            isFogTool === 'fog-reveal' ? 'destination-out' : 'source-over';
          ctx.fillStyle = '#090d16';
          const steps = Math.max(1, Math.ceil(dist / stepPx));
          for (let i = 0; i <= steps; i++) {
            const t = steps === 0 ? 1 : i / steps;
            const px = x0 + dx * t;
            const py = y0 + dy * t;
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          return;
        }

        if (isEraser) {
          ctx.save();
          ctx.globalCompositeOperation = 'destination-out';
          const steps = Math.max(1, Math.ceil(dist / stepPx));
          for (let i = 0; i <= steps; i++) {
            const t = steps === 0 ? 1 : i / steps;
            const px = x0 + dx * t;
            const py = y0 + dy * t;
            const grad = ctx.createRadialGradient(
              px,
              py,
              radius * brush.hardness * 0.4,
              px,
              py,
              radius
            );
            grad.addColorStop(0, `rgba(0,0,0,${Math.max(0.1, brush.opacity * alphaFactor)})`);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          return;
        }

        let carried = sess.distCarry;
        if (dist < 0.01 && carried === 0) {
          renderBrushDab({
            ctx,
            brush,
            x: x1,
            y: y1,
            angle,
            pressure: curvedP,
            tiltX,
            tiltY,
            radius,
            alpha: brush.opacity * alphaFactor,
            rand,
          });
          sess.distCarry = 0.001;
          return;
        }

        let pos = Math.max(0, stepPx - carried);
        while (pos <= dist) {
          const t = dist > 0 ? pos / dist : 1;
          const px = x0 + dx * t;
          const py = y0 + dy * t;
          renderBrushDab({
            ctx,
            brush,
            x: px,
            y: py,
            angle,
            pressure: curvedP,
            tiltX,
            tiltY,
            radius,
            alpha: brush.opacity * alphaFactor,
            rand,
          });
          pos += stepPx;
        }
        sess.distCarry = dist - (pos - stepPx);
      },
      [brush, tablet]
    );

    const hitTestPin = (x: number, y: number): MapPin | undefined => {
      const hitRadius = Math.min(72, Math.max(22, 26 / Math.max(0.2, zoom)));
      for (let i = pins.length - 1; i >= 0; i--) {
        const p = pins[i];
        if (playerPreviewMode && p.masterOnly) continue;
        if (Math.hypot(p.x - x, p.y - y) <= hitRadius) return p;
      }
      return undefined;
    };

    const hitTestStamp = (x: number, y: number): MapStamp | undefined => {
      for (let i = stamps.length - 1; i >= 0; i--) {
        const s = stamps[i];
        if (playerPreviewMode && s.masterOnly) continue;
        const rad = s.kind === 'text-label' ? 42 * s.scale : 28 * s.scale;
        if (Math.hypot(s.x - x, s.y - y) <= rad) return s;
      }
      return undefined;
    };

    const drawShapeToCtx = useCallback(
      (
        ctx: CanvasRenderingContext2D,
        shapeTool: 'line' | 'rect' | 'ellipse',
        x1: number,
        y1: number,
        x2: number,
        y2: number
      ) => {
        ctx.save();
        ctx.globalAlpha = brush.opacity;
        ctx.strokeStyle = brush.color;
        ctx.fillStyle = brush.secondaryColor;
        ctx.lineWidth = Math.max(2, brush.size * 0.35);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (shapeTool === 'line') {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else if (shapeTool === 'rect') {
          const rx = Math.min(x1, x2);
          const ry = Math.min(y1, y2);
          const rw = Math.abs(x2 - x1);
          const rh = Math.abs(y2 - y1);
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        } else if (shapeTool === 'ellipse') {
          const cx = (x1 + x2) / 2;
          const cy = (y1 + y2) / 2;
          const rx = Math.abs(x2 - x1) / 2;
          const ry = Math.abs(y2 - y1) / 2;
          ctx.beginPath();
          ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      },
      [brush.color, brush.secondaryColor, brush.opacity, brush.size]
    );

    const startPinchIfTwoTouches = () => {
      const touches = Array.from(activeTouchesRef.current.values());
      if (touches.length < 2) return false;

      // Cancel active single-finger drawing & restore clean pre-stroke canvas pixels
      const sess = drawSessionRef.current;
      if (sess.active) {
        if (preStrokeBufferRef.current) {
          const { layerId, isFog, data } = preStrokeBufferRef.current;
          const target = isFog ? getFogBuffer() : getOrCreateBuffer(layerId);
          target.getContext('2d')?.putImageData(data, 0, 0);
          renderComposite();
          preStrokeBufferRef.current = null;
        }
        sess.active = false;
        sess.mode = null;
        sess.pointerId = -1;
      }

      const [t0, t1] = touches;
      const dist = Math.max(8, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
      pinchSessionRef.current = {
        active: true,
        startDist: dist,
        startZoom: zoom,
        startMidX: (t0.clientX + t1.clientX) / 2,
        startMidY: (t0.clientY + t1.clientY) / 2,
        startPanX: pan.x,
        startPanY: pan.y,
      };
      return true;
    };

    const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      // Palm rejection: se attivo e rileva touch mentre è abilitata la modalità Solo Penna o subito dopo un tocco di stilo
      if (e.pointerType === 'pen') {
        lastPenActiveMsRef.current = performance.now();
      }
      activePointerTypeRef.current = e.pointerType;

      if (e.pointerType === 'touch') {
        activeTouchesRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
        if (activeTouchesRef.current.size >= 2) {
          startPinchIfTwoTouches();
          return;
        }
        if (touchScrollMode) {
          return;
        }
      }

      if (
        e.pointerType === 'touch' &&
        (tablet.palmRejection ||
          (lastPenActiveMsRef.current > 0 &&
            performance.now() - lastPenActiveMsRef.current < 900))
      ) {
        return;
      }

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore on mobile browsers/WebViews where pointer capture is unsupported
      }
      const { x, y } = clientToCanvas(e.clientX, e.clientY);
      const pressure = e.pointerType === 'pen' ? (e.pressure > 0 ? e.pressure : 0.35) : 0.65;
      onPointerTelemetry?.({
        pointerType: e.pointerType,
        pressure,
        x: Math.round(x),
        y: Math.round(y),
      });

      // Pan (Middle mouse, Space+drag, or Pan tool — dragging a pin in Pan mode moves the pin, tapping toggles its note)
      if (e.button === 1 || spacePressed || tool === 'pan') {
        const hitPin = e.button !== 1 && !spacePressed ? hitTestPin(x, y) : undefined;
        if (hitPin) {
          onSelectPin(hitPin.id);
          drawSessionRef.current = {
            active: true,
            pointerId: e.pointerId,
            mode: 'drag-pin',
            targetId: hitPin.id,
            lastX: x,
            lastY: y,
            smoothX: x,
            smoothY: y,
            startX: x,
            startY: y,
            panStartClientX: e.clientX,
            panStartClientY: e.clientY,
            panOriginX: pan.x,
            panOriginY: pan.y,
            distCarry: 0,
            seed: 1,
          };
          return;
        }
        drawSessionRef.current = {
          active: true,
          pointerId: e.pointerId,
          mode: 'pan',
          lastX: x,
          lastY: y,
          smoothX: x,
          smoothY: y,
          startX: x,
          startY: y,
          panStartClientX: e.clientX,
          panStartClientY: e.clientY,
          panOriginX: pan.x,
          panOriginY: pan.y,
          distCarry: 0,
          seed: Date.now() & 0xffff,
        };
        return;
      }

      if (tool === 'eyedropper') {
        const canvas = displayCanvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (ctx) {
          const px = ctx.getImageData(
            Math.max(0, Math.min(width - 1, Math.floor(x))),
            Math.max(0, Math.min(height - 1, Math.floor(y))),
            1,
            1
          ).data;
          onPickColor(rgbToHex(px[0], px[1], px[2]));
        }
        return;
      }

      if (tool === 'ruler') {
        setRulerState({ active: true, x1: x, y1: y, x2: x, y2: y });
        drawSessionRef.current = {
          active: true,
          pointerId: e.pointerId,
          mode: 'ruler',
          lastX: x,
          lastY: y,
          smoothX: x,
          smoothY: y,
          startX: x,
          startY: y,
          panStartClientX: e.clientX,
          panStartClientY: e.clientY,
          panOriginX: pan.x,
          panOriginY: pan.y,
          distCarry: 0,
          seed: 1,
        };
        return;
      }

      if (tool === 'pin') {
        const hitPin = hitTestPin(x, y);
        if (hitPin) {
          onSelectPin(hitPin.id);
          drawSessionRef.current = {
            active: true,
            pointerId: e.pointerId,
            mode: 'drag-pin',
            targetId: hitPin.id,
            lastX: x,
            lastY: y,
            smoothX: x,
            smoothY: y,
            startX: x,
            startY: y,
            panStartClientX: e.clientX,
            panStartClientY: e.clientY,
            panOriginX: pan.x,
            panOriginY: pan.y,
            distCarry: 0,
            seed: 1,
          };
        } else {
          setActiveNotePinId(null);
          onPlacePin(x, y);
          setTimeout(() => pushHistorySnapshot(), 30);
          onDirtyChange?.();
        }
        return;
      }

      if (tool === 'text') {
        const hitPin = hitTestPin(x, y);
        if (hitPin) {
          onSelectPin(hitPin.id);
          drawSessionRef.current = {
            active: true,
            pointerId: e.pointerId,
            mode: 'drag-pin',
            targetId: hitPin.id,
            lastX: x,
            lastY: y,
            smoothX: x,
            smoothY: y,
            startX: x,
            startY: y,
            panStartClientX: e.clientX,
            panStartClientY: e.clientY,
            panOriginX: pan.x,
            panOriginY: pan.y,
            distCarry: 0,
            seed: 1,
          };
          return;
        }
        const hitSt = hitTestStamp(x, y);
        if (hitSt && hitSt.kind === 'text-label') {
          onSelectStamp(hitSt.id);
          drawSessionRef.current = {
            active: true,
            pointerId: e.pointerId,
            mode: 'drag-stamp',
            targetId: hitSt.id,
            lastX: x,
            lastY: y,
            smoothX: x,
            smoothY: y,
            startX: x,
            startY: y,
            panStartClientX: e.clientX,
            panStartClientY: e.clientY,
            panOriginX: pan.x,
            panOriginY: pan.y,
            distCarry: 0,
            seed: 1,
          };
        } else {
          setActiveNotePinId(null);
          onPlaceTextRequest(x, y);
        }
        return;
      }

      if (tool === 'stamp') {
        const hitSt = hitTestStamp(x, y);
        if (hitSt) {
          onSelectStamp(hitSt.id);
          drawSessionRef.current = {
            active: true,
            pointerId: e.pointerId,
            mode: 'drag-stamp',
            targetId: hitSt.id,
            lastX: x,
            lastY: y,
            smoothX: x,
            smoothY: y,
            startX: x,
            startY: y,
            panStartClientX: e.clientX,
            panStartClientY: e.clientY,
            panOriginX: pan.x,
            panOriginY: pan.y,
            distCarry: 0,
            seed: 1,
          };
        } else {
          const activeMeta = layers.find((l) => l.id === activeLayerId);
          if (activeMeta?.locked) return;
          const newStamp: MapStamp = {
            id: `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: activeStampKind,
            layerId: activeLayerId,
            x,
            y,
            scale: stampScale,
            rotation: stampRotation,
            opacity: stampOpacity,
            color: stampColor,
            masterOnly: activeMeta?.kind === 'secrets',
          };
          onAddStamp(newStamp);
          onSelectStamp(newStamp.id);
          setTimeout(() => pushHistorySnapshot(), 30);
          onDirtyChange?.();
        }
        return;
      }

      const activeLayer = layers.find((l) => l.id === activeLayerId);
      const isFog = tool === 'fog-hide' || tool === 'fog-reveal';
      if (!isFog && (!activeLayer || activeLayer.locked || !activeLayer.visible)) {
        return;
      }

      if (tool === 'fill') {
        const buf = getOrCreateBuffer(activeLayerId);
        const ctx = buf.getContext('2d');
        if (ctx) {
          const filled = floodFillCanvas(ctx, x, y, brush.color, brush.opacity, 36);
          if (filled) {
            renderComposite();
            pushHistorySnapshot();
            onDirtyChange?.();
          }
        }
        return;
      }

      if (tool === 'line' || tool === 'rect' || tool === 'ellipse') {
        drawSessionRef.current = {
          active: true,
          pointerId: e.pointerId,
          mode: 'shape',
          lastX: x,
          lastY: y,
          smoothX: x,
          smoothY: y,
          startX: x,
          startY: y,
          panStartClientX: e.clientX,
          panStartClientY: e.clientY,
          panOriginX: pan.x,
          panOriginY: pan.y,
          distCarry: 0,
          seed: Date.now() & 0xffff,
        };
        return;
      }

      // Brush / Eraser / Fog stroke start
      drawSessionRef.current = {
        active: true,
        pointerId: e.pointerId,
        mode: 'stroke',
        lastX: x,
        lastY: y,
        smoothX: x,
        smoothY: y,
        startX: x,
        startY: y,
        panStartClientX: e.clientX,
        panStartClientY: e.clientY,
        panOriginX: pan.x,
        panOriginY: pan.y,
        distCarry: 0,
        seed: Date.now() & 0xffffff,
      };

      const targetCanvas = isFog ? getFogBuffer() : getOrCreateBuffer(activeLayerId);
      const tctx = targetCanvas.getContext('2d');
      if (tctx) {
        if (e.pointerType === 'touch') {
          try {
            preStrokeBufferRef.current = {
              layerId: activeLayerId,
              isFog,
              data: tctx.getImageData(0, 0, width, height),
            };
          } catch {
            preStrokeBufferRef.current = null;
          }
        } else {
          preStrokeBufferRef.current = null;
        }
        paintSegment(
          tctx,
          x,
          y,
          x,
          y,
          pressure,
          e.tiltX || 0,
          e.tiltY || 0,
          tool === 'eraser',
          isFog ? (tool as 'fog-hide' | 'fog-reveal') : null
        );
        renderComposite();
      }
    };

    const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.pointerType === 'pen') {
        lastPenActiveMsRef.current = performance.now();
      }
      if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
        activeTouchesRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
        if (pinchSessionRef.current.active && activeTouchesRef.current.size >= 2) {
          const [t0, t1] = Array.from(activeTouchesRef.current.values());
          const dist = Math.max(8, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
          const midX = (t0.clientX + t1.clientX) / 2;
          const midY = (t0.clientY + t1.clientY) / 2;
          const p = pinchSessionRef.current;
          const nextZoom = Math.max(0.2, Math.min(4, Number((p.startZoom * (dist / p.startDist)).toFixed(2))));
          onZoomChange(nextZoom);
          setPan({
            x: p.startPanX + (midX - p.startMidX),
            y: p.startPanY + (midY - p.startMidY),
          });
          return;
        }
        if (touchScrollMode) return;
      }
      if (
        e.pointerType === 'touch' &&
        (tablet.palmRejection ||
          (lastPenActiveMsRef.current > 0 &&
            performance.now() - lastPenActiveMsRef.current < 900))
      ) {
        return;
      }

      const pt = clientToCanvas(e.clientX, e.clientY);
      setCursorPos({ x: pt.x, y: pt.y, visible: e.pointerType !== 'touch' });

      const sess = drawSessionRef.current;
      if (!sess.active || sess.pointerId !== e.pointerId) return;

      if (sess.mode === 'pan') {
        if (Math.hypot(e.clientX - sess.panStartClientX, e.clientY - sess.panStartClientY) >= 6) {
          setPan({
            x: sess.panOriginX + (e.clientX - sess.panStartClientX),
            y: sess.panOriginY + (e.clientY - sess.panStartClientY),
          });
        }
        return;
      }

      if (sess.mode === 'ruler') {
        setRulerState({ active: true, x1: sess.startX, y1: sess.startY, x2: pt.x, y2: pt.y });
        return;
      }

      if (sess.mode === 'drag-stamp' && sess.targetId) {
        onUpdateStamp(sess.targetId, { x: pt.x, y: pt.y });
        return;
      }

      if (sess.mode === 'drag-pin' && sess.targetId) {
        if (Math.hypot(e.clientX - sess.panStartClientX, e.clientY - sess.panStartClientY) >= 8) {
          onMovePin(sess.targetId, pt.x, pt.y);
        }
        return;
      }

      if (
        sess.mode === 'shape' &&
        (tool === 'line' || tool === 'rect' || tool === 'ellipse')
      ) {
        const preview = getPreviewBuffer();
        const pctx = preview.getContext('2d');
        if (pctx) {
          pctx.clearRect(0, 0, width, height);
          drawShapeToCtx(pctx, tool, sess.startX, sess.startY, pt.x, pt.y);
          renderComposite();
        }
        return;
      }

      if (sess.mode === 'stroke') {
        const isFog = tool === 'fog-hide' || tool === 'fog-reveal';
        const targetCanvas = isFog ? getFogBuffer() : getOrCreateBuffer(activeLayerId);
        const tctx = targetCanvas.getContext('2d');
        if (!tctx) return;

        // High-frequency stylus coalesced samples for graphic tablet pen; direct event for touch/mouse
        const nativeEvt = e.nativeEvent as PointerEvent;
        const coalesced =
          e.pointerType === 'pen' && typeof nativeEvt.getCoalescedEvents === 'function'
            ? nativeEvt.getCoalescedEvents()
            : [nativeEvt];
        const samples = coalesced && coalesced.length > 0 ? coalesced : [nativeEvt];

        const smoothFactor = Math.max(0, Math.min(0.85, tablet.smoothing));
        for (const sample of samples) {
          const sp = clientToCanvas(sample.clientX, sample.clientY);
          const nextX = sess.smoothX * smoothFactor + sp.x * (1 - smoothFactor);
          const nextY = sess.smoothY * smoothFactor + sp.y * (1 - smoothFactor);
          const pressure =
            sample.pointerType === 'pen' ? (sample.pressure > 0 ? sample.pressure : 0.35) : 0.65;

          onPointerTelemetry?.({
            pointerType: sample.pointerType,
            pressure,
            x: Math.round(nextX),
            y: Math.round(nextY),
          });

          paintSegment(
            tctx,
            sess.smoothX,
            sess.smoothY,
            nextX,
            nextY,
            pressure,
            sample.tiltX || 0,
            sample.tiltY || 0,
            tool === 'eraser',
            isFog ? (tool as 'fog-hide' | 'fog-reveal') : null
          );
          sess.smoothX = nextX;
          sess.smoothY = nextY;
          sess.lastX = sp.x;
          sess.lastY = sp.y;
        }
        renderComposite();
      }
    };

    const finishPointerSession = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.pointerType === 'touch') {
        activeTouchesRef.current.delete(e.pointerId);
        if (activeTouchesRef.current.size < 2 && pinchSessionRef.current.active) {
          pinchSessionRef.current.active = false;
        }
      }
      preStrokeBufferRef.current = null;

      const sess = drawSessionRef.current;
      if (!sess.active || sess.pointerId !== e.pointerId) return;

      const pt = clientToCanvas(e.clientX, e.clientY);
      const clientMoveDist = Math.hypot(
        e.clientX - sess.panStartClientX,
        e.clientY - sess.panStartClientY
      );

      if (
        sess.mode === 'shape' &&
        (tool === 'line' || tool === 'rect' || tool === 'ellipse')
      ) {
        const preview = getPreviewBuffer();
        preview.getContext('2d')?.clearRect(0, 0, width, height);
        const buf = getOrCreateBuffer(activeLayerId);
        const bctx = buf.getContext('2d');
        if (bctx) {
          drawShapeToCtx(bctx, tool, sess.startX, sess.startY, pt.x, pt.y);
          renderComposite();
          pushHistorySnapshot();
          onDirtyChange?.();
        }
      } else if (sess.mode === 'drag-pin' && sess.targetId) {
        if (clientMoveDist < 8) {
          const tappedId = sess.targetId;
          setActiveNotePinId((prev) => (prev === tappedId ? null : tappedId));
        } else {
          pushHistorySnapshot();
          onDirtyChange?.();
        }
      } else if (sess.mode === 'pan') {
        if (clientMoveDist < 8) {
          if (sess.hitPinId) {
            const tappedId = sess.hitPinId;
            onSelectPin(tappedId);
            setActiveNotePinId((prev) => (prev === tappedId ? null : tappedId));
          } else {
            setActiveNotePinId(null);
          }
        }
      } else if (sess.mode === 'stroke' || sess.mode === 'drag-stamp') {
        pushHistorySnapshot();
        onDirtyChange?.();
      } else if (sess.mode === 'ruler') {
        setTimeout(() => setRulerState(null), 2600);
      }

      sess.active = false;
      sess.mode = null;
      sess.pointerId = -1;
      sess.hitPinId = undefined;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    };

    // Wheel zoom centered nicely
    const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
      if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.9;
        const nextZoom = Math.max(0.25, Math.min(4, Number((zoom * factor).toFixed(2))));
        onZoomChange(nextZoom);
      }
    };

    // Imperative studio methods exposed to parent MapGenerator
    useImperativeHandle(
      ref,
      () => ({
        undo: handleUndo,
        redo: handleRedo,
        canUndo: () => historyIndexRef.current > 0,
        canRedo: () => historyIndexRef.current < historyRef.current.length - 1,
        resetView: () => {
          setPan({ x: 0, y: 0 });
          const vw = viewportRef.current?.clientWidth || 0;
          const vh = viewportRef.current?.clientHeight || 0;
          if (vw > 0 && vh > 0 && (vw < width || vh < height)) {
            onZoomChange(
              Math.max(
                0.18,
                Math.min(0.95, Number(Math.min((vw - 20) / width, (vh - 20) / height).toFixed(2)))
              )
            );
          } else {
            onZoomChange(1);
          }
        },
        clearLayer: (layerId: string) => {
          const buf = getOrCreateBuffer(layerId);
          buf.getContext('2d')?.clearRect(0, 0, width, height);
          renderComposite();
          pushHistorySnapshot();
          onDirtyChange?.();
        },
        mergeLayerDown: (layerId: string) => {
          const idx = layers.findIndex((l) => l.id === layerId);
          if (idx <= 0) return;
          const upper = layers[idx];
          const lower = layers[idx - 1];
          const upperBuf = getOrCreateBuffer(upper.id);
          const lowerBuf = getOrCreateBuffer(lower.id);
          const lctx = lowerBuf.getContext('2d');
          if (lctx) {
            lctx.save();
            lctx.globalAlpha = upper.opacity;
            lctx.drawImage(upperBuf, 0, 0);
            lctx.restore();
            upperBuf.getContext('2d')?.clearRect(0, 0, width, height);
            renderComposite();
            pushHistorySnapshot();
            onDirtyChange?.();
          }
        },
        removeLayerBuffer: (layerId: string) => {
          layerBuffersRef.current.delete(layerId);
          renderComposite();
        },
        addLayerBuffer: (layerId: string) => {
          getOrCreateBuffer(layerId);
          renderComposite();
        },
        drawImageToLayer: async (layerId: string, dataUrl: string, fitContain = true) => {
          const buf = getOrCreateBuffer(layerId);
          const ctx = buf.getContext('2d');
          if (!ctx) return;
          await new Promise<void>((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              if (fitContain) {
                const ratio = Math.min(width / img.width, height / img.height);
                const dw = img.width * ratio;
                const dh = img.height * ratio;
                ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
              } else {
                ctx.drawImage(img, 0, 0, width, height);
              }
              resolve();
            };
            img.onerror = () => reject(new Error('Immagine non caricabile sulla tela.'));
            img.src = dataUrl;
          });
          renderComposite();
          pushHistorySnapshot();
          onDirtyChange?.();
        },
        drawSvgToLayer: async (layerId: string, svgString: string) => {
          const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const buf = getOrCreateBuffer(layerId);
          const ctx = buf.getContext('2d');
          try {
            await new Promise<void>((resolve, reject) => {
              const img = new Image();
              img.onload = () => {
                ctx?.drawImage(img, 0, 0, width, height);
                resolve();
              };
              img.onerror = () => reject(new Error('Impossibile rasterizzare SVG su livello.'));
              img.src = url;
            });
          } finally {
            URL.revokeObjectURL(url);
          }
          renderComposite();
          pushHistorySnapshot();
          onDirtyChange?.();
        },
        applyLayerDataUrls: async (layerDataUrls: Record<string, string>, replaceBaseLayers = true) => {
          if (replaceBaseLayers) {
            const baseIds = ['layer-terrain', 'layer-water', 'layer-structure', 'layer-foliage', 'layer-secrets'];
            for (const id of baseIds) {
              const buf = getOrCreateBuffer(id);
              buf.getContext('2d')?.clearRect(0, 0, width, height);
            }
          }
          const entries = Object.entries(layerDataUrls || {}).filter(([, url]) => Boolean(url));
          await Promise.all(
            entries.map(
              ([layerId, url]) =>
                new Promise<void>((resolve) => {
                  const buf = getOrCreateBuffer(layerId);
                  const bctx = buf.getContext('2d');
                  if (!bctx) {
                    resolve();
                    return;
                  }
                  const img = new Image();
                  img.onload = () => {
                    bctx.drawImage(img, 0, 0, width, height);
                    resolve();
                  };
                  img.onerror = () => resolve();
                  img.src = url;
                })
            )
          );
          renderComposite();
          pushHistorySnapshot();
          onDirtyChange?.();
        },
        coverAllFog: () => {
          const fog = getFogBuffer();
          const fctx = fog.getContext('2d');
          if (fctx) {
            fctx.fillStyle = '#090d16';
            fctx.fillRect(0, 0, width, height);
            renderComposite();
            pushHistorySnapshot();
            onDirtyChange?.();
          }
        },
        clearAllFog: () => {
          const fog = getFogBuffer();
          fog.getContext('2d')?.clearRect(0, 0, width, height);
          renderComposite();
          pushHistorySnapshot();
          onDirtyChange?.();
        },
        exportPngDataUrl: (options) => {
          const out = document.createElement('canvas');
          const scale = options?.scale || 1;
          out.width = width * scale;
          out.height = height * scale;
          const octx = out.getContext('2d');
          if (!octx) return null;
          octx.scale(scale, scale);
          renderComposite(octx, {
            playerOnly: options?.playerOnly,
            skipOverlay: true,
          });
          return out.toDataURL('image/png');
        },
        exportThumbnailDataUrl: () => {
          const thumbW = 360;
          const thumbH = Math.round((height / width) * thumbW);
          const out = document.createElement('canvas');
          out.width = thumbW;
          out.height = thumbH;
          const octx = out.getContext('2d');
          if (!octx) return null;
          const snap = document.createElement('canvas');
          snap.width = width;
          snap.height = height;
          const sctx = snap.getContext('2d');
          if (sctx) {
            renderComposite(sctx, { playerOnly: false, skipOverlay: true });
            octx.drawImage(snap, 0, 0, thumbW, thumbH);
          }
          return out.toDataURL('image/webp', 0.72);
        },
        serializeProject: () => ({
          version: 2,
          width,
          height,
          backgroundColor,
          visualStyle,
          layers: layers.map((l) => ({
            ...l,
            imageDataUrl: getOrCreateBuffer(l.id).toDataURL('image/webp', 0.88),
          })),
          stamps,
          pins,
          grid,
          fogEnabled,
          fogDataUrl: fogBufferRef.current
            ? fogBufferRef.current.toDataURL('image/webp', 0.85)
            : null,
        }),
        loadProject: async (data) => {
          layerBuffersRef.current.clear();
          const incomingLayers = Array.isArray(data.layers) ? data.layers : [];
          await Promise.all(
            incomingLayers.map(
              (sl) =>
                new Promise<void>((resolve) => {
                  const buf = getOrCreateBuffer(sl.id);
                  const bctx = buf.getContext('2d');
                  bctx?.clearRect(0, 0, width, height);
                  if (!sl.imageDataUrl) {
                    resolve();
                    return;
                  }
                  const img = new Image();
                  img.onload = () => {
                    bctx?.drawImage(img, 0, 0);
                    resolve();
                  };
                  img.onerror = () => resolve();
                  img.src = sl.imageDataUrl;
                })
            )
          );
          const fog = getFogBuffer();
          const fctx = fog.getContext('2d');
          fctx?.clearRect(0, 0, width, height);
          if (data.fogDataUrl) {
            await new Promise<void>((resolve) => {
              const img = new Image();
              img.onload = () => {
                fctx?.drawImage(img, 0, 0);
                resolve();
              };
              img.onerror = () => resolve();
              img.src = data.fogDataUrl!;
            });
          }
          historyRef.current = [];
          historyIndexRef.current = -1;
          setTimeout(() => {
            renderComposite();
            pushHistorySnapshot();
          }, 20);
        },
        getActivePointerType: () => activePointerTypeRef.current,
      }),
      [
        handleUndo,
        handleRedo,
        onZoomChange,
        getOrCreateBuffer,
        width,
        height,
        renderComposite,
        pushHistorySnapshot,
        onDirtyChange,
        layers,
        getFogBuffer,
        backgroundColor,
        visualStyle,
        stamps,
        pins,
        grid,
        fogEnabled,
      ]
    );

    const showBrushCursor =
      cursorPos.visible &&
      !spacePressed &&
      (tool === 'brush' || tool === 'eraser' || tool === 'fog-hide' || tool === 'fog-reveal');

    const activeNotePin = useMemo(
      () =>
        activeNotePinId
          ? pins.find((p) => p.id === activeNotePinId && !(playerPreviewMode && p.masterOnly)) || null
          : null,
      [activeNotePinId, pins, playerPreviewMode]
    );

    const notePopupPos = useMemo(() => {
      if (!activeNotePin) return null;
      const vpW = viewportRef.current?.clientWidth || 0;
      const vpH = viewportRef.current?.clientHeight || 0;
      if (vpW <= 0 || vpH <= 0) return null;
      const vx = vpW / 2 + pan.x + (activeNotePin.x - width / 2) * zoom;
      const vy = vpH / 2 + pan.y + (activeNotePin.y - height / 2) * zoom;
      const cardW = Math.min(288, Math.max(220, vpW - 24));
      const left = Math.max(12, Math.min(vpW - cardW - 12, vx - cardW / 2));
      const preferBelow = vy < 190;
      const top = preferBelow
        ? Math.min(vpH - 180, vy + 26)
        : Math.max(12, vy - 185);
      return { left, top, width: cardW };
    }, [activeNotePin, pan.x, pan.y, zoom, width, height]);

    return (
      <div
        ref={viewportRef}
        onWheel={onWheel}
        className="relative w-full h-full overflow-hidden bg-slate-950 select-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(148,163,184,0.12) 1px, transparent 0)',
          backgroundSize: '20px 20px',
          touchAction: touchScrollMode ? 'pan-y' : 'none',
          overscrollBehavior: touchScrollMode ? 'auto' : 'contain',
        }}
      >
        <div
          className="absolute shadow-2xl ring-1 ring-slate-700/80"
          style={{
            left: '50%',
            top: '50%',
            marginLeft: `${-width / 2}px`,
            marginTop: `${-height / 2}px`,
            width: `${width}px`,
            height: `${height}px`,
            transformOrigin: 'center center',
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          }}
        >
          <canvas
            ref={displayCanvasRef}
            width={width}
            height={height}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishPointerSession}
            onPointerCancel={finishPointerSession}
            onPointerLeave={() => setCursorPos((p) => ({ ...p, visible: false }))}
            className="block w-full h-full"
            style={{
              touchAction: touchScrollMode ? 'pan-y' : 'none',
              cursor:
                spacePressed || tool === 'pan'
                  ? 'grab'
                  : tool === 'eyedropper' || tool === 'fill' || tool === 'pin' || tool === 'text'
                    ? 'crosshair'
                    : showBrushCursor
                      ? 'none'
                      : 'crosshair',
            }}
          />

          {/* Cerchio cursore pennello preciso in tempo reale */}
          {showBrushCursor && (
            <div
              className="pointer-events-none absolute rounded-full border border-white/90 shadow-[0_0_0_1px_rgba(15,23,42,0.85)]"
              style={{
                width: `${Math.max(4, brush.size)}px`,
                height: `${Math.max(4, brush.size)}px`,
                left: `${cursorPos.x - Math.max(4, brush.size) / 2}px`,
                top: `${cursorPos.y - Math.max(4, brush.size) / 2}px`,
              }}
            />
          )}
        </div>

        {/* Nota interattiva a comparsa al tocco sul segnalino */}
        {activeNotePin && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => e.stopPropagation()}
            className="absolute z-30 rounded-xl border border-primary/50 bg-slate-950/95 text-slate-100 shadow-2xl backdrop-blur-md p-3 space-y-2"
            style={
              notePopupPos
                ? { left: `${notePopupPos.left}px`, top: `${notePopupPos.top}px`, width: `${notePopupPos.width}px` }
                : { bottom: '12px', left: '12px', right: '12px', maxWidth: '300px' }
            }
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {activeNotePin.imageUrl ? (
                  <img
                    src={activeNotePin.imageUrl}
                    alt={activeNotePin.title}
                    className="h-9 w-9 rounded-full object-cover border border-primary/60 shrink-0"
                  />
                ) : (
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                    style={{ backgroundColor: PIN_COLORS[activeNotePin.category] || '#2563eb' }}
                  >
                    {activeNotePin.number}
                  </span>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                      {PIN_CATEGORY_LABELS[activeNotePin.category] || activeNotePin.category}
                    </span>
                    {activeNotePin.masterOnly && (
                      <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-semibold text-amber-300">
                        Solo Master
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-semibold leading-tight truncate">{activeNotePin.title}</h4>
                  {activeNotePin.entityMeta && (
                    <p className="text-[11px] text-slate-400 truncate">{activeNotePin.entityMeta}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNotePinId(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white shrink-0"
                title="Chiudi nota"
                aria-label="Chiudi nota"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-36 overflow-y-auto rounded-md bg-slate-900/80 px-2.5 py-2 text-xs leading-relaxed text-slate-200 whitespace-pre-wrap select-text">
              {activeNotePin.content?.trim()
                ? activeNotePin.content
                : 'Nessuna nota testuale aggiuntiva inserita.'}
            </div>

            {onEditPin && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onEditPin(activeNotePin.id)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-primary/60 hover:text-white"
                >
                  <Pencil className="h-3 w-3" />
                  Modifica Segnalino
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }
);
