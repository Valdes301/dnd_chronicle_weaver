export interface SpellPrepSubclassBonus {
  label: string;
  bonusLeveled: number;
  bonusCantrips: number;
  note: string;
}

export interface SpellPreparationLimits {
  classId: string;
  classLabel: string;
  level: number;
  specialization: string;
  isSpellcaster: boolean;
  isThirdCasterSubclass: boolean;
  requiresSubclassForCasting: boolean;
  baseMaxPrepared: number;
  baseMaxCantrips: number;
  alwaysPreparedClassBonus: number;
  alwaysPreparedClassNote: string | null;
  subclassBonus: SpellPrepSubclassBonus | null;
  formulaNote: string;
}

const FULL_CASTER_PREPARED: Record<number, number> = {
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

const SORCERER_PREPARED: Record<number, number> = {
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

const HALF_CASTER_PREPARED: Record<number, number> = {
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

const WARLOCK_PREPARED: Record<number, number> = {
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

const THIRD_CASTER_PREPARED: Record<number, number> = {
  1: 0,
  2: 0,
  3: 3,
  4: 4,
  5: 4,
  6: 4,
  7: 5,
  8: 6,
  9: 6,
  10: 7,
  11: 8,
  12: 8,
  13: 9,
  14: 10,
  15: 10,
  16: 11,
  17: 11,
  18: 11,
  19: 12,
  20: 13,
};

function clampLevel(raw: number): number {
  const n = Math.floor(Number(raw) || 1);
  return Math.max(1, Math.min(20, n));
}

function normText(raw?: string | null): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function matchesAny(haystack: string, needles: string[]): boolean {
  if (!haystack) return false;
  return needles.some((needle) => haystack.includes(needle));
}

function getTierBonus(
  level: number,
  tiers: Array<{ minLevel: number; count: number }>
): number {
  let best = 0;
  for (const tier of tiers) {
    if (level >= tier.minLevel && tier.count > best) {
      best = tier.count;
    }
  }
  return best;
}

const STANDARD_CASTER_SUBCLASS_TIERS = [
  { minLevel: 3, count: 4 },
  { minLevel: 5, count: 6 },
  { minLevel: 7, count: 8 },
  { minLevel: 9, count: 10 },
];

const HALF_CASTER_OATH_TIERS = [
  { minLevel: 3, count: 2 },
  { minLevel: 5, count: 4 },
  { minLevel: 9, count: 6 },
  { minLevel: 13, count: 8 },
  { minLevel: 17, count: 10 },
];

const RANGER_CONCLAVE_TIERS = [
  { minLevel: 3, count: 1 },
  { minLevel: 5, count: 2 },
  { minLevel: 9, count: 3 },
  { minLevel: 13, count: 4 },
  { minLevel: 17, count: 5 },
];

const LAND_MOON_DRUID_TIERS = [
  { minLevel: 3, count: 3 },
  { minLevel: 5, count: 4 },
  { minLevel: 7, count: 5 },
  { minLevel: 9, count: 6 },
];

function resolveClericDomainBonus(
  specNorm: string,
  specRaw: string,
  level: number
): SpellPrepSubclassBonus | null {
  if (!specNorm) return null;
  const knownDomains: Array<{ label: string; keys: string[] }> = [
    { label: 'Dominio della Vita', keys: ['vita', 'life'] },
    { label: 'Dominio della Luce', keys: ['luce', 'light'] },
    { label: 'Dominio della Guerra', keys: ['guerra', 'war'] },
    { label: "Dominio dell'Inganno", keys: ['inganno', 'trickery'] },
    { label: 'Dominio della Tempesta', keys: ['tempesta', 'tempest'] },
    { label: 'Dominio della Natura', keys: ['natura', 'nature'] },
    { label: 'Dominio della Conoscenza', keys: ['conoscenza', 'knowledge'] },
    { label: 'Dominio della Tomba', keys: ['tomba', 'grave'] },
    { label: 'Dominio della Forgia', keys: ['forgia', 'forge'] },
    { label: "Dominio dell'Ordine", keys: ['ordine', 'order'] },
    { label: 'Dominio della Pace', keys: ['pace', 'peace'] },
    { label: 'Dominio del Crepuscolo', keys: ['crepuscolo', 'twilight'] },
    { label: 'Dominio Arcano', keys: ['arcano', 'arcana'] },
    { label: 'Dominio della Morte', keys: ['morte', 'death'] },
  ];
  const found = knownDomains.find((d) => matchesAny(specNorm, d.keys));
  const label = found?.label || `Dominio (${specRaw.trim()})`;
  const bonusLeveled = getTierBonus(level, STANDARD_CASTER_SUBCLASS_TIERS);
  if (bonusLeveled <= 0) {
    return {
      label,
      bonusLeveled: 0,
      bonusCantrips: 0,
      note: `${label}: concede incantesimi sempre preparati a partire dal 3° livello.`,
    };
  }
  return {
    label,
    bonusLeveled,
    bonusCantrips: 0,
    note: `${label}: +${bonusLeveled} incantesimi di Dominio sempre preparati (non contano nel limite).`,
  };
}

function resolveDruidCircleBonus(
  specNorm: string,
  specRaw: string,
  level: number
): SpellPrepSubclassBonus | null {
  if (!specNorm) return null;
  if (matchesAny(specNorm, ['terra', 'land'])) {
    const bonusLeveled = getTierBonus(level, LAND_MOON_DRUID_TIERS);
    return {
      label: 'Circolo della Terra',
      bonusLeveled,
      bonusCantrips: level >= 3 ? 1 : 0,
      note:
        level >= 3
          ? `Circolo della Terra: +${bonusLeveled} incantesimi e +1 trucchetto sempre preparati (non contano nel limite).`
          : 'Circolo della Terra: concede incantesimi bonus sempre preparati dal 3° livello.',
    };
  }
  if (matchesAny(specNorm, ['luna', 'moon'])) {
    const bonusLeveled = getTierBonus(level, LAND_MOON_DRUID_TIERS);
    return {
      label: 'Circolo della Luna',
      bonusLeveled,
      bonusCantrips: level >= 3 ? 1 : 0,
      note:
        level >= 3
          ? `Circolo della Luna: +${bonusLeveled} incantesimi e +1 trucchetto sempre preparati (non contano nel limite).`
          : 'Circolo della Luna: concede incantesimi bonus sempre preparati dal 3° livello.',
    };
  }
  if (matchesAny(specNorm, ['mare', 'sea'])) {
    const bonusLeveled = getTierBonus(level, STANDARD_CASTER_SUBCLASS_TIERS);
    return {
      label: 'Circolo del Mare',
      bonusLeveled,
      bonusCantrips: level >= 3 ? 1 : 0,
      note:
        level >= 3
          ? `Circolo del Mare: +${bonusLeveled} incantesimi e +1 trucchetto sempre preparati (non contano nel limite).`
          : 'Circolo del Mare: concede incantesimi bonus sempre preparati dal 3° livello.',
    };
  }
  if (matchesAny(specNorm, ['stelle', 'stars'])) {
    return {
      label: 'Circolo delle Stelle',
      bonusLeveled: level >= 3 ? 1 : 0,
      bonusCantrips: level >= 3 ? 1 : 0,
      note:
        level >= 3
          ? 'Circolo delle Stelle: +1 incantesimo (Dardo Guidato) e +1 trucchetto (Guida) sempre preparati.'
          : 'Circolo delle Stelle: concede incantesimi bonus dal 3° livello.',
    };
  }
  if (matchesAny(specNorm, ['spore', 'spores', 'fuoco', 'wildfire', 'incendio'])) {
    const label = matchesAny(specNorm, ['spore', 'spores'])
      ? 'Circolo delle Spore'
      : 'Circolo del Fuoco Selvaggio';
    const bonusLeveled = getTierBonus(level, STANDARD_CASTER_SUBCLASS_TIERS);
    return {
      label,
      bonusLeveled,
      bonusCantrips: level >= 3 ? 1 : 0,
      note:
        level >= 3
          ? `${label}: +${bonusLeveled} incantesimi di Circolo sempre preparati (non contano nel limite).`
          : `${label}: concede incantesimi bonus dal 3° livello.`,
    };
  }
  return {
    label: specRaw.trim(),
    bonusLeveled: 0,
    bonusCantrips: 0,
    note: `Specializzazione "${specRaw.trim()}": eventuali incantesimi concessi sempre preparati vanno segnati con la stella (★).`,
  };
}

function resolvePaladinOathBonus(
  specNorm: string,
  specRaw: string,
  level: number
): SpellPrepSubclassBonus | null {
  if (!specNorm) return null;
  const knownOaths: Array<{ label: string; keys: string[] }> = [
    { label: 'Giuramento di Devozione', keys: ['devozione', 'devotion'] },
    { label: 'Giuramento di Gloria', keys: ['gloria', 'glory'] },
    { label: 'Giuramento degli Antichi', keys: ['antichi', 'ancients'] },
    { label: 'Giuramento di Vendetta', keys: ['vendetta', 'vengeance'] },
    { label: 'Giuramento di Conquista', keys: ['conquista', 'conquest'] },
    { label: 'Giuramento della Corona', keys: ['corona', 'crown'] },
    { label: 'Giuramento di Redenzione', keys: ['redenzione', 'redemption'] },
    { label: 'Giuramento dei Custodi', keys: ['custodi', 'watchers'] },
    { label: 'Infrangi-Giuramento', keys: ['infrangi', 'oathbreaker'] },
  ];
  const found = knownOaths.find((o) => matchesAny(specNorm, o.keys));
  const label = found?.label || `Giuramento (${specRaw.trim()})`;
  const bonusLeveled = getTierBonus(level, HALF_CASTER_OATH_TIERS);
  return {
    label,
    bonusLeveled,
    bonusCantrips: 0,
    note:
      bonusLeveled > 0
        ? `${label}: +${bonusLeveled} incantesimi di Giuramento sempre preparati (non contano nel limite).`
        : `${label}: concede incantesimi sempre preparati a partire dal 3° livello.`,
  };
}

function resolveRangerSubclassBonus(
  specNorm: string,
  specRaw: string,
  level: number
): SpellPrepSubclassBonus | null {
  if (!specNorm) return null;
  if (
    matchesAny(specNorm, [
      'signore delle bestie',
      'beast master',
      'bestie',
      'cacciatore',
      'hunter',
    ]) &&
    !matchesAny(specNorm, ['mostri', 'monster'])
  ) {
    const label = matchesAny(specNorm, ['bestie', 'beast'])
      ? 'Signore delle Bestie'
      : 'Cacciatore';
    return {
      label,
      bonusLeveled: 0,
      bonusCantrips: 0,
      note: `${label}: nessun incantesimo bonus aggiuntivo dalla sottoclasse (solo Marchio del Cacciatore da Nemico Prescelto).`,
    };
  }

  const spellGranting: Array<{ label: string; keys: string[] }> = [
    { label: 'Viandante Fatato', keys: ['fatato', 'fey wanderer', 'fey'] },
    { label: 'Predatore delle Tenebre', keys: ['tenebre', 'gloom stalker', 'gloom', 'oscurita'] },
    { label: 'Guardiano dello Sciame', keys: ['sciame', 'swarmkeeper', 'swarm'] },
    { label: "Viandante dell'Orizzonte", keys: ['orizzonte', 'horizon walker', 'horizon'] },
    { label: 'Cacciatore di Mostri', keys: ['mostri', 'monster slayer', 'monster'] },
  ];
  const found = spellGranting.find((s) => matchesAny(specNorm, s.keys));
  if (found) {
    const bonusLeveled = getTierBonus(level, RANGER_CONCLAVE_TIERS);
    return {
      label: found.label,
      bonusLeveled,
      bonusCantrips: 0,
      note:
        bonusLeveled > 0
          ? `${found.label}: +${bonusLeveled} incantesimi di sottoclasse sempre preparati (non contano nel limite).`
          : `${found.label}: concede incantesimi bonus di sottoclasse dal 3° livello.`,
    };
  }
  return {
    label: specRaw.trim(),
    bonusLeveled: 0,
    bonusCantrips: 0,
    note: `Specializzazione "${specRaw.trim()}": eventuali magie di sottoclasse sempre preparate vanno segnate con la stella (★).`,
  };
}

function resolveWarlockPatronBonus(
  specNorm: string,
  specRaw: string,
  level: number
): SpellPrepSubclassBonus | null {
  if (!specNorm) return null;
  const knownPatrons: Array<{ label: string; keys: string[] }> = [
    { label: 'Patrono Archifata', keys: ['archifata', 'archfey', 'fata', 'fey'] },
    { label: 'Patrono Celestiale', keys: ['celestiale', 'celestial'] },
    { label: 'Patrono Immondo', keys: ['immondo', 'fiend', 'diavolo', 'demone'] },
    { label: 'Patrono Grande Antico', keys: ['grande antico', 'great old one', 'antico'] },
    { label: 'Patrono Lama del Patto', keys: ['lama', 'hexblade'] },
    { label: 'Patrono Non Morto', keys: ['non morto', 'undead', 'undying'] },
    { label: 'Patrono Genio', keys: ['genio', 'genie'] },
    { label: 'Patrono degli Abissi', keys: ['abissi', 'profondo', 'fathomless'] },
  ];
  const found = knownPatrons.find((p) => matchesAny(specNorm, p.keys));
  const label = found?.label || `Patrono (${specRaw.trim()})`;
  const bonusLeveled = getTierBonus(level, STANDARD_CASTER_SUBCLASS_TIERS);
  return {
    label,
    bonusLeveled,
    bonusCantrips: 0,
    note:
      bonusLeveled > 0
        ? `${label}: +${bonusLeveled} incantesimi di Patrono sempre preparati (non contano nel limite).`
        : `${label}: concede incantesimi di Patrono sempre preparati dal 3° livello.`,
  };
}

function resolveSorcererOriginBonus(
  specNorm: string,
  specRaw: string,
  level: number
): SpellPrepSubclassBonus | null {
  if (!specNorm) return null;
  if (matchesAny(specNorm, ['aberrante', 'aberrant'])) {
    const bonusLeveled = getTierBonus(level, STANDARD_CASTER_SUBCLASS_TIERS);
    return {
      label: 'Stregoneria Aberrante',
      bonusLeveled,
      bonusCantrips: level >= 3 ? 1 : 0,
      note:
        level >= 3
          ? `Stregoneria Aberrante: +${bonusLeveled} incantesimi psionici e +1 trucchetto sempre preparati.`
          : 'Stregoneria Aberrante: concede incantesimi bonus dal 3° livello.',
    };
  }
  if (matchesAny(specNorm, ['meccanica', 'clockwork', 'orologio'])) {
    const bonusLeveled = getTierBonus(level, STANDARD_CASTER_SUBCLASS_TIERS);
    return {
      label: 'Stregoneria Meccanica',
      bonusLeveled,
      bonusCantrips: 0,
      note:
        level >= 3
          ? `Stregoneria Meccanica: +${bonusLeveled} incantesimi sempre preparati (non contano nel limite).`
          : 'Stregoneria Meccanica: concede incantesimi bonus dal 3° livello.',
    };
  }
  if (matchesAny(specNorm, ['draconica', 'draconic', 'drago'])) {
    const bonusLeveled = getTierBonus(level, [
      { minLevel: 3, count: 2 },
      { minLevel: 5, count: 4 },
      { minLevel: 7, count: 6 },
      { minLevel: 9, count: 8 },
    ]);
    return {
      label: 'Stregoneria Draconica',
      bonusLeveled,
      bonusCantrips: 0,
      note:
        level >= 3
          ? `Stregoneria Draconica: +${bonusLeveled} incantesimi draconici sempre preparati (non contano nel limite).`
          : 'Stregoneria Draconica: concede incantesimi bonus dal 3° livello.',
    };
  }
  if (matchesAny(specNorm, ['selvaggia', 'wild magic', 'caos'])) {
    return {
      label: 'Magia Selvaggia',
      bonusLeveled: 0,
      bonusCantrips: 0,
      note: 'Magia Selvaggia: nessun incantesimo bonus aggiuntivo oltre al limite di classe.',
    };
  }
  if (matchesAny(specNorm, ['divina', 'divine soul'])) {
    return {
      label: 'Anima Divina',
      bonusLeveled: 1,
      bonusCantrips: 0,
      note: 'Anima Divina: +1 incantesimo di affinità divina sempre preparato.',
    };
  }
  return {
    label: specRaw.trim(),
    bonusLeveled: 0,
    bonusCantrips: 0,
    note: `Origine "${specRaw.trim()}": eventuali magie bonus sempre preparate vanno segnate con la stella (★).`,
  };
}

function resolveBardCollegeBonus(
  specNorm: string,
  specRaw: string,
  level: number
): SpellPrepSubclassBonus | null {
  if (!specNorm) return null;
  if (matchesAny(specNorm, ['fascino', 'glamour'])) {
    return {
      label: 'Collegio del Fascino',
      bonusLeveled: level >= 3 ? 2 : 0,
      bonusCantrips: 0,
      note:
        level >= 3
          ? 'Collegio del Fascino: +2 incantesimi sempre preparati (Charme su Persone, Immagine Speculare).'
          : 'Collegio del Fascino: concede 2 incantesimi sempre preparati dal 3° livello.',
    };
  }
  if (matchesAny(specNorm, ['sapienza', 'lore'])) {
    return {
      label: 'Collegio della Sapienza',
      bonusLeveled: level >= 6 ? 2 : 0,
      bonusCantrips: 0,
      note:
        level >= 6
          ? 'Collegio della Sapienza: +2 incantesimi da Scoperte Magiche (non contano nel limite base).'
          : 'Collegio della Sapienza: ottiene 2 Scoperte Magiche dal 6° livello.',
    };
  }
  return {
    label: specRaw.trim(),
    bonusLeveled: 0,
    bonusCantrips: 0,
    note: `Collegio "${specRaw.trim()}": eventuali incantesimi extra di sottoclasse vanno segnati con la stella (★).`,
  };
}

export function isThirdCasterSpecialization(
  classId: string,
  specialization?: string | null
): boolean {
  const spec = normText(specialization);
  if (!spec) return false;
  if (classId === 'fighter') {
    return matchesAny(spec, ['cavaliere mistico', 'mistico', 'eldritch knight', 'eldritch']);
  }
  if (classId === 'rogue') {
    return matchesAny(spec, ['mistificatore', 'arcane trickster', 'trickster']);
  }
  return false;
}

export function calculateSpellPreparationLimits(params: {
  classId?: string | null;
  classLabel?: string | null;
  level: number;
  specialization?: string | null;
}): SpellPreparationLimits {
  const classId = normText(params.classId) || 'custom';
  const classLabel = (params.classLabel || params.classId || 'Personaggio').trim();
  const level = clampLevel(params.level);
  const specRaw = (params.specialization || '').trim();
  const specNorm = normText(specRaw);

  if (classId === 'bard') {
    const baseMaxPrepared = FULL_CASTER_PREPARED[level] ?? 4;
    const baseMaxCantrips = level >= 10 ? 4 : level >= 4 ? 3 : 2;
    return {
      classId,
      classLabel,
      level,
      specialization: specRaw,
      isSpellcaster: true,
      isThirdCasterSubclass: false,
      requiresSubclassForCasting: false,
      baseMaxPrepared,
      baseMaxCantrips,
      alwaysPreparedClassBonus: 0,
      alwaysPreparedClassNote: null,
      subclassBonus: resolveBardCollegeBonus(specNorm, specRaw, level),
      formulaNote: `Tabella D&D 5e (2024) Bardo Liv. ${level}: max ${baseMaxPrepared} magie preparate e ${baseMaxCantrips} trucchetti.`,
    };
  }

  if (classId === 'cleric') {
    const baseMaxPrepared = FULL_CASTER_PREPARED[level] ?? 4;
    const baseMaxCantrips = level >= 10 ? 5 : level >= 4 ? 4 : 3;
    return {
      classId,
      classLabel,
      level,
      specialization: specRaw,
      isSpellcaster: true,
      isThirdCasterSubclass: false,
      requiresSubclassForCasting: false,
      baseMaxPrepared,
      baseMaxCantrips,
      alwaysPreparedClassBonus: 0,
      alwaysPreparedClassNote: null,
      subclassBonus: resolveClericDomainBonus(specNorm, specRaw, level),
      formulaNote: `Tabella D&D 5e (2024) Chierico Liv. ${level}: max ${baseMaxPrepared} magie preparate e ${baseMaxCantrips} trucchetti.`,
    };
  }

  if (classId === 'druid') {
    const baseMaxPrepared = FULL_CASTER_PREPARED[level] ?? 4;
    const baseMaxCantrips = level >= 10 ? 4 : level >= 4 ? 3 : 2;
    return {
      classId,
      classLabel,
      level,
      specialization: specRaw,
      isSpellcaster: true,
      isThirdCasterSubclass: false,
      requiresSubclassForCasting: false,
      baseMaxPrepared,
      baseMaxCantrips,
      alwaysPreparedClassBonus: 0,
      alwaysPreparedClassNote: null,
      subclassBonus: resolveDruidCircleBonus(specNorm, specRaw, level),
      formulaNote: `Tabella D&D 5e (2024) Druido Liv. ${level}: max ${baseMaxPrepared} magie preparate e ${baseMaxCantrips} trucchetti.`,
    };
  }

  if (classId === 'wizard') {
    const baseMaxPrepared = FULL_CASTER_PREPARED[level] ?? 4;
    const baseMaxCantrips = level >= 10 ? 5 : level >= 4 ? 4 : 3;
    return {
      classId,
      classLabel,
      level,
      specialization: specRaw,
      isSpellcaster: true,
      isThirdCasterSubclass: false,
      requiresSubclassForCasting: false,
      baseMaxPrepared,
      baseMaxCantrips,
      alwaysPreparedClassBonus: 0,
      alwaysPreparedClassNote: null,
      subclassBonus: specRaw
        ? {
            label: specRaw,
            bonusLeveled: 0,
            bonusCantrips: 0,
            note: `Tradizione "${specRaw}": aggiunge incantesimi al libro, non al limite preparabili base.`,
          }
        : null,
      formulaNote: `Tabella D&D 5e (2024) Mago Liv. ${level}: max ${baseMaxPrepared} magie preparate dal grimorio e ${baseMaxCantrips} trucchetti.`,
    };
  }

  if (classId === 'sorcerer') {
    const baseMaxPrepared = SORCERER_PREPARED[level] ?? 2;
    const baseMaxCantrips = level >= 10 ? 6 : level >= 4 ? 5 : 4;
    return {
      classId,
      classLabel,
      level,
      specialization: specRaw,
      isSpellcaster: true,
      isThirdCasterSubclass: false,
      requiresSubclassForCasting: false,
      baseMaxPrepared,
      baseMaxCantrips,
      alwaysPreparedClassBonus: 0,
      alwaysPreparedClassNote: null,
      subclassBonus: resolveSorcererOriginBonus(specNorm, specRaw, level),
      formulaNote: `Tabella D&D 5e (2024) Stregone Liv. ${level}: max ${baseMaxPrepared} magie preparate e ${baseMaxCantrips} trucchetti.`,
    };
  }

  if (classId === 'warlock') {
    const baseMaxPrepared = WARLOCK_PREPARED[level] ?? 2;
    const baseMaxCantrips = level >= 10 ? 4 : level >= 4 ? 3 : 2;
    return {
      classId,
      classLabel,
      level,
      specialization: specRaw,
      isSpellcaster: true,
      isThirdCasterSubclass: false,
      requiresSubclassForCasting: false,
      baseMaxPrepared,
      baseMaxCantrips,
      alwaysPreparedClassBonus: 0,
      alwaysPreparedClassNote: null,
      subclassBonus: resolveWarlockPatronBonus(specNorm, specRaw, level),
      formulaNote: `Tabella D&D 5e (2024) Warlock Liv. ${level}: max ${baseMaxPrepared} magie preparate (esclusi Arcanum Mistico) e ${baseMaxCantrips} trucchetti.`,
    };
  }

  if (classId === 'paladin') {
    const baseMaxPrepared = HALF_CASTER_PREPARED[level] ?? 2;
    const alwaysPreparedClassBonus = level >= 5 ? 1 : 0;
    return {
      classId,
      classLabel,
      level,
      specialization: specRaw,
      isSpellcaster: true,
      isThirdCasterSubclass: false,
      requiresSubclassForCasting: false,
      baseMaxPrepared,
      baseMaxCantrips: 0,
      alwaysPreparedClassBonus,
      alwaysPreparedClassNote:
        alwaysPreparedClassBonus > 0
          ? '+1 Trova Destriero (sempre preparato dal 5° livello)'
          : null,
      subclassBonus: resolvePaladinOathBonus(specNorm, specRaw, level),
      formulaNote: `Tabella D&D 5e (2024) Paladino Liv. ${level}: max ${baseMaxPrepared} magie preparate base.`,
    };
  }

  if (classId === 'ranger') {
    const baseMaxPrepared = HALF_CASTER_PREPARED[level] ?? 2;
    const alwaysPreparedClassBonus = 1; // Marchio del Cacciatore (Nemico Prescelto)
    return {
      classId,
      classLabel,
      level,
      specialization: specRaw,
      isSpellcaster: true,
      isThirdCasterSubclass: false,
      requiresSubclassForCasting: false,
      baseMaxPrepared,
      baseMaxCantrips: 0,
      alwaysPreparedClassBonus,
      alwaysPreparedClassNote: '+1 Marchio del Cacciatore (Nemico Prescelto, sempre preparato)',
      subclassBonus: resolveRangerSubclassBonus(specNorm, specRaw, level),
      formulaNote: `Tabella D&D 5e (2024) Ranger Liv. ${level}: max ${baseMaxPrepared} magie preparate base (più quelle sempre preparate).`,
    };
  }

  if (classId === 'fighter' || classId === 'rogue') {
    const isThird = isThirdCasterSpecialization(classId, specRaw);
    if (isThird) {
      const baseMaxPrepared = THIRD_CASTER_PREPARED[level] ?? 0;
      const baseMaxCantrips =
        level < 3
          ? 0
          : classId === 'rogue'
            ? level >= 10
              ? 4
              : 3
            : level >= 10
              ? 3
              : 2;
      const subName = classId === 'fighter' ? 'Cavaliere Mistico' : 'Mistificatore Arcano';
      return {
        classId,
        classLabel,
        level,
        specialization: specRaw,
        isSpellcaster: level >= 3,
        isThirdCasterSubclass: true,
        requiresSubclassForCasting: true,
        baseMaxPrepared,
        baseMaxCantrips,
        alwaysPreparedClassBonus: 0,
        alwaysPreparedClassNote: null,
        subclassBonus: {
          label: subName,
          bonusLeveled: 0,
          bonusCantrips: 0,
          note:
            level >= 3
              ? `${subName}: incantatore 1/3 — max ${baseMaxPrepared} magie e ${baseMaxCantrips} trucchetti al Liv. ${level}.`
              : `${subName}: sblocca il lancio di incantesimi dal 3° livello.`,
        },
        formulaNote: `Tabella D&D 5e (2024) ${subName} Liv. ${level}: max ${baseMaxPrepared} magie preparate e ${baseMaxCantrips} trucchetti.`,
      };
    }
    return {
      classId,
      classLabel,
      level,
      specialization: specRaw,
      isSpellcaster: false,
      isThirdCasterSubclass: false,
      requiresSubclassForCasting: true,
      baseMaxPrepared: 0,
      baseMaxCantrips: 0,
      alwaysPreparedClassBonus: 0,
      alwaysPreparedClassNote: null,
      subclassBonus: null,
      formulaNote:
        classId === 'fighter'
          ? 'Nessun incantesimo di classe (seleziona "Cavaliere Mistico" come specializzazione per attivare il limite 1/3 incantatore).'
          : 'Nessun incantesimo di classe (seleziona "Mistificatore Arcano" come specializzazione per attivare il limite 1/3 incantatore).',
    };
  }

  return {
    classId,
    classLabel,
    level,
    specialization: specRaw,
    isSpellcaster: classId === 'custom',
    isThirdCasterSubclass: false,
    requiresSubclassForCasting: false,
    baseMaxPrepared: 0,
    baseMaxCantrips: 0,
    alwaysPreparedClassBonus: 0,
    alwaysPreparedClassNote: null,
    subclassBonus: null,
    formulaNote:
      classId === 'custom'
        ? 'Classe personalizzata: imposta un limite manuale di magie preparate se necessario.'
        : 'Classe senza incantesimi di base. Eventuali magie razziali/da talento possono essere segnate con la stella (★).',
  };
}
