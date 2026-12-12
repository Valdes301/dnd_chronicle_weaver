export type MapTool =
  | 'brush'
  | 'eraser'
  | 'fill'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'stamp'
  | 'text'
  | 'pin'
  | 'ruler'
  | 'eyedropper'
  | 'fog-hide'
  | 'fog-reveal'
  | 'pan';

export type BrushCategory =
  | 'terreno'
  | 'acqua'
  | 'rocce'
  | 'piante'
  | 'architettura';

export type BrushId =
  | 'solido'
  | 'morbido'
  | 'erba'
  | 'terra'
  | 'sabbia'
  | 'neve'
  | 'palude'
  | 'pietra'
  | 'legno'
  | 'lava'
  | 'acqua'
  | 'acqua-schiuma'
  | 'rocce'
  | 'scogliera'
  | 'alberi'
  | 'cespugli'
  | 'erba-alta'
  | 'funghi'
  | 'alghe'
  | 'muro'
  | 'macerie';

export interface BrushPresetMeta {
  id: BrushId;
  label: string;
  category: BrushCategory;
  description: string;
  defaultColor: string;
  defaultSecondary: string;
  defaultSize: number;
  defaultSpacing: number; // fraction of diameter (0.08 - 1.2)
  defaultScatter: number; // 0..1
  defaultOpacity: number; // 0..1
  previewBg: string;
  swatchColors: [string, string, string];
}

export interface BrushConfig {
  id: BrushId;
  size: number; // 2..220 px
  opacity: number; // 0.05..1
  hardness: number; // 0.1..1
  spacing: number; // 0.08..1.2
  scatter: number; // 0..1
  jitterSize: number; // 0..0.7
  jitterRotation: boolean;
  color: string;
  secondaryColor: string;
}

export type PressureCurve = 'linear' | 'soft' | 'firm';

export interface TabletSettings {
  pressureSize: boolean;
  pressureOpacity: boolean;
  pressureCurve: PressureCurve;
  tiltDynamics: boolean;
  smoothing: number; // 0..0.85
  palmRejection: boolean;
  minSizeRatio: number; // 0.1..0.8
}

export type LayerKind =
  | 'terrain'
  | 'water'
  | 'structure'
  | 'foliage'
  | 'secrets'
  | 'custom';

export interface MapLayerMeta {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
}

export type StampCategory = 'natura' | 'dungeon' | 'arredo' | 'cartografia';

export type StampKind =
  | 'tree-oak'
  | 'tree-pine'
  | 'tree-palm'
  | 'boulder'
  | 'stalagmite'
  | 'bush'
  | 'mountain'
  | 'waterfall'
  | 'door-wood'
  | 'door-double'
  | 'door-secret'
  | 'stairs-straight'
  | 'stairs-spiral'
  | 'pillar'
  | 'bridge'
  | 'chest'
  | 'altar'
  | 'table-round'
  | 'table-rect'
  | 'bed'
  | 'barrel'
  | 'campfire'
  | 'trap-spikes'
  | 'compass'
  | 'tower'
  | 'castle-ruin'
  | 'camp-tent'
  | 'anchor';

export interface MapStamp {
  id: string;
  kind: StampKind | 'text-label';
  layerId: string;
  x: number;
  y: number;
  scale: number; // 0.3..4
  rotation: number; // degrees -180..180
  opacity: number; // 0.1..1
  color: string;
  label?: string;
  fontSize?: number;
  masterOnly?: boolean;
}

export type PinCategory =
  | 'room'
  | 'trap'
  | 'treasure'
  | 'npc'
  | 'item'
  | 'weapon'
  | 'armor'
  | 'note'
  | 'secret'
  | 'clue';

export type PinEntityType = 'npc' | 'item' | 'weapon' | 'armor';

export interface MapPin {
  id: string;
  number: number;
  title: string;
  content: string;
  x: number;
  y: number;
  category: PinCategory;
  masterOnly: boolean;
  imageUrl?: string | null;
  entityType?: PinEntityType;
  entityId?: string | null;
  entityMeta?: string | null;
}

export interface StoryMapSuggestion {
  title: string;
  mapType: 'Dungeon' | 'Città' | 'Regionale';
  complexity: 'Semplice' | 'Dettagliata';
  reason: string;
  prompt: string;
}

export interface GridSettings {
  type: 'none' | 'square' | 'hex';
  size: number; // px (24..160)
  color: string;
  opacity: number; // 0.05..0.9
  metersPerCell: number; // default 1.5m (5ft)
}

export type VisualStyle = 'standard' | 'parchment' | 'blueprint' | 'night';

export interface SavedMapProjectData {
  version: 2;
  width: number;
  height: number;
  backgroundColor: string;
  visualStyle: VisualStyle;
  layers: Array<MapLayerMeta & { imageDataUrl: string }>;
  stamps: MapStamp[];
  pins: MapPin[];
  grid: GridSettings;
  fogEnabled: boolean;
  fogDataUrl: string | null;
  prompt?: string;
  mapType?: string;
}
