import {
  calcProficiencyBonus,
  calcStatMod,
  getDefaultRangerSheetData,
  type RangerSheetData,
  type SheetFeatureItem,
} from './character-sheet-types';

export type ClassIconName = 'compass' | 'flame' | 'music' | 'sun' | 'leaf' | 'swords' | 'eye' | 'wand' | 'wind' | 'shield-check' | 'sparkles' | 'moon' | 'shield';

export interface ClassTemplate {
  id: string;
  label: string;
  className: string;
  hitDie: string;
  spellcastingAbility: string;
  description: string;
  featuresTitle: string;
  iconName: ClassIconName;
  accentColor: string;
  primaryStats: string;
  savingThrowsLabel: string;
  armorSummary: string;
  weaponsSummary: string;
  subclassLabel: string;
  highlights: string[];
  isSpellcaster: boolean;
  isFullCaster?: boolean;
  savingThrows?: Partial<RangerSheetData['savingThrows']>;
  armorProf?: Partial<RangerSheetData['proficiencies']['armor']>;
  weaponsProf?: Partial<RangerSheetData['proficiencies']['weapons']>;
  toolsProf?: string;
  buildFeatures: (data: RangerSheetData) => SheetFeatureItem[];
}

export function inferFeatureLevel(feature: Pick<SheetFeatureItem, 'level' | 'title' | 'id'>): number {
  if (typeof feature.level === 'number' && !Number.isNaN(feature.level)) {
    return feature.level;
  }
  const match = (feature.title || '').match(/liv\.?\s*(\d+)/i);
  if (match) {
    const parsed = parseInt(match[1], 10);
    if (!Number.isNaN(parsed)) return parsed;
  }
  const byId: Record<string, number> = {
    'ranger-spells-lvl1': 1,
    'hunter-mark': 1,
    'weapon-mastery': 1,
    'fighting-style': 2,
    'deft-explorer': 2,
    'primal-awareness': 3,
    'extra-attack': 5,
    'roving': 6,
    'subclass-lvl7': 7,
    'expertise-lvl9': 9,
    'tireless': 10,
    'subclass-lvl11': 11,
    'subclass-high': 11,
    'relentless-hunter': 13,
    'nature-veil': 14,
    'subclass-lvl15': 15,
    'precise-hunter': 17,
    'feral-senses': 18,
    'epic-boon': 19,
    'foe-slayer': 20,
    'barbaro-ira': 1,
    'barbaro-difesa-senza-armatura': 1,
    'barbaro-padronanza-armi': 1,
    'barbaro-attacco-irruento': 2,
    'barbaro-percezione-pericolo': 2,
    'barbaro-cammino-primordiale': 3,
    'barbaro-conoscenza-primordiale': 3,
    'barbaro-attacco-extra': 5,
    'barbaro-movimento-veloce': 5,
    'barbaro-sottoclasse-lvl6': 6,
    'barbaro-istinto-ferino': 7,
    'barbaro-balzo-istintivo': 7,
    'barbaro-colpo-brutale': 9,
    'barbaro-sottoclasse-lvl10': 10,
    'barbaro-ira-implacabile': 11,
    'barbaro-colpo-brutale-migliorato': 13,
    'barbaro-sottoclasse-lvl14': 14,
    'barbaro-ira-persistente': 15,
    'barbaro-colpo-brutale-superiore': 17,
    'barbaro-potenza-indomabile': 18,
    'barbaro-dono-epico': 19,
    'barbaro-campione-primordiale': 20,
    'bardo-trucchetti': 1,
    'bardo-incantesimi': 1,
    'bardo-ispirazione': 1,
    'bardo-factotum': 2,
    'bardo-maestria': 2,
    'bardo-collegio-bardico': 3,
    'bardo-fonte-ispirazione': 5,
    'bardo-sottoclasse-lvl6': 6,
    'bardo-controfascino': 7,
    'bardo-segreti-magici': 10,
    'bardo-sottoclasse-lvl14': 14,
    'bardo-ispirazione-superiore': 18,
    'bardo-dono-epico': 19,
    'bardo-parole-creazione': 20,
    'chierico-trucchetti': 1,
    'chierico-incantesimi': 1,
    'chierico-ordine-divino': 1,
    'chierico-incanalare-divinita': 2,
    'chierico-scintilla-divina': 2,
    'chierico-scacciare-non-morti': 2,
    'chierico-dominio-divino': 3,
    'chierico-bruciare-non-morti': 5,
    'chierico-sottoclasse-lvl6': 6,
    'chierico-colpi-benedetti': 7,
    'chierico-intervento-divino': 10,
    'chierico-sottoclasse-lvl17': 17,
    'chierico-dono-epico': 19,
    'chierico-intervento-divino-superiore': 20,
    'druido-trucchetti': 1,
    'druido-incantesimi': 1,
    'druido-druidico': 1,
    'druido-ordine-primordiale': 1,
    'druido-forma-selvatica': 2,
    'druido-compagno-selvatico': 2,
    'druido-circolo-druidico': 3,
    'druido-rinascita-selvatica': 5,
    'druido-sottoclasse-lvl6': 6,
    'druido-furia-elementale': 7,
    'druido-sottoclasse-lvl10': 10,
    'druido-sottoclasse-lvl14': 14,
    'druido-incantesimi-bestiali': 18,
    'druido-dono-epico': 19,
    'druido-arcidruido': 20,
    'guerriero-stile-combattimento': 1,
    'guerriero-recuperare-energie': 1,
    'guerriero-padronanza-armi': 1,
    'guerriero-azione-impetuosa': 2,
    'guerriero-mente-tattica': 2,
    'guerriero-archetipo-marziale': 3,
    'guerriero-attacco-extra': 5,
    'guerriero-spostamento-tattico': 5,
    'guerriero-sottoclasse-lvl7': 7,
    'guerriero-indomito': 9,
    'guerriero-signore-tattiche': 9,
    'guerriero-sottoclasse-lvl10': 10,
    'guerriero-attacchi-studiati': 13,
    'guerriero-sottoclasse-lvl15': 15,
    'guerriero-sottoclasse-lvl18': 18,
    'guerriero-dono-epico': 19,
    'guerriero-tre-attacchi-extra': 20,
    'ladro-attacco-furtivo': 1,
    'ladro-gergo-ladresco': 1,
    'ladro-maestria': 1,
    'ladro-padronanza-armi': 1,
    'ladro-azione-scaltra': 2,
    'ladro-mira-ferma': 3,
    'ladro-archetipo-ladresco': 3,
    'ladro-schivata-prodigiosa': 5,
    'ladro-colpo-astuto': 5,
    'ladro-elusione': 7,
    'ladro-dote-affidabile': 7,
    'ladro-sottoclasse-lvl9': 9,
    'ladro-sottoclasse-lvl13': 13,
    'ladro-mente-sfuggente': 15,
    'ladro-sottoclasse-lvl17': 17,
    'ladro-inafferrabile': 18,
    'ladro-dono-epico': 19,
    'ladro-colpo-di-fortuna': 20,
    'mago-trucchetti': 1,
    'mago-incantesimi': 1,
    'mago-recupero-arcano': 1,
    'mago-adepto-rituali': 1,
    'mago-studioso': 2,
    'mago-tradizione-arcana': 3,
    'mago-memorizzare-incantesimi': 5,
    'mago-sottoclasse-lvl6': 6,
    'mago-sottoclasse-lvl10': 10,
    'mago-sottoclasse-lvl14': 14,
    'mago-maestria-incantesimi': 18,
    'mago-dono-epico': 19,
    'mago-incantesimi-personali': 20,
    'monaco-arti-marziali': 1,
    'monaco-difesa-senza-armatura': 1,
    'monaco-concentrazione': 2,
    'monaco-metabolismo-straordinario': 2,
    'monaco-movimento-senza-armatura': 2,
    'monaco-devia-attacchi': 3,
    'monaco-tradizione-monastica': 3,
    'monaco-caduta-lenta': 4,
    'monaco-attacco-extra': 5,
    'monaco-sottoclasse-lvl6': 6,
    'monaco-colpi-potenziati': 6,
    'monaco-elusione': 7,
    'monaco-movimento-acrobatico': 9,
    'monaco-concentrazione-superiore': 10,
    'monaco-autorigenerazione': 10,
    'monaco-sottoclasse-lvl11': 11,
    'monaco-sopravvivenza-disciplinata': 14,
    'monaco-concentrazione-perfetta': 15,
    'monaco-sottoclasse-lvl17': 17,
    'monaco-difesa-superiore': 18,
    'monaco-dono-epico': 19,
    'monaco-corpo-mente': 20,
    'paladino-incantesimi': 1,
    'paladino-imposizione-delle-mani': 1,
    'paladino-padronanza-armi': 1,
    'paladino-stile-combattimento': 2,
    'paladino-punizione': 2,
    'paladino-incanalare-divinita': 3,
    'paladino-giuramento-sacro': 3,
    'paladino-attacco-extra': 5,
    'paladino-fido-destriero': 5,
    'paladino-aura-protezione': 6,
    'paladino-sottoclasse-lvl7': 7,
    'paladino-abiurare-nemici': 9,
    'paladino-aura-coraggio': 10,
    'paladino-colpi-radiosi': 11,
    'paladino-tocco-rigenerante': 14,
    'paladino-sottoclasse-lvl15': 15,
    'paladino-dono-epico': 19,
    'paladino-sottoclasse-lvl20': 20,
    'stregone-trucchetti': 1,
    'stregone-incantesimi': 1,
    'stregone-stregoneria-innata': 1,
    'stregone-fonte-magica': 2,
    'stregone-metamagia': 2,
    'stregone-origine-stregonesca': 3,
    'stregone-recupero-stregonesco': 5,
    'stregone-sottoclasse-lvl6': 6,
    'stregone-stregoneria-incarnata': 7,
    'stregone-sottoclasse-lvl14': 14,
    'stregone-sottoclasse-lvl18': 18,
    'stregone-dono-epico': 19,
    'stregone-apoteosi-arcana': 20,
    'warlock-trucchetti': 1,
    'warlock-magia-del-patto': 1,
    'warlock-suppliche-occulte': 1,
    'warlock-scaltrezza-magica': 2,
    'warlock-patrono-ultraterreno': 3,
    'warlock-sottoclasse-lvl6': 6,
    'warlock-contatta-patrono': 9,
    'warlock-sottoclasse-lvl10': 10,
    'warlock-arcanum-mistico': 11,
    'warlock-sottoclasse-lvl14': 14,
    'warlock-dono-epico': 19,
    'warlock-maestro-occulto': 20,
    'multiclass-info': 1,
    'multiclass-features': 2,
  };
  return byId[feature.id] ?? 99;
}

function stripLegacyBadge(badge?: string): string {
  if (!badge) return '';
  return badge.trim().toLowerCase() === '5e' ? '' : badge;
}

function getBarbarianRageUsesByLevel(level: number): number {
  if (level >= 17) return 6;
  if (level >= 12) return 5;
  if (level >= 6) return 4;
  if (level >= 3) return 3;
  return 2;
}

function getBarbarianRageBonusByLevel(level: number): number {
  if (level >= 16) return 4;
  if (level >= 9) return 3;
  return 2;
}

function getBarbarianWeaponMasteryByLevel(level: number): number {
  if (level >= 10) return 4;
  if (level >= 4) return 3;
  return 2;
}

function getBardCantripsKnownByLevel(level: number): number {
  if (level >= 10) return 4;
  if (level >= 4) return 3;
  return 2;
}

function getBardPreparedSpellsByLevel(level: number): number {
  const table: Record<number, number> = {
    1: 4,
    2: 5,
    3: 6,
    4: 7,
    5: 9,
    6: 10,
    7: 11,
    8: 12,
    9: 14,
    10: 15,
    11: 16,
    12: 16,
    13: 17,
    14: 17,
    15: 18,
    16: 18,
    17: 19,
    18: 20,
    19: 21,
    20: 22,
  };
  const clamped = Math.max(1, Math.min(20, level));
  return table[clamped] ?? 4;
}

function getBardInspirationDieByLevel(level: number): string {
  if (level >= 15) return 'd12';
  if (level >= 10) return 'd10';
  if (level >= 5) return 'd8';
  return 'd6';
}

function getClericCantripsKnownByLevel(level: number): number {
  if (level >= 10) return 5;
  if (level >= 4) return 4;
  return 3;
}

function getClericPreparedSpellsByLevel(level: number): number {
  const table: Record<number, number> = {
    1: 4,
    2: 5,
    3: 6,
    4: 7,
    5: 9,
    6: 10,
    7: 11,
    8: 12,
    9: 14,
    10: 15,
    11: 16,
    12: 16,
    13: 17,
    14: 17,
    15: 18,
    16: 18,
    17: 19,
    18: 20,
    19: 21,
    20: 22,
  };
  const clamped = Math.max(1, Math.min(20, level));
  return table[clamped] ?? 4;
}

function getClericChannelDivinityByLevel(level: number): number {
  if (level >= 18) return 4;
  if (level >= 6) return 3;
  return 2;
}

function getClericDivineSparkDiceByLevel(level: number): string {
  if (level >= 18) return '4d8';
  if (level >= 13) return '3d8';
  if (level >= 7) return '2d8';
  return '1d8';
}

function getDruidCantripsKnownByLevel(level: number): number {
  if (level >= 10) return 4;
  if (level >= 4) return 3;
  return 2;
}

function getDruidPreparedSpellsByLevel(level: number): number {
  const table: Record<number, number> = {
    1: 4,
    2: 5,
    3: 6,
    4: 7,
    5: 9,
    6: 10,
    7: 11,
    8: 12,
    9: 14,
    10: 15,
    11: 16,
    12: 16,
    13: 17,
    14: 17,
    15: 18,
    16: 18,
    17: 19,
    18: 20,
    19: 21,
    20: 22,
  };
  const clamped = Math.max(1, Math.min(20, level));
  return table[clamped] ?? 4;
}

function getDruidWildShapeUsesByLevel(level: number): number {
  if (level >= 17) return 4;
  if (level >= 6) return 3;
  return 2;
}

function getFighterSecondWindUsesByLevel(level: number): number {
  if (level >= 10) return 4;
  if (level >= 4) return 3;
  return 2;
}

function getFighterWeaponMasteryByLevel(level: number): number {
  if (level >= 16) return 6;
  if (level >= 10) return 5;
  if (level >= 4) return 4;
  return 3;
}

function getFighterActionSurgeUsesByLevel(level: number): number {
  if (level >= 17) return 2;
  return 1;
}

function getFighterIndomitableUsesByLevel(level: number): number {
  if (level >= 17) return 3;
  if (level >= 13) return 2;
  return 1;
}

function getRogueSneakAttackDiceByLevel(level: number): number {
  return Math.max(1, Math.min(10, Math.ceil(level / 2)));
}

function getWizardCantripsKnownByLevel(level: number): number {
  if (level >= 10) return 5;
  if (level >= 4) return 4;
  return 3;
}

function getWizardPreparedSpellsByLevel(level: number): number {
  const table: Record<number, number> = {
    1: 4,
    2: 5,
    3: 6,
    4: 7,
    5: 9,
    6: 10,
    7: 11,
    8: 12,
    9: 14,
    10: 15,
    11: 16,
    12: 16,
    13: 17,
    14: 17,
    15: 18,
    16: 18,
    17: 19,
    18: 20,
    19: 21,
    20: 22,
  };
  const clamped = Math.max(1, Math.min(20, level));
  return table[clamped] ?? 4;
}

function getMonkMartialArtsDieByLevel(level: number): string {
  if (level >= 17) return 'd12';
  if (level >= 11) return 'd10';
  if (level >= 5) return 'd8';
  return 'd6';
}

function getMonkUnarmoredMovementBonusByLevel(level: number): string {
  if (level >= 18) return '+9m';
  if (level >= 14) return '+7,5m';
  if (level >= 10) return '+6m';
  if (level >= 6) return '+4,5m';
  if (level >= 2) return '+3m';
  return '+0m';
}

function getMonkSpeedByLevel(level: number): string {
  if (level >= 18) return '18m';
  if (level >= 14) return '16,5m';
  if (level >= 10) return '15m';
  if (level >= 6) return '13,5m';
  if (level >= 2) return '12m';
  return '9m';
}

function getPaladinPreparedSpellsByLevel(level: number): number {
  const table: Record<number, number> = {
    1: 2,
    2: 3,
    3: 4,
    4: 5,
    5: 6,
    6: 6,
    7: 7,
    8: 7,
    9: 9,
    10: 9,
    11: 10,
    12: 10,
    13: 11,
    14: 11,
    15: 12,
    16: 12,
    17: 14,
    18: 14,
    19: 15,
    20: 15,
  };
  const clamped = Math.max(1, Math.min(20, level));
  return table[clamped] ?? 2;
}

function getPaladinChannelDivinityUsesByLevel(level: number): number {
  if (level >= 11) return 3;
  return 2;
}

function getSorcererCantripsKnownByLevel(level: number): number {
  if (level >= 10) return 6;
  if (level >= 4) return 5;
  return 4;
}

function getSorcererPreparedSpellsByLevel(level: number): number {
  const table: Record<number, number> = {
    1: 2,
    2: 4,
    3: 6,
    4: 7,
    5: 9,
    6: 10,
    7: 11,
    8: 12,
    9: 14,
    10: 15,
    11: 16,
    12: 16,
    13: 17,
    14: 17,
    15: 18,
    16: 18,
    17: 19,
    18: 20,
    19: 21,
    20: 22,
  };
  const clamped = Math.max(1, Math.min(20, level));
  return table[clamped] ?? 2;
}

function getWarlockCantripsKnownByLevel(level: number): number {
  if (level >= 10) return 4;
  if (level >= 4) return 3;
  return 2;
}

function getWarlockPreparedSpellsByLevel(level: number): number {
  const table: Record<number, number> = {
    1: 2,
    2: 3,
    3: 4,
    4: 5,
    5: 6,
    6: 7,
    7: 8,
    8: 9,
    9: 10,
    10: 10,
    11: 11,
    12: 11,
    13: 12,
    14: 12,
    15: 13,
    16: 13,
    17: 14,
    18: 14,
    19: 15,
    20: 15,
  };
  const clamped = Math.max(1, Math.min(20, level));
  return table[clamped] ?? 2;
}

function getWarlockInvocationsMaxByLevel(level: number): number {
  if (level >= 18) return 10;
  if (level >= 15) return 9;
  if (level >= 12) return 8;
  if (level >= 9) return 7;
  if (level >= 7) return 6;
  if (level >= 5) return 5;
  if (level >= 2) return 3;
  return 1;
}

function getWarlockPactSlotsByLevel(level: number): number {
  if (level >= 17) return 4;
  if (level >= 11) return 3;
  if (level >= 2) return 2;
  return 1;
}

function getWarlockPactSlotLevelByLevel(level: number): number {
  if (level >= 9) return 5;
  if (level >= 7) return 4;
  if (level >= 5) return 3;
  if (level >= 3) return 2;
  return 1;
}

export function buildRangerDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const rf = data.rangerFeatures;
  return [
    {
      id: 'ranger-spells-lvl1',
      level: 1,
      column: 1,
      title: 'Liv. 1 Incantesimi',
      badge: 'Riposo Lungo',
      description:
        'Slot Incantesimo: recuperi gli slot spesi alla fine di un Riposo Lungo.\nIncantesimi Preparati di 1° Livello o +: aumentano con il livello; quelli sempre preparati non contano nel limite. Dopo un Riposo Lungo puoi cambiare un incantesimo preparato.\nFocus: puoi usare un Focus Druidico.',
      hasMaxCount: true,
      maxCountLabel: 'Incantesimi Preparati',
      maxCount: data.spellcasting?.spellsPreparedCount ?? 2,
      manualRuleId: 'sheet-ranger-incantesimi',
      manualRuleTitle: 'Incantesimi del Ranger',
    },
    {
      id: 'hunter-mark',
      level: 1,
      column: 1,
      title: 'Liv. 1 Nemico Prescelto',
      badge: '■ Uso Limitato',
      description:
        "Consideri l'Incantesimo Marchio del Cacciatore sempre preparato. Hai un n° di utilizzi che non consumano gli Slot Incantesimo (recuperi gli usi con Riposo Lungo).",
      hasUses: true,
      usesTotal: rf?.hunterMark?.total ?? 2,
      usesCurrent: rf?.hunterMark?.current ?? 2,
      manualRuleId: 'sheet-ranger-nemico-prescelto',
      manualRuleTitle: 'Nemico Prescelto & Marchio del Cacciatore',
    },
    {
      id: 'weapon-mastery',
      level: 1,
      column: 1,
      title: "Liv. 1 Padronanza d'Armi",
      badge: '',
      description: 'Armi selezionate e proprietà:',
      hasMaxCount: true,
      maxCountLabel: 'Max',
      maxCount: rf?.weaponMastery?.max ?? 2,
      hasField: true,
      fieldValue: rf?.weaponMastery?.selected || '',
      fieldPlaceholder: 'Arco Lungo (Lenta), Scimitarra (Incalzare)...',
      manualRuleId: 'sheet-ranger-padronanza-armi',
      manualRuleTitle: "Padronanza d'Armi",
    },
    {
      id: 'fighting-style',
      level: 2,
      column: 1,
      title: 'Liv. 2 Stile di Combattimento',
      badge: '',
      description: 'Specializzazione marziale scelta al 2° livello.',
      hasField: true,
      fieldValue: rf?.fightingStyle || '',
      fieldPlaceholder: "Annota stile e appunti (es. Tiro con l'Arco +2 TxC)...",
      manualRuleId: 'sheet-ranger-stile-combattimento',
      manualRuleTitle: 'Stile di Combattimento',
    },
    {
      id: 'deft-explorer',
      level: 2,
      column: 1,
      title: 'Liv. 2 Esploratore Esperto',
      badge: '',
      description: "Maestria: guadagni Maestria in un'Abilità. Lingue: conosci due linguaggi a tua scelta.",
      hasField: true,
      fieldLabel: 'Maestria',
      fieldValue: rf?.deftExplorer?.expertiseSkill || '',
      fieldPlaceholder: 'Es. Sopravvivenza, Furtività...',
      secondaryFieldLabel: 'Lingue Conosciute',
      secondaryFieldValue: rf?.deftExplorer?.languages || '',
      secondaryFieldPlaceholder: 'Elfico, Silvano...',
      manualRuleId: 'sheet-ranger-esploratore-esperto',
      manualRuleTitle: 'Esploratore Esperto',
    },
    {
      id: 'primal-awareness',
      level: 3,
      column: 2,
      title: 'Liv. 3 Consapevolezza Primordiale',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti / Sottoclasse Liv. 3',
      fieldValue: rf?.primalAwareness || rf?.subclassFeatures?.lvl3 || '',
      fieldPlaceholder: 'Scrivi qui i privilegi di sottoclasse e gli appunti del 3° livello...',
      manualRuleId: 'sheet-ranger-consapevolezza-primordiale',
      manualRuleTitle: 'Consapevolezza Primordiale',
    },
    {
      id: 'extra-attack',
      level: 5,
      column: 2,
      title: 'Liv. 5 Attacco Extra',
      badge: '⬟ Azione',
      description: "Quando usi l'Azione di Attacco, puoi eseguire 2 attacchi.",
      manualRuleId: 'sheet-ranger-attacco-extra',
      manualRuleTitle: 'Attacco Extra',
    },
    {
      id: 'roving',
      level: 6,
      column: 2,
      title: 'Liv. 6 Girovago',
      badge: 'Passivo',
      description:
        'Finché non indossi Armature Pesanti, aumenti la Velocità di 3m. Inoltre hai velocità di Nuotare e Arrampicare pari alla tua Velocità.',
      manualRuleId: 'sheet-ranger-girovago',
      manualRuleTitle: 'Girovago',
    },
    {
      id: 'subclass-lvl7',
      level: 7,
      column: 2,
      title: 'Liv. 7 Privilegio di Sottoclasse',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Liv. 7',
      fieldValue: rf?.subclassFeatures?.lvl7 || '',
      fieldPlaceholder: 'Scrivi qui i privilegi e gli appunti del 7° livello...',
      manualRuleId: 'sheet-ranger-consapevolezza-primordiale',
      manualRuleTitle: 'Consapevolezza Primordiale',
    },
    {
      id: 'expertise-lvl9',
      level: 9,
      column: 2,
      title: 'Liv. 9 Maestria',
      badge: 'Passivo',
      description: 'Guadagni Maestria in due Abilità.',
      hasField: true,
      fieldLabel: 'Abilità con Maestria',
      fieldValue: rf?.expertiseLvl9 || '',
      fieldPlaceholder: 'Annota le due abilità scelte...',
      manualRuleId: 'sheet-ranger-maestria',
      manualRuleTitle: 'Maestria (Liv. 9)',
    },
    {
      id: 'tireless',
      level: 10,
      column: 2,
      title: 'Liv. 10 Instancabile',
      badge: '⬟ Azione',
      description:
        'Ogni volta che finisci un Riposo Breve, diminuisci di 1 i tuoi Livelli di Indebolimento.\n⬟ Guadagni 1d8+SAG PF Temporanei. ■ SAG volte (recuperi gli usi con un Riposo Lungo).',
      hasUses: true,
      usesTotal: rf?.tireless?.total ?? 2,
      usesCurrent: rf?.tireless?.current ?? 2,
      manualRuleId: 'sheet-ranger-instancabile',
      manualRuleTitle: 'Instancabile',
    },
    {
      id: 'subclass-lvl11',
      level: 11,
      column: 3,
      title: 'Liv. 11 Privilegio di Sottoclasse',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Liv. 11',
      fieldValue: rf?.subclassFeatures?.lvl11 || '',
      fieldPlaceholder: "Scrivi qui i privilegi e gli appunti dell'11° livello...",
      manualRuleId: 'sheet-ranger-consapevolezza-primordiale',
      manualRuleTitle: 'Consapevolezza Primordiale',
    },
    {
      id: 'relentless-hunter',
      level: 13,
      column: 3,
      title: 'Liv. 13 Cacciatore Implacabile',
      badge: 'Passivo',
      description:
        'Subire danni non interrompe la tua Concentrazione per mantenere Marchio del Cacciatore.',
      manualRuleId: 'sheet-ranger-cacciatore-implacabile',
      manualRuleTitle: 'Cacciatore Implacabile',
    },
    {
      id: 'nature-veil',
      level: 14,
      column: 3,
      title: 'Liv. 14 Velo della Natura',
      badge: '▲ Az. Bonus',
      description: '▲ Diventi Invisibile. ■ SAG volte (recuperi gli usi con un Riposo Lungo).',
      hasUses: true,
      usesTotal: rf?.natureVeil?.total ?? 2,
      usesCurrent: rf?.natureVeil?.current ?? 2,
      manualRuleId: 'sheet-ranger-velo-natura',
      manualRuleTitle: 'Velo della Natura',
    },
    {
      id: 'subclass-lvl15',
      level: 15,
      column: 3,
      title: 'Liv. 15 Privilegio di Sottoclasse',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Liv. 15',
      fieldValue: rf?.subclassFeatures?.lvl15 || '',
      fieldPlaceholder: 'Scrivi qui i privilegi e gli appunti del 15° livello...',
      manualRuleId: 'sheet-ranger-consapevolezza-primordiale',
      manualRuleTitle: 'Consapevolezza Primordiale',
    },
    {
      id: 'precise-hunter',
      level: 17,
      column: 3,
      title: 'Liv. 17 Precisione del Cacciatore',
      badge: 'Passivo',
      description:
        'Hai Vantaggio agli Attacchi contro una Creatura con il tuo Marchio del Cacciatore.',
      manualRuleId: 'sheet-ranger-precisione-cacciatore',
      manualRuleTitle: 'Precisione del Cacciatore',
    },
    {
      id: 'feral-senses',
      level: 18,
      column: 3,
      title: 'Liv. 18 Sensi Ferini',
      badge: 'Passivo',
      description: 'Hai Vista Cieca 18m.',
      manualRuleId: 'sheet-ranger-sensi-ferini',
      manualRuleTitle: 'Sensi Ferini',
    },
    {
      id: 'epic-boon',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: rf?.epicBoon || '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'foe-slayer',
      level: 20,
      column: 3,
      title: 'Liv. 20 Sterminatore di Nemici',
      badge: 'Passivo',
      description: 'Usi un d10 per il tuo Marchio del Cacciatore.',
      manualRuleId: 'sheet-ranger-sterminatore',
      manualRuleTitle: 'Sterminatore di Nemici',
    },
  ];
}

export function buildBarbarianDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const rageUses = getBarbarianRageUsesByLevel(lvl);
  const rageDmg = getBarbarianRageBonusByLevel(lvl);
  const masteryMax = getBarbarianWeaponMasteryByLevel(lvl);

  return [
    {
      id: 'barbaro-ira',
      level: 1,
      column: 1,
      title: 'Liv. 1 Ira',
      badge: '▲ Az. Bonus · ■ Uso Limitato',
      description:
        '▲ Attivi o estendi la tua Ira (se non indossi Armatura Pesante):\n• Resistenza ai danni Contundenti, Perforanti e Taglienti.\n• Aggiungi Danni da Ira agli attacchi basati su FOR (+2 liv. 1-8, +3 liv. 9-15, +4 liv. 16-20).\n• Vantaggio alle prove di FOR e ai TS su FOR.\n• Non puoi concentrarti o lanciare incantesimi.\nRecuperi 1 uso con Riposo Breve e tutti con Riposo Lungo.',
      hasUses: true,
      usesTotal: rageUses,
      usesCurrent: rageUses,
      hasMaxCount: true,
      maxCountLabel: 'Danni Ira (+)',
      maxCount: rageDmg,
      manualRuleId: 'sheet-barbaro-ira',
      manualRuleTitle: 'Ira (Barbaro)',
    },
    {
      id: 'barbaro-difesa-senza-armatura',
      level: 1,
      column: 1,
      title: 'Liv. 1 Difesa Senza Armatura',
      badge: 'Passivo',
      description:
        'Finché non indossi alcuna armatura, la tua CA base è pari a 10 + Mod. Destrezza + Mod. Costituzione. Puoi comunque usare uno Scudo (+2 CA).',
      manualRuleId: 'sheet-barbaro-difesa-senza-armatura',
      manualRuleTitle: 'Difesa Senza Armatura (Barbaro)',
    },
    {
      id: 'barbaro-padronanza-armi',
      level: 1,
      column: 1,
      title: "Liv. 1 Padronanza d'Armi",
      badge: 'Riposo Lungo',
      description:
        'Armi selezionate (puoi cambiarle dopo un Riposo Lungo; aumentano a 3 al liv. 4 e a 4 al liv. 10):',
      hasMaxCount: true,
      maxCountLabel: 'Max Armi',
      maxCount: masteryMax,
      hasField: true,
      fieldValue: '',
      fieldPlaceholder: 'Ascia Bipenne (Incalzare), Giavellotto (Lento)...',
      manualRuleId: 'sheet-ranger-padronanza-armi',
      manualRuleTitle: "Padronanza d'Armi",
    },
    {
      id: 'barbaro-attacco-irruento',
      level: 2,
      column: 1,
      title: 'Liv. 2 Attacco Irruento',
      badge: 'Speciale',
      description:
        'Sul tuo primo attacco del turno puoi ottenere Vantaggio ai tiri per colpire basati su Forza fino al tuo turno successivo, ma gli attacchi contro di te hanno Vantaggio fino al tuo turno successivo.',
      manualRuleId: 'sheet-barbaro-attacco-irruento',
      manualRuleTitle: 'Attacco Irruento',
    },
    {
      id: 'barbaro-percezione-pericolo',
      level: 2,
      column: 1,
      title: 'Liv. 2 Percezione del Pericolo',
      badge: 'Passivo',
      description:
        'Hai Vantaggio ai Tiri Salvezza su Destrezza finché non hai la condizione Incapacitato.',
      manualRuleId: 'sheet-barbaro-percezione-pericolo',
      manualRuleTitle: 'Percezione del Pericolo',
    },
    {
      id: 'barbaro-cammino-primordiale',
      level: 3,
      column: 2,
      title: 'Liv. 3 Cammino Primordiale',
      badge: 'Sottoclasse',
      description:
        'Scegli la tua sottoclasse del Barbaro (es. Berserker, Cuore Selvaggio, Albero del Mondo, Zelota).',
      hasField: true,
      fieldLabel: 'Privilegi Sottoclasse Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota il Cammino scelto e i privilegi del 3° livello...',
      manualRuleId: 'sheet-barbaro-cammino-primordiale',
      manualRuleTitle: 'Cammino Primordiale (Sottoclasse Barbaro)',
    },
    {
      id: 'barbaro-conoscenza-primordiale',
      level: 3,
      column: 2,
      title: 'Liv. 3 Conoscenza Primordiale',
      badge: 'Passivo / Ira',
      description:
        "Ottieni competenza in un'altra abilità del Barbaro. Mentre sei in Ira puoi usare Forza invece della caratteristica normale per Acrobazia, Furtività, Intimidire, Percezione o Sopravvivenza.",
      hasField: true,
      fieldLabel: 'Abilità Aggiuntiva Scelta',
      fieldValue: '',
      fieldPlaceholder: 'Es. Percezione o Sopravvivenza...',
      manualRuleId: 'sheet-barbaro-conoscenza-primordiale',
      manualRuleTitle: 'Conoscenza Primordiale',
    },
    {
      id: 'barbaro-attacco-extra',
      level: 5,
      column: 2,
      title: 'Liv. 5 Attacco Extra',
      badge: '⬟ Azione',
      description: "Quando usi l'Azione di Attacco, puoi effettuare 2 attacchi invece di 1.",
      manualRuleId: 'sheet-ranger-attacco-extra',
      manualRuleTitle: 'Attacco Extra',
    },
    {
      id: 'barbaro-movimento-veloce',
      level: 5,
      column: 2,
      title: 'Liv. 5 Movimento Veloce',
      badge: 'Passivo',
      description: "La tua Velocità aumenta di +3m finché non indossi un'Armatura Pesante.",
      manualRuleId: 'sheet-barbaro-movimento-veloce',
      manualRuleTitle: 'Movimento Veloce',
    },
    {
      id: 'barbaro-sottoclasse-lvl6',
      level: 6,
      column: 2,
      title: 'Liv. 6 Privilegio Cammino Primordiale',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Sottoclasse Liv. 6',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il privilegio di Cammino del 6° livello...',
      manualRuleId: 'sheet-barbaro-cammino-primordiale',
      manualRuleTitle: 'Cammino Primordiale (Sottoclasse Barbaro)',
    },
    {
      id: 'barbaro-istinto-ferino',
      level: 7,
      column: 2,
      title: 'Liv. 7 Istinto Ferino',
      badge: 'Passivo',
      description: "Hai Vantaggio ai tiri d'Iniziativa.",
      manualRuleId: 'sheet-barbaro-istinto-ferino',
      manualRuleTitle: 'Istinto Ferino',
    },
    {
      id: 'barbaro-balzo-istintivo',
      level: 7,
      column: 2,
      title: 'Liv. 7 Balzo Istintivo',
      badge: '▲ Az. Bonus',
      description:
        "Come parte dell'Azione Bonus usata per entrare in Ira, puoi muoverti fino a metà della tua Velocità.",
      manualRuleId: 'sheet-barbaro-balzo-istintivo',
      manualRuleTitle: 'Balzo Istintivo',
    },
    {
      id: 'barbaro-colpo-brutale',
      level: 9,
      column: 2,
      title: 'Liv. 9 Colpo Brutale',
      badge: 'Speciale',
      description:
        "Quando usi Attacco Irruento puoi rinunciare al Vantaggio su un attacco basato su FOR (se non hai Svantaggio) per infliggere +1d10 danni extra e applicare:\n• Colpo Poderoso: spingi 4,5m e puoi seguire fino a metà Velocità.\n• Colpo Azzoppante: -4,5m alla Velocità del bersaglio per 1 turno.",
      manualRuleId: 'sheet-barbaro-colpo-brutale',
      manualRuleTitle: 'Colpo Brutale (Liv. 9 / 13 / 17)',
    },
    {
      id: 'barbaro-sottoclasse-lvl10',
      level: 10,
      column: 3,
      title: 'Liv. 10 Privilegio Cammino Primordiale',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Sottoclasse Liv. 10',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il privilegio di Cammino del 10° livello...',
      manualRuleId: 'sheet-barbaro-cammino-primordiale',
      manualRuleTitle: 'Cammino Primordiale (Sottoclasse Barbaro)',
    },
    {
      id: 'barbaro-ira-implacabile',
      level: 11,
      column: 3,
      title: 'Liv. 11 Ira Implacabile',
      badge: 'TS Costituzione',
      description:
        'Se scendi a 0 PF in Ira e non muori sul colpo, con un TS Costituzione (CD 10, +5 per ogni uso prima di un riposo) resti a PF = 2 x Livello da Barbaro.',
      hasMaxCount: true,
      maxCountLabel: 'CD Attuale',
      maxCount: 10,
      manualRuleId: 'sheet-barbaro-ira-implacabile',
      manualRuleTitle: 'Ira Implacabile',
    },
    {
      id: 'barbaro-colpo-brutale-migliorato',
      level: 13,
      column: 3,
      title: 'Liv. 13 Colpo Brutale Migliorato',
      badge: 'Speciale',
      description:
        'Aggiunge nuove opzioni a Colpo Brutale:\n• Colpo Spezzante: penalità al prossimo TS del bersaglio pari al tuo bonus ai Danni da Ira.\n• Colpo Lacerante: un alleato entro 9m ottiene Vantaggio al prossimo attacco contro il bersaglio.',
      manualRuleId: 'sheet-barbaro-colpo-brutale',
      manualRuleTitle: 'Colpo Brutale (Liv. 9 / 13 / 17)',
    },
    {
      id: 'barbaro-sottoclasse-lvl14',
      level: 14,
      column: 3,
      title: 'Liv. 14 Privilegio Cammino Primordiale',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Sottoclasse Liv. 14',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il privilegio di Cammino del 14° livello...',
      manualRuleId: 'sheet-barbaro-cammino-primordiale',
      manualRuleTitle: 'Cammino Primordiale (Sottoclasse Barbaro)',
    },
    {
      id: 'barbaro-ira-persistente',
      level: 15,
      column: 3,
      title: 'Liv. 15 Ira Persistente',
      badge: 'Riposo Lungo',
      description:
        'Quando tiri Iniziativa puoi recuperare tutti gli usi di Ira (1 volta per Riposo Lungo). Inoltre la tua Ira termina solo se svieni o la interrompi volontariamente.',
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      manualRuleId: 'sheet-barbaro-ira-persistente',
      manualRuleTitle: 'Ira Persistente',
    },
    {
      id: 'barbaro-colpo-brutale-superiore',
      level: 17,
      column: 3,
      title: 'Liv. 17 Colpo Brutale Superiore',
      badge: 'Speciale',
      description:
        'I danni extra di Colpo Brutale salgono a +2d10 e puoi applicare 2 effetti di Colpo Brutale diversi con lo stesso attacco.',
      manualRuleId: 'sheet-barbaro-colpo-brutale',
      manualRuleTitle: 'Colpo Brutale (Liv. 9 / 13 / 17)',
    },
    {
      id: 'barbaro-potenza-indomabile',
      level: 18,
      column: 3,
      title: 'Liv. 18 Potenza Indomabile',
      badge: 'Passivo',
      description:
        'Se il totale di una prova o TS su Forza è inferiore al tuo punteggio di Forza, puoi usare quel punteggio al posto del totale.',
      manualRuleId: 'sheet-barbaro-potenza-indomabile',
      manualRuleTitle: 'Potenza Indomabile',
    },
    {
      id: 'barbaro-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'barbaro-campione-primordiale',
      level: 20,
      column: 3,
      title: 'Liv. 20 Campione Primordiale',
      badge: 'Passivo',
      description:
        'I tuoi punteggi di Forza e Costituzione aumentano di +4, fino a un massimo di 25 per entrambi.',
      manualRuleId: 'sheet-barbaro-campione-primordiale',
      manualRuleTitle: 'Campione Primordiale',
    },
  ];
}

export function buildBardDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const chaMod = calcStatMod(data.stats?.charisma ?? 16);
  const inspirationUses = Math.max(1, chaMod);
  const inspirationDie = getBardInspirationDieByLevel(lvl);
  const cantripsDefault = getBardCantripsKnownByLevel(lvl);
  const preparedDefault = getBardPreparedSpellsByLevel(lvl);

  return [
    {
      id: 'bardo-trucchetti',
      level: 1,
      column: 1,
      title: 'Liv. 1 Trucchetti',
      badge: 'Incantesimi',
      description:
        'Ogni volta che sali di livello come Bardo, puoi sostituire 1 dei tuoi Trucchetti con un altro.\nFocus: puoi usare uno Strumento Musicale come Focus.',
      hasMaxCount: true,
      maxCountLabel: 'Trucchetti Conosciuti',
      maxCount: data.spellcasting?.cantripsKnown ?? cantripsDefault,
      manualRuleId: 'sheet-bardo-incantesimi',
      manualRuleTitle: 'Incantesimi del Bardo',
    },
    {
      id: 'bardo-incantesimi',
      level: 1,
      column: 1,
      title: 'Liv. 1 Incantesimi Preparati',
      badge: 'Riposo Lungo',
      description:
        'Slot Incantesimo: recuperi gli slot spesi alla fine di un Riposo Lungo.\nIncantesimi Preparati di 1° Livello o +: salgono con il livello (quelli sempre preparati non contano). Al level-up puoi sostituire 1 Incantesimo con un altro lanciabile.',
      hasMaxCount: true,
      maxCountLabel: 'Incantesimi Preparati',
      maxCount: data.spellcasting?.spellsPreparedCount ?? preparedDefault,
      manualRuleId: 'sheet-bardo-incantesimi',
      manualRuleTitle: 'Incantesimi del Bardo',
    },
    {
      id: 'bardo-ispirazione',
      level: 1,
      column: 1,
      title: 'Liv. 1 Ispirazione Bardica',
      badge: '▲ Az. Bonus · ■ Uso Limitato',
      description: `▲ Una creatura che può vederti o sentirti guadagna un Dado di Ispirazione Bardica (MAX 1 per creatura). Entro la prossima ora, se fallisce una ProvaD20, può aggiungere quel dado per tentare di superarla.\n■ Modificatore di CAR (minimo 1), ogni Riposo Lungo.\nDado attuale: ${inspirationDie} (Liv.1 d6 · Liv.5 d8 · Liv.10 d10 · Liv.15 d12).`,
      hasUses: true,
      usesTotal: inspirationUses,
      usesCurrent: inspirationUses,
      manualRuleId: 'sheet-bardo-ispirazione-bardica',
      manualRuleTitle: 'Ispirazione Bardica',
    },
    {
      id: 'bardo-factotum',
      level: 2,
      column: 2,
      title: 'Liv. 2 Factotum',
      badge: 'Passivo',
      description:
        'Aggiungi metà del tuo Bonus di Competenza (arrotondato per difetto) a tutte le prove di Abilità in cui non sei competente.',
      manualRuleId: 'sheet-bardo-factotum',
      manualRuleTitle: 'Factotum',
    },
    {
      id: 'bardo-maestria',
      level: 2,
      column: 2,
      title: 'Liv. 2 Maestria',
      badge: 'Passivo',
      description:
        'Scegli 2 Abilità: aggiungi 2 volte il Bonus di Competenza durante le Prove di Caratteristica in cui le usi (altre 2 al 9° livello).',
      hasField: true,
      fieldLabel: 'Abilità con Maestria',
      fieldValue: '',
      fieldPlaceholder: 'Es. Persuasione, Intrattenimento...',
      manualRuleId: 'sheet-bardo-maestria',
      manualRuleTitle: 'Maestria (Bardo)',
    },
    {
      id: 'bardo-collegio-bardico',
      level: 3,
      column: 2,
      title: 'Liv. 3 Collegio Bardico',
      badge: 'Sottoclasse',
      description:
        'Scegli la tua sottoclasse da Bardo (es. Sapienza, Valore, Danza, Glamour).',
      hasField: true,
      fieldLabel: 'Privilegi Collegio Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota il Collegio scelto e i privilegi del 3° livello...',
      manualRuleId: 'sheet-bardo-collegio-bardico',
      manualRuleTitle: 'Collegio Bardico (Sottoclasse Bardo)',
    },
    {
      id: 'bardo-fonte-ispirazione',
      level: 5,
      column: 3,
      title: 'Liv. 5 Fonte di Ispirazione',
      badge: 'Riposo Breve',
      description:
        'Guadagni tutti gli usi di Ispirazione Bardica spesi quando finisci un Riposo Breve o Lungo. Inoltre puoi spendere 1 Slot Incantesimo per utilizzare Ispirazione Bardica.',
      manualRuleId: 'sheet-bardo-fonte-ispirazione',
      manualRuleTitle: 'Fonte di Ispirazione',
    },
    {
      id: 'bardo-sottoclasse-lvl6',
      level: 6,
      column: 2,
      title: 'Liv. 6 Privilegio Collegio Bardico',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Collegio Liv. 6',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Collegio al 6° livello...',
      manualRuleId: 'sheet-bardo-collegio-bardico',
      manualRuleTitle: 'Collegio Bardico (Sottoclasse Bardo)',
    },
    {
      id: 'bardo-controfascino',
      level: 7,
      column: 3,
      title: 'Liv. 7 Controfascino',
      badge: '◆ Reazione',
      description:
        '◆ Se tu o una creatura entro 18m da te fallisce un TS per non essere Affascinati o Spaventati, il tiro può essere ripetuto con Vantaggio.',
      manualRuleId: 'sheet-bardo-controfascino',
      manualRuleTitle: 'Controfascino',
    },
    {
      id: 'bardo-segreti-magici',
      level: 10,
      column: 3,
      title: 'Liv. 10 Segreti Magici',
      badge: 'Passivo',
      description:
        'Quando prepari gli Incantesimi puoi scegliere dalle liste di Chierico, Druido e Mago. Contano come Incantesimi da Bardo.',
      hasField: true,
      fieldLabel: 'Incantesimi Segreti Scelti',
      fieldValue: '',
      fieldPlaceholder: 'Annota gli incantesimi appresi da altre classi...',
      manualRuleId: 'sheet-bardo-segreti-magici',
      manualRuleTitle: 'Segreti Magici',
    },
    {
      id: 'bardo-sottoclasse-lvl14',
      level: 14,
      column: 2,
      title: 'Liv. 14 Privilegio Collegio Bardico',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Collegio Liv. 14',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Collegio al 14° livello...',
      manualRuleId: 'sheet-bardo-collegio-bardico',
      manualRuleTitle: 'Collegio Bardico (Sottoclasse Bardo)',
    },
    {
      id: 'bardo-ispirazione-superiore',
      level: 18,
      column: 3,
      title: 'Liv. 18 Ispirazione Superiore',
      badge: 'Passivo',
      description:
        'Se hai meno di 2 Ispirazioni Bardiche disponibili quando fai una Prova di Iniziativa, recuperi fino a 2 Ispirazioni Bardiche.',
      manualRuleId: 'sheet-bardo-ispirazione-superiore',
      manualRuleTitle: 'Ispirazione Superiore',
    },
    {
      id: 'bardo-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'bardo-parole-creazione',
      level: 20,
      column: 3,
      title: 'Liv. 20 Parole della Creazione',
      badge: 'Passivo',
      description:
        'Consideri sempre preparati (senza contarli): Parola del Potere: Guarire e Parola del Potere: Uccidere. Quando li lanci puoi scegliere un secondo bersaglio entro 1,5m dal primo.',
      manualRuleId: 'sheet-bardo-parole-creazione',
      manualRuleTitle: 'Parole della Creazione',
    },
  ];
}

export function buildClericDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const cantripsDefault = getClericCantripsKnownByLevel(lvl);
  const preparedDefault = getClericPreparedSpellsByLevel(lvl);
  const channelUses = getClericChannelDivinityByLevel(lvl);
  const sparkDice = getClericDivineSparkDiceByLevel(lvl);

  return [
    {
      id: 'chierico-trucchetti',
      level: 1,
      column: 1,
      title: 'Liv. 1 Trucchetti',
      badge: 'Incantesimi',
      description:
        'Puoi cambiare un Trucchetto ogni volta che guadagni un livello da Chierico.\nFocus: puoi usare un Simbolo Sacro come Focus.',
      hasMaxCount: true,
      maxCountLabel: 'Trucchetti Conosciuti',
      maxCount: data.spellcasting?.cantripsKnown ?? cantripsDefault,
      manualRuleId: 'sheet-chierico-incantesimi',
      manualRuleTitle: 'Incantesimi del Chierico',
    },
    {
      id: 'chierico-incantesimi',
      level: 1,
      column: 1,
      title: 'Liv. 1 Incantesimi Preparati',
      badge: 'Riposo Lungo',
      description:
        'Slot Incantesimo: recuperi gli slot spesi alla fine di un Riposo Lungo.\nIncantesimi Preparati di 1° Livello o +: aumentano con il livello; quelli sempre preparati da privilegi non valgono nel conteggio. Dopo un Riposo Lungo puoi cambiare la lista preparata.',
      hasMaxCount: true,
      maxCountLabel: 'Incantesimi Preparati',
      maxCount: data.spellcasting?.spellsPreparedCount ?? preparedDefault,
      manualRuleId: 'sheet-chierico-incantesimi',
      manualRuleTitle: 'Incantesimi del Chierico',
    },
    {
      id: 'chierico-ordine-divino',
      level: 1,
      column: 1,
      title: 'Liv. 1 Ordine Divino',
      badge: 'Scelta',
      description:
        'Scegli un ruolo sacro:\n• Protettore: competenza in Armi Marziali e Armature Pesanti.\n• Taumaturgo: +1 Trucchetto da Chierico e +SAG (min. +1) alle prove di Arcano e Religione.',
      hasField: true,
      fieldLabel: 'Ordine Divino Scelto',
      fieldValue: '',
      fieldPlaceholder: 'Protettore o Taumaturgo...',
      manualRuleId: 'sheet-chierico-ordine-divino',
      manualRuleTitle: 'Ordine Divino (Protettore / Taumaturgo)',
    },
    {
      id: 'chierico-incanalare-divinita',
      level: 2,
      column: 1,
      title: 'Liv. 2 Incanalare Divinità',
      badge: '■ Uso Limitato',
      description:
        '■ Recuperi un utilizzo alla fine di un Riposo Breve, o tutti gli usi alla fine di un Riposo Lungo. La CD è quella usata per i TS contro i tuoi Incantesimi.',
      hasUses: true,
      usesTotal: channelUses,
      usesCurrent: channelUses,
      manualRuleId: 'sheet-chierico-incanalare-divinita',
      manualRuleTitle: 'Incanalare Divinità (Scintilla Divina & Scacciare Non Morti)',
    },
    {
      id: 'chierico-scintilla-divina',
      level: 2,
      column: 2,
      title: 'Liv. 2 Scintilla Divina',
      badge: '⬟ Azione',
      description: `⬟ Punti un simbolo sacro verso una creatura a 9m per curarla o costringerla a un TS su COS per infliggerle danno Necrotico o Radioso (metà se superato).\nDado attuale: ${sparkDice} + SAG (Liv.2 1d8 · Liv.7 2d8 · Liv.13 3d8 · Liv.18 4d8).`,
      manualRuleId: 'sheet-chierico-incanalare-divinita',
      manualRuleTitle: 'Incanalare Divinità (Scintilla Divina & Scacciare Non Morti)',
    },
    {
      id: 'chierico-scacciare-non-morti',
      level: 2,
      column: 2,
      title: 'Liv. 2 Scacciare Non Morti',
      badge: '⬟ Azione',
      description:
        "⬟ Esponi il tuo simbolo sacro: ogni Non Morto entro 9m effettua un TS su SAG per non essere Spaventato e Incapacitato per 1 minuto. L'effetto termina se la creatura viene danneggiata o tu diventi Incapacitato o Morto.",
      manualRuleId: 'sheet-chierico-incanalare-divinita',
      manualRuleTitle: 'Incanalare Divinità (Scintilla Divina & Scacciare Non Morti)',
    },
    {
      id: 'chierico-dominio-divino',
      level: 3,
      column: 2,
      title: 'Liv. 3 Dominio Divino',
      badge: 'Sottoclasse',
      description:
        'Scegli il tuo Dominio Divino (es. Luce, Vita, Guerra, Inganno) e annota gli incantesimi sempre preparati e i privilegi.',
      hasField: true,
      fieldLabel: 'Dominio Scelto & Privilegi Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota il Dominio scelto e i privilegi del 3° livello...',
      manualRuleId: 'sheet-chierico-dominio-divino',
      manualRuleTitle: 'Dominio Divino (Sottoclasse Chierico)',
    },
    {
      id: 'chierico-bruciare-non-morti',
      level: 5,
      column: 3,
      title: 'Liv. 5 Bruciare Non Morti',
      badge: 'Passivo',
      description:
        "Quando usi Scacciare Non Morti tira SAG d8. I Non Morti che hanno fallito il TS di scacciare subiscono la somma di quei dadi come danni Radiosi. Il danno non termina l'effetto di Scacciare Non Morti.",
      manualRuleId: 'sheet-chierico-bruciare-non-morti',
      manualRuleTitle: 'Bruciare Non Morti',
    },
    {
      id: 'chierico-sottoclasse-lvl6',
      level: 6,
      column: 2,
      title: 'Liv. 6 Privilegio Dominio Divino',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dominio Liv. 6',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Dominio al 6° livello...',
      manualRuleId: 'sheet-chierico-dominio-divino',
      manualRuleTitle: 'Dominio Divino (Sottoclasse Chierico)',
    },
    {
      id: 'chierico-colpi-benedetti',
      level: 7,
      column: 3,
      title: 'Liv. 7 Colpi Benedetti',
      badge: 'Speciale',
      description:
        'Scegli una opzione:\n• Colpo Benedetto: 1/turno con un Attacco con Arma aggiungi 1d8 danni Radiosi o Necrotici (Liv. 14: 2d8).\n• Incantesimi Potenti: aggiungi SAG ai danni dei Trucchetti da Chierico (Liv. 14: quando infliggi danni con un Trucchetto da Chierico, tu o una creatura entro 18m guadagnate 2 x SAG PF Temporanei).',
      hasField: true,
      fieldLabel: 'Opzione Scelta',
      fieldValue: '',
      fieldPlaceholder: 'Colpo Benedetto o Incantesimi Potenti...',
      manualRuleId: 'sheet-chierico-colpi-benedetti',
      manualRuleTitle: 'Colpi Benedetti (Colpo Benedetto / Incantesimi Potenti)',
    },
    {
      id: 'chierico-intervento-divino',
      level: 10,
      column: 3,
      title: 'Liv. 10 Intervento Divino',
      badge: '⬟ Azione · ■ Uso Limitato',
      description:
        '⬟ Puoi lanciare un incantesimo di 5° Liv. o meno senza uso di Slot o Materiali. L’incantesimo non deve avere Reazione come tempo di lancio. ■ Una volta ogni Riposo Lungo.',
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      manualRuleId: 'sheet-chierico-intervento-divino',
      manualRuleTitle: 'Intervento Divino & Intervento Divino Superiore',
    },
    {
      id: 'chierico-sottoclasse-lvl17',
      level: 17,
      column: 2,
      title: 'Liv. 17 Privilegio Dominio Divino',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dominio Liv. 17',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Dominio al 17° livello...',
      manualRuleId: 'sheet-chierico-dominio-divino',
      manualRuleTitle: 'Dominio Divino (Sottoclasse Chierico)',
    },
    {
      id: 'chierico-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'chierico-intervento-divino-superiore',
      level: 20,
      column: 3,
      title: 'Liv. 20 Intervento Divino Superiore',
      badge: 'Speciale',
      description:
        "Quando usi Intervento Divino puoi lanciare Desiderio. Se usi l'Intervento in questo modo non puoi rilanciarlo per 2d4 Riposi Lunghi.",
      hasMaxCount: true,
      maxCountLabel: 'Riposi rimasti',
      maxCount: 0,
      manualRuleId: 'sheet-chierico-intervento-divino',
      manualRuleTitle: 'Intervento Divino & Intervento Divino Superiore',
    },
  ];
}

export function buildDruidDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const cantripsDefault = getDruidCantripsKnownByLevel(lvl);
  const preparedDefault = getDruidPreparedSpellsByLevel(lvl);
  const wildShapeUses = getDruidWildShapeUsesByLevel(lvl);

  return [
    {
      id: 'druido-trucchetti',
      level: 1,
      column: 1,
      title: 'Liv. 1 Trucchetti',
      badge: 'Incantesimi',
      description:
        'Puoi cambiare un Trucchetto ogni volta che guadagni un livello da Druido.\nFocus: puoi usare un Focus Druidico come Focus.',
      hasMaxCount: true,
      maxCountLabel: 'Trucchetti Conosciuti',
      maxCount: data.spellcasting?.cantripsKnown ?? cantripsDefault,
      manualRuleId: 'sheet-druido-incantesimi',
      manualRuleTitle: 'Incantesimi del Druido',
    },
    {
      id: 'druido-incantesimi',
      level: 1,
      column: 1,
      title: 'Liv. 1 Incantesimi Preparati',
      badge: 'Riposo Lungo',
      description:
        'Slot Incantesimo: recuperi gli slot spesi alla fine di un Riposo Lungo.\nIncantesimi Preparati di 1° Livello o +: il numero sale con il livello (puoi scegliere un nuovo Incantesimo ad ogni aumento). Quelli sempre preparati non contano nel limite. Dopo un Riposo Lungo puoi cambiare gli incantesimi preparati.',
      hasMaxCount: true,
      maxCountLabel: 'Incantesimi Preparati',
      maxCount: data.spellcasting?.spellsPreparedCount ?? preparedDefault,
      manualRuleId: 'sheet-druido-incantesimi',
      manualRuleTitle: 'Incantesimi del Druido',
    },
    {
      id: 'druido-druidico',
      level: 1,
      column: 1,
      title: 'Liv. 1 Druidico',
      badge: 'Passivo',
      description:
        '• Parlare con gli Animali è sempre preparato.\n• Puoi lasciare messaggi nascosti a chi conosce il Druidico (CD 15 per accorgersi di un messaggio, non decifrabile senza magia).',
      manualRuleId: 'sheet-druido-druidico',
      manualRuleTitle: 'Druidico',
    },
    {
      id: 'druido-ordine-primordiale',
      level: 1,
      column: 1,
      title: 'Liv. 1 Ordine Primordiale',
      badge: 'Scelta',
      description:
        'Scegli una:\n• Mago: +1 Trucchetto da Druido extra; aggiungi SAG alle prove di INT (Arcano o Natura).\n• Custode: hai competenza in Armi da Guerra e Armature Medie.',
      hasField: true,
      fieldLabel: 'Ordine Primordiale Scelto',
      fieldValue: '',
      fieldPlaceholder: 'Mago o Custode...',
      manualRuleId: 'sheet-druido-ordine-primordiale',
      manualRuleTitle: 'Ordine Primordiale (Mago / Custode)',
    },
    {
      id: 'druido-forma-selvatica',
      level: 2,
      column: 2,
      title: 'Liv. 2 Forma Selvatica',
      badge: '▲ Az. Bonus · ■ Uso Limitato',
      description:
        '■ Recuperi un utilizzo alla fine di un Riposo Breve, o tutti gli usi alla fine di un Riposo Lungo.\nTi trasformi in una Bestia, guadagnando:\n• PF Temporanei pari al tuo Liv. da Druido.\n• Sostituisci FOR, DES con quelli della Bestia, aggiungi alle tue Competenze quelle della Bestia.\n• Per le Prove e TS usi il maggiore fra i tuoi bonus e quelli della Bestia.\n• Non puoi lanciare incantesimi, puoi mantenere Concentrazione.\n• Puoi usare oggetti limitatamente alla forma della Bestia, il tuo equipaggiamento si fonde con te o cade (quello fuso non funziona).\n• L’effetto dura n. Liv. Druido / 2 ore o fino a quando sei Morto o Incapacitato.\n▲ Termina l’effetto anticipatamente.',
      hasUses: true,
      usesTotal: wildShapeUses,
      usesCurrent: wildShapeUses,
      manualRuleId: 'sheet-druido-forma-selvatica',
      manualRuleTitle: 'Forma Selvatica & Compagno Selvatico',
    },
    {
      id: 'druido-compagno-selvatico',
      level: 2,
      column: 2,
      title: 'Liv. 2 Compagno Selvatico',
      badge: '⬟ Azione',
      description:
        '⬟ Puoi usare uno Slot di Forma Selvatica per lanciare Trova Famiglio senza usare Materiali. Il Famiglio scompare dopo un Riposo Lungo.',
      manualRuleId: 'sheet-druido-forma-selvatica',
      manualRuleTitle: 'Forma Selvatica & Compagno Selvatico',
    },
    {
      id: 'druido-circolo-druidico',
      level: 3,
      column: 2,
      title: 'Liv. 3 Circolo Druidico',
      badge: 'Sottoclasse',
      description:
        'Scegli il tuo Circolo Druidico (es. Terra, Luna, Mare, Stelle) e annota i privilegi del 3° livello.',
      hasField: true,
      fieldLabel: 'Circolo Scelto & Privilegi Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota il Circolo scelto e i privilegi del 3° livello...',
      manualRuleId: 'sheet-druido-circolo-druidico',
      manualRuleTitle: 'Circolo Druidico (Sottoclasse Druido)',
    },
    {
      id: 'druido-rinascita-selvatica',
      level: 5,
      column: 3,
      title: 'Liv. 5 Rinascita Selvatica',
      badge: '■ Riposo Lungo',
      description:
        'Una volta per Turno, puoi usare uno Slot Incantesimo per usare Forma Selvatica.\n■ 1 volta ogni Riposo Lungo, puoi spendere uno Slot di Forma Selvatica e ottenere 1 Slot Incantesimo di 1° Liv.',
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      manualRuleId: 'sheet-druido-rinascita-selvatica',
      manualRuleTitle: 'Rinascita Selvatica',
    },
    {
      id: 'druido-sottoclasse-lvl6',
      level: 6,
      column: 2,
      title: 'Liv. 6 Privilegio Circolo Druidico',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Circolo Liv. 6',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Circolo al 6° livello...',
      manualRuleId: 'sheet-druido-circolo-druidico',
      manualRuleTitle: 'Circolo Druidico (Sottoclasse Druido)',
    },
    {
      id: 'druido-furia-elementale',
      level: 7,
      column: 3,
      title: 'Liv. 7 Furia Elementale',
      badge: 'Scelta',
      description:
        'Scegli una:\n• Colpo Primordiale: una volta per turno, quando colpisci con un Attacco con Arma o in Forma Selvatica, puoi aggiungere 1d8 danni da Fuoco, Freddo, Fulmine o Tuono (a scelta). Liv. 14: 2d8.\n• Incantesimi Potenti: aggiungi SAG ai danni dei tuoi Trucchetti da Druido. Liv. 15: quando lanci un Trucchetto da Druido con raggio 3m o superiore, il raggio è di 90m.',
      hasField: true,
      fieldLabel: 'Opzione Scelta (Liv. 7 / 14 / 15)',
      fieldValue: '',
      fieldPlaceholder: 'Colpo Primordiale o Incantesimi Potenti...',
      manualRuleId: 'sheet-druido-furia-elementale',
      manualRuleTitle: 'Furia Elementale (Colpo Primordiale / Incantesimi Potenti)',
    },
    {
      id: 'druido-sottoclasse-lvl10',
      level: 10,
      column: 2,
      title: 'Liv. 10 Privilegio Circolo Druidico',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Circolo Liv. 10',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Circolo al 10° livello...',
      manualRuleId: 'sheet-druido-circolo-druidico',
      manualRuleTitle: 'Circolo Druidico (Sottoclasse Druido)',
    },
    {
      id: 'druido-sottoclasse-lvl14',
      level: 14,
      column: 2,
      title: 'Liv. 14 Privilegio Circolo Druidico',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Circolo Liv. 14',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Circolo al 14° livello...',
      manualRuleId: 'sheet-druido-circolo-druidico',
      manualRuleTitle: 'Circolo Druidico (Sottoclasse Druido)',
    },
    {
      id: 'druido-incantesimi-bestiali',
      level: 18,
      column: 3,
      title: 'Liv. 18 Incantesimi Bestiali',
      badge: 'Passivo',
      description:
        'Puoi lanciare Incantesimi in Forma Selvatica se non richiedono Materiali con costo.',
      manualRuleId: 'sheet-druido-incantesimi-bestiali',
      manualRuleTitle: 'Incantesimi Bestiali',
    },
    {
      id: 'druido-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'druido-arcidruido',
      level: 20,
      column: 3,
      title: 'Liv. 20 Arcidruido',
      badge: 'Passivo',
      description:
        '• Se non hai Slot di Forma Selvatica quando tiri Iniziativa ne guadagni 1.\n• Per ogni 10 anni il tuo corpo invecchia di 1.\n• Puoi convertire Slot di Forma Selvatica in Slot Incantesimo (1 FS = 2 Liv. Inc).',
      manualRuleId: 'sheet-druido-arcidruido',
      manualRuleTitle: 'Arcidruido',
    },
  ];
}

export function buildFighterDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const secondWindUses = getFighterSecondWindUsesByLevel(lvl);
  const masteryMax = getFighterWeaponMasteryByLevel(lvl);
  const actionSurgeUses = getFighterActionSurgeUsesByLevel(lvl);
  const indomitableUses = getFighterIndomitableUsesByLevel(lvl);

  return [
    {
      id: 'guerriero-stile-combattimento',
      level: 1,
      column: 1,
      title: 'Liv. 1 Stile di Combattimento',
      badge: 'Scelta',
      description:
        'Scegli un talento di Stile di Combattimento (es. Difesa, Duellare, Combattere con Armi Possenti, Tiro con l’Arco, Protezione).',
      hasField: true,
      fieldLabel: 'Stile di Combattimento Scelto',
      fieldValue: '',
      fieldPlaceholder: 'Annota lo stile scelto e il relativo bonus...',
      manualRuleId: 'sheet-guerriero-stile-combattimento',
      manualRuleTitle: 'Stile di Combattimento (Guerriero)',
    },
    {
      id: 'guerriero-recuperare-energie',
      level: 1,
      column: 1,
      title: 'Liv. 1 Recuperare Energie',
      badge: '▲ Az. Bonus · ■ Uso Limitato',
      description:
        '▲: Recuperi PF = 1d10 + Livello da Guerriero.\n■: Recuperi 1 uso ogni Riposo Breve, tutti dopo un Riposo Lungo.',
      hasUses: true,
      usesTotal: secondWindUses,
      usesCurrent: secondWindUses,
      manualRuleId: 'sheet-guerriero-recuperare-energie',
      manualRuleTitle: 'Recuperare Energie',
    },
    {
      id: 'guerriero-padronanza-armi',
      level: 1,
      column: 1,
      title: "Liv. 1 Padronanza d'Armi",
      badge: 'Riposo Lungo',
      description: 'Armi selezionate e proprietà:',
      hasMaxCount: true,
      maxCountLabel: 'Max',
      maxCount: masteryMax,
      hasField: true,
      fieldValue: '',
      fieldPlaceholder: 'Spada Lunga (Fiaccare), Alabarda (Incalzare), Arco Lungo (Lenta)...',
      manualRuleId: 'sheet-ranger-padronanza-armi',
      manualRuleTitle: "Padronanza d'Armi",
    },
    {
      id: 'guerriero-azione-impetuosa',
      level: 2,
      column: 1,
      title: 'Liv. 2 Azione Impetuosa',
      badge: 'Speciale · ■ Uso Limitato',
      description:
        "Nel tuo turno puoi eseguire un'Azione (non Magica) Extra.\n■: Recuperi gli usi con un Riposo Breve o Lungo.",
      hasUses: true,
      usesTotal: actionSurgeUses,
      usesCurrent: actionSurgeUses,
      manualRuleId: 'sheet-guerriero-azione-impetuosa',
      manualRuleTitle: 'Azione Impetuosa',
    },
    {
      id: 'guerriero-mente-tattica',
      level: 2,
      column: 1,
      title: 'Liv. 2 Mente Tattica',
      badge: 'Speciale',
      description:
        'Quando fallisci una Prova di Abilità puoi usare Recuperare Energie per aggiungere il dado alla Prova invece di curarti. Se fallisci non hai speso Recuperare Energie.',
      manualRuleId: 'sheet-guerriero-mente-tattica',
      manualRuleTitle: 'Mente Tattica',
    },
    {
      id: 'guerriero-archetipo-marziale',
      level: 3,
      column: 2,
      title: 'Liv. 3 Archetipo Marziale',
      badge: 'Sottoclasse',
      description:
        'Scegli la tua sottoclasse da Guerriero (es. Campione, Maestro di Battaglia, Cavaliere Mistico, Guerriero Psichico).',
      hasField: true,
      fieldLabel: 'Archetipo Scelto & Privilegi Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota l’Archetipo Marziale scelto e i privilegi del 3° livello...',
      manualRuleId: 'sheet-guerriero-archetipo-marziale',
      manualRuleTitle: 'Archetipo Marziale (Sottoclasse Guerriero)',
    },
    {
      id: 'guerriero-attacco-extra',
      level: 5,
      column: 3,
      title: 'Liv. 5 Attacco Extra',
      badge: '⬟ Azione',
      description: "Quando usi l'Azione di Attacco, puoi eseguire 2 attacchi. Liv. 11: 3 attacchi.",
      manualRuleId: 'sheet-guerriero-attacco-extra',
      manualRuleTitle: 'Attacco Extra (Guerriero)',
    },
    {
      id: 'guerriero-spostamento-tattico',
      level: 5,
      column: 3,
      title: 'Liv. 5 Spostamento Tattico',
      badge: '▲ Az. Bonus',
      description:
        "Quando usi Recuperare Energie puoi muoverti fino a metà della tua Velocità senza provocare AdO come parte dell'▲.",
      manualRuleId: 'sheet-guerriero-spostamento-tattico',
      manualRuleTitle: 'Spostamento Tattico',
    },
    {
      id: 'guerriero-sottoclasse-lvl7',
      level: 7,
      column: 2,
      title: 'Liv. 7 Privilegio Archetipo Marziale',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Archetipo Liv. 7',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Archetipo al 7° livello...',
      manualRuleId: 'sheet-guerriero-archetipo-marziale',
      manualRuleTitle: 'Archetipo Marziale (Sottoclasse Guerriero)',
    },
    {
      id: 'guerriero-indomito',
      level: 9,
      column: 3,
      title: 'Liv. 9 Indomito',
      badge: '■ Riposo Lungo',
      description:
        'Puoi ritirare un TS fallito.\n■: 1 volta ogni Riposo Lungo (2 al Liv. 13, 3 al Liv. 17).',
      hasUses: true,
      usesTotal: indomitableUses,
      usesCurrent: indomitableUses,
      manualRuleId: 'sheet-guerriero-indomito',
      manualRuleTitle: 'Indomito',
    },
    {
      id: 'guerriero-signore-tattiche',
      level: 9,
      column: 3,
      title: 'Liv. 9 Signore delle Tattiche',
      badge: 'Speciale',
      description:
        "Quando attacchi con un'Arma in cui hai Padronanza d'Armi, puoi sostituire quella proprietà con Spinta, Fiaccare o Rallentare per quell'Attacco.",
      manualRuleId: 'sheet-guerriero-signore-tattiche',
      manualRuleTitle: 'Signore delle Tattiche',
    },
    {
      id: 'guerriero-sottoclasse-lvl10',
      level: 10,
      column: 2,
      title: 'Liv. 10 Privilegio Archetipo Marziale',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Archetipo Liv. 10',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Archetipo al 10° livello...',
      manualRuleId: 'sheet-guerriero-archetipo-marziale',
      manualRuleTitle: 'Archetipo Marziale (Sottoclasse Guerriero)',
    },
    {
      id: 'guerriero-attacchi-studiati',
      level: 13,
      column: 3,
      title: 'Liv. 13 Attacchi Studiati',
      badge: 'Passivo',
      description:
        'Se manchi un Attacco, il prossimo avrà Vantaggio (se verso lo stesso bersaglio ed entro la fine del tuo prossimo Turno).',
      manualRuleId: 'sheet-guerriero-attacchi-studiati',
      manualRuleTitle: 'Attacchi Studiati',
    },
    {
      id: 'guerriero-sottoclasse-lvl15',
      level: 15,
      column: 2,
      title: 'Liv. 15 Privilegio Archetipo Marziale',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Archetipo Liv. 15',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Archetipo al 15° livello...',
      manualRuleId: 'sheet-guerriero-archetipo-marziale',
      manualRuleTitle: 'Archetipo Marziale (Sottoclasse Guerriero)',
    },
    {
      id: 'guerriero-sottoclasse-lvl18',
      level: 18,
      column: 2,
      title: 'Liv. 18 Privilegio Archetipo Marziale',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Archetipo Liv. 18',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Archetipo al 18° livello...',
      manualRuleId: 'sheet-guerriero-archetipo-marziale',
      manualRuleTitle: 'Archetipo Marziale (Sottoclasse Guerriero)',
    },
    {
      id: 'guerriero-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'guerriero-tre-attacchi-extra',
      level: 20,
      column: 3,
      title: 'Liv. 20 3 Attacchi Extra',
      badge: '⬟ Azione',
      description: "Quando usi l'Azione di Attacco, puoi eseguire 4 attacchi.",
      manualRuleId: 'sheet-guerriero-attacco-extra',
      manualRuleTitle: 'Attacco Extra (Guerriero)',
    },
  ];
}

export function buildRogueDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const sneakDice = getRogueSneakAttackDiceByLevel(lvl);

  return [
    {
      id: 'ladro-attacco-furtivo',
      level: 1,
      column: 1,
      title: 'Liv. 1 Attacco Furtivo',
      badge: '1/Turno',
      description:
        "Se stai attaccando con un'Arma a Distanza o Accurata e:\n• Hai Vantaggio al Tiro per Colpire oppure\n• Un alleato non Incapacitato è a 1,5m dal bersaglio e non hai Svantaggio.\nAggiungi danni extra dello stesso Tipo dell'Arma (1d6 al liv. 1, +1d6 ogni 2 livelli fino a 10d6 al liv. 19).",
      hasMaxCount: true,
      maxCountLabel: 'Dadi (d6)',
      maxCount: sneakDice,
      manualRuleId: 'sheet-ladro-attacco-furtivo',
      manualRuleTitle: 'Attacco Furtivo',
    },
    {
      id: 'ladro-gergo-ladresco',
      level: 1,
      column: 1,
      title: 'Liv. 1 Gergo Ladresco',
      badge: 'Passivo',
      description: "Conosci il Gergo Ladresco e un altro Linguaggio a tua scelta (tab. PHB'24 chp 2).",
      hasField: true,
      fieldLabel: 'Linguaggio Aggiuntivo Scelto',
      fieldValue: '',
      fieldPlaceholder: 'Es. Elfico, Nanico, Gergo Criminale...',
      manualRuleId: 'sheet-ladro-gergo-ladresco',
      manualRuleTitle: 'Gergo Ladresco',
    },
    {
      id: 'ladro-maestria',
      level: 1,
      column: 1,
      title: 'Liv. 1 Maestria',
      badge: 'Passivo',
      description: 'Guadagni Maestria in 2 Abilità (altre 2 al 6° livello).',
      hasField: true,
      fieldLabel: 'Abilità con Maestria',
      fieldValue: '',
      fieldPlaceholder: 'Es. Furtività, Rapidità di Mano (Liv.6 altre 2)...',
      manualRuleId: 'sheet-ladro-maestria',
      manualRuleTitle: 'Maestria (Ladro)',
    },
    {
      id: 'ladro-padronanza-armi',
      level: 1,
      column: 1,
      title: "Liv. 1 Padronanza d'Armi",
      badge: 'Riposo Lungo',
      description: 'Armi selezionate e proprietà:',
      hasMaxCount: true,
      maxCountLabel: 'Max',
      maxCount: 2,
      hasField: true,
      fieldValue: '',
      fieldPlaceholder: 'Pugnale (Graffiare), Arco Corto (Vessare)...',
      manualRuleId: 'sheet-ranger-padronanza-armi',
      manualRuleTitle: "Padronanza d'Armi",
    },
    {
      id: 'ladro-azione-scaltra',
      level: 2,
      column: 1,
      title: 'Liv. 2 Azione Scaltra',
      badge: '▲ Az. Bonus',
      description: '▲: Disimpegno, Nascondersi o Scatto.',
      manualRuleId: 'sheet-ladro-azione-scaltra',
      manualRuleTitle: 'Azione Scaltra',
    },
    {
      id: 'ladro-mira-ferma',
      level: 3,
      column: 1,
      title: 'Liv. 3 Mira Ferma',
      badge: '▲ Az. Bonus',
      description:
        "▲: Hai Vantaggio al tuo prossimo Attacco in questo Turno. Se ti sei mosso non puoi usare questo Privilegio; dopo l'utilizzo la tua Velocità è 0 fino alla fine del Turno.",
      manualRuleId: 'sheet-ladro-mira-ferma',
      manualRuleTitle: 'Mira Ferma',
    },
    {
      id: 'ladro-archetipo-ladresco',
      level: 3,
      column: 2,
      title: 'Liv. 3 Archetipo Ladresco',
      badge: 'Sottoclasse',
      description:
        "Scegli la tua sottoclasse da Ladro (es. Furfante, Assassino, Mistificatore Arcano, Lama dell'Anima).",
      hasField: true,
      fieldLabel: 'Archetipo Scelto & Privilegi Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota l’Archetipo Ladresco scelto e i privilegi del 3° livello...',
      manualRuleId: 'sheet-ladro-archetipo-ladresco',
      manualRuleTitle: 'Archetipo Ladresco (Sottoclasse Ladro)',
    },
    {
      id: 'ladro-schivata-prodigiosa',
      level: 5,
      column: 3,
      title: 'Liv. 5 Schivata Prodigiosa',
      badge: '◆ Reazione',
      description: '◆: Dimezzi i danni di un Attacco che vedi.',
      manualRuleId: 'sheet-ladro-schivata-prodigiosa',
      manualRuleTitle: 'Schivata Prodigiosa',
    },
    {
      id: 'ladro-colpo-astuto',
      level: 5,
      column: 3,
      title: 'Liv. 5 Colpo Astuto',
      badge: 'Speciale · CD 8+INT+Comp',
      description:
        'Quando fai un Attacco Furtivo puoi applicare un effetto (Liv. 11: 2 effetti sullo stesso Attacco Furtivo):\n• Avvelenamento (Costo 1d6): TS COS per non essere Avvelenato per 1 min (serve Kit Avvelenatore; ripete TS a fine turno).\n• Sbilanciare (Costo 1d6): TS DES per non cadere Prono.\n• Ritirarsi (Costo 1d6): muovi di metà Velocità senza AdO.\nLiv. 14 Colpi Subdoli:\n• Muovere (Costo 2d6): TS DES per non muovere di ⬟/▲ senza AdO.\n• Svenuto (Costo 6d6): TS COS per non essere Privo di Sensi 1 min o finché subisce danni.\n• Accecato (Costo 3d6): TS COS per non essere Accecato fino a fine prossimo turno.',
      manualRuleId: 'sheet-ladro-colpo-astuto',
      manualRuleTitle: 'Colpo Astuto & Colpi Subdoli',
    },
    {
      id: 'ladro-elusione',
      level: 7,
      column: 3,
      title: 'Liv. 7 Elusione',
      badge: 'Passivo',
      description:
        'Finché non sei Incapacitato, se devi fare un TS DES per dimezzare dei danni, non ne subisci se superi il tiro e ne prendi la metà se fallisci.',
      manualRuleId: 'sheet-ladro-elusione',
      manualRuleTitle: 'Elusione',
    },
    {
      id: 'ladro-dote-affidabile',
      level: 7,
      column: 3,
      title: 'Liv. 7 Dote Affidabile',
      badge: 'Passivo',
      description:
        'Per le Prove di Abilità in cui sei Competente, consideri come un 10 i d20 con risultato 9 o meno.',
      manualRuleId: 'sheet-ladro-dote-affidabile',
      manualRuleTitle: 'Dote Affidabile',
    },
    {
      id: 'ladro-sottoclasse-lvl9',
      level: 9,
      column: 2,
      title: 'Liv. 9 Privilegio Archetipo Ladresco',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Archetipo Liv. 9',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Archetipo al 9° livello...',
      manualRuleId: 'sheet-ladro-archetipo-ladresco',
      manualRuleTitle: 'Archetipo Ladresco (Sottoclasse Ladro)',
    },
    {
      id: 'ladro-sottoclasse-lvl13',
      level: 13,
      column: 2,
      title: 'Liv. 13 Privilegio Archetipo Ladresco',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Archetipo Liv. 13',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Archetipo al 13° livello...',
      manualRuleId: 'sheet-ladro-archetipo-ladresco',
      manualRuleTitle: 'Archetipo Ladresco (Sottoclasse Ladro)',
    },
    {
      id: 'ladro-mente-sfuggente',
      level: 15,
      column: 3,
      title: 'Liv. 15 Mente Sfuggente',
      badge: 'Passivo',
      description: 'Sei competente nei TS in SAG e CAR.',
      manualRuleId: 'sheet-ladro-mente-sfuggente',
      manualRuleTitle: 'Mente Sfuggente',
    },
    {
      id: 'ladro-sottoclasse-lvl17',
      level: 17,
      column: 2,
      title: 'Liv. 17 Privilegio Archetipo Ladresco',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Archetipo Liv. 17',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Archetipo al 17° livello...',
      manualRuleId: 'sheet-ladro-archetipo-ladresco',
      manualRuleTitle: 'Archetipo Ladresco (Sottoclasse Ladro)',
    },
    {
      id: 'ladro-inafferrabile',
      level: 18,
      column: 3,
      title: 'Liv. 18 Inafferrabile',
      badge: 'Passivo',
      description: 'Se non sei Incapacitato, gli Attacchi contro di te non possono avere Vantaggio.',
      manualRuleId: 'sheet-ladro-inafferrabile',
      manualRuleTitle: 'Inafferrabile',
    },
    {
      id: 'ladro-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'ladro-colpo-di-fortuna',
      level: 20,
      column: 3,
      title: 'Liv. 20 Colpo di Fortuna',
      badge: '■ Riposo Lungo',
      description:
        'Puoi trasformare in un 20 un D20Test fallito. ■: 1 volta ogni Riposo Lungo.',
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      manualRuleId: 'sheet-ladro-colpo-di-fortuna',
      manualRuleTitle: 'Colpo di Fortuna',
    },
  ];
}

export function buildWizardDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const cantripsDefault = getWizardCantripsKnownByLevel(lvl);
  const preparedDefault = getWizardPreparedSpellsByLevel(lvl);

  return [
    {
      id: 'mago-trucchetti',
      level: 1,
      column: 1,
      title: 'Liv. 1 Trucchetti',
      badge: 'Incantesimi',
      description:
        'Puoi cambiare un Trucchetto ogni volta che guadagni un livello da Mago.\nFocus: puoi usare un Focus Arcano come Focus.',
      hasMaxCount: true,
      maxCountLabel: 'Trucchetti Conosciuti',
      maxCount: data.spellcasting?.cantripsKnown ?? cantripsDefault,
      manualRuleId: 'sheet-mago-incantesimi',
      manualRuleTitle: 'Incantesimi & Libro degli Incantesimi (Mago)',
    },
    {
      id: 'mago-incantesimi',
      level: 1,
      column: 1,
      title: 'Liv. 1 Incantesimi & Libro',
      badge: 'Riposo Lungo',
      description:
        'Libro degli Incantesimi: hai un libro contenente gli Incantesimi che conosci, ne aggiungi 2 ad ogni nuovo Liv. da Mago.\nSlot Incantesimo: recuperi gli slot spesi alla fine di un Riposo Lungo.\nIncantesimi Preparati di 1° Livello o +: il numero di Incantesimi preparati sale con il salire del livello, ogni volta che il valore aumenta puoi scegliere un nuovo Incantesimo dalla lista di Classe. Quelli sempre preparati non valgono nel conteggio. Puoi cambiare i tuoi Incantesimi preparati con altri del tuo libro alla fine di un Riposo Lungo.',
      hasMaxCount: true,
      maxCountLabel: 'Incantesimi Preparati',
      maxCount: data.spellcasting?.spellsPreparedCount ?? preparedDefault,
      manualRuleId: 'sheet-mago-incantesimi',
      manualRuleTitle: 'Incantesimi & Libro degli Incantesimi (Mago)',
    },
    {
      id: 'mago-recupero-arcano',
      level: 1,
      column: 1,
      title: 'Liv. 1 Recupero Arcano',
      badge: '■ Riposo Lungo',
      description:
        'Quando finisci un Riposo Breve, puoi recuperare Slot Incantesimo pari alla metà del tuo Liv. Mago (arrotondato per eccesso).\n■: 1 Volta ogni Riposo Lungo.',
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      hasMaxCount: true,
      maxCountLabel: 'Liv. Slot Recup.',
      maxCount: Math.ceil(lvl / 2),
      manualRuleId: 'sheet-mago-recupero-arcano',
      manualRuleTitle: 'Recupero Arcano',
    },
    {
      id: 'mago-adepto-rituali',
      level: 1,
      column: 1,
      title: 'Liv. 1 Adepto dei Rituali',
      badge: 'Passivo',
      description:
        "Puoi lanciare come Rituale qualsiasi Incantesimo con il Tag [Rituale] presente nel tuo libro anche se l'Incantesimo non è Preparato.",
      manualRuleId: 'sheet-mago-adepto-rituali',
      manualRuleTitle: 'Adepto dei Rituali',
    },
    {
      id: 'mago-studioso',
      level: 2,
      column: 2,
      title: 'Liv. 2 Studioso',
      badge: 'Passivo',
      description:
        "Guadagni Maestria (★) in un'Abilità a scelta tra: Arcano, Indagare, Medicina, Religione o Storia.",
      hasField: true,
      fieldLabel: 'Abilità con Maestria',
      fieldValue: '',
      fieldPlaceholder: 'Arcano, Indagare, Medicina, Religione o Storia...',
      manualRuleId: 'sheet-mago-studioso',
      manualRuleTitle: 'Studioso',
    },
    {
      id: 'mago-tradizione-arcana',
      level: 3,
      column: 2,
      title: 'Liv. 3 Tradizione Arcana',
      badge: 'Sottoclasse',
      description:
        'Scegli la tua Tradizione Arcana (es. Abiuratore, Divinatore, Evocatore, Illusionista) e annota i privilegi del 3° livello.',
      hasField: true,
      fieldLabel: 'Tradizione Scelta & Privilegi Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota la Tradizione Arcana e i privilegi del 3° livello...',
      manualRuleId: 'sheet-mago-tradizione-arcana',
      manualRuleTitle: 'Tradizione Arcana (Sottoclasse Mago)',
    },
    {
      id: 'mago-memorizzare-incantesimi',
      level: 5,
      column: 3,
      title: 'Liv. 5 Memorizzare Incantesimi',
      badge: 'Riposo Breve',
      description:
        'Quando completi un Riposo Breve puoi sostituire un Incantesimo Preparato con un altro presente nel tuo libro.',
      manualRuleId: 'sheet-mago-memorizzare-incantesimi',
      manualRuleTitle: 'Memorizzare Incantesimi',
    },
    {
      id: 'mago-sottoclasse-lvl6',
      level: 6,
      column: 2,
      title: 'Liv. 6 Privilegio Tradizione Arcana',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Tradizione Liv. 6',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi della Tradizione al 6° livello...',
      manualRuleId: 'sheet-mago-tradizione-arcana',
      manualRuleTitle: 'Tradizione Arcana (Sottoclasse Mago)',
    },
    {
      id: 'mago-sottoclasse-lvl10',
      level: 10,
      column: 2,
      title: 'Liv. 10 Privilegio Tradizione Arcana',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Tradizione Liv. 10',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi della Tradizione al 10° livello...',
      manualRuleId: 'sheet-mago-tradizione-arcana',
      manualRuleTitle: 'Tradizione Arcana (Sottoclasse Mago)',
    },
    {
      id: 'mago-sottoclasse-lvl14',
      level: 14,
      column: 2,
      title: 'Liv. 14 Privilegio Tradizione Arcana',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Tradizione Liv. 14',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi della Tradizione al 14° livello...',
      manualRuleId: 'sheet-mago-tradizione-arcana',
      manualRuleTitle: 'Tradizione Arcana (Sottoclasse Mago)',
    },
    {
      id: 'mago-maestria-incantesimi',
      level: 18,
      column: 3,
      title: 'Liv. 18 Maestria negli Incantesimi',
      badge: 'Speciale',
      description:
        'Quando completi un Riposo Lungo puoi scegliere 2 Incantesimi dal tuo libro (uno di 1° Liv. e uno di 2° Liv.) e considerarli sempre Preparati. Non spendi Slot Incantesimo per lanciarli al minimo del loro livello.',
      hasField: true,
      fieldLabel: '1° Livello Scelto',
      fieldValue: '',
      fieldPlaceholder: 'Incantesimo di 1° livello...',
      secondaryFieldLabel: '2° Livello Scelto',
      secondaryFieldValue: '',
      secondaryFieldPlaceholder: 'Incantesimo di 2° livello...',
      manualRuleId: 'sheet-mago-maestria-incantesimi',
      manualRuleTitle: 'Maestria negli Incantesimi',
    },
    {
      id: 'mago-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'mago-incantesimi-personali',
      level: 20,
      column: 3,
      title: 'Liv. 20 Incantesimi Personali',
      badge: '■ Riposo Breve/Lungo',
      description:
        'Scegli 3 Incantesimi dal tuo libro, li consideri sempre Preparati. Una volta ogni Riposo Breve o Lungo puoi lanciare ciascun Incantesimo Personale al minimo del suo livello senza spendere Slot Incantesimo.',
      hasUses: true,
      usesTotal: 3,
      usesCurrent: 3,
      hasField: true,
      fieldLabel: '3 Incantesimi Personali Scelti',
      fieldValue: '',
      fieldPlaceholder: 'Annota i 3 Incantesimi Personali dal tuo libro...',
      manualRuleId: 'sheet-mago-incantesimi-personali',
      manualRuleTitle: 'Incantesimi Personali',
    },
  ];
}

export function buildMonkDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const pb = Number(data.proficiencyBonus) || calcProficiencyBonus(lvl);
  const wisMod = calcStatMod(data.stats?.wisdom ?? 16);
  const focusDC = 8 + pb + wisMod;
  const pkTotal = lvl >= 2 ? lvl : 0;
  const martialArtsDie = getMonkMartialArtsDieByLevel(lvl);
  const unarmoredMove = getMonkUnarmoredMovementBonusByLevel(lvl);

  return [
    {
      id: 'monaco-arti-marziali',
      level: 1,
      column: 1,
      title: 'Liv. 1 Arti Marziali',
      badge: '▲ Az. Bonus',
      description:
        "Finché non equipaggi Scudi o Armi non Leggere:\n• Puoi usare DES per gli Attacchi (TpC e Danni) e per la CD delle mosse Afferra e Spinta.\n• ▲: esegui un Attacco con un Colpo senz'Armi.\n• Il dado dell'Arma da Monaco o del Colpo senz'Armi aumenta con il livello.",
      hasField: true,
      fieldLabel: 'Dado Arti Marziali (dAM)',
      fieldValue: martialArtsDie,
      fieldPlaceholder: 'd6 / d8 / d10 / d12',
      manualRuleId: 'sheet-monaco-arti-marziali',
      manualRuleTitle: 'Arti Marziali',
    },
    {
      id: 'monaco-difesa-senza-armatura',
      level: 1,
      column: 1,
      title: 'Liv. 1 Difesa Senza Armatura',
      badge: 'Passivo',
      description: 'Finché non indossi Armature o Scudi:\nCA = 10 + DES + SAG',
      manualRuleId: 'sheet-monaco-difesa-senza-armatura',
      manualRuleTitle: 'Difesa Senza Armatura (Monaco)',
    },
    {
      id: 'monaco-concentrazione',
      level: 2,
      column: 1,
      title: 'Liv. 2 Concentrazione da Monaco',
      badge: '▲ Az. Bonus · ■ Riposo Breve/Lungo',
      description:
        "Puoi usare i Punti Concentrazione (PK) per:\n• Raffica di Colpi (▲): esegui 2 Attacchi con Colpi senz'Armi\n• Difesa Paziente (▲): esegui Schivata e Disimpegno\n• Passo del Vento: Lo Scatto è una Azione Bonus. ▲: esegui Scatto e Disimpegno, distanza di Salto x 2\n■: Recuperi gli usi con un Riposo Breve o Lungo.",
      hasUses: true,
      usesTotal: pkTotal,
      usesCurrent: pkTotal,
      hasMaxCount: true,
      maxCountLabel: 'CD Focus',
      maxCount: focusDC,
      manualRuleId: 'sheet-monaco-concentrazione',
      manualRuleTitle: 'Concentrazione da Monaco (Punti Focus)',
    },
    {
      id: 'monaco-metabolismo-straordinario',
      level: 2,
      column: 1,
      title: 'Liv. 2 Metabolismo Straordinario',
      badge: '■ Riposo Lungo',
      description:
        'Quando tiri Iniziativa recuperi tutti i PK, ti curi di:\n1dAM + Liv. Monaco.\n■: 1 volta ogni Riposo Lungo.',
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      manualRuleId: 'sheet-monaco-metabolismo-straordinario',
      manualRuleTitle: 'Metabolismo Straordinario',
    },
    {
      id: 'monaco-movimento-senza-armatura',
      level: 2,
      column: 1,
      title: 'Liv. 2 Movimento Senza Armatura',
      badge: 'Passivo',
      description: 'Finché non indossi Armature o Scudi aumenti la Velocità.',
      hasField: true,
      fieldLabel: 'Bonus Velocità',
      fieldValue: unarmoredMove,
      fieldPlaceholder: '+3m / +4,5m / +6m / +7,5m / +9m',
      manualRuleId: 'sheet-monaco-movimento-senza-armatura',
      manualRuleTitle: 'Movimento Senza Armatura (Monaco)',
    },
    {
      id: 'monaco-devia-attacchi',
      level: 3,
      column: 1,
      title: 'Liv. 3 Devia Attacchi',
      badge: '◆ Reazione',
      description:
        '◆: Riduci 1d10+DES danni un Attacco di Tipo Tagliente, Contundente o Perforante. Se riduci il danno a 0 puoi dirottarlo su un bersaglio (1,5m Mischia o 18m Distanza) e infliggere 2dAM dello stesso Tipo.\n• Il bersaglio effettua un TS DES (CD Focus) per evitarlo.\nLiv. 13: Puoi deviare attacchi di qualsiasi Tipo.',
      manualRuleId: 'sheet-monaco-devia-attacchi',
      manualRuleTitle: 'Devia Attacchi',
    },
    {
      id: 'monaco-tradizione-monastica',
      level: 3,
      column: 2,
      title: 'Liv. 3 Tradizione Monastica',
      badge: 'Sottoclasse',
      description:
        "Scegli la tua Tradizione Monastica (es. Via della Mano Aperta, Via dell'Ombra, Via degli Elementi, Via della Misericordia) e annota i privilegi del 3° livello.",
      hasField: true,
      fieldLabel: 'Tradizione Scelta & Privilegi Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota la Tradizione Monastica e i privilegi del 3° livello...',
      manualRuleId: 'sheet-monaco-tradizione-monastica',
      manualRuleTitle: 'Tradizione Monastica (Sottoclasse Monaco)',
    },
    {
      id: 'monaco-caduta-lenta',
      level: 4,
      column: 2,
      title: 'Liv. 4 Caduta Lenta',
      badge: '◆ Reazione',
      description: '◆: Riduci danni da Caduta di 5 x Liv Monaco.',
      manualRuleId: 'sheet-monaco-caduta-lenta',
      manualRuleTitle: 'Caduta Lenta',
    },
    {
      id: 'monaco-attacco-extra',
      level: 5,
      column: 2,
      title: 'Liv. 5 Attacco Extra & Colpo Stordente',
      badge: 'Speciale',
      description:
        "Attacco Extra: Quando usi l'Azione di Attacco, puoi eseguire 2 attacchi.\nColpo Stordente: 1 volta per Turno, quando colpisci una Creatura con un'Arma da Monaco o un Colpo senz'Armi puoi spendere 1 PK per costringerla ad effettuare un TS COS (CD Focus). Se fallisce, il bersaglio è Stordito. Se lo supera la sua velocità è dimezzata fino all'inizio del Tuo prossimo Turno e il prossimo attacco contro di lui avrà Vantaggio.",
      manualRuleId: 'sheet-monaco-attacco-extra',
      manualRuleTitle: 'Attacco Extra & Colpo Stordente',
    },
    {
      id: 'monaco-sottoclasse-lvl6',
      level: 6,
      column: 2,
      title: 'Liv. 6 Privilegio Tradizione Monastica',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Tradizione Liv. 6',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi della Tradizione al 6° livello...',
      manualRuleId: 'sheet-monaco-tradizione-monastica',
      manualRuleTitle: 'Tradizione Monastica (Sottoclasse Monaco)',
    },
    {
      id: 'monaco-colpi-potenziati',
      level: 6,
      column: 2,
      title: 'Liv. 6 Colpi Potenziati',
      badge: 'Passivo',
      description: "I Colpi senz'Armi possono infliggere danni da Forza.",
      manualRuleId: 'sheet-monaco-colpi-potenziati',
      manualRuleTitle: 'Colpi Potenziati',
    },
    {
      id: 'monaco-elusione',
      level: 7,
      column: 2,
      title: 'Liv. 7 Elusione',
      badge: 'Passivo',
      description:
        'Quando un effetto consente di dimezzare i danni tramite un TS DES, se lo superi puoi ignorare i danni, se fallisci ne subisci solo la metà. Non funziona se sei Incapacitato.',
      manualRuleId: 'sheet-ladro-elusione',
      manualRuleTitle: 'Elusione',
    },
    {
      id: 'monaco-movimento-acrobatico',
      level: 9,
      column: 3,
      title: 'Liv. 9 Movimento Acrobatico',
      badge: 'Passivo',
      description: 'Finché non Indossi Armature o Scudi puoi muoverti su superfici liquide o verticali.',
      manualRuleId: 'sheet-monaco-movimento-acrobatico',
      manualRuleTitle: 'Movimento Acrobatico',
    },
    {
      id: 'monaco-concentrazione-superiore',
      level: 10,
      column: 3,
      title: 'Liv. 10 Concentrazione Superiore',
      badge: 'Passivo',
      description:
        "• Raffica di Colpi: Esegui 3 Attacchi.\n• Difesa Paziente: Guadagni 2dAM PF Temporanei.\n• Passo del Vento: Quando spendi 1 PK per attivarlo, puoi spostare con te una Creatura consenziente entro 1,5m da te che sia di Taglia Grande o meno. La Creatura mossa non provoca AdO.",
      manualRuleId: 'sheet-monaco-concentrazione-superiore',
      manualRuleTitle: 'Concentrazione Superiore',
    },
    {
      id: 'monaco-autorigenerazione',
      level: 10,
      column: 3,
      title: 'Liv. 10 Autorigenerazione',
      badge: 'Passivo',
      description:
        'Non mangiare o bere non provoca livelli di Indebolimento. Alla fine di un tuo Turno, puoi toglierti una Condizione di Affascinato, Spaventato o Avvelenato.',
      manualRuleId: 'sheet-monaco-autorigenerazione',
      manualRuleTitle: 'Autorigenerazione',
    },
    {
      id: 'monaco-sottoclasse-lvl11',
      level: 11,
      column: 2,
      title: 'Liv. 11 Privilegio Tradizione Monastica',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Tradizione Liv. 11',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi della Tradizione all’11° livello...',
      manualRuleId: 'sheet-monaco-tradizione-monastica',
      manualRuleTitle: 'Tradizione Monastica (Sottoclasse Monaco)',
    },
    {
      id: 'monaco-sopravvivenza-disciplinata',
      level: 14,
      column: 3,
      title: 'Liv. 14 Esperto di Sopravvivenza Disciplinato',
      badge: 'Passivo',
      description: 'Sei competente in tutti i TS. Puoi ritirare un TS fallito usando 1 PK.',
      manualRuleId: 'sheet-monaco-sopravvivenza-disciplinata',
      manualRuleTitle: 'Esperto di Sopravvivenza Disciplinato',
    },
    {
      id: 'monaco-concentrazione-perfetta',
      level: 15,
      column: 3,
      title: 'Liv. 15 Concentrazione Perfetta',
      badge: 'Passivo',
      description:
        "Se non usi Metabolismo Straordinario durante l'Iniziativa e hai 3 PK o meno, vai a 4 PK disponibili.",
      manualRuleId: 'sheet-monaco-concentrazione-perfetta',
      manualRuleTitle: 'Concentrazione Perfetta',
    },
    {
      id: 'monaco-sottoclasse-lvl17',
      level: 17,
      column: 2,
      title: 'Liv. 17 Privilegio Tradizione Monastica',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Tradizione Liv. 17',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi della Tradizione al 17° livello...',
      manualRuleId: 'sheet-monaco-tradizione-monastica',
      manualRuleTitle: 'Tradizione Monastica (Sottoclasse Monaco)',
    },
    {
      id: 'monaco-difesa-superiore',
      level: 18,
      column: 3,
      title: 'Liv. 18 Difesa Superiore',
      badge: 'Speciale',
      description:
        "All'inizio del tuo Turno puoi spendere 3 PK, per 1 minuto hai Resistenza a tutti i Tipi di danno tranne Forza. Finisce prima se diventi Incapacitato.",
      manualRuleId: 'sheet-monaco-difesa-superiore',
      manualRuleTitle: 'Difesa Superiore',
    },
    {
      id: 'monaco-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'monaco-corpo-mente',
      level: 20,
      column: 3,
      title: 'Liv. 20 Corpo e Mente',
      badge: 'Passivo',
      description: 'Ottieni +4 DES e COS, il massimo di quei Punteggi è 25.',
      manualRuleId: 'sheet-monaco-corpo-mente',
      manualRuleTitle: 'Corpo e Mente',
    },
  ];
}

export function buildPaladinDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const pb = Number(data.proficiencyBonus) || calcProficiencyBonus(lvl);
  const chaMod = calcStatMod(data.stats?.charisma ?? 16);
  const spellDC = 8 + pb + chaMod;
  const preparedDefault = getPaladinPreparedSpellsByLevel(lvl);
  const layOnHandsMax = lvl * 5;
  const cdUses = getPaladinChannelDivinityUsesByLevel(lvl);

  return [
    {
      id: 'paladino-incantesimi',
      level: 1,
      column: 1,
      title: 'Liv. 1 Incantesimi',
      badge: 'Riposo Lungo',
      description:
        "Slot Incantesimo: Recuperi gli slot spesi alla fine di un Riposo Lungo.\nIncantesimi Preparati di 1° Livello o +:\n- Il numero di Incantesimi preparati sale con il salire del livello, ogni volta che il valore aumenta puoi scegliere un nuovo Incantesimo dalla lista di Classe.\n- Se un Privilegio indica che hai sempre un Incantesimo preparato, esso non vale nel conteggio degli Incantesimi Preparati.\n- Quando completi un Riposo Lungo, puoi cambiare un Incantesimo di Classe preparato con un altro.\nFocus: Puoi usare un simbolo sacro come Focus.",
      hasMaxCount: true,
      maxCountLabel: 'Incantesimi Preparati',
      maxCount: data.spellcasting?.spellsPreparedCount ?? preparedDefault,
      manualRuleId: 'sheet-paladino-incantesimi',
      manualRuleTitle: 'Incantesimi del Paladino',
    },
    {
      id: 'paladino-imposizione-delle-mani',
      level: 1,
      column: 1,
      title: 'Liv. 1 Imposizione delle Mani',
      badge: '▲ Az. Bonus · ■ Riposo Lungo',
      description:
        'Hai una riserva di Punti Sacri che puoi usare per curare.\n▲: Tocchi una Creatura e curi PF pari ai punti spesi. In alternativa puoi spendere 5 punti per rimuoverle la Condizione Avvelenato.\n■: Recuperi i Punti alla fine di un Riposo Lungo.',
      hasUses: true,
      usesTotal: layOnHandsMax,
      usesCurrent: layOnHandsMax,
      manualRuleId: 'sheet-paladino-imposizione-delle-mani',
      manualRuleTitle: 'Imposizione delle Mani',
    },
    {
      id: 'paladino-padronanza-armi',
      level: 1,
      column: 1,
      title: "Liv. 1 Padronanza d'Armi",
      badge: 'Speciale',
      description: 'Armi selezionate e proprietà:',
      hasMaxCount: true,
      maxCountLabel: 'Max Armi',
      maxCount: 2,
      hasField: true,
      fieldLabel: 'Armi scelte & Proprietà',
      fieldValue: '',
      fieldPlaceholder: 'Es. Spada Lunga (Fendente), Martello da Guerra (Spingere)...',
      manualRuleId: 'sheet-paladino-padronanza-armi',
      manualRuleTitle: "Padronanza d'Armi (Paladino)",
    },
    {
      id: 'paladino-stile-combattimento',
      level: 2,
      column: 2,
      title: 'Liv. 2 Stile di Combattimento',
      badge: 'Stile',
      description:
        'Scegli un Talento Stile di Combattimento (Difesa, Duellare, Armi Possenti, Protezione, Intercettazione) o Guerriero Benedetto.',
      hasField: true,
      fieldLabel: 'Stile Scelto & Appunti',
      fieldValue: '',
      fieldPlaceholder: 'Annota lo Stile di Combattimento scelto...',
      manualRuleId: 'sheet-paladino-stile-combattimento',
      manualRuleTitle: 'Stile di Combattimento (Paladino)',
    },
    {
      id: 'paladino-punizione',
      level: 2,
      column: 2,
      title: 'Liv. 2 Punizione del Paladino',
      badge: '■ Riposo Lungo',
      description:
        "Consideri l'Incantesimo Punizione Divina sempre preparato. 1 Volta ogni Riposo Lungo lo puoi lanciare senza usare Slot.",
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      manualRuleId: 'sheet-paladino-punizione',
      manualRuleTitle: 'Punizione del Paladino',
    },
    {
      id: 'paladino-incanalare-divinita',
      level: 3,
      column: 2,
      title: 'Liv. 3 Incanalare Divinità',
      badge: '▲ / ● · ■ Riposo Breve/Lungo',
      description:
        '▲ / ●: Individui nel raggio di 18m da te Celestiali, Immondi e Non Morti, oltre a luoghi sacri e sacrileghi. Dura 10 min o fino a quando sei Incapacitato.\n■: Recuperi un utilizzo alla fine di un Riposo Breve, o tutti gli usi alla fine di un Riposo Lungo. La CD è quella usata per i TS contro i tuoi Incantesimi.',
      hasUses: true,
      usesTotal: cdUses,
      usesCurrent: cdUses,
      hasMaxCount: true,
      maxCountLabel: 'CD TS',
      maxCount: spellDC,
      manualRuleId: 'sheet-paladino-incanalare-divinita',
      manualRuleTitle: 'Incanalare Divinità (Paladino)',
    },
    {
      id: 'paladino-giuramento-sacro',
      level: 3,
      column: 2,
      title: 'Liv. 3 Giuramento Sacro',
      badge: 'Sottoclasse',
      description:
        'Scegli il tuo Giuramento Sacro (es. Devozione, Antichi, Gloria, Vendetta) e annota incantesimi e privilegi del 3° livello.',
      hasField: true,
      fieldLabel: 'Giuramento Scelto & Privilegi Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota il Giuramento Sacro e i privilegi del 3° livello...',
      manualRuleId: 'sheet-paladino-giuramento-sacro',
      manualRuleTitle: 'Giuramento Sacro (Sottoclasse Paladino)',
    },
    {
      id: 'paladino-attacco-extra',
      level: 5,
      column: 3,
      title: 'Liv. 5 Attacco Extra',
      badge: 'Speciale',
      description: "Quando usi l'Azione di Attacco, puoi eseguire 2 attacchi.",
      manualRuleId: 'sheet-paladino-attacco-extra',
      manualRuleTitle: 'Attacco Extra (Paladino)',
    },
    {
      id: 'paladino-fido-destriero',
      level: 5,
      column: 3,
      title: 'Liv. 5 Fido Destriero',
      badge: '■ Riposo Lungo',
      description:
        "Consideri l'Incantesimo Trova Cavalcatura sempre preparato. 1 Volta ogni Riposo Lungo lo puoi lanciare senza usare Slot.",
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      manualRuleId: 'sheet-paladino-fido-destriero',
      manualRuleTitle: 'Fido Destriero',
    },
    {
      id: 'paladino-aura-protezione',
      level: 6,
      column: 3,
      title: 'Liv. 6 Aura di Protezione',
      badge: 'Passivo',
      description:
        "Finché non sei Incapacitato, dai un bonus pari a CAR ai TS degli alleati entro 3m da te.\nLiv. 18: L'aura si emana per 9m.",
      manualRuleId: 'sheet-paladino-aura-protezione',
      manualRuleTitle: 'Aura di Protezione',
    },
    {
      id: 'paladino-sottoclasse-lvl7',
      level: 7,
      column: 2,
      title: 'Liv. 7 Privilegio Giuramento Sacro',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Giuramento Liv. 7',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Giuramento al 7° livello...',
      manualRuleId: 'sheet-paladino-giuramento-sacro',
      manualRuleTitle: 'Giuramento Sacro (Sottoclasse Paladino)',
    },
    {
      id: 'paladino-abiurare-nemici',
      level: 9,
      column: 3,
      title: 'Liv. 9 Abiurare Nemici',
      badge: '● Incanalare Divinità',
      description:
        "●: Usa uno Slot di Incanalare Divinità, CAR Creature che vedi entro 18m da te devono superare un TS SAG o essere Spaventati per 1 minuto o fino a quando non subiscono danni. Finché sono Spaventati in questo modo, le Creature possono solo Muoversi, o Eseguire un'Azione, o Eseguire un'Azione Bonus.",
      manualRuleId: 'sheet-paladino-abiurare-nemici',
      manualRuleTitle: 'Abiurare Nemici',
    },
    {
      id: 'paladino-aura-coraggio',
      level: 10,
      column: 3,
      title: 'Liv. 10 Aura di Coraggio',
      badge: 'Passivo',
      description:
        "Finché non sei Incapacitato, tu e gli Alleati entro 3m da te siete immuni agli effetti di Paura. Un Alleato Spaventato che entra nell'area non subisce gli effetti della Condizione.",
      manualRuleId: 'sheet-paladino-aura-coraggio',
      manualRuleTitle: 'Aura di Coraggio',
    },
    {
      id: 'paladino-colpi-radiosi',
      level: 11,
      column: 3,
      title: 'Liv. 11 Colpi Radiosi',
      badge: 'Passivo',
      description: "Quando colpisci con un'Arma o senz'Armi, aggiungi 1d8 danni Radiosi.",
      manualRuleId: 'sheet-paladino-colpi-radiosi',
      manualRuleTitle: 'Colpi Radiosi',
    },
    {
      id: 'paladino-tocco-rigenerante',
      level: 14,
      column: 3,
      title: 'Liv. 14 Tocco Rigenerante',
      badge: 'Speciale',
      description:
        'Quando usi Imposizione delle Mani puoi spendere 5 punti per rimuovere una condizione di Accecato, Assordato, Affascinato, Spaventato, Stordito o Paralizzato.',
      manualRuleId: 'sheet-paladino-tocco-rigenerante',
      manualRuleTitle: 'Tocco Rigenerante',
    },
    {
      id: 'paladino-sottoclasse-lvl15',
      level: 15,
      column: 2,
      title: 'Liv. 15 Privilegio Giuramento Sacro',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Giuramento Liv. 15',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Giuramento al 15° livello...',
      manualRuleId: 'sheet-paladino-giuramento-sacro',
      manualRuleTitle: 'Giuramento Sacro (Sottoclasse Paladino)',
    },
    {
      id: 'paladino-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'paladino-sottoclasse-lvl20',
      level: 20,
      column: 3,
      title: 'Liv. 20 Privilegio del Giuramento Sacro',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Giuramento Liv. 20',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui l’archetipo apice del Giuramento al 20° livello...',
      manualRuleId: 'sheet-paladino-giuramento-sacro',
      manualRuleTitle: 'Giuramento Sacro (Sottoclasse Paladino)',
    },
  ];
}

export function buildSorcererDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const cantripsDefault = getSorcererCantripsKnownByLevel(lvl);
  const preparedDefault = getSorcererPreparedSpellsByLevel(lvl);
  const psTotal = lvl >= 2 ? lvl : 0;

  return [
    {
      id: 'stregone-trucchetti',
      level: 1,
      column: 1,
      title: 'Liv. 1 Trucchetti',
      badge: 'Incantesimi',
      description:
        'Puoi cambiare un Trucchetto ogni volta che guadagni un livello da Stregone.\nFocus: Puoi usare un Focus Arcano come Focus.',
      hasMaxCount: true,
      maxCountLabel: 'Trucchetti Conosciuti',
      maxCount: data.spellcasting?.cantripsKnown ?? cantripsDefault,
      manualRuleId: 'sheet-stregone-incantesimi',
      manualRuleTitle: 'Incantesimi dello Stregone',
    },
    {
      id: 'stregone-incantesimi',
      level: 1,
      column: 1,
      title: 'Liv. 1 Incantesimi',
      badge: 'Riposo Lungo',
      description:
        'Slot Incantesimo: Recuperi gli slot spesi alla fine di un Riposo Lungo.\nIncantesimi Preparati di 1° Livello o +:\n- Il numero di Incantesimi preparati sale con il salire del livello, ogni volta che il valore aumenta puoi scegliere un nuovo Incantesimo dalla lista di Classe.\n- Se un Privilegio indica che hai sempre un Incantesimo preparato, esso non vale nel conteggio degli Incantesimi Preparati.\n- Quando sali di Livello come Stregone, puoi scambiare 1 dei tuoi Incantesimi con un altro.',
      hasMaxCount: true,
      maxCountLabel: 'Incantesimi Preparati',
      maxCount: data.spellcasting?.spellsPreparedCount ?? preparedDefault,
      manualRuleId: 'sheet-stregone-incantesimi',
      manualRuleTitle: 'Incantesimi dello Stregone',
    },
    {
      id: 'stregone-stregoneria-innata',
      level: 1,
      column: 1,
      title: 'Liv. 1 Stregoneria Innata',
      badge: '▲ Az. Bonus · ■ Riposo Lungo',
      description:
        '▲: La CD dei tuoi Incantesimi aumenta di 1 e hai Vantaggio ai Tiri per Colpire con i tuoi Incantesimi.\n■: 2 Volte ogni Riposo Lungo.',
      hasUses: true,
      usesTotal: 2,
      usesCurrent: 2,
      manualRuleId: 'sheet-stregone-stregoneria-innata',
      manualRuleTitle: 'Stregoneria Innata',
    },
    {
      id: 'stregone-fonte-magica',
      level: 2,
      column: 1,
      title: 'Liv. 2 Fonte Magica',
      badge: '▲ Az. Bonus',
      description:
        'Hai Punti Stregoneria (PS).\n▲: Converti PS in Slot Incantesimo.\nLivello Slot: 1° (Costo 2) · 2° (Costo 3) · 3° (Costo 5) · 4° (Costo 6) · 5° (Costo 7).\nGli Slot svaniscono dopo un Riposo Lungo.\nPuoi convertire Slot Incantesimo in PS (Liv. = n° PS).',
      hasUses: true,
      usesTotal: psTotal,
      usesCurrent: psTotal,
      manualRuleId: 'sheet-stregone-fonte-magica',
      manualRuleTitle: 'Fonte Magica (Punti Stregoneria)',
    },
    {
      id: 'stregone-metamagia',
      level: 2,
      column: 2,
      title: 'Liv. 2 Metamagia',
      badge: 'Speciale',
      description:
        "Quando lanci un Incantesimo puoi usare solo una Metamagia. All'aumentare del Liv. da Stregone puoi sostituire una Metamagia con un'altra.\nLiv. 2 · Liv. 10 · Liv. 17",
      hasField: true,
      fieldLabel: 'Metamagie Scelte (Liv. 2 / Liv. 10 / Liv. 17)',
      fieldValue: '',
      fieldPlaceholder: 'Es. Incantesimo Rapido, Incantesimo Raddoppiato, Incantesimo Celato...',
      manualRuleId: 'sheet-stregone-metamagia',
      manualRuleTitle: 'Metamagia',
    },
    {
      id: 'stregone-origine-stregonesca',
      level: 3,
      column: 2,
      title: 'Liv. 3 Origine Stregonesca',
      badge: 'Sottoclasse',
      description:
        'Scegli la tua Origine Stregonesca (es. Stregoneria Draconica, Magia Selvaggia, Anima Meccanica, Stregoneria Aberrante) e annota i privilegi del 3° livello.',
      hasField: true,
      fieldLabel: 'Origine Scelta & Privilegi Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota l’Origine Stregonesca e i privilegi del 3° livello...',
      manualRuleId: 'sheet-stregone-origine-stregonesca',
      manualRuleTitle: 'Origine Stregonesca (Sottoclasse Stregone)',
    },
    {
      id: 'stregone-recupero-stregonesco',
      level: 5,
      column: 3,
      title: 'Liv. 5 Recupero Stregonesco',
      badge: '■ Riposo Lungo',
      description:
        'Quando finisci un Riposo Breve, puoi guadagnare PS fino alla metà del tuo Liv. da Stregone.\n■: 1 volta ogni Riposo Lungo.',
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      hasMaxCount: true,
      maxCountLabel: 'Max PS Recup.',
      maxCount: Math.floor(lvl / 2),
      manualRuleId: 'sheet-stregone-recupero-stregonesco',
      manualRuleTitle: 'Recupero Stregonesco',
    },
    {
      id: 'stregone-sottoclasse-lvl6',
      level: 6,
      column: 2,
      title: 'Liv. 6 Privilegio Origine Stregonesca',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Origine Liv. 6',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Origine al 6° livello...',
      manualRuleId: 'sheet-stregone-origine-stregonesca',
      manualRuleTitle: 'Origine Stregonesca (Sottoclasse Stregone)',
    },
    {
      id: 'stregone-stregoneria-incarnata',
      level: 7,
      column: 3,
      title: 'Liv. 7 Stregoneria Incarnata',
      badge: '▲ Az. Bonus',
      description:
        '▲ + 2 PS: Usa Stregoneria Innata anche se non hai usi disponibili.\nQuando usi Stregoneria Innata puoi usare 2 Metamagie su ogni Incantesimo che lanci.',
      manualRuleId: 'sheet-stregone-stregoneria-incarnata',
      manualRuleTitle: 'Stregoneria Incarnata',
    },
    {
      id: 'stregone-sottoclasse-lvl14',
      level: 14,
      column: 2,
      title: 'Liv. 14 Privilegio Origine Stregonesca',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Origine Liv. 14',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Origine al 14° livello...',
      manualRuleId: 'sheet-stregone-origine-stregonesca',
      manualRuleTitle: 'Origine Stregonesca (Sottoclasse Stregone)',
    },
    {
      id: 'stregone-sottoclasse-lvl18',
      level: 18,
      column: 2,
      title: 'Liv. 18 Privilegio Origine Stregonesca',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Origine Liv. 18',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi dell’Origine al 18° livello...',
      manualRuleId: 'sheet-stregone-origine-stregonesca',
      manualRuleTitle: 'Origine Stregonesca (Sottoclasse Stregone)',
    },
    {
      id: 'stregone-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'stregone-apoteosi-arcana',
      level: 20,
      column: 3,
      title: 'Liv. 20 Apoteosi Arcana',
      badge: 'Passivo',
      description: 'Quando Stregoneria Innata è attiva puoi usare una Metamagia senza spendere PS.',
      manualRuleId: 'sheet-stregone-apoteosi-arcana',
      manualRuleTitle: 'Apoteosi Arcana',
    },
  ];
}

export function buildWarlockDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const lvl = Number(data.header?.level) || 1;
  const cantripsDefault = getWarlockCantripsKnownByLevel(lvl);
  const preparedDefault = getWarlockPreparedSpellsByLevel(lvl);
  const invocationsMax = getWarlockInvocationsMaxByLevel(lvl);
  const arcanumUses = lvl >= 17 ? 4 : lvl >= 15 ? 3 : lvl >= 13 ? 2 : 1;

  return [
    {
      id: 'warlock-trucchetti',
      level: 1,
      column: 1,
      title: 'Liv. 1 Trucchetti (Magia del Patto)',
      badge: 'Incantesimi',
      description:
        'Puoi cambiare un Trucchetto ogni volta che guadagni un livello da Warlock.\nFocus: Puoi usare un Focus Arcano come Focus.',
      hasMaxCount: true,
      maxCountLabel: 'Trucchetti Conosciuti',
      maxCount: data.spellcasting?.cantripsKnown ?? cantripsDefault,
      manualRuleId: 'sheet-warlock-magia-del-patto',
      manualRuleTitle: 'Magia del Patto (Warlock)',
    },
    {
      id: 'warlock-magia-del-patto',
      level: 1,
      column: 1,
      title: 'Liv. 1 Magia del Patto',
      badge: 'Riposo Breve/Lungo',
      description:
        'Slot Incantesimo: Recuperi gli slot spesi con un Riposo Breve o Lungo.\nIncantesimi Preparati di 1° Livello o +:\n- Il numero di Incantesimi preparati sale con il salire del livello, ogni volta che il valore aumenta puoi scegliere un nuovo Incantesimo dalla lista di Classe.\n- Se un Privilegio indica che hai sempre un Incantesimo preparato, esso non vale nel conteggio degli Incantesimi Preparati.\n- Puoi cambiare un tuo Incantesimo preparato con un altro ogni volta che acquisisci un nuovo Liv. di Classe.\nFocus: Puoi usare un Focus Arcano come Focus.',
      hasMaxCount: true,
      maxCountLabel: 'Incantesimi Preparati',
      maxCount: data.spellcasting?.spellsPreparedCount ?? preparedDefault,
      manualRuleId: 'sheet-warlock-magia-del-patto',
      manualRuleTitle: 'Magia del Patto (Warlock)',
    },
    {
      id: 'warlock-suppliche-occulte',
      level: 1,
      column: 1,
      title: 'Liv. 1 Suppliche Occulte',
      badge: 'Passivo',
      description:
        "Ottieni Suppliche Occulte dalla lista del Warlock. Quando guadagni un livello da Warlock puoi sostituire una Supplica con un'altra.",
      hasMaxCount: true,
      maxCountLabel: 'Max',
      maxCount: invocationsMax,
      hasField: true,
      fieldLabel: 'Suppliche Occulte Scelte',
      fieldValue: '',
      fieldPlaceholder: 'Es. Deflagrazione Agonizzante, Patto della Lama / Tomo / Catena...',
      manualRuleId: 'sheet-warlock-suppliche-occulte',
      manualRuleTitle: 'Suppliche Occulte',
    },
    {
      id: 'warlock-scaltrezza-magica',
      level: 2,
      column: 2,
      title: 'Liv. 2 Scaltrezza Magica',
      badge: '■ Riposo Lungo',
      description:
        'Esegui un Rituale esoterico per recuperare la metà dei tuoi Slot Incantesimo.\n■: Una volta ogni Riposo Lungo.',
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      manualRuleId: 'sheet-warlock-scaltrezza-magica',
      manualRuleTitle: 'Scaltrezza Magica',
    },
    {
      id: 'warlock-patrono-ultraterreno',
      level: 3,
      column: 2,
      title: 'Liv. 3 Patrono Ultraterreno',
      badge: 'Sottoclasse',
      description:
        'Scegli il tuo Patrono Ultraterreno (es. Immondo, Signore Fatato, Grande Antico, Celestiale) e annota gli incantesimi e i privilegi del 3° livello.',
      hasField: true,
      fieldLabel: 'Patrono Scelto & Privilegi Liv. 3',
      fieldValue: '',
      fieldPlaceholder: 'Annota il Patrono scelto e i privilegi del 3° livello...',
      manualRuleId: 'sheet-warlock-patrono-ultraterreno',
      manualRuleTitle: 'Patrono Ultraterreno (Sottoclasse Warlock)',
    },
    {
      id: 'warlock-sottoclasse-lvl6',
      level: 6,
      column: 2,
      title: 'Liv. 6 Privilegio Patrono Ultraterreno',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Patrono Liv. 6',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Patrono al 6° livello...',
      manualRuleId: 'sheet-warlock-patrono-ultraterreno',
      manualRuleTitle: 'Patrono Ultraterreno (Sottoclasse Warlock)',
    },
    {
      id: 'warlock-contatta-patrono',
      level: 9,
      column: 3,
      title: 'Liv. 9 Contatta Patrono',
      badge: '■ Riposo Lungo',
      description:
        "Consideri l'Incantesimo Contattare Altri Piani sempre Preparato e puoi usarlo per contattare il tuo Patrono gratis e superando automaticamente il TS.\n■: Una volta ogni Riposo Lungo.",
      hasUses: true,
      usesTotal: 1,
      usesCurrent: 1,
      manualRuleId: 'sheet-warlock-contatta-patrono',
      manualRuleTitle: 'Contatta Patrono',
    },
    {
      id: 'warlock-sottoclasse-lvl10',
      level: 10,
      column: 3,
      title: 'Liv. 10 Privilegio Patrono Ultraterreno',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Patrono Liv. 10',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Patrono al 10° livello...',
      manualRuleId: 'sheet-warlock-patrono-ultraterreno',
      manualRuleTitle: 'Patrono Ultraterreno (Sottoclasse Warlock)',
    },
    {
      id: 'warlock-arcanum-mistico',
      level: 11,
      column: 3,
      title: 'Liv. 11 Arcanum Mistico',
      badge: '■ Riposo Lungo',
      description:
        'Puoi scegliere un Incantesimo che puoi lanciare gratis.\n6° (Liv. 11) · Liv. 13: 7° · Liv. 15: 8° · Liv. 17: 9°\n■: Una volta ogni Riposo Lungo.',
      hasUses: true,
      usesTotal: arcanumUses,
      usesCurrent: arcanumUses,
      hasField: true,
      fieldLabel: 'Incantesimi Arcanum Scelti (6° / 7° / 8° / 9°)',
      fieldValue: '',
      fieldPlaceholder: '6°: ...\nLiv. 13 (7°): ...\nLiv. 15 (8°): ...\nLiv. 17 (9°): ...',
      manualRuleId: 'sheet-warlock-arcanum-mistico',
      manualRuleTitle: 'Arcanum Mistico (6°–9° Livello)',
    },
    {
      id: 'warlock-sottoclasse-lvl14',
      level: 14,
      column: 3,
      title: 'Liv. 14 Privilegio Patrono Ultraterreno',
      badge: 'Sottoclasse',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Patrono Liv. 14',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui i privilegi del Patrono al 14° livello...',
      manualRuleId: 'sheet-warlock-patrono-ultraterreno',
      manualRuleTitle: 'Patrono Ultraterreno (Sottoclasse Warlock)',
    },
    {
      id: 'warlock-dono-epico',
      level: 19,
      column: 3,
      title: 'Liv. 19 Dono Epico',
      badge: 'Dono',
      description: '',
      hasField: true,
      fieldLabel: 'Appunti Dono Epico',
      fieldValue: '',
      fieldPlaceholder: 'Scrivi qui il Dono Epico scelto e gli appunti...',
      manualRuleId: 'sheet-ranger-dono-epico',
      manualRuleTitle: 'Dono Epico',
    },
    {
      id: 'warlock-maestro-occulto',
      level: 20,
      column: 3,
      title: "Liv. 20 Maestro dell'Occulto",
      badge: 'Speciale',
      description:
        'Quando utilizzi Scaltrezza Magica, guadagni tutti gli slot spesi di Magia del Patto.',
      manualRuleId: 'sheet-warlock-maestro-occulto',
      manualRuleTitle: "Maestro dell'Occulto",
    },
  ];
}

export function buildMulticlassDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  return [
    {
      id: 'multiclass-info',
      level: 1,
      column: 1,
      title: 'Multiclasse 5e 2024',
      badge: 'Regole',
      description: 'Annota le classi, i livelli, i dadi vita misti, le competenze e i privilegi di ogni classe nel campo sottostante.',
      hasField: true,
      fieldLabel: 'Classi e Livelli (es. Guerriero 3 / Mago 2)',
      fieldValue: data.rangerFeatures?.subclassFeatures?.lvl3 || '',
      fieldPlaceholder: 'Guerriero 3 / Mago 2...',
    },
    {
      id: 'multiclass-features',
      level: 2,
      column: 2,
      title: 'Privilegi e Capacità',
      badge: 'Attivo',
      description: 'Riassunto dei privilegi combinati, usi limitati e abilità speciali delle classi possedute.',
      hasField: true,
      fieldLabel: 'Note Privilegi Multi-classe',
      fieldValue: '',
      fieldPlaceholder: 'Azione Impetuosa, Recupero Arcano, Attacco Furtivo...',
    },
  ];
}

export const CLASS_TEMPLATES: ClassTemplate[] = [
  {
    id: 'multiclass',
    label: 'Multiclasse (5e 2024)',
    className: 'MULTICLASSE',
    hitDie: 'd10',
    spellcastingAbility: 'INTELLIGENZA',
    description: 'Scheda universale basata sul PDF Multiclasse per personaggi con più classi, dadi vita misti e slot combinati.',
    featuresTitle: 'Privilegi di Classe & Multiclasse',
    iconName: 'swords',
    accentColor: 'indigo',
    primaryStats: 'Miste',
    savingThrowsLabel: 'Flessibili',
    armorSummary: 'Flessibili',
    weaponsSummary: 'Flessibili',
    subclassLabel: 'Specializzazioni Multiple',
    highlights: [
      'Gestione multi-classe (Classi e Specializzazioni multiple)',
      'Slot Incantesimi e progressione multiclasse combinata',
      'Dadi Vita misti e privilegi di classe multipli',
    ],
    isSpellcaster: true,
    savingThrows: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
    armorProf: { light: true, medium: true, heavy: false, shields: true },
    weaponsProf: { simple: true, martial: true },
    toolsProf: '',
    buildFeatures: buildMulticlassDefaultFeatures,
  },
  {
    id: 'ranger',
    label: 'Ranger',
    className: 'RANGER',
    hitDie: 'd10',
    spellcastingAbility: 'SAGGEZZA',
    description: 'Esploratore e cacciatore esperto delle terre selvagge con incantesimi naturali.',
    featuresTitle: 'Privilegi di Classe Ranger',
    iconName: 'compass',
    accentColor: 'emerald',
    primaryStats: 'DES & SAG',
    savingThrowsLabel: 'FOR, DES',
    armorSummary: 'Leggere, Medie, Scudi',
    weaponsSummary: 'Semplici, Marziali',
    subclassLabel: 'Specializzazione / Conclave',
    highlights: [
      'Dado Vita d10 · Incantatore Saggezza',
      'Marchio del Cacciatore, Esploratore Esperto',
      'Compagno Animale & Grimorio Incantesimi',
    ],
    isSpellcaster: true,
    isFullCaster: false,
    savingThrows: { str: true, dex: true, con: false, int: false, wis: false, cha: false },
    armorProf: { light: true, medium: true, heavy: false, shields: true },
    weaponsProf: { simple: true, martial: true },
    toolsProf: '',
    buildFeatures: buildRangerDefaultFeatures,
  },
  {
    id: 'barbarian',
    label: 'Barbaro',
    className: 'BARBARO',
    hitDie: 'd12',
    spellcastingAbility: 'NESSUNA',
    description:
      'Guerriero furioso alimentato dall’Ira primordiale, resistenza fisica e colpi devastanti.',
    featuresTitle: 'Privilegi di Classe Barbaro',
    iconName: 'flame',
    accentColor: 'rose',
    primaryStats: 'FOR & COS',
    savingThrowsLabel: 'FOR, COS',
    armorSummary: 'Leggere, Medie, Scudi (Difesa Senza Armatura)',
    weaponsSummary: 'Semplici, Marziali',
    subclassLabel: 'Cammino Primordiale',
    highlights: [
      'Dado Vita d12 · Classe Marziale (no incantesimi)',
      'Ira, Difesa Senza Armatura, Attacco Irruento',
      'Percezione del Pericolo, Colpo Brutale, Ira Implacabile',
    ],
    isSpellcaster: false,
    savingThrows: { str: true, dex: false, con: true, int: false, wis: false, cha: false },
    armorProf: { light: true, medium: true, heavy: false, shields: true },
    weaponsProf: { simple: true, martial: true },
    toolsProf: '',
    buildFeatures: buildBarbarianDefaultFeatures,
  },
  {
    id: 'bard',
    label: 'Bardo',
    className: 'BARDO',
    hitDie: 'd8',
    spellcastingAbility: 'CARISMA',
    description:
      'Incantatore completo e maestro di musica, eloquenza e leggende che ispira gli alleati.',
    featuresTitle: 'Privilegi di Classe Bardo',
    iconName: 'music',
    accentColor: 'violet',
    primaryStats: 'CAR & DES',
    savingThrowsLabel: 'DES, CAR',
    armorSummary: 'Armature Leggere',
    weaponsSummary: 'Armi Semplici',
    subclassLabel: 'Collegio Bardico',
    highlights: [
      'Dado Vita d8 · Incantatore Completo (1°–9° liv.)',
      'Ispirazione Bardica (d6→d12), Factotum, Maestria',
      'Controfascino, Segreti Magici, Parole della Creazione',
    ],
    isSpellcaster: true,
    isFullCaster: true,
    savingThrows: { str: false, dex: true, con: false, int: false, wis: false, cha: true },
    armorProf: { light: true, medium: false, heavy: false, shields: false },
    weaponsProf: { simple: true, martial: false },
    toolsProf: '',
    buildFeatures: buildBardDefaultFeatures,
  },
  {
    id: 'cleric',
    label: 'Chierico',
    className: 'CHIERICO',
    hitDie: 'd8',
    spellcastingAbility: 'SAGGEZZA',
    description:
      'Incantatore divino completo guidato dalla fede, capace di guarire, proteggere e punire i Non Morti.',
    featuresTitle: 'Privilegi di Classe Chierico',
    iconName: 'sun',
    accentColor: 'sky',
    primaryStats: 'SAG & COS/FOR',
    savingThrowsLabel: 'SAG, CAR',
    armorSummary: 'Leggere, Medie, Scudi',
    weaponsSummary: 'Armi Semplici',
    subclassLabel: 'Dominio Divino',
    highlights: [
      'Dado Vita d8 · Incantatore Completo (1°–9° liv.)',
      'Ordine Divino, Incanalare Divinità & Scintilla Divina',
      'Scacciare/Bruciare Non Morti, Colpi Benedetti, Intervento Divino',
    ],
    isSpellcaster: true,
    isFullCaster: true,
    savingThrows: { str: false, dex: false, con: false, int: false, wis: true, cha: true },
    armorProf: { light: true, medium: true, heavy: false, shields: true },
    weaponsProf: { simple: true, martial: false },
    toolsProf: '',
    buildFeatures: buildClericDefaultFeatures,
  },
  {
    id: 'druid',
    label: 'Druido',
    className: 'DRUIDO',
    hitDie: 'd8',
    spellcastingAbility: 'SAGGEZZA',
    description:
      'Custode delle forze primordiali capace di plasmare la magia naturale e mutare forma in Bestia.',
    featuresTitle: 'Privilegi di Classe Druido',
    iconName: 'leaf',
    accentColor: 'teal',
    primaryStats: 'SAG & COS',
    savingThrowsLabel: 'INT, SAG',
    armorSummary: 'Leggere, Scudi (Custode: Medie)',
    weaponsSummary: 'Armi Semplici',
    subclassLabel: 'Circolo Druidico',
    highlights: [
      'Dado Vita d8 · Incantatore Completo (1°–9° liv.)',
      'Forma Selvatica, Compagno Selvatico, Ordine Primordiale',
      'Furia Elementale, Rinascita Selvatica, Arcidruido',
    ],
    isSpellcaster: true,
    isFullCaster: true,
    savingThrows: { str: false, dex: false, con: false, int: true, wis: true, cha: false },
    armorProf: { light: true, medium: false, heavy: false, shields: true },
    weaponsProf: { simple: true, martial: false },
    toolsProf: 'Kit da Erborista',
    buildFeatures: buildDruidDefaultFeatures,
  },
  {
    id: 'fighter',
    label: 'Guerriero',
    className: 'GUERRIERO',
    hitDie: 'd10',
    spellcastingAbility: 'INTELLIGENZA',
    description:
      'Maestro assoluto delle armi e delle tattiche marziali, resistente in prima linea fino a 4 attacchi.',
    featuresTitle: 'Privilegi di Classe Guerriero',
    iconName: 'swords',
    accentColor: 'orange',
    primaryStats: 'FOR o DES & COS',
    savingThrowsLabel: 'FOR, COS',
    armorSummary: 'Leggere, Medie, Pesanti, Scudi',
    weaponsSummary: 'Semplici, Marziali',
    subclassLabel: 'Archetipo Marziale',
    highlights: [
      'Dado Vita d10 · Tutte Armature, Scudi e Armi',
      'Recuperare Energie, Azione Impetuosa, Mente Tattica',
      'Fino a 4 Attacchi, Indomito (Cavaliere Mistico INT 1°-4°)',
    ],
    isSpellcaster: true,
    isFullCaster: false,
    savingThrows: { str: true, dex: false, con: true, int: false, wis: false, cha: false },
    armorProf: { light: true, medium: true, heavy: true, shields: true },
    weaponsProf: { simple: true, martial: true },
    toolsProf: '',
    buildFeatures: buildFighterDefaultFeatures,
  },
  {
    id: 'rogue',
    label: 'Ladro',
    className: 'LADRO',
    hitDie: 'd8',
    spellcastingAbility: 'INTELLIGENZA',
    description:
      'Maestro di furtività, precisione letale, trappole e colpi astuti capace di colpire nei punti vitali.',
    featuresTitle: 'Privilegi di Classe Ladro',
    iconName: 'eye',
    accentColor: 'indigo',
    primaryStats: 'DES & INT/COS',
    savingThrowsLabel: 'DES, INT',
    armorSummary: 'Armature Leggere',
    weaponsSummary: 'Semplici, Marziali (Leggere e Accurate)',
    subclassLabel: 'Archetipo Ladresco',
    highlights: [
      'Dado Vita d8 · Arnesi da Scasso',
      'Attacco Furtivo (1d6→10d6), Maestria, Azione Scaltra',
      'Schivata Prodigiosa, Colpo Astuto (Mistificatore INT 1°-4°)',
    ],
    isSpellcaster: true,
    isFullCaster: false,
    savingThrows: { str: false, dex: true, con: false, int: true, wis: false, cha: false },
    armorProf: { light: true, medium: false, heavy: false, shields: false },
    weaponsProf: { simple: true, martial: true },
    toolsProf: 'Arnesi da Scasso',
    buildFeatures: buildRogueDefaultFeatures,
  },
  {
    id: 'wizard',
    label: 'Mago',
    className: 'MAGO',
    hitDie: 'd6',
    spellcastingAbility: 'INTELLIGENZA',
    description:
      'Studioso della trama arcana e custode del Libro degli Incantesimi con il repertorio magico più vasto.',
    featuresTitle: 'Privilegi di Classe Mago',
    iconName: 'wand',
    accentColor: 'blue',
    primaryStats: 'INT & DES/COS',
    savingThrowsLabel: 'INT, SAG',
    armorSummary: 'Nessuna Armatura',
    weaponsSummary: 'Armi Semplici',
    subclassLabel: 'Tradizione Arcana',
    highlights: [
      'Dado Vita d6 · Incantatore Completo (1°–9° liv.)',
      'Libro degli Incantesimi, Recupero Arcano, Adepto dei Rituali',
      'Studioso, Memorizzare, Maestria & Incantesimi Personali',
    ],
    isSpellcaster: true,
    isFullCaster: true,
    savingThrows: { str: false, dex: false, con: false, int: true, wis: true, cha: false },
    armorProf: { light: false, medium: false, heavy: false, shields: false },
    weaponsProf: { simple: true, martial: false },
    toolsProf: '',
    buildFeatures: buildWizardDefaultFeatures,
  },
  {
    id: 'monk',
    label: 'Monaco',
    className: 'MONACO',
    hitDie: 'd8',
    spellcastingAbility: 'NESSUNA',
    description:
      'Maestro di arti marziali e disciplina interiore che canalizza i Punti Concentrazione (PK) e combatte senza armatura.',
    featuresTitle: 'Privilegi di Classe Monaco',
    iconName: 'wind',
    accentColor: 'cyan',
    primaryStats: 'DES & SAG',
    savingThrowsLabel: 'FOR, DES',
    armorSummary: 'Nessuna (Difesa Senza Armatura)',
    weaponsSummary: 'Semplici, Marziali (Leggere)',
    subclassLabel: 'Tradizione Monastica',
    highlights: [
      'Dado Vita d8 · Classe Marziale (no incantesimi)',
      'Arti Marziali (d6→d12), Difesa & Movimento Senza Armatura',
      'Punti Concentrazione (PK), Devia Attacchi, Colpo Stordente',
    ],
    isSpellcaster: false,
    savingThrows: { str: true, dex: true, con: false, int: false, wis: false, cha: false },
    armorProf: { light: false, medium: false, heavy: false, shields: false },
    weaponsProf: { simple: true, martial: true },
    toolsProf: '',
    buildFeatures: buildMonkDefaultFeatures,
  },
  {
    id: 'paladin',
    label: 'Paladino',
    className: 'PALADINO',
    hitDie: 'd10',
    spellcastingAbility: 'CARISMA',
    description:
      'Cavaliere sacro vincolato da un Giuramento, che combina combattimento marziale, auree protettive e magia divina.',
    featuresTitle: 'Privilegi di Classe Paladino',
    iconName: 'shield-check',
    accentColor: 'yellow',
    primaryStats: 'FOR & CAR',
    savingThrowsLabel: 'SAG, CAR',
    armorSummary: 'Leggere, Medie, Pesanti, Scudi',
    weaponsSummary: 'Semplici, Marziali',
    subclassLabel: 'Giuramento Sacro',
    highlights: [
      'Dado Vita d10 · Incantatore Carisma (1°–5° liv.)',
      'Imposizione delle Mani, Punizione Divina & Incanalare Divinità',
      'Aura di Protezione & Coraggio, Fido Destriero, Colpi Radiosi',
    ],
    isSpellcaster: true,
    isFullCaster: false,
    savingThrows: { str: false, dex: false, con: false, int: false, wis: true, cha: true },
    armorProf: { light: true, medium: true, heavy: true, shields: true },
    weaponsProf: { simple: true, martial: true },
    toolsProf: '',
    buildFeatures: buildPaladinDefaultFeatures,
  },
  {
    id: 'sorcerer',
    label: 'Stregone',
    className: 'STREGONE',
    hitDie: 'd6',
    spellcastingAbility: 'CARISMA',
    description:
      'Incantatore arcano completo che plasma la magia innata attraverso Punti Stregoneria e Metamagia.',
    featuresTitle: 'Privilegi di Classe Stregone',
    iconName: 'sparkles',
    accentColor: 'fuchsia',
    primaryStats: 'CAR & COS/DES',
    savingThrowsLabel: 'COS, CAR',
    armorSummary: 'Nessuna Armatura',
    weaponsSummary: 'Armi Semplici',
    subclassLabel: 'Origine Stregonesca',
    highlights: [
      'Dado Vita d6 · Incantatore Completo (1°–9° liv.)',
      'Stregoneria Innata, Fonte Magica (PS) & Metamagia',
      'Recupero Stregonesco, Stregoneria Incarnata, Apoteosi Arcana',
    ],
    isSpellcaster: true,
    isFullCaster: true,
    savingThrows: { str: false, dex: false, con: true, int: false, wis: false, cha: true },
    armorProf: { light: false, medium: false, heavy: false, shields: false },
    weaponsProf: { simple: true, martial: false },
    toolsProf: '',
    buildFeatures: buildSorcererDefaultFeatures,
  },
  {
    id: 'warlock',
    label: 'Warlock',
    className: 'WARLOCK',
    hitDie: 'd8',
    spellcastingAbility: 'CARISMA',
    description:
      'Incantatore occulto legato a un Patrono Ultraterreno, dotato di Magia del Patto a recupero rapido e Suppliche Occulte.',
    featuresTitle: 'Privilegi di Classe Warlock',
    iconName: 'moon',
    accentColor: 'purple',
    primaryStats: 'CAR & COS/DES',
    savingThrowsLabel: 'SAG, CAR',
    armorSummary: 'Armature Leggere',
    weaponsSummary: 'Armi Semplici',
    subclassLabel: 'Patrono Ultraterreno',
    highlights: [
      'Dado Vita d8 · Magia del Patto (Riposo Breve/Lungo)',
      'Suppliche Occulte, Scaltrezza Magica & Patrono Ultraterreno',
      "Contatta Patrono, Arcanum Mistico (6°–9°), Maestro dell'Occulto",
    ],
    isSpellcaster: true,
    isFullCaster: false,
    savingThrows: { str: false, dex: false, con: false, int: false, wis: true, cha: true },
    armorProf: { light: true, medium: false, heavy: false, shields: false },
    weaponsProf: { simple: true, martial: false },
    toolsProf: '',
    buildFeatures: buildWarlockDefaultFeatures,
  },
  {
    id: 'custom',
    label: 'Classe Personalizzata (Master)',
    className: 'AVVENTURIERO',
    hitDie: 'd8',
    spellcastingAbility: 'INTELLIGENZA',
    description: 'Modello base personalizzabile dal Master o per classi non ancora ufficiali.',
    featuresTitle: 'Privilegi di Classe',
    iconName: 'shield',
    accentColor: 'amber',
    primaryStats: 'Libere',
    savingThrowsLabel: 'Personalizzabili',
    armorSummary: 'Personalizzabili',
    weaponsSummary: 'Personalizzabili',
    subclassLabel: 'Archetipo / Sottoclasse',
    highlights: [
      'Dado Vita e Caratteristica Magica configurabili',
      'Privilegi modificabili liberamente dal Master',
      'Pronto per qualsiasi classe custom o homebrew',
    ],
    isSpellcaster: true,
    savingThrows: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
    armorProf: { light: true, medium: false, heavy: false, shields: false },
    weaponsProf: { simple: true, martial: false },
    toolsProf: '',
    buildFeatures: () => [
      {
        id: 'custom-feature-1',
        level: 1,
        column: 1,
        title: 'Liv. 1 Privilegio di Classe',
        badge: '',
        description: 'Descrivi qui il privilegio iniziale di questa classe.',
        hasField: true,
        fieldValue: '',
        fieldPlaceholder: 'Note o scelta del giocatore...',
      },
      {
        id: 'custom-feature-2',
        level: 2,
        column: 2,
        title: 'Liv. 2 Capacità / Risorsa di Classe',
        badge: 'Riposo',
        description: 'Capacità con usi limitati o specializzazione.',
        hasUses: true,
        usesTotal: 2,
        usesCurrent: 2,
      },
      {
        id: 'custom-feature-3',
        level: 3,
        column: 3,
        title: 'Liv. 3 Privilegio di Sottoclasse',
        badge: 'Archetipo',
        description: 'Privilegi sbloccati dalla specializzazione.',
        hasField: true,
        fieldValue: '',
        fieldPlaceholder: 'Dettagli sottoclasse...',
      },
    ],
  },
];

export function getClassTemplateById(
  templateId?: string | null,
  className?: string | null
): ClassTemplate {
  if (templateId) {
    const exact = CLASS_TEMPLATES.find((t) => t.id === templateId);
    if (exact) return exact;
  }
  const norm = (className || '').trim().toLowerCase();
  if (norm.includes('barbar')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'barbarian') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('bard')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'bard') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('chieric') || norm.includes('cleric')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'cleric') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('druid')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'druid') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('guerrier') || norm.includes('fight')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'fighter') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('ladr') || norm.includes('rogu')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'rogue') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('mag') || norm.includes('wizard')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'wizard') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('monac') || norm.includes('monk')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'monk') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('palad')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'paladin') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('stregon') || norm.includes('sorcer')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'sorcerer') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('warlock')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'warlock') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('ranger')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'ranger') || CLASS_TEMPLATES[0];
  }
  if (norm.includes('multi') || norm.includes('multiclasse')) {
    return CLASS_TEMPLATES.find((t) => t.id === 'multiclass') || CLASS_TEMPLATES[0];
  }
  if (norm && norm !== 'ranger') {
    return CLASS_TEMPLATES.find((t) => t.id === 'custom') || CLASS_TEMPLATES[0];
  }
  return CLASS_TEMPLATES[0];
}

const LEGACY_RANGER_TITLES: Record<string, string> = {
  'hunter-mark': 'Nemico Prescelto',
  'weapon-mastery': "Padronanza d'Armi",
  'deft-explorer': 'Esploratore Esperto',
  'primal-awareness': 'Liv. 3 Consapevolezza Primordiale / Sottoclasse',
  'nature-veil': 'Liv. 14 ▲ Velo della Natura',
};

export function materializeClassFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const tpl = getClassTemplateById(data.classTemplateId, data.header?.className);
  const tplId = tpl.id;
  const defaults = tpl.buildFeatures(data);

  if (!Array.isArray(data.classFeatures) || data.classFeatures.length === 0) {
    return defaults;
  }

  if (tplId === 'custom') {
    return [...data.classFeatures]
      .map((f) => ({
        ...f,
        level: inferFeatureLevel(f),
        badge: stripLegacyBadge(f.badge),
      }))
      .sort((a, b) => inferFeatureLevel(a) - inferFeatureLevel(b));
  }

  const savedById = new Map<string, SheetFeatureItem>();
  for (const item of data.classFeatures) {
    if (item && item.id) {
      savedById.set(item.id, item);
    }
  }

  if (tplId !== 'ranger') {
    const mergedOfficial: SheetFeatureItem[] = defaults.map((def) => {
      const saved = savedById.get(def.id);
      if (!saved) return def;
      return {
        ...def,
        ...saved,
        level: saved.level ?? def.level,
        badge:
          saved.badge !== undefined
            ? stripLegacyBadge(saved.badge) || def.badge || ''
            : def.badge,
        manualRuleId: saved.manualRuleId ?? def.manualRuleId,
        manualRuleTitle: saved.manualRuleTitle ?? def.manualRuleTitle,
      };
    });

    const defaultIds = new Set(defaults.map((d) => d.id));
    for (const item of data.classFeatures) {
      if (!item?.id || defaultIds.has(item.id)) continue;
      mergedOfficial.push({
        ...item,
        level: inferFeatureLevel(item),
        badge: stripLegacyBadge(item.badge),
      });
    }

    return mergedOfficial.sort((a, b) => inferFeatureLevel(a) - inferFeatureLevel(b));
  }

  const legacyPrimal = savedById.get('primal-awareness');
  const legacySubclassHigh = savedById.get('subclass-high');

  const merged: SheetFeatureItem[] = defaults.map((def) => {
    const saved = savedById.get(def.id);
    if (!saved) {
      if (def.id === 'subclass-lvl7' && legacyPrimal?.secondaryFieldLabel === 'Liv. 7') {
        return {
          ...def,
          fieldValue: legacyPrimal.secondaryFieldValue || def.fieldValue || '',
          unlocked: Boolean(legacyPrimal.unlocked),
        };
      }
      if (def.id === 'subclass-lvl11' && legacySubclassHigh) {
        return {
          ...def,
          fieldValue: legacySubclassHigh.fieldValue || def.fieldValue || '',
          unlocked: Boolean(legacySubclassHigh.unlocked),
        };
      }
      if (def.id === 'subclass-lvl15' && legacySubclassHigh) {
        return {
          ...def,
          fieldValue: legacySubclassHigh.secondaryFieldValue || def.fieldValue || '',
          unlocked: Boolean(legacySubclassHigh.unlocked),
        };
      }
      return def;
    }

    const legacyTitle = LEGACY_RANGER_TITLES[def.id];
    const resolvedTitle =
      saved.title && saved.title !== legacyTitle ? saved.title : def.title;
    const isLegacyPrimal =
      def.id === 'primal-awareness' && saved.secondaryFieldLabel === 'Liv. 7';

    const resolvedBadge =
      saved.badge !== undefined
        ? stripLegacyBadge(saved.badge) || def.badge || ''
        : def.badge;

    let resolvedMaxCount = saved.maxCount;
    if (def.id === 'weapon-mastery' && resolvedMaxCount === undefined) {
      resolvedMaxCount = data.rangerFeatures?.weaponMastery?.max ?? def.maxCount ?? 2;
    }
    if (def.id === 'ranger-spells-lvl1' && resolvedMaxCount === undefined) {
      resolvedMaxCount = data.spellcasting?.spellsPreparedCount ?? def.maxCount ?? 2;
    }

    return {
      ...def,
      ...saved,
      level: saved.level ?? def.level,
      title: resolvedTitle,
      badge: resolvedBadge,
      hasMaxCount: saved.hasMaxCount ?? def.hasMaxCount,
      maxCountLabel: saved.maxCountLabel ?? def.maxCountLabel,
      maxCount: resolvedMaxCount,
      hasField: saved.hasField ?? def.hasField,
      fieldLabel: isLegacyPrimal ? def.fieldLabel : (saved.fieldLabel ?? def.fieldLabel),
      fieldPlaceholder: saved.fieldPlaceholder ?? def.fieldPlaceholder,
      secondaryFieldLabel: isLegacyPrimal
        ? undefined
        : (saved.secondaryFieldLabel ?? def.secondaryFieldLabel),
      secondaryFieldValue: isLegacyPrimal
        ? undefined
        : (saved.secondaryFieldValue ?? def.secondaryFieldValue),
    };
  });

  const defaultIds = new Set(defaults.map((d) => d.id));
  for (const item of data.classFeatures) {
    if (!item?.id || defaultIds.has(item.id) || item.id === 'subclass-high') continue;
    merged.push({
      ...item,
      level: inferFeatureLevel(item),
      badge: stripLegacyBadge(item.badge),
    });
  }

  return merged.sort((a, b) => inferFeatureLevel(a) - inferFeatureLevel(b));
}

export function syncRangerFeaturesFromList(
  data: RangerSheetData,
  features: SheetFeatureItem[]
): RangerSheetData {
  const next: RangerSheetData = {
    ...data,
    classFeatures: features,
    spellcasting: {
      ...data.spellcasting,
    },
    rangerFeatures: {
      ...data.rangerFeatures,
      hunterMark: { ...(data.rangerFeatures?.hunterMark || { total: 2, current: 2 }) },
      weaponMastery: { ...(data.rangerFeatures?.weaponMastery || { selected: '', max: 2 }) },
      deftExplorer: { ...(data.rangerFeatures?.deftExplorer || { expertiseSkill: '', languages: '' }) },
      subclassFeatures: {
        ...(data.rangerFeatures?.subclassFeatures || { lvl3: '', lvl7: '', lvl11: '', lvl15: '' }),
      },
      tireless: { ...(data.rangerFeatures?.tireless || { total: 1, current: 1 }) },
      natureVeil: { ...(data.rangerFeatures?.natureVeil || { total: 1, current: 1 }) },
    },
  };

  for (const f of features) {
    if (
      f.id === 'ranger-spells-lvl1' ||
      f.id === 'bardo-incantesimi' ||
      f.id === 'chierico-incantesimi' ||
      f.id === 'druido-incantesimi' ||
      f.id === 'mago-incantesimi' ||
      f.id === 'paladino-incantesimi' ||
      f.id === 'stregone-incantesimi' ||
      f.id === 'warlock-magia-del-patto'
    ) {
      if (typeof f.maxCount === 'number' && !Number.isNaN(f.maxCount)) {
        next.spellcasting.spellsPreparedCount = f.maxCount;
      }
    } else if (
      f.id === 'bardo-trucchetti' ||
      f.id === 'chierico-trucchetti' ||
      f.id === 'druido-trucchetti' ||
      f.id === 'mago-trucchetti' ||
      f.id === 'stregone-trucchetti' ||
      f.id === 'warlock-trucchetti'
    ) {
      if (typeof f.maxCount === 'number' && !Number.isNaN(f.maxCount)) {
        next.spellcasting.cantripsKnown = f.maxCount;
      }
    } else if (f.id === 'hunter-mark') {
      next.rangerFeatures.hunterMark = {
        total: f.usesTotal ?? next.rangerFeatures.hunterMark.total,
        current: f.usesCurrent ?? next.rangerFeatures.hunterMark.current,
      };
    } else if (f.id === 'weapon-mastery') {
      next.rangerFeatures.weaponMastery.selected = f.fieldValue ?? '';
      if (typeof f.maxCount === 'number' && !Number.isNaN(f.maxCount)) {
        next.rangerFeatures.weaponMastery.max = f.maxCount;
      }
    } else if (f.id === 'fighting-style') {
      next.rangerFeatures.fightingStyle = f.fieldValue ?? '';
    } else if (f.id === 'deft-explorer') {
      next.rangerFeatures.deftExplorer = {
        expertiseSkill: f.fieldValue ?? '',
        languages: f.secondaryFieldValue ?? '',
      };
    } else if (f.id === 'primal-awareness') {
      next.rangerFeatures.primalAwareness = f.fieldValue ?? '';
      next.rangerFeatures.subclassFeatures.lvl3 = f.fieldValue ?? '';
      if (f.secondaryFieldValue !== undefined && f.secondaryFieldLabel === 'Liv. 7') {
        next.rangerFeatures.subclassFeatures.lvl7 = f.secondaryFieldValue;
      }
    } else if (f.id === 'subclass-lvl7') {
      next.rangerFeatures.subclassFeatures.lvl7 = f.fieldValue ?? '';
    } else if (f.id === 'expertise-lvl9') {
      next.rangerFeatures.expertiseLvl9 = f.fieldValue ?? '';
    } else if (f.id === 'subclass-lvl11') {
      next.rangerFeatures.subclassFeatures.lvl11 = f.fieldValue ?? '';
    } else if (f.id === 'subclass-lvl15') {
      next.rangerFeatures.subclassFeatures.lvl15 = f.fieldValue ?? '';
    } else if (f.id === 'subclass-high') {
      next.rangerFeatures.subclassFeatures.lvl11 = f.fieldValue ?? '';
      next.rangerFeatures.subclassFeatures.lvl15 = f.secondaryFieldValue ?? '';
    } else if (f.id === 'multiclass-info') {
      next.rangerFeatures.subclassFeatures.lvl3 = f.fieldValue ?? '';
    } else if (f.id === 'epic-boon') {
      next.rangerFeatures.epicBoon = f.fieldValue ?? '';
    } else if (f.id === 'tireless') {
      next.rangerFeatures.tireless = {
        total: f.usesTotal ?? next.rangerFeatures.tireless.total,
        current: f.usesCurrent ?? next.rangerFeatures.tireless.current,
      };
    } else if (f.id === 'nature-veil') {
      next.rangerFeatures.natureVeil = {
        total: f.usesTotal ?? next.rangerFeatures.natureVeil.total,
        current: f.usesCurrent ?? next.rangerFeatures.natureVeil.current,
      };
    }
  }

  return next;
}

export function applyClassTemplateToSheet(
  prev: RangerSheetData,
  templateId: string
): RangerSheetData {
  const tpl = getClassTemplateById(templateId);
  const lvl = Number(prev.header?.level) || 1;
  const isSwitchingClass = prev.classTemplateId !== tpl.id;
  const nextCantrips =
    tpl.id === 'bard'
      ? (isSwitchingClass || !prev.spellcasting?.cantripsKnown
          ? getBardCantripsKnownByLevel(lvl)
          : prev.spellcasting.cantripsKnown)
      : tpl.id === 'cleric'
        ? (isSwitchingClass || !prev.spellcasting?.cantripsKnown
            ? getClericCantripsKnownByLevel(lvl)
            : prev.spellcasting.cantripsKnown)
        : tpl.id === 'druid'
          ? (isSwitchingClass || !prev.spellcasting?.cantripsKnown
              ? getDruidCantripsKnownByLevel(lvl)
              : prev.spellcasting.cantripsKnown)
          : tpl.id === 'wizard'
            ? (isSwitchingClass || !prev.spellcasting?.cantripsKnown
                ? getWizardCantripsKnownByLevel(lvl)
                : prev.spellcasting.cantripsKnown)
            : tpl.id === 'sorcerer'
              ? (isSwitchingClass || !prev.spellcasting?.cantripsKnown
                  ? getSorcererCantripsKnownByLevel(lvl)
                  : prev.spellcasting.cantripsKnown)
              : tpl.id === 'warlock'
                ? (isSwitchingClass || !prev.spellcasting?.cantripsKnown
                    ? getWarlockCantripsKnownByLevel(lvl)
                    : prev.spellcasting.cantripsKnown)
                : tpl.id === 'fighter' || tpl.id === 'rogue' || tpl.id === 'paladin'
                  ? (isSwitchingClass ? 0 : prev.spellcasting?.cantripsKnown ?? 0)
                  : tpl.isSpellcaster
                    ? prev.spellcasting?.cantripsKnown ?? 0
                    : 0;
  const nextPrepared =
    tpl.id === 'bard'
      ? (isSwitchingClass || !prev.spellcasting?.spellsPreparedCount
          ? getBardPreparedSpellsByLevel(lvl)
          : prev.spellcasting.spellsPreparedCount)
      : tpl.id === 'cleric'
        ? (isSwitchingClass || !prev.spellcasting?.spellsPreparedCount
            ? getClericPreparedSpellsByLevel(lvl)
            : prev.spellcasting.spellsPreparedCount)
        : tpl.id === 'druid'
          ? (isSwitchingClass || !prev.spellcasting?.spellsPreparedCount
              ? getDruidPreparedSpellsByLevel(lvl)
              : prev.spellcasting.spellsPreparedCount)
          : tpl.id === 'wizard'
            ? (isSwitchingClass || !prev.spellcasting?.spellsPreparedCount
                ? getWizardPreparedSpellsByLevel(lvl)
                : prev.spellcasting.spellsPreparedCount)
            : tpl.id === 'paladin'
              ? (isSwitchingClass || !prev.spellcasting?.spellsPreparedCount
                  ? getPaladinPreparedSpellsByLevel(lvl)
                  : prev.spellcasting.spellsPreparedCount)
              : tpl.id === 'sorcerer'
                ? (isSwitchingClass || !prev.spellcasting?.spellsPreparedCount
                    ? getSorcererPreparedSpellsByLevel(lvl)
                    : prev.spellcasting.spellsPreparedCount)
                : tpl.id === 'warlock'
                  ? (isSwitchingClass || !prev.spellcasting?.spellsPreparedCount
                      ? getWarlockPreparedSpellsByLevel(lvl)
                      : prev.spellcasting.spellsPreparedCount)
                  : tpl.id === 'ranger'
                    ? (isSwitchingClass && !prev.spellcasting?.spellsPreparedCount
                        ? 2
                        : prev.spellcasting?.spellsPreparedCount ?? 2)
                    : tpl.id === 'fighter' || tpl.id === 'rogue'
                      ? (isSwitchingClass ? 0 : prev.spellcasting?.spellsPreparedCount ?? 0)
                      : tpl.isSpellcaster
                        ? prev.spellcasting?.spellsPreparedCount ?? 0
                        : 0;

  const nextPactMagic =
    tpl.id === 'warlock'
      ? isSwitchingClass || !prev.spellcasting?.pactMagic
        ? {
            slotLevel: getWarlockPactSlotLevelByLevel(lvl),
            total: getWarlockPactSlotsByLevel(lvl),
            spent: 0,
          }
        : prev.spellcasting.pactMagic
      : prev.spellcasting?.pactMagic;

  const next: RangerSheetData = {
    ...prev,
    classTemplateId: tpl.id,
    header: {
      ...prev.header,
      className: tpl.className,
    },
    hitDice: {
      ...prev.hitDice,
      dieType: tpl.hitDie,
    },
    spellcasting: {
      ...prev.spellcasting,
      ability: tpl.spellcastingAbility,
      cantripsKnown: nextCantrips,
      spellsPreparedCount: nextPrepared,
      ...(nextPactMagic ? { pactMagic: nextPactMagic } : {}),
    },
    savingThrows: tpl.savingThrows
      ? { ...prev.savingThrows, ...tpl.savingThrows }
      : prev.savingThrows,
    proficiencies: {
      ...prev.proficiencies,
      armor: tpl.armorProf
        ? { ...prev.proficiencies.armor, ...tpl.armorProf }
        : prev.proficiencies.armor,
      weapons: tpl.weaponsProf
        ? { ...prev.proficiencies.weapons, ...tpl.weaponsProf }
        : prev.proficiencies.weapons,
      tools: tpl.toolsProf !== undefined ? tpl.toolsProf : prev.proficiencies.tools,
    },
    classFeaturesTitle: tpl.featuresTitle,
  };
  next.classFeatures = tpl.buildFeatures(next);
  return syncRangerFeaturesFromList(next, next.classFeatures);
}

export function createDefaultSheetDataForClass(
  templateId: string,
  pc?: Partial<any>
): RangerSheetData {
  const tpl = getClassTemplateById(templateId, pc?.class);
  const base = getDefaultRangerSheetData(pc);

  if (tpl.id === 'ranger') {
    return applyClassTemplateToSheet(base, 'ranger');
  }

  const lvl = Number(pc?.level) || 1;
  const pb = calcProficiencyBonus(lvl);

  if (tpl.id === 'barbarian') {
    const str = pc?.strength ?? 17;
    const dex = pc?.dexterity ?? 14;
    const con = pc?.constitution ?? 16;
    const intl = pc?.intelligence ?? 8;
    const wis = pc?.wisdom ?? 12;
    const cha = pc?.charisma ?? 10;

    const strMod = calcStatMod(str);
    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(12 + conMod, (lvl - 1) * (7 + conMod) + (12 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;
    const unarmoredAc = 10 + dexMod + conMod;

    const barbarianBase: RangerSheetData = {
      ...base,
      classTemplateId: 'barbarian',
      header: {
        ...base.header,
        className: 'BARBARO',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: lvl >= 5 ? '12m' : '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? unarmoredAc,
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      skills: {
        athletics: { prof: true, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: true, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: true, medium: true, heavy: false, shields: true },
        weapons: { simple: true, martial: true },
        tools: '',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd12',
      },
      attacks: [],
      backpack: [],
      wornEquipment: {
        ...base.wornEquipment,
      },
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'NESSUNA',
        cantripsKnown: 0,
        spellsPreparedCount: 0,
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
      companion: {
        name: '',
        size: 'Media',
        type: '',
        hp: { current: 0, max: 0, temp: 0 },
        hitDice: { used: 0, max: 0 },
        ac: 10,
        initiative: '+0',
        speed: '9m',
        stats: {
          str: { val: 10, mod: 0, save: 0 },
          dex: { val: 10, mod: 0, save: 0 },
          con: { val: 10, mod: 0, save: 0 },
          int: { val: 10, mod: 0, save: 0 },
          wis: { val: 10, mod: 0, save: 0 },
          cha: { val: 10, mod: 0, save: 0 },
        },
        senses: '',
        traits: '',
        attacks: [],
      },
    };

    return applyClassTemplateToSheet(barbarianBase, 'barbarian');
  }

  if (tpl.id === 'bard') {
    const str = pc?.strength ?? 8;
    const dex = pc?.dexterity ?? 14;
    const con = pc?.constitution ?? 14;
    const intl = pc?.intelligence ?? 10;
    const wis = pc?.wisdom ?? 12;
    const cha = pc?.charisma ?? 16;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(8 + conMod, (lvl - 1) * (5 + conMod) + (8 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;

    const bardBase: RangerSheetData = {
      ...base,
      classTemplateId: 'bard',
      header: {
        ...base.header,
        className: 'BARDO',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? (10 + dexMod),
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: false,
        dex: true,
        con: false,
        int: false,
        wis: false,
        cha: true,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: true, medium: false, heavy: false, shields: false },
        weapons: { simple: true, martial: false },
        tools: '',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd8',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'CARISMA',
        cantripsKnown: getBardCantripsKnownByLevel(lvl),
        spellsPreparedCount: getBardPreparedSpellsByLevel(lvl),
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(bardBase, 'bard');
  }

  if (tpl.id === 'cleric') {
    const str = pc?.strength ?? 14;
    const dex = pc?.dexterity ?? 10;
    const con = pc?.constitution ?? 14;
    const intl = pc?.intelligence ?? 8;
    const wis = pc?.wisdom ?? 16;
    const cha = pc?.charisma ?? 12;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(8 + conMod, (lvl - 1) * (5 + conMod) + (8 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;

    const clericBase: RangerSheetData = {
      ...base,
      classTemplateId: 'cleric',
      header: {
        ...base.header,
        className: 'CHIERICO',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? (10 + dexMod),
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: false,
        dex: false,
        con: false,
        int: false,
        wis: true,
        cha: true,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: true, medium: true, heavy: false, shields: true },
        weapons: { simple: true, martial: false },
        tools: '',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd8',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'SAGGEZZA',
        cantripsKnown: getClericCantripsKnownByLevel(lvl),
        spellsPreparedCount: getClericPreparedSpellsByLevel(lvl),
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(clericBase, 'cleric');
  }

  if (tpl.id === 'druid') {
    const str = pc?.strength ?? 8;
    const dex = pc?.dexterity ?? 14;
    const con = pc?.constitution ?? 14;
    const intl = pc?.intelligence ?? 12;
    const wis = pc?.wisdom ?? 16;
    const cha = pc?.charisma ?? 10;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(8 + conMod, (lvl - 1) * (5 + conMod) + (8 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;

    const druidBase: RangerSheetData = {
      ...base,
      classTemplateId: 'druid',
      header: {
        ...base.header,
        className: 'DRUIDO',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? (10 + dexMod),
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: false,
        dex: false,
        con: false,
        int: true,
        wis: true,
        cha: false,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: true, medium: false, heavy: false, shields: true },
        weapons: { simple: true, martial: false },
        tools: 'Kit da Erborista',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd8',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'SAGGEZZA',
        cantripsKnown: getDruidCantripsKnownByLevel(lvl),
        spellsPreparedCount: getDruidPreparedSpellsByLevel(lvl),
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(druidBase, 'druid');
  }

  if (tpl.id === 'fighter') {
    const str = pc?.strength ?? 17;
    const dex = pc?.dexterity ?? 14;
    const con = pc?.constitution ?? 16;
    const intl = pc?.intelligence ?? 10;
    const wis = pc?.wisdom ?? 12;
    const cha = pc?.charisma ?? 8;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(10 + conMod, (lvl - 1) * (6 + conMod) + (10 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;

    const fighterBase: RangerSheetData = {
      ...base,
      classTemplateId: 'fighter',
      header: {
        ...base.header,
        className: 'GUERRIERO',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? (10 + dexMod),
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: true,
        dex: false,
        con: true,
        int: false,
        wis: false,
        cha: false,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: true, medium: true, heavy: true, shields: true },
        weapons: { simple: true, martial: true },
        tools: '',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd10',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'INTELLIGENZA',
        cantripsKnown: 0,
        spellsPreparedCount: 0,
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(fighterBase, 'fighter');
  }

  if (tpl.id === 'rogue') {
    const str = pc?.strength ?? 8;
    const dex = pc?.dexterity ?? 17;
    const con = pc?.constitution ?? 14;
    const intl = pc?.intelligence ?? 14;
    const wis = pc?.wisdom ?? 12;
    const cha = pc?.charisma ?? 10;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(8 + conMod, (lvl - 1) * (5 + conMod) + (8 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;

    const rogueBase: RangerSheetData = {
      ...base,
      classTemplateId: 'rogue',
      header: {
        ...base.header,
        className: 'LADRO',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? (10 + dexMod),
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: false,
        dex: true,
        con: false,
        int: true,
        wis: false,
        cha: false,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: true, medium: false, heavy: false, shields: false },
        weapons: { simple: true, martial: true },
        tools: 'Arnesi da Scasso',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd8',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'INTELLIGENZA',
        cantripsKnown: 0,
        spellsPreparedCount: 0,
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(rogueBase, 'rogue');
  }

  if (tpl.id === 'wizard') {
    const str = pc?.strength ?? 8;
    const dex = pc?.dexterity ?? 14;
    const con = pc?.constitution ?? 14;
    const intl = pc?.intelligence ?? 17;
    const wis = pc?.wisdom ?? 12;
    const cha = pc?.charisma ?? 10;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(6 + conMod, (lvl - 1) * (4 + conMod) + (6 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;

    const wizardBase: RangerSheetData = {
      ...base,
      classTemplateId: 'wizard',
      header: {
        ...base.header,
        className: 'MAGO',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? (10 + dexMod),
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: false,
        dex: false,
        con: false,
        int: true,
        wis: true,
        cha: false,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: false, medium: false, heavy: false, shields: false },
        weapons: { simple: true, martial: false },
        tools: '',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd6',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'INTELLIGENZA',
        cantripsKnown: getWizardCantripsKnownByLevel(lvl),
        spellsPreparedCount: getWizardPreparedSpellsByLevel(lvl),
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(wizardBase, 'wizard');
  }

  if (tpl.id === 'monk') {
    const str = pc?.strength ?? 10;
    const dex = pc?.dexterity ?? 17;
    const con = pc?.constitution ?? 14;
    const intl = pc?.intelligence ?? 8;
    const wis = pc?.wisdom ?? 16;
    const cha = pc?.charisma ?? 12;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(8 + conMod, (lvl - 1) * (5 + conMod) + (8 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;
    const unarmoredAc = 10 + dexMod + wisMod;

    const monkBase: RangerSheetData = {
      ...base,
      classTemplateId: 'monk',
      header: {
        ...base.header,
        className: 'MONACO',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: getMonkSpeedByLevel(lvl),
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? unarmoredAc,
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: true,
        dex: true,
        con: false,
        int: false,
        wis: false,
        cha: false,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: false, medium: false, heavy: false, shields: false },
        weapons: { simple: true, martial: true },
        tools: '',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd8',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'NESSUNA',
        cantripsKnown: 0,
        spellsPreparedCount: 0,
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(monkBase, 'monk');
  }

  if (tpl.id === 'paladin') {
    const str = pc?.strength ?? 17;
    const dex = pc?.dexterity ?? 10;
    const con = pc?.constitution ?? 14;
    const intl = pc?.intelligence ?? 8;
    const wis = pc?.wisdom ?? 12;
    const cha = pc?.charisma ?? 16;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(10 + conMod, (lvl - 1) * (6 + conMod) + (10 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;

    const paladinBase: RangerSheetData = {
      ...base,
      classTemplateId: 'paladin',
      header: {
        ...base.header,
        className: 'PALADINO',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? (10 + dexMod),
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: false,
        dex: false,
        con: false,
        int: false,
        wis: true,
        cha: true,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: true, medium: true, heavy: true, shields: true },
        weapons: { simple: true, martial: true },
        tools: '',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd10',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'CARISMA',
        cantripsKnown: 0,
        spellsPreparedCount: getPaladinPreparedSpellsByLevel(lvl),
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(paladinBase, 'paladin');
  }

  if (tpl.id === 'sorcerer') {
    const str = pc?.strength ?? 8;
    const dex = pc?.dexterity ?? 14;
    const con = pc?.constitution ?? 14;
    const intl = pc?.intelligence ?? 10;
    const wis = pc?.wisdom ?? 12;
    const cha = pc?.charisma ?? 17;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(6 + conMod, (lvl - 1) * (4 + conMod) + (6 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;

    const sorcererBase: RangerSheetData = {
      ...base,
      classTemplateId: 'sorcerer',
      header: {
        ...base.header,
        className: 'STREGONE',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? (10 + dexMod),
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: false,
        dex: false,
        con: true,
        int: false,
        wis: false,
        cha: true,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: false, medium: false, heavy: false, shields: false },
        weapons: { simple: true, martial: false },
        tools: '',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd6',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'CARISMA',
        cantripsKnown: getSorcererCantripsKnownByLevel(lvl),
        spellsPreparedCount: getSorcererPreparedSpellsByLevel(lvl),
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(sorcererBase, 'sorcerer');
  }

  if (tpl.id === 'warlock') {
    const str = pc?.strength ?? 8;
    const dex = pc?.dexterity ?? 14;
    const con = pc?.constitution ?? 14;
    const intl = pc?.intelligence ?? 10;
    const wis = pc?.wisdom ?? 12;
    const cha = pc?.charisma ?? 17;

    const dexMod = calcStatMod(dex);
    const conMod = calcStatMod(con);
    const wisMod = calcStatMod(wis);
    const defaultHp = Math.max(8 + conMod, (lvl - 1) * (5 + conMod) + (8 + conMod));
    const maxHp = pc?.hitPoints ?? defaultHp;

    const warlockBase: RangerSheetData = {
      ...base,
      classTemplateId: 'warlock',
      header: {
        ...base.header,
        className: 'WARLOCK',
      },
      proficiencyBonus: pb,
      passivePerception: 10 + wisMod,
      speed: '9m',
      initiative: `${dexMod >= 0 ? '+' : ''}${dexMod}`,
      armorClass: pc?.armorClass ?? (10 + dexMod),
      stats: {
        strength: str,
        dexterity: dex,
        constitution: con,
        intelligence: intl,
        wisdom: wis,
        charisma: cha,
      },
      savingThrows: {
        str: false,
        dex: false,
        con: false,
        int: false,
        wis: true,
        cha: true,
      },
      skills: {
        athletics: { prof: false, mastery: false },
        acrobatics: { prof: false, mastery: false },
        sleightOfHand: { prof: false, mastery: false },
        stealth: { prof: false, mastery: false },
        arcana: { prof: false, mastery: false },
        history: { prof: false, mastery: false },
        investigation: { prof: false, mastery: false },
        nature: { prof: false, mastery: false },
        religion: { prof: false, mastery: false },
        animalHandling: { prof: false, mastery: false },
        insight: { prof: false, mastery: false },
        medicine: { prof: false, mastery: false },
        perception: { prof: false, mastery: false },
        survival: { prof: false, mastery: false },
        deception: { prof: false, mastery: false },
        intimidation: { prof: false, mastery: false },
        performance: { prof: false, mastery: false },
        persuasion: { prof: false, mastery: false },
      },
      proficiencies: {
        armor: { light: true, medium: false, heavy: false, shields: false },
        weapons: { simple: true, martial: false },
        tools: '',
      },
      hp: {
        max: maxHp,
        current: maxHp,
        temp: 0,
        conditions: '',
      },
      hitDice: {
        total: lvl,
        spent: 0,
        dieType: 'd8',
      },
      attacks: [],
      backpack: [],
      armors: [],
      armorDetails: {
        name: '',
        bonus: '',
        desc: '',
      },
      weapons: [],
      consumables: [],
      spellcasting: {
        ability: 'CARISMA',
        cantripsKnown: getWarlockCantripsKnownByLevel(lvl),
        spellsPreparedCount: getWarlockPreparedSpellsByLevel(lvl),
        modifierOverride: null,
        spellAttackBonusOverride: null,
        spellSaveDCOverride: null,
        slots: {
          lvl1: { total: 0, spent: 0 },
          lvl2: { total: 0, spent: 0 },
          lvl3: { total: 0, spent: 0 },
          lvl4: { total: 0, spent: 0 },
          lvl5: { total: 0, spent: 0 },
        },
        pactMagic: {
          slotLevel: getWarlockPactSlotLevelByLevel(lvl),
          total: getWarlockPactSlotsByLevel(lvl),
          spent: 0,
        },
      },
      spellSlots: {
        level1: { total: 0, spent: 0 },
        level2: { total: 0, spent: 0 },
        level3: { total: 0, spent: 0 },
        level4: { total: 0, spent: 0 },
        level5: { total: 0, spent: 0 },
        level6: { total: 0, spent: 0 },
        level7: { total: 0, spent: 0 },
        level8: { total: 0, spent: 0 },
        level9: { total: 0, spent: 0 },
      },
      spellList: [],
      spellsList: [],
    };

    return applyClassTemplateToSheet(warlockBase, 'warlock');
  }

  const neutralBase: RangerSheetData = {
    ...base,
    classTemplateId: tpl.id,
    header: {
      ...base.header,
      className: (pc?.class || tpl.className).toUpperCase(),
    },
    stats: {
      strength: pc?.strength ?? 10,
      dexterity: pc?.dexterity ?? 10,
      constitution: pc?.constitution ?? 10,
      intelligence: pc?.intelligence ?? 10,
      wisdom: pc?.wisdom ?? 10,
      charisma: pc?.charisma ?? 10,
    },
    armorClass: pc?.armorClass ?? 10,
    hp: {
      max: pc?.hitPoints ?? 10,
      current: pc?.hitPoints ?? 10,
      temp: 0,
      conditions: '',
    },
    skills: {
      athletics: { prof: false, mastery: false },
      acrobatics: { prof: false, mastery: false },
      sleightOfHand: { prof: false, mastery: false },
      stealth: { prof: false, mastery: false },
      arcana: { prof: false, mastery: false },
      history: { prof: false, mastery: false },
      investigation: { prof: false, mastery: false },
      nature: { prof: false, mastery: false },
      religion: { prof: false, mastery: false },
      animalHandling: { prof: false, mastery: false },
      insight: { prof: false, mastery: false },
      medicine: { prof: false, mastery: false },
      perception: { prof: false, mastery: false },
      survival: { prof: false, mastery: false },
      deception: { prof: false, mastery: false },
      intimidation: { prof: false, mastery: false },
      performance: { prof: false, mastery: false },
      persuasion: { prof: false, mastery: false },
    },
    attacks: [],
    spellList: [],
    spellsList: [],
    armors: [],
    weapons: [],
  };

  return applyClassTemplateToSheet(neutralBase, tpl.id);
}

export interface LevelUpBenefitFeature {
  id: string;
  level: number;
  title: string;
  badge?: string;
  description: string;
}

export interface LevelUpExplanation {
  classLabel: string;
  templateId: string;
  fromLevel: number;
  toLevel: number;
  gainedLevels: number;
  hitDie: string;
  hpFixedPerLevel: number;
  conMod: number;
  hpTip: string;
  oldProficiencyBonus: number;
  newProficiencyBonus: number;
  proficiencyIncreased: boolean;
  asiLevelsGained: number[];
  unlockedFeatures: LevelUpBenefitFeature[];
  scalingImprovements: string[];
  spellcastingSummary: string[];
  checklist: string[];
}

const FULL_CASTER_SLOTS: Record<number, number[]> = {
  1: [2],
  2: [3],
  3: [4, 2],
  4: [4, 3],
  5: [4, 3, 2],
  6: [4, 3, 3],
  7: [4, 3, 3, 1],
  8: [4, 3, 3, 2],
  9: [4, 3, 3, 3, 1],
  10: [4, 3, 3, 3, 2],
  11: [4, 3, 3, 3, 2, 1],
  12: [4, 3, 3, 3, 2, 1],
  13: [4, 3, 3, 3, 2, 1, 1],
  14: [4, 3, 3, 3, 2, 1, 1],
  15: [4, 3, 3, 3, 2, 1, 1, 1],
  16: [4, 3, 3, 3, 2, 1, 1, 1],
  17: [4, 3, 3, 3, 2, 1, 1, 1, 1],
  18: [4, 3, 3, 3, 3, 1, 1, 1, 1],
  19: [4, 3, 3, 3, 3, 2, 1, 1, 1],
  20: [4, 3, 3, 3, 3, 2, 2, 1, 1],
};

const HALF_CASTER_SLOTS: Record<number, number[]> = {
  1: [2],
  2: [2],
  3: [3],
  4: [3],
  5: [4, 2],
  6: [4, 2],
  7: [4, 3],
  8: [4, 3],
  9: [4, 3, 2],
  10: [4, 3, 2],
  11: [4, 3, 3],
  12: [4, 3, 3],
  13: [4, 3, 3, 1],
  14: [4, 3, 3, 1],
  15: [4, 3, 3, 2],
  16: [4, 3, 3, 2],
  17: [4, 3, 3, 3, 1],
  18: [4, 3, 3, 3, 1],
  19: [4, 3, 3, 3, 2],
  20: [4, 3, 3, 3, 2],
};

function formatSlotArray(slots: number[]): string {
  return slots
    .map((count, idx) => `${idx + 1}° liv: ${count}`)
    .join(' · ');
}

export function getLevelUpExplanation(params: {
  className?: string | null;
  classTemplateId?: string | null;
  fromLevel: number;
  toLevel: number;
  constitution?: number | null;
}): LevelUpExplanation {
  const fromLevel = Math.max(1, Math.min(20, Math.floor(params.fromLevel || 1)));
  const toLevel = Math.max(fromLevel, Math.min(20, Math.floor(params.toLevel || fromLevel)));
  const gainedLevels = Math.max(0, toLevel - fromLevel);

  const tpl = getClassTemplateById(params.classTemplateId, params.className);
  const conMod = calcStatMod(params.constitution ?? 10);
  const hitDieSides = parseInt((tpl.hitDie || 'd8').replace(/\D+/g, ''), 10) || 8;
  const hpFixedPerLevel = Math.floor(hitDieSides / 2) + 1;
  const totalFixedHp = Math.max(1, hpFixedPerLevel + conMod) * Math.max(1, gainedLevels);
  const conLabel = `${conMod >= 0 ? '+' : ''}${conMod}`;
  const hpTip =
    gainedLevels <= 1
      ? `Tira 1${tpl.hitDie} (oppure scegli il valore fisso ${hpFixedPerLevel}) ${conLabel} (Cos) = +${Math.max(1, hpFixedPerLevel + conMod)} PF massimi (valore fisso), oltre a +1 Dado Vita (${tpl.hitDie}).`
      : `Per ${gainedLevels} livelli: tira ${gainedLevels}${tpl.hitDie} + ${gainedLevels}×(${conLabel} Cos), oppure aggiungi +${totalFixedHp} PF massimi (valore fisso) e +${gainedLevels} Dadi Vita (${tpl.hitDie}).`;

  const oldPb = calcProficiencyBonus(fromLevel);
  const newPb = calcProficiencyBonus(toLevel);
  const proficiencyIncreased = newPb > oldPb;

  const asiSchedule =
    tpl.id === 'fighter'
      ? [4, 6, 8, 12, 14, 16, 19]
      : tpl.id === 'rogue'
        ? [4, 8, 10, 12, 16, 19]
        : [4, 8, 12, 16, 19];
  const asiLevelsGained = asiSchedule.filter((lvl) => lvl > fromLevel && lvl <= toLevel);

  // Preview features unlocked between fromLevel + 1 and toLevel
  const previewSheet = getDefaultRangerSheetData({
    level: toLevel,
    class: tpl.className,
    constitution: params.constitution ?? 10,
  });
  previewSheet.header.level = toLevel;
  previewSheet.proficiencyBonus = newPb;
  const builtFeatures = tpl.buildFeatures(previewSheet);
  const unlockedFeatures: LevelUpBenefitFeature[] = builtFeatures
    .map((f) => ({ ...f, level: inferFeatureLevel(f) }))
    .filter((f) => f.level > fromLevel && f.level <= toLevel)
    .sort((a, b) => a.level - b.level)
    .map((f) => ({
      id: f.id,
      level: f.level,
      title: f.title,
      badge: stripLegacyBadge(f.badge) || undefined,
      description: f.description,
    }));

  const scalingImprovements: string[] = [];
  if (proficiencyIncreased) {
    scalingImprovements.push(
      `Bonus di Competenza: sale da +${oldPb} a +${newPb} (aggiorna attacchi, abilità con competenza, tiri salvezza e CD incantesimi).`
    );
  }
  if (asiLevelsGained.length > 0) {
    scalingImprovements.push(
      `Aumento Punteggi di Caratteristica / Talento (Liv. ${asiLevelsGained.join(', ')}): +2 a una caratteristica o +1 a due caratteristiche (max 20), oppure scegli un nuovo Talento${asiLevelsGained.includes(19) ? ' / Dono Epico' : ''}.`
    );
  }

  // Class-specific scaling highlights
  if (tpl.id === 'barbarian') {
    const oldUses = getBarbarianRageUsesByLevel(fromLevel);
    const newUses = getBarbarianRageUsesByLevel(toLevel);
    const oldDmg = getBarbarianRageBonusByLevel(fromLevel);
    const newDmg = getBarbarianRageBonusByLevel(toLevel);
    const oldWm = getBarbarianWeaponMasteryByLevel(fromLevel);
    const newWm = getBarbarianWeaponMasteryByLevel(toLevel);
    if (newUses > oldUses) scalingImprovements.push(`Usi di Ira aumentano da ${oldUses} a ${newUses} per riposo lungo.`);
    if (newDmg > oldDmg) scalingImprovements.push(`Danno bonus in Ira aumenta da +${oldDmg} a +${newDmg}.`);
    if (newWm > oldWm) scalingImprovements.push(`Padronanze nelle Armi aumentano da ${oldWm} a ${newWm}.`);
  } else if (tpl.id === 'bard') {
    const oldDie = getBardInspirationDieByLevel(fromLevel);
    const newDie = getBardInspirationDieByLevel(toLevel);
    if (oldDie !== newDie) scalingImprovements.push(`Dado di Ispirazione Bardica migliora da ${oldDie} a ${newDie}.`);
  } else if (tpl.id === 'cleric') {
    const oldCd = getClericChannelDivinityByLevel(fromLevel);
    const newCd = getClericChannelDivinityByLevel(toLevel);
    const oldSpark = getClericDivineSparkDiceByLevel(fromLevel);
    const newSpark = getClericDivineSparkDiceByLevel(toLevel);
    if (newCd > oldCd) scalingImprovements.push(`Usi di Incanalare Divinità aumentano da ${oldCd} a ${newCd}.`);
    if (oldSpark !== newSpark) scalingImprovements.push(`Scintilla Divina migliora da ${oldSpark} a ${newSpark}.`);
  } else if (tpl.id === 'druid') {
    const oldWs = getDruidWildShapeUsesByLevel(fromLevel);
    const newWs = getDruidWildShapeUsesByLevel(toLevel);
    if (newWs > oldWs) scalingImprovements.push(`Usi di Forma Selvatica aumentano da ${oldWs} a ${newWs}.`);
  } else if (tpl.id === 'fighter') {
    const oldSw = getFighterSecondWindUsesByLevel(fromLevel);
    const newSw = getFighterSecondWindUsesByLevel(toLevel);
    const oldWm = getFighterWeaponMasteryByLevel(fromLevel);
    const newWm = getFighterWeaponMasteryByLevel(toLevel);
    const oldAs = getFighterActionSurgeUsesByLevel(fromLevel);
    const newAs = getFighterActionSurgeUsesByLevel(toLevel);
    const oldInd = getFighterIndomitableUsesByLevel(fromLevel);
    const newInd = getFighterIndomitableUsesByLevel(toLevel);
    if (newSw > oldSw) scalingImprovements.push(`Usi di Recuperare Energie aumentano da ${oldSw} a ${newSw}.`);
    if (newWm > oldWm) scalingImprovements.push(`Padronanze nelle Armi aumentano da ${oldWm} a ${newWm}.`);
    if (newAs > oldAs) scalingImprovements.push(`Usi di Azione Impetuosa aumentano da ${oldAs} a ${newAs}.`);
    if (newInd > oldInd) scalingImprovements.push(`Usi di Indomito aumentano da ${oldInd} a ${newInd}.`);
  } else if (tpl.id === 'rogue') {
    const oldSa = getRogueSneakAttackDiceByLevel(fromLevel);
    const newSa = getRogueSneakAttackDiceByLevel(toLevel);
    if (newSa > oldSa) scalingImprovements.push(`Attacco Furtivo sale da ${oldSa}d6 a ${newSa}d6.`);
  } else if (tpl.id === 'monk') {
    const oldDie = getMonkMartialArtsDieByLevel(fromLevel);
    const newDie = getMonkMartialArtsDieByLevel(toLevel);
    const oldSpeed = getMonkSpeedByLevel(fromLevel);
    const newSpeed = getMonkSpeedByLevel(toLevel);
    if (oldDie !== newDie) scalingImprovements.push(`Dado di Arti Marziali migliora da ${oldDie} a ${newDie}.`);
    if (oldSpeed !== newSpeed) scalingImprovements.push(`Movimento Senza Armatura: velocità base sale da ${oldSpeed} a ${newSpeed}.`);
    if (toLevel >= 2) scalingImprovements.push(`Punti Concentrazione (Ki) massimi salgono a ${toLevel}.`);
  } else if (tpl.id === 'paladin') {
    scalingImprovements.push(`Riserva Imposizione delle Mani sale da ${fromLevel * 5} PF a ${toLevel * 5} PF.`);
    const oldCd = getPaladinChannelDivinityUsesByLevel(fromLevel);
    const newCd = getPaladinChannelDivinityUsesByLevel(toLevel);
    if (newCd > oldCd) scalingImprovements.push(`Usi di Incanalare Divinità aumentano da ${oldCd} a ${newCd}.`);
  } else if (tpl.id === 'warlock') {
    const oldInv = getWarlockInvocationsMaxByLevel(fromLevel);
    const newInv = getWarlockInvocationsMaxByLevel(toLevel);
    if (newInv > oldInv) scalingImprovements.push(`Suppliche Occulte conosciute aumentano da ${oldInv} a ${newInv}.`);
  }

  // Spellcasting progression summary
  const spellcastingSummary: string[] = [];
  if (tpl.id === 'warlock') {
    const oldCantrips = getWarlockCantripsKnownByLevel(fromLevel);
    const newCantrips = getWarlockCantripsKnownByLevel(toLevel);
    const oldPrep = getWarlockPreparedSpellsByLevel(fromLevel);
    const newPrep = getWarlockPreparedSpellsByLevel(toLevel);
    const oldSlots = getWarlockPactSlotsByLevel(fromLevel);
    const newSlots = getWarlockPactSlotsByLevel(toLevel);
    const oldSlotLvl = getWarlockPactSlotLevelByLevel(fromLevel);
    const newSlotLvl = getWarlockPactSlotLevelByLevel(toLevel);
    if (newCantrips > oldCantrips) spellcastingSummary.push(`Trucchetti conosciuti: da ${oldCantrips} a ${newCantrips}.`);
    if (newPrep > oldPrep) spellcastingSummary.push(`Incantesimi conosciuti/preparati: da ${oldPrep} a ${newPrep}.`);
    if (newSlots !== oldSlots || newSlotLvl !== oldSlotLvl) {
      spellcastingSummary.push(`Magia del Patto: ${newSlots} slot di ${newSlotLvl}° livello (recupero a riposo breve).`);
    }
  } else if (tpl.id === 'ranger' || tpl.id === 'paladin') {
    const oldPrep = tpl.id === 'paladin' ? getPaladinPreparedSpellsByLevel(fromLevel) : Math.max(2, fromLevel + 1);
    const newPrep = tpl.id === 'paladin' ? getPaladinPreparedSpellsByLevel(toLevel) : Math.max(2, toLevel + 1);
    if (newPrep > oldPrep) {
      spellcastingSummary.push(`Incantesimi preparati consigliati: da ${oldPrep} a ${newPrep}.`);
    }
    const oldSlots = HALF_CASTER_SLOTS[fromLevel] || [2];
    const newSlots = HALF_CASTER_SLOTS[toLevel] || [2];
    if (JSON.stringify(oldSlots) !== JSON.stringify(newSlots)) {
      spellcastingSummary.push(`Nuovi Slot Incantesimo: ${formatSlotArray(newSlots)}.`);
    }
  } else if (tpl.isFullCaster) {
    const getCantrips =
      tpl.id === 'bard'
        ? getBardCantripsKnownByLevel
        : tpl.id === 'cleric'
          ? getClericCantripsKnownByLevel
          : tpl.id === 'druid'
            ? getDruidCantripsKnownByLevel
            : tpl.id === 'wizard'
              ? getWizardCantripsKnownByLevel
              : getSorcererCantripsKnownByLevel;
    const getPrep =
      tpl.id === 'bard'
        ? getBardPreparedSpellsByLevel
        : tpl.id === 'cleric'
          ? getClericPreparedSpellsByLevel
          : tpl.id === 'druid'
            ? getDruidPreparedSpellsByLevel
            : tpl.id === 'wizard'
              ? getWizardPreparedSpellsByLevel
              : getSorcererPreparedSpellsByLevel;

    const oldCantrips = getCantrips(fromLevel);
    const newCantrips = getCantrips(toLevel);
    const oldPrep = getPrep(fromLevel);
    const newPrep = getPrep(toLevel);
    const oldSlots = FULL_CASTER_SLOTS[fromLevel] || [2];
    const newSlots = FULL_CASTER_SLOTS[toLevel] || [2];

    if (newCantrips > oldCantrips) spellcastingSummary.push(`Trucchetti conosciuti: da ${oldCantrips} a ${newCantrips}.`);
    if (newPrep > oldPrep) spellcastingSummary.push(`Incantesimi preparati: da ${oldPrep} a ${newPrep}.`);
    if (JSON.stringify(oldSlots) !== JSON.stringify(newSlots)) {
      spellcastingSummary.push(`Nuovi Slot Incantesimo: ${formatSlotArray(newSlots)}.`);
    }
  }

  const checklist: string[] = [
    `Aggiorna i Punti Ferita Massimi (+${tpl.hitDie} + mod. Costituzione) e imposta Dadi Vita totali a ${toLevel}.`,
  ];
  if (asiLevelsGained.length > 0) {
    checklist.push('Applica l’Aumento Punteggi di Caratteristica o aggiungi un Talento nelle note/caratteristiche.');
  }
  if (unlockedFeatures.length > 0) {
    checklist.push('Controlla i nuovi Privilegi di Classe/Sottoclasse sbloccati nella sezione Privilegi.');
  }
  if (spellcastingSummary.length > 0) {
    checklist.push('Aggiorna gli Slot Incantesimo e aggiungi eventuali nuovi incantesimi nella Pagina Magie.');
  }
  checklist.push('Clicca su "Salva Scheda" per confermare le modifiche su tutti i dispositivi.');

  return {
    classLabel: tpl.label || params.className || 'Avventuriero',
    templateId: tpl.id,
    fromLevel,
    toLevel,
    gainedLevels,
    hitDie: tpl.hitDie,
    hpFixedPerLevel,
    conMod,
    hpTip,
    oldProficiencyBonus: oldPb,
    newProficiencyBonus: newPb,
    proficiencyIncreased,
    asiLevelsGained,
    unlockedFeatures,
    scalingImprovements,
    spellcastingSummary,
    checklist,
  };
}

