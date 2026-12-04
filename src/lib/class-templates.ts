import type { RangerSheetData, SheetFeatureItem } from './ranger-sheet-types';

export interface ClassTemplate {
  id: string;
  label: string;
  className: string;
  hitDie: string;
  spellcastingAbility: string;
  description: string;
  featuresTitle: string;
  savingThrows?: Partial<RangerSheetData['savingThrows']>;
  armorProf?: Partial<RangerSheetData['proficiencies']['armor']>;
  weaponsProf?: Partial<RangerSheetData['proficiencies']['weapons']>;
  buildFeatures: (data: RangerSheetData) => SheetFeatureItem[];
}

export function buildRangerDefaultFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const rf = data.rangerFeatures;
  return [
    {
      id: 'ranger-spells-lvl1',
      column: 1,
      title: 'Liv. 1 Incantesimi',
      badge: 'Riposo Lungo',
      description: 'Recuperi tutti gli slot spesi con Riposo Lungo. Focus: Focus Druidico.',
      manualRuleId: 'sheet-ranger-incantesimi',
      manualRuleTitle: 'Incantesimi del Ranger',
    },
    {
      id: 'hunter-mark',
      column: 1,
      title: 'Nemico Prescelto',
      badge: '5e',
      description: 'Marchio del Cacciatore sempre preparato. Utilizzi gratuiti per Riposo Lungo:',
      hasUses: true,
      usesTotal: rf?.hunterMark?.total ?? 2,
      usesCurrent: rf?.hunterMark?.current ?? 2,
      manualRuleId: 'sheet-ranger-nemico-prescelto',
      manualRuleTitle: 'Nemico Prescelto & Marchio del Cacciatore',
    },
    {
      id: 'weapon-mastery',
      column: 1,
      title: "Padronanza d'Armi",
      badge: `Max: ${rf?.weaponMastery?.max || 2}`,
      description: 'Proprietà di padronanza sbloccate per le tue armi preferite.',
      hasField: true,
      fieldValue: rf?.weaponMastery?.selected || '',
      fieldPlaceholder: 'Arco Lungo (Lenta), Scimitarra (Incalzare)...',
      manualRuleId: 'sheet-ranger-padronanza-armi',
      manualRuleTitle: "Padronanza d'Armi",
    },
    {
      id: 'fighting-style',
      column: 2,
      title: 'Liv. 2 Stile di Combattimento',
      badge: '5e',
      description: 'Specializzazione marziale scelta al 2° livello.',
      hasField: true,
      fieldValue: rf?.fightingStyle || '',
      fieldPlaceholder: "Tiro con l'Arco (+2 TxC)...",
      manualRuleId: 'sheet-ranger-stile-combattimento',
      manualRuleTitle: 'Stile di Combattimento',
    },
    {
      id: 'deft-explorer',
      column: 2,
      title: 'Esploratore Esperto',
      badge: '5e',
      description: 'Addestramento nelle terre selvagge e competenze linguistiche.',
      hasField: true,
      fieldLabel: 'Maestria',
      fieldValue: rf?.deftExplorer?.expertiseSkill || '',
      fieldPlaceholder: 'Furtività o Percezione',
      secondaryFieldLabel: 'Lingue Conosciute',
      secondaryFieldValue: rf?.deftExplorer?.languages || '',
      secondaryFieldPlaceholder: 'Elfico, Silvano...',
      manualRuleId: 'sheet-ranger-esploratore-esperto',
      manualRuleTitle: 'Esploratore Esperto',
    },
    {
      id: 'primal-awareness',
      column: 2,
      title: 'Liv. 3 Consapevolezza Primordiale / Sottoclasse',
      badge: 'Sottoclasse',
      description: 'Privilegi di Archetipo / Conclave ai livelli 3, 7, 11 e 15.',
      hasField: true,
      fieldLabel: 'Liv. 3 / Generale',
      fieldValue: rf?.primalAwareness || '',
      fieldPlaceholder: 'Privilegio livello 3...',
      secondaryFieldLabel: 'Liv. 7',
      secondaryFieldValue: rf?.subclassFeatures?.lvl7 || '',
      secondaryFieldPlaceholder: 'Privilegio livello 7...',
      manualRuleId: 'sheet-ranger-consapevolezza-primordiale',
      manualRuleTitle: 'Consapevolezza Primordiale',
    },
    {
      id: 'subclass-high',
      column: 2,
      title: 'Liv. 11 / 15 Sottoclasse',
      badge: 'Archetipo',
      description: 'Capacità avanzate del Conclave del Ranger.',
      hasField: true,
      fieldLabel: 'Liv. 11',
      fieldValue: rf?.subclassFeatures?.lvl11 || '',
      fieldPlaceholder: 'Privilegio livello 11...',
      secondaryFieldLabel: 'Liv. 15',
      secondaryFieldValue: rf?.subclassFeatures?.lvl15 || '',
      secondaryFieldPlaceholder: 'Privilegio livello 15...',
      manualRuleId: 'sheet-ranger-consapevolezza-primordiale',
      manualRuleTitle: 'Consapevolezza Primordiale',
    },
    {
      id: 'extra-attack',
      column: 3,
      title: 'Liv. 5 Attacco Extra',
      badge: '⬟ Azione',
      description: 'Azione di Attacco: puoi eseguire 2 attacchi invece di 1.',
      manualRuleId: 'sheet-ranger-attacco-extra',
      manualRuleTitle: 'Attacco Extra',
    },
    {
      id: 'roving',
      column: 3,
      title: 'Liv. 6 Girovago',
      badge: 'Passivo',
      description: '+3m Velocità, ottieni velocità di Nuotare e Arrampicare pari alla tua velocità.',
      manualRuleId: 'sheet-ranger-girovago',
      manualRuleTitle: 'Girovago',
    },
    {
      id: 'tireless',
      column: 3,
      title: 'Liv. 10 Instancabile',
      badge: '▲ Az. Bonus',
      description: 'Riposo Breve riduce Indebolimento di 1. Ottieni 1d8 + SAG PF Temporanei.',
      hasUses: true,
      usesTotal: rf?.tireless?.total ?? 2,
      usesCurrent: rf?.tireless?.current ?? 2,
      manualRuleId: 'sheet-ranger-instancabile',
      manualRuleTitle: 'Instancabile',
    },
    {
      id: 'nature-veil',
      column: 3,
      title: 'Liv. 14 ▲ Velo della Natura',
      badge: '▲ Az. Bonus',
      description: "Invisibile come Azione Bonus fino all'inizio del tuo prossimo turno.",
      hasUses: true,
      usesTotal: rf?.natureVeil?.total ?? 2,
      usesCurrent: rf?.natureVeil?.current ?? 2,
      manualRuleId: 'sheet-ranger-velo-natura',
      manualRuleTitle: 'Velo della Natura',
    },
    {
      id: 'feral-senses',
      column: 3,
      title: 'Liv. 18 Sensi Ferini',
      badge: 'Passivo',
      description: 'Ottieni Vista Cieca entro 9m/18m e percepisci facilmente creature nascoste.',
      manualRuleId: 'sheet-ranger-sensi-ferini',
      manualRuleTitle: 'Sensi Ferini',
    },
    {
      id: 'foe-slayer',
      column: 3,
      title: 'Liv. 20 Sterminatore di Nemici',
      badge: '5e',
      description: 'Il dado danno bonus del Marchio del Cacciatore diventa 1d10.',
      manualRuleId: 'sheet-ranger-sterminatore',
      manualRuleTitle: 'Sterminatore di Nemici',
    },
  ];
}

export const CLASS_TEMPLATES: ClassTemplate[] = [
  {
    id: 'ranger',
    label: 'Ranger (5e)',
    className: 'RANGER',
    hitDie: 'd10',
    spellcastingAbility: 'SAGGEZZA',
    description: 'Esploratore e cacciatore esperto delle terre selvagge con incantesimi naturali.',
    featuresTitle: 'Privilegi di Classe Ranger 5e',
    savingThrows: { str: true, dex: true, con: false, int: false, wis: false, cha: false },
    armorProf: { light: true, medium: true, heavy: false, shields: true },
    weaponsProf: { simple: true, martial: true },
    buildFeatures: buildRangerDefaultFeatures,
  },
  {
    id: 'custom',
    label: 'Classe Personalizzata (Master)',
    className: 'AVVENTURIERO',
    hitDie: 'd8',
    spellcastingAbility: 'INTELLIGENZA',
    description: 'Modello base personalizzabile dal Master in attesa dei template ufficiali.',
    featuresTitle: 'Privilegi di Classe',
    buildFeatures: () => [
      {
        id: 'custom-feature-1',
        column: 1,
        title: 'Privilegio di Classe (Liv. 1)',
        badge: '5e',
        description: 'Descrivi qui il privilegio iniziale di questa classe.',
        hasField: true,
        fieldValue: '',
        fieldPlaceholder: 'Note o scelta del giocatore...',
      },
      {
        id: 'custom-feature-2',
        column: 2,
        title: 'Capacità / Risorsa di Classe',
        badge: 'Riposo',
        description: 'Capacità con usi limitati o specializzazione.',
        hasUses: true,
        usesTotal: 2,
        usesCurrent: 2,
      },
      {
        id: 'custom-feature-3',
        column: 3,
        title: 'Privilegio di Sottoclasse',
        badge: 'Archetipo',
        description: 'Privilegi sbloccati dalla specializzazione.',
        hasField: true,
        fieldValue: '',
        fieldPlaceholder: 'Dettagli sottoclasse...',
      },
    ],
  },
];

export function materializeClassFeatures(data: RangerSheetData): SheetFeatureItem[] {
  if (Array.isArray(data.classFeatures) && data.classFeatures.length > 0) {
    return data.classFeatures;
  }
  const tplId = data.classTemplateId || 'ranger';
  const tpl = CLASS_TEMPLATES.find((t) => t.id === tplId) || CLASS_TEMPLATES[0];
  return tpl.buildFeatures(data);
}

export function syncRangerFeaturesFromList(
  data: RangerSheetData,
  features: SheetFeatureItem[]
): RangerSheetData {
  const next: RangerSheetData = {
    ...data,
    classFeatures: features,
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
    if (f.id === 'hunter-mark') {
      next.rangerFeatures.hunterMark = {
        total: f.usesTotal ?? next.rangerFeatures.hunterMark.total,
        current: f.usesCurrent ?? next.rangerFeatures.hunterMark.current,
      };
    } else if (f.id === 'weapon-mastery') {
      next.rangerFeatures.weaponMastery.selected = f.fieldValue ?? '';
    } else if (f.id === 'fighting-style') {
      next.rangerFeatures.fightingStyle = f.fieldValue ?? '';
    } else if (f.id === 'deft-explorer') {
      next.rangerFeatures.deftExplorer = {
        expertiseSkill: f.fieldValue ?? '',
        languages: f.secondaryFieldValue ?? '',
      };
    } else if (f.id === 'primal-awareness') {
      next.rangerFeatures.primalAwareness = f.fieldValue ?? '';
      next.rangerFeatures.subclassFeatures.lvl7 = f.secondaryFieldValue ?? '';
    } else if (f.id === 'subclass-high') {
      next.rangerFeatures.subclassFeatures.lvl11 = f.fieldValue ?? '';
      next.rangerFeatures.subclassFeatures.lvl15 = f.secondaryFieldValue ?? '';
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
  const tpl = CLASS_TEMPLATES.find((t) => t.id === templateId) || CLASS_TEMPLATES[0];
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
    },
    classFeaturesTitle: tpl.featuresTitle,
  };
  next.classFeatures = tpl.buildFeatures(next);
  return syncRangerFeaturesFromList(next, next.classFeatures);
}
