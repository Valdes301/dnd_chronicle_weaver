export interface SheetFeatureItem {
  id: string;
  level?: number;
  column?: 1 | 2 | 3;
  title: string;
  badge?: string;
  description: string;
  unlocked?: boolean;
  hasUses?: boolean;
  usesTotal?: number;
  usesCurrent?: number;
  hasMaxCount?: boolean;
  maxCount?: number;
  maxCountLabel?: string;
  hasField?: boolean;
  fieldLabel?: string;
  fieldValue?: string;
  fieldPlaceholder?: string;
  secondaryFieldLabel?: string;
  secondaryFieldValue?: string;
  secondaryFieldPlaceholder?: string;
  manualRuleId?: string;
  manualRuleTitle?: string;
}

export interface RangerSheetData {
  classTemplateId?: string;
  // --- PAGINA 1: DATI GENERALI, COMBATTIMENTO E PRIVILEGI ---
  header: {
    playerName: string;
    characterName: string;
    background: string;
    alignment: string;
    species: string;
    size: string;
    xp: string;
    className: string; // Precompilato o modificabile dal Master
    specialization: string;
    level: number;
  };

  heroicInspiration: boolean;
  proficiencyBonus: number;
  passivePerception: number;
  speed: string;
  initiative: string;
  armorClass: number;

  stats: {
    strength: number;
    dexterity: number;
    constitution: number;
    intelligence: number;
    wisdom: number;
    charisma: number;
  };

  savingThrows: {
    str: boolean;
    dex: boolean;
    con: boolean;
    int: boolean;
    wis: boolean;
    cha: boolean;
  };

  skills: {
    // Forza
    athletics: { prof: boolean; mastery: boolean };
    // Destrezza
    acrobatics: { prof: boolean; mastery: boolean };
    sleightOfHand: { prof: boolean; mastery: boolean };
    stealth: { prof: boolean; mastery: boolean };
    // Intelligenza
    arcana: { prof: boolean; mastery: boolean };
    history: { prof: boolean; mastery: boolean };
    investigation: { prof: boolean; mastery: boolean };
    nature: { prof: boolean; mastery: boolean };
    religion: { prof: boolean; mastery: boolean };
    // Saggezza
    animalHandling: { prof: boolean; mastery: boolean };
    insight: { prof: boolean; mastery: boolean };
    medicine: { prof: boolean; mastery: boolean };
    perception: { prof: boolean; mastery: boolean };
    survival: { prof: boolean; mastery: boolean };
    // Carisma
    deception: { prof: boolean; mastery: boolean };
    intimidation: { prof: boolean; mastery: boolean };
    performance: { prof: boolean; mastery: boolean };
    persuasion: { prof: boolean; mastery: boolean };
  };

  proficiencies: {
    armor: {
      light: boolean;
      medium: boolean;
      heavy: boolean;
      shields: boolean;
    };
    weapons: {
      simple: boolean;
      martial: boolean;
    };
    tools: string;
  };

  hp: {
    max: number;
    current: number;
    temp: number;
    conditions: string;
  };

  hitDice: {
    total: number;
    spent: number;
    dieType: string; // Precompilato d10 per Ranger, modificabile dal Master
  };

  exhaustionLevel: number; // 0 a 6
  deathSaves: {
    successes: number; // 0-3
    failures: number;  // 0-3
  };

  traitsNotes: string;

  attacks: Array<{
    id: string;
    name: string;
    bonus: string;
    damage: string;
    type: string;
    notes: string;
    backpackItemId?: string;
  }>;

  rangerFeatures: {
    hunterMark: {
      total: number;
      current: number;
    };
    weaponMastery: {
      selected: string;
      max: number;
    };
    fightingStyle: string;
    deftExplorer: {
      expertiseSkill: string;
      languages: string;
    };
    primalAwareness: string;
    expertiseLvl9?: string;
    subclassFeatures: {
      lvl3: string;
      lvl7: string;
      lvl11: string;
      lvl15: string;
    };
    tireless: {
      total: number;
      current: number;
    };
    natureVeil: {
      total: number;
      current: number;
    };
    epicBoon: string;
  };

  classFeaturesTitle?: string;
  classFeatures?: SheetFeatureItem[];

  // --- PAGINA 2: EQUIPAGGIAMENTO & SINTONIE ---
  treasure: {
    cp: number; // Rame (MR)
    sp: number; // Argento (MA)
    ep: number; // Electrum (ME)
    gp: number; // Oro (MO)
    pp: number; // Platino (MP)
  };

  backpack: Array<{
    id: string;
    name: string;
    quantity: number;
    qty?: string | number;
    backpackItemId?: string;
  }>;

  wornEquipment: {
    face: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    head: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    neck: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    back: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    body: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    torso: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    arms: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    hands: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    ringLeft: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    ringRight: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
    ring1?: { name: string; description?: string; desc?: string; attuned?: boolean; backpackItemId?: string };
    ring2?: { name: string; description?: string; desc?: string; attuned?: boolean; backpackItemId?: string };
    feet: { name: string; description: string; desc?: string; attuned: boolean; backpackItemId?: string };
  };

  armors: Array<{
    id: string;
    name: string;
    bonus: string;
    description: string;
  }>;

  armorDetails?: {
    name: string;
    bonus: string;
    desc: string;
    backpackItemId?: string;
  };

  weapons: Array<{
    id: string;
    name: string;
    bonus: string;
    properties: string;
    description: string;
  }>;

  consumables: Array<{
    id: string;
    quantity?: number;
    qty?: string | number;
    name: string;
    description?: string;
    desc?: string;
    charges?: string;
    backpackItemId?: string;
  }>;

  attunements: [boolean, boolean, boolean];
  attunementSlots?: string[];

  // --- PAGINA 3: SCHEDA INCANTESIMI ---
  spellcasting: {
    ability: string; // Precompilato SAGGEZZA, modificabile dal Master
    cantripsKnown: number;
    spellsPreparedCount: number;
    modifierOverride?: number | null;
    spellAttackBonusOverride?: string | null;
    spellSaveDCOverride?: string | null;
    slots: {
      lvl1: { total: number; spent: number };
      lvl2: { total: number; spent: number };
      lvl3: { total: number; spent: number };
      lvl4: { total: number; spent: number };
      lvl5: { total: number; spent: number };
    };
  };

  spellSlots?: {
    [key: string]: { total: number; spent: number };
  };

  spellList: Array<{
    id: string;
    prepared: boolean;
    level: string | number;
    name: string;
    school: string;
    range: string;
    componentsTime?: string;
    componentsLaunch?: string;
    notes: string;
  }>;

  spellsList: Array<{
    id: string;
    prepared: boolean;
    level: string;
    name: string;
    school: string;
    range: string;
    componentsLaunch: string;
    notes: string;
  }>;

  personality?: {
    traits: string;
  };

  // --- PAGINA 4: SCHEDA BACKGROUND & COMPAGNO ANIMALE ---
  appearance: {
    gender: string;
    age: string;
    height: string;
    weight: string;
    skin: string;
    eyes: string;
    hair: string;
    notes: string;
    portraitUrl?: string;
  };

  backstory: string;

  allies: {
    name: string;
    description: string;
    imageUrl?: string;
  };

  enemies: {
    name: string;
    description: string;
    imageUrl?: string;
  };

  companion: {
    name: string;
    size: string;
    type: string;
    hp: { current: number; max: number; temp: number };
    hitDice: { used: number; max: number };
    ac: number;
    initiative: string;
    speed: string;
    stats: {
      str: { val: number; mod: number; save: number };
      dex: { val: number; mod: number; save: number };
      con: { val: number; mod: number; save: number };
      int: { val: number; mod: number; save: number };
      wis: { val: number; mod: number; save: number };
      cha: { val: number; mod: number; save: number };
    };
    senses: string;
    traits: string;
    attacks: Array<{
      id: string;
      attack: string;
      bonus: string;
      damage: string;
      notes: string;
    }>;
  };

  generalNotes: string;
}

export function calcStatMod(val: number): number {
  return Math.floor(((val || 10) - 10) / 2);
}

export function calcProficiencyBonus(level: number): number {
  if (level >= 17) return 6;
  if (level >= 13) return 5;
  if (level >= 9) return 4;
  if (level >= 5) return 3;
  return 2;
}

export function getDefaultRangerSheetData(pc?: Partial<any>): RangerSheetData {
  const lvl = Number(pc?.level) || 1;
  const pb = calcProficiencyBonus(lvl);
  const wisMod = calcStatMod(pc?.wisdom ?? 14);

  return {
    header: {
      playerName: '',
      characterName: pc?.name || '',
      background: pc?.background || '',
      alignment: '',
      species: pc?.race || '',
      size: 'Media',
      xp: pc?.experiencePoints ? String(pc.experiencePoints) : '0',
      className: 'RANGER',
      specialization: pc?.archetype || '',
      level: lvl,
    },
    heroicInspiration: false,
    proficiencyBonus: pb,
    passivePerception: 10 + wisMod + pb,
    speed: '9m',
    initiative: `+${calcStatMod(pc?.dexterity ?? 14)}`,
    armorClass: pc?.armorClass ?? 14,
    stats: {
      strength: pc?.strength ?? 10,
      dexterity: pc?.dexterity ?? 16,
      constitution: pc?.constitution ?? 14,
      intelligence: pc?.intelligence ?? 10,
      wisdom: pc?.wisdom ?? 14,
      charisma: pc?.charisma ?? 10,
    },
    savingThrows: {
      str: true, // Ranger competente in FOR e DES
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
      stealth: { prof: true, mastery: false },
      arcana: { prof: false, mastery: false },
      history: { prof: false, mastery: false },
      investigation: { prof: false, mastery: false },
      nature: { prof: true, mastery: false },
      religion: { prof: false, mastery: false },
      animalHandling: { prof: false, mastery: false },
      insight: { prof: false, mastery: false },
      medicine: { prof: false, mastery: false },
      perception: { prof: true, mastery: false },
      survival: { prof: true, mastery: true }, // Tipica maestria Ranger
      deception: { prof: false, mastery: false },
      intimidation: { prof: false, mastery: false },
      performance: { prof: false, mastery: false },
      persuasion: { prof: false, mastery: false },
    },
    proficiencies: {
      armor: { light: true, medium: true, heavy: false, shields: true },
      weapons: { simple: true, martial: true },
      tools: 'Strumenti da Erborista, Kit da Navigatore',
    },
    hp: {
      max: pc?.hitPoints ?? 12,
      current: pc?.hitPoints ?? 12,
      temp: 0,
      conditions: '',
    },
    hitDice: {
      total: lvl,
      spent: 0,
      dieType: 'd10',
    },
    exhaustionLevel: 0,
    deathSaves: {
      successes: 0,
      failures: 0,
    },
    traitsNotes: pc?.traits || '',
    attacks: [
      {
        id: '1',
        name: 'Arco Lungo',
        bonus: '+5',
        damage: '1d8+3',
        type: 'Perforante',
        notes: 'Gittata 45/180m, Pesante, Due Mani, Proprietà: Lento',
      },
      {
        id: '2',
        name: 'Spada Corta',
        bonus: '+5',
        damage: '1d6+3',
        type: 'Perforante',
        notes: 'Accurata, Leggera, Proprietà: Incalzare',
      },
    ],
    rangerFeatures: {
      hunterMark: {
        total: Math.max(2, pb),
        current: Math.max(2, pb),
      },
      weaponMastery: {
        selected: 'Arco Lungo (Lento), Spada Corta (Incalzare)',
        max: 2,
      },
      fightingStyle: 'Tiro (+2 ai tiri per colpire a distanza)',
      deftExplorer: {
        expertiseSkill: 'Sopravvivenza',
        languages: 'Comune, Elfico, Silvano',
      },
      primalAwareness: '',
      expertiseLvl9: '',
      subclassFeatures: {
        lvl3: '',
        lvl7: '',
        lvl11: '',
        lvl15: '',
      },
      tireless: {
        total: Math.max(1, wisMod),
        current: Math.max(1, wisMod),
      },
      natureVeil: {
        total: Math.max(1, wisMod),
        current: Math.max(1, wisMod),
      },
      epicBoon: '',
    },
    treasure: {
      cp: 0,
      sp: 0,
      ep: 0,
      gp: 15,
      pp: 0,
    },
    backpack: [
      { id: '1', name: 'Zaino da esploratore', quantity: 1 },
      { id: '2', name: 'Sacco a pelo e gavetta', quantity: 1 },
      { id: '3', name: 'Frecce (faretra)', quantity: 20 },
      { id: '4', name: 'Torce', quantity: 5 },
      { id: '5', name: 'Razioni da viaggio (1 giorno)', quantity: 10 },
      { id: '6', name: 'Corda di canapa (15m)', quantity: 1 },
    ],
    wornEquipment: {
      face: { name: '', description: '', attuned: false },
      head: { name: '', description: '', attuned: false },
      neck: { name: '', description: '', attuned: false },
      back: { name: 'Faretra d\'Arco', description: 'Capienza 20 frecce', attuned: false },
      body: { name: 'Giaco di Maglia', description: 'CA 13 + Des (max 2)', attuned: false },
      torso: { name: '', description: '', attuned: false },
      arms: { name: 'Parabraccia di cuoio', description: 'Protezione arciere', attuned: false },
      hands: { name: 'Guanti da tiro', description: '', attuned: false },
      ringLeft: { name: '', description: '', attuned: false },
      ringRight: { name: '', description: '', attuned: false },
      feet: { name: 'Stivali da marcia', description: '', attuned: false },
    },
    armors: [
      { id: '1', name: 'Giaco di Maglia', bonus: '+3', description: 'Armatura Media, max DES +2' },
    ],
    weapons: [
      { id: '1', name: 'Arco Lungo', bonus: '+5', properties: 'Pesante, Due Mani (45/180m)', description: 'Padronanza: Lento' },
      { id: '2', name: 'Spada Corta', bonus: '+5', properties: 'Accurata, Leggera', description: 'Padronanza: Incalzare' },
    ],
    consumables: [
      { id: '1', quantity: 2, name: 'Pozione di Guarigione', description: 'Recupera 2d4+2 PF', charges: '2 usi' },
    ],
    attunements: [false, false, false],
    spellcasting: {
      ability: 'SAGGEZZA',
      cantripsKnown: 0,
      spellsPreparedCount: 2,
      modifierOverride: null,
      spellAttackBonusOverride: null,
      spellSaveDCOverride: null,
      slots: {
        lvl1: { total: 4, spent: 0 },
        lvl2: { total: 3, spent: 0 },
        lvl3: { total: 3, spent: 0 },
        lvl4: { total: 3, spent: 0 },
        lvl5: { total: 2, spent: 0 },
      },
    },
    spellSlots: {
      level1: { total: 4, spent: 0 },
      level2: { total: 3, spent: 0 },
      level3: { total: 3, spent: 0 },
      level4: { total: 3, spent: 0 },
      level5: { total: 2, spent: 0 },
    },
    spellList: [
      {
        id: '1',
        prepared: true,
        level: 1,
        name: 'Marchio del Cacciatore',
        school: 'Divinazione',
        range: '27m',
        componentsTime: 'V / B (Conc. fino a 1 ora)',
        notes: "Precompilato / Nemico Prescelto: infligge 1d6 extra danni all'attacco",
      },
      {
        id: '2',
        prepared: true,
        level: 1,
        name: 'Cura Ferite',
        school: 'Invocazione',
        range: 'Contatto',
        componentsTime: 'V, S / A',
        notes: 'Recupera 2d8 + Mod. Saggezza PF',
      },
    ],
    spellsList: [
      {
        id: '1',
        prepared: true,
        level: '1°',
        name: 'Marchio del Cacciatore',
        school: 'Divinazione',
        range: '27m',
        componentsLaunch: 'V / B (Conc. fino a 1 ora)',
        notes: 'Precompilato / Nemico Prescelto: infligge 1d6 extra danni all\'attacco',
      },
      {
        id: '2',
        prepared: true,
        level: '1°',
        name: 'Cura Ferite',
        school: 'Invocazione',
        range: 'Contatto',
        componentsLaunch: 'V, S / A',
        notes: 'Recupera 2d8 + Mod. Saggezza PF',
      },
    ],
    personality: {
      traits: pc?.traits || '',
    },
    appearance: {
      gender: '',
      age: '',
      height: '',
      weight: '',
      skin: '',
      eyes: '',
      hair: '',
      notes: '',
      portraitUrl: pc?.imageUrl || '',
    },
    backstory: pc?.background || '',
    allies: {
      name: '',
      description: '',
      imageUrl: '',
    },
    enemies: {
      name: '',
      description: '',
      imageUrl: '',
    },
    companion: {
      name: 'Lupo della Foresta',
      size: 'Media',
      type: 'Bestia',
      hp: { current: 11, max: 11, temp: 0 },
      hitDice: { used: 0, max: 2 },
      ac: 13,
      initiative: '+2',
      speed: '12m',
      stats: {
        str: { val: 12, mod: 1, save: 1 },
        dex: { val: 15, mod: 2, save: 2 },
        con: { val: 12, mod: 1, save: 1 },
        int: { val: 3, mod: -4, save: -4 },
        wis: { val: 12, mod: 1, save: 1 },
        cha: { val: 6, mod: -2, save: -2 },
      },
      senses: 'Olfatto e Udito Acuto, Scurovisione',
      traits: 'Tattiche di Branco: Vantaggio ai tiri per colpire se un alleato è adiacente al bersaglio.',
      attacks: [
        {
          id: '1',
          attack: 'Morso',
          bonus: '+4',
          damage: '2d4+2',
          notes: 'Perforante. TS Forza CD 11 o cade a terra prono.',
        },
      ],
    },
    generalNotes: '',
  };
}
