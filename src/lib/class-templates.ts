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
  };
  return byId[feature.id] ?? 99;
}

function stripLegacyBadge(badge?: string): string {
  if (!badge) return '';
  return badge.trim().toLowerCase() === '5e' ? '' : badge;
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

export const CLASS_TEMPLATES: ClassTemplate[] = [
  {
    id: 'ranger',
    label: 'Ranger',
    className: 'RANGER',
    hitDie: 'd10',
    spellcastingAbility: 'SAGGEZZA',
    description: 'Esploratore e cacciatore esperto delle terre selvagge con incantesimi naturali.',
    featuresTitle: 'Privilegi di Classe Ranger',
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

const LEGACY_RANGER_TITLES: Record<string, string> = {
  'hunter-mark': 'Nemico Prescelto',
  'weapon-mastery': "Padronanza d'Armi",
  'deft-explorer': 'Esploratore Esperto',
  'primal-awareness': 'Liv. 3 Consapevolezza Primordiale / Sottoclasse',
  'nature-veil': 'Liv. 14 ▲ Velo della Natura',
};

export function materializeClassFeatures(data: RangerSheetData): SheetFeatureItem[] {
  const tplId = data.classTemplateId || 'ranger';
  const tpl = CLASS_TEMPLATES.find((t) => t.id === tplId) || CLASS_TEMPLATES[0];
  const defaults = tpl.buildFeatures(data);

  if (!Array.isArray(data.classFeatures) || data.classFeatures.length === 0) {
    return defaults;
  }

  if (tplId !== 'ranger') {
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
    if (f.id === 'ranger-spells-lvl1') {
      if (typeof f.maxCount === 'number' && !Number.isNaN(f.maxCount)) {
        next.spellcasting.spellsPreparedCount = f.maxCount;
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
