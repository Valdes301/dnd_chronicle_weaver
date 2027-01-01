export type TechType = 'damage' | 'defense' | 'cure' | 'alchemy' | 'charges' | 'reward' | 'none';

export interface Weapon {
  id?: string;
  name: string;
  type: string;
  cost: string;
  damage: string;
  weight?: string;
  properties: string;
  mastery?: string;
  rarity?: string;
  source?: 'base' | 'created';
}

export interface Armor {
  id?: string;
  name: string;
  type: string;
  cost: string;
  armorClass: string;
  strength: string;
  stealth: string;
  weight?: string;
  rarity?: string;
  source?: 'base' | 'created';
}

export interface MagicItem {
  id?: string;
  name: string;
  type: string;
  rarity: string;
  attunement?: string;
  description: string;
  cost?: string;
  damage?: string | null;
  weight?: string | null;
  mastery?: string | null;
  properties?: string;
  techType?: TechType;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  source?: 'base' | 'created';
  campaignId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Monster {
  id?: string;
  name: string;
  size?: string;
  type?: string;
  alignment?: string;
  armorClass?: string;
  hitPoints?: string;
  speed?: string;
  stats?: any;
  challenge?: string;
  challengeRating?: string;
  description?: string;
  actions?: any;
  traits?: any;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  source?: 'base' | 'created';
  campaignId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Spell {
  id?: string;
  name: string;
  level?: string;
  school?: string;
  casting_time?: string;
  range?: string;
  components?: string;
  duration?: string;
  description?: string;
  classes?: string;
  source?: 'base' | 'created';
  campaignId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Skill {
  id?: string;
  name: string;
  ability?: string;
  description?: string;
  source?: 'base' | 'created';
  campaignId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoreMilestone {
  id?: string;
  title: string;
  description?: string;
  date?: string;
}

export interface LoreConflict {
  id?: string;
  title: string;
  description?: string;
  resolution?: string;
}

export interface LoreConsolidationResult {
  summary?: string;
  milestones?: LoreMilestone[];
  conflicts?: LoreConflict[];
  title?: string;
  category?: string;
  subtitle?: string;
  content?: string;
  tags?: string;
  era?: string;
  year_dr?: string;
  chronology_order?: number;
}

export interface Campaign {
  id: string;
  name: string;
  setting: string;
  description?: string;
  summary?: string;
  global_compendium?: string;
  active_arc_label?: string;
  player_characters?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CampaignWithRelations extends Campaign {
  arcs?: StoryArc[];
  sessions?: Session[];
  activeArc?: StoryArc;
  npcs?: Npc[];
  locations?: WorldLocation[];
  items?: MagicItem[];
  magicItems?: MagicItem[];
  monsters?: Monster[];
  spells?: Spell[];
  skills?: Skill[];
  playerCharacters?: PlayerCharacter[];
  homebrewRules?: HomebrewRule[];
  loreEntries?: LoreEntry[];
  worldLocations?: WorldLocation[];
  shops?: Shop[];
  combats?: Combat[];
  letterPresets?: LetterPreset[];
}

export interface CharacterBackpackItem {
  id: string;
  campaignId: string;
  characterId: string;
  name: string;
  weight?: string;
  count?: number;
  quantity?: number;
  charges?: string | number | null;
  mastery?: string | null;
  properties?: string;
  category?: string;
  rarity?: string | null;
  cost?: string;
  damage?: string;
  description?: string;
  imageUrl?: string | null;
  isEquipped?: boolean | number;
  slot?: string | null;
  storageLocation?: string | null;
  source?: string;
  createdAt?: string;
}

export interface CombatUnit {
  quantity: number;
  race: string;
  role: string;
}

export interface CombatDetails {
  title: string;
  scenario: string;
  enemies: Array<{
    name: string;
    quantity: number;
    stats: string;
    description: string;
  }>;
  strategy: string;
  xpTotal: number;
}

export interface Combat {
  id?: string;
  campaignId?: string;
  name?: string;
  title?: string;
  difficulty?: string;
  details?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GenerateCombatInput {
  difficulty: string;
  units: CombatUnit[];
  environment?: string;
  campaignSummary?: string;
  systemOverride?: string;
  selectedModel?: string;
}

export interface HomebrewRule {
  id?: string;
  campaignId?: string;
  title: string;
  content: string;
  description?: string;
  category?: string;
  isActive?: boolean | number;
  createdAt?: string;
  updatedAt?: string;
}

export interface LetterPreset {
  id?: string;
  name?: string;
  title?: string;
  settings?: string;
  content?: string;
  createdAt?: string;
}

export interface LoreEntry {
  id: string;
  campaignId?: string;
  title: string;
  subtitle?: string | null;
  category: 'citta' | 'storia' | 'personaggio' | 'fazione' | 'generale' | string;
  content: string;
  tags?: string | null;
  sourceUrl?: string | null;
  era?: string | null;
  year_dr?: string | null;
  chronology_order?: number;
  status?: 'canonical' | 'inbox' | string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoreVersion {
  id: string;
  entryId: string;
  campaignId?: string;
  versionNumber: number;
  title: string;
  subtitle?: string | null;
  category: string;
  content: string;
  tags?: string | null;
  era?: string | null;
  year_dr?: string | null;
  changeSummary?: string;
  createdAt?: string;
}

export interface NpcDetails {
  name: string;
  race: string;
  gender?: string;
  age?: string;
  status?: string;
  alignment?: string;
  attitude?: string;
  occupation: string;
  appearance: string;
  personality: string;
  mannerism: string;
  secret: string;
  encounterHook: string;
  imageUrl?: string | null;
  isHidden?: boolean;
  hiddenFields?: string[];
}

export interface Npc {
  id?: string;
  campaignId?: string;
  name: string;
  role?: string;
  race?: string;
  gender?: string;
  age?: string;
  status?: string;
  alignment?: string;
  description?: string;
  details: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GenerateNpcInput {
  gender?: string;
  age?: string;
  status?: string;
  alignment?: string;
  race?: string;
  campaignSummary?: string;
  systemOverride?: string;
  selectedModel?: string;
}

export interface PlayerCharacter {
  id?: string;
  campaignId?: string;
  name: string;
  class?: string;
  race?: string;
  archetype?: string;
  level?: number;
  ownerDeviceId?: string | null;
  hitPoints?: number | string;
  maxHitPoints?: number | string;
  armorClass?: number | string;
  strength?: number;
  dexterity?: number;
  constitution?: number;
  intelligence?: number;
  wisdom?: number;
  charisma?: number;
  background?: string;
  spells?: string;
  skills?: string;
  traits?: string;
  ideals?: string;
  bonds?: string;
  flaws?: string;
  xp?: number;
  experiencePoints?: number;
  imageUrl?: string | null;
  thumbnailUrl?: string | null;
  sheetData?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Session {
  id?: string;
  campaignId?: string;
  arcId?: string | null;
  title: string;
  number?: number;
  session_number?: number;
  is_summarized?: boolean | number;
  is_archived?: boolean | number;
  is_read?: boolean | number;
  loot_scanned?: boolean | number;
  notes?: string;
  source?: string;
  xp_award?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShopItem {
  name: string;
  type: string;
  rarity: string;
  cost: string;
  description: string;
  damage?: string | null;
  weight?: string | null;
  techType?: TechType;
  source?: 'database' | 'ai' | string;
  isCursed?: boolean;
}

export interface Shop {
  id?: string;
  campaignId?: string;
  name: string;
  owner?: string;
  description?: string;
  inventory?: string;
  type?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GenerateShopInput {
  shopType: string;
  campaignSummary?: string;
  numAiItems?: number;
  generateCursed?: boolean;
  systemOverride?: string;
  selectedModel?: string;
}

export interface StoryArc {
  id?: string;
  campaignId?: string;
  title: string;
  summary?: string;
  world_impact?: string;
  status?: string;
  order_index?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface LocationDetails {
  title: string;
  sight: string;
  sound: string;
  smell: string;
  pointsOfInterest: string[];
  secret: string;
  mapSvg?: string;
}

export interface WorldLocation {
  id?: string;
  campaignId?: string;
  name: string;
  scale?: string;
  style?: string;
  atmosphere?: string;
  details?: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GenerateLocationInput {
  scale?: string;
  style?: string;
  atmosphere?: string;
  population?: string;
  prompt?: string;
  campaignSummary?: string;
  systemOverride?: string;
  selectedModel?: string;
}

export interface Reward {
  id?: string;
  campaignId?: string;
  sessionId?: string;
  name: string;
  description: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TreasureItem {
  name: string;
  type: string;
  rarity: string;
  description: string;
  cost: string;
  isCursed?: boolean;
  techType?: TechType | string;
  weight?: string | null;
}

export interface GenerateTreasureInput {
  location: string;
  valueType: string;
  specificGold?: number;
  allowedTypes: string[];
  quantity: number;
  campaignSummary?: string;
  homebrewRules?: string;
  systemOverride?: string;
  selectedModel?: string;
}

export interface CharacterEvent {
  id: string;
  characterId: string;
  characterType?: 'npc' | 'pc' | string;
  sessionId: string;
  campaignId?: string;
  eventDescription: string;
  order_index?: number;
  sessionNumber?: number;
  sessionTitle?: string;
  createdAt?: string;
}

export interface ApiStats {
  service: string;
  rpm: number;
  rpd: number;
  status: 'success' | 'error' | 'missing' | 'ready';
}

export interface SelectedPcConfig {
  pcId: string;
  name?: string;
  includeStats?: boolean;
  includeIdeals?: boolean;
  includeBonds?: boolean;
  includeFlaws?: boolean;
  includeSpellsAndSkills?: boolean;
  customFocus?: string;
}

export type NpcQuestRole = 'quest_giver' | 'antagonist' | 'ally' | 'neutral' | 'informant' | 'target' | 'victim' | string;
export type ItemQuestRole = 'MacGuffin' | 'reaward' | 'clue' | 'quest_item' | 'key' | string;

export interface SelectedNpcConfig {
  npcId?: string;
  name: string;
  role: NpcQuestRole | string;
  customGoal?: string;
}

export interface SelectedItemConfig {
  itemId?: string;
  name: string;
  role: ItemQuestRole | string;
  notes?: string;
}

export interface SelectedLocationConfig {
  locationId?: string;
  name: string;
  role: string;
  atmosphere?: string;
}

export interface SelectedSpellConfig {
  name: string;
  context: string;
}

export interface SelectedSkillConfig {
  name: string;
  context: string;
}

export interface SelectedPreviousQuestLink {
  sessionId?: string;
  sessionNumber: number;
  title: string;
  linkType: string;
  customHookNote?: string;
}

export interface GranularQuestConfig {
  campaignId: string;
  selectedPcs?: SelectedPcConfig[];
  includeHomebrewRules?: boolean;
  includeGlobalLore?: boolean;
  includeRecentSessionsSummary?: boolean;
  includeCampaignSummary?: boolean;
  questTitleProposal?: string;
  narrativeTone?: string;
  primaryEncounterType?: string;
  targetDifficulty?: string;
  pacingSpeed?: string;
  plotTwistLikelihood?: string;
  specificThreatsOrMonsters?: string;
  selectedNpcs?: SelectedNpcConfig[];
  selectedItems?: SelectedItemConfig[];
  selectedLocations?: SelectedLocationConfig[];
  previousQuestLinks?: SelectedPreviousQuestLink[];
  selectedSpells?: SelectedSpellConfig[];
  selectedSkills?: SelectedSkillConfig[];
  customPrompt?: string;
  selectedModel?: string;
  [key: string]: any;
}

export interface PcXpAward {
  pcId: string;
  pcName?: string;
  currentXp?: number;
  currentLevel?: number;
  questBaseXp?: number;
  bonusXp?: number;
  bonusReason?: string;
  totalNewXp: number;
  newLevel?: number;
  xpGained?: number;
  leveledUp?: boolean;
}

export interface ExistenceConflictResult {
  conflict: boolean;
  existingId?: string;
  existingName?: string;
  existingCampaignId?: string;
}

export interface BulkImportPayload {
  items?: Array<{ target?: 'campaign' | 'system' | string; item: any }>;
  monsters?: Array<{ target?: 'campaign' | 'system' | string; monster: any }>;
  spells?: Array<{ target?: 'campaign' | 'system' | string; spell: any }>;
  skills?: Array<{ target?: 'campaign' | 'system' | string; skill: any }>;
  rules?: Array<{ target?: 'campaign' | 'system' | string; rule: any }>;
}

export interface CampaignMap {
  id: string;
  campaignId?: string;
  sessionId?: string | null;
  title: string;
  category?: string;
  width?: number;
  height?: number;
  projectData: string;
  thumbnailDataUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Device {
  id: string;
  name: string;
  mode: 'master' | 'player' | 'isola' | string;
  blocked_views?: string;
  blocked_npcs?: string;
  blocked_locations?: string;
  is_blocked?: boolean | number;
  last_active?: string;
  campaignId?: string | null;
  ip_address?: string | null;
  network_name?: string | null;
  userAgent?: string | null;
  use_custom_views?: boolean | number;
  character_name?: string | null;
  assigned_pc_id?: string | null;
}

export type CatalogRouterInput = {
    content?: string;
    photoDataUri?: string;
    sourceManual?: 'auto' | 'mm' | 'dmg' | 'phb' | 'custom';
    targetContentType?: 'all' | 'monsters_only' | 'rules_only' | 'spells_only' | 'items_only' | 'skills_only';
    selectedModel?: string;
};

export type BastionSpace = 'cramped' | 'roomy' | 'vast';
export type BastionOrder = 'craft' | 'empower' | 'harvest' | 'maintain' | 'recruit' | 'research' | 'trade';
export type BastionStatus = 'active' | 'neglected' | 'abandoned' | 'ruined';
export type BastionFacilityStatus = 'active' | 'damaged' | 'under_construction';

export interface BastionFacilityInstance {
  instanceId: string;
  facilityId: string;
  customName?: string;
  space: BastionSpace;
  status: BastionFacilityStatus;
  damagedTurnsLeft?: number;
  hirelingsCount: number;
  hirelingNames?: string;
  npcId?: string | null;
  lastOrder?: BastionOrder | null;
  lastOrderNotes?: string;
  pendingOrder?: BastionOrder | null;
  notes?: string;
}

export interface BastionBasicFacilityInstance {
  instanceId: string;
  facilityId: string;
  customName?: string;
  space: BastionSpace;
  isStarterFree?: boolean;
  underConstructionDaysLeft?: number;
  notes?: string;
}

export interface BastionLogEntry {
  id: string;
  timestamp: string;
  turn?: number;
  day?: number;
  type: 'turn' | 'maintain' | 'event' | 'attack' | 'build' | 'treasury' | 'system';
  title: string;
  description: string;
  roll?: number;
  goldDelta?: number;
  defendersDelta?: number;
  details?: string;
}

export interface BastionProductionTask {
  id: string;
  facilityInstanceId: string;
  facilityName: string;
  order: BastionOrder;
  itemName: string;
  itemCategory?: string;
  costGp?: number;
  totalDays: number;
  remainingDays: number;
  quantity?: number;
  notes?: string;
  createdAt: string;
}

export interface BastionCompletedReward {
  id: string;
  itemName: string;
  itemCategory?: string;
  quantity: number;
  facilityName: string;
  completedTurn: number;
  completedDay: number;
  claimed?: boolean;
  notes?: string;
  createdAt: string;
}

export interface Bastion {
  id: string;
  campaignId: string;
  playerCharacterId: string;
  name: string;
  locationId?: string | null;
  description?: string;
  imageUrl?: string | null;
  characterLevel: number;
  hasDefensiveWalls: boolean | number;
  wallSquares: number;
  armoryStocked: boolean | number;
  defendersCount: number;
  facilities: BastionFacilityInstance[];
  basicFacilities: BastionBasicFacilityInstance[];
  productionQueue?: BastionProductionTask[];
  completedItems?: BastionCompletedReward[];
  treasuryGp: number;
  currentDay: number;
  currentTurn: number;
  missedTurns: number;
  status: BastionStatus;
  eventLog: BastionLogEntry[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}



