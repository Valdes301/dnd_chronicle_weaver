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

export interface AiMapKnownEntity {
  name: string;
  type: PinEntityType;
  role?: string;
}

export interface AiMapProceduralRoom {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  suggestedLabel?: string;
}

export interface AiMapProceduralCorridor {
  fromX: number;
  fromY: number;
  midX: number;
  midY: number;
  toX: number;
  toY: number;
  doorX: number;
  doorY: number;
}

export interface AiMapProceduralLayout {
  rooms: AiMapProceduralRoom[];
  corridors: AiMapProceduralCorridor[];
}

export type AiMapAreaMaterial =
  | 'stone'
  | 'wood'
  | 'dirt'
  | 'grass'
  | 'sand'
  | 'snow'
  | 'swamp'
  | 'lava';

export interface AiMapBlueprintRoom {
  id?: string;
  name: string;
  x: number; // 0..100
  y: number; // 0..100
  w: number; // 0..100
  h: number; // 0..100
  shape?: 'rect' | 'ellipse' | 'irregular';
  floor?: AiMapAreaMaterial;
  walled?: boolean;
  masterOnly?: boolean;
}

export interface AiMapBlueprintPath {
  points: Array<{ x: number; y: number }>; // 0..100
  kind: 'corridor' | 'road' | 'river' | 'coast' | 'wall' | 'cliff' | 'lava';
  width?: number; // 1..12 normalized
  masterOnly?: boolean;
}

export interface AiMapBlueprintZone {
  kind:
    | 'forest'
    | 'water'
    | 'swamp'
    | 'sand'
    | 'snow'
    | 'rubble'
    | 'lava'
    | 'grass'
    | 'dirt'
    | 'mushrooms'
    | 'slime'
    | 'arcane'
    | 'emerald'
    | 'chasm';
  x: number; // center 0..100
  y: number; // center 0..100
  r: number; // radius 1..45
}

export interface AiMapBlueprintStamp {
  kind: StampKind;
  x: number; // 0..100
  y: number; // 0..100
  scale?: number;
  rotation?: number;
  masterOnly?: boolean;
  label?: string;
}

export interface AiMapBlueprintPin {
  title: string;
  content: string;
  category: PinCategory;
  x: number; // 0..100
  y: number; // 0..100
  masterOnly?: boolean;
  matchedEntityName?: string;
}

export interface AiMapBlueprint {
  title?: string;
  visualStyle?: VisualStyle;
  baseTerrain?: 'stone' | 'grass' | 'dirt' | 'sand' | 'snow' | 'swamp' | 'water' | 'parchment';
  rooms: AiMapBlueprintRoom[];
  paths: AiMapBlueprintPath[];
  zones?: AiMapBlueprintZone[];
  stamps: AiMapBlueprintStamp[];
  pins: AiMapBlueprintPin[];
}

