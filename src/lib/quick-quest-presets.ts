import type {
  QuickQuestDuration,
  QuickQuestInput,
  QuickQuestOutput,
  QuickQuestTone,
  QuickQuestTruthMode,
} from './quest-types';

export interface QuickQuestSituationOption {
  id: string;
  label: string;
  shortDesc: string;
  sampleHooks: string[];
}

export const QUICK_QUEST_SITUATIONS: QuickQuestSituationOption[] = [
  {
    id: 'citta',
    label: 'Città',
    shortDesc: 'Quartieri, gilde, mercati e vicoli',
    sampleHooks: [
      'Una guardia chiede aiuto in segreto per uno scambio al mercato notturno',
      'Le campane della torre suonano tre volte all’improvviso e le porte si chiudono',
      'Un messaggero ferito affida ai PG un pacco sigillato prima di sparire nella folla',
    ],
  },
  {
    id: 'villaggio',
    label: 'Villaggio / Borgo',
    shortDesc: 'Comunità rurali, superstizioni e confini',
    sampleHooks: [
      'I pozzi del borgo hanno iniziato a emettere un debole bagliore azzurro di notte',
      'Il fabbro e il sacerdote si accusano a vicenda della scomparsa del bestiame',
      'Ogni mattina compaiono nuovi segni intagliati sulle porte delle case più vecchie',
    ],
  },
  {
    id: 'taverna',
    label: 'Taverna / Locanda',
    shortDesc: 'Dicerie, risse, incontri al bancone',
    sampleHooks: [
      'Uno sconosciuto paga un giro a tutti per poter chiedere un favore pericoloso',
      'Due mercenari riconoscono un oggetto nello zaino di un PG e si alzano',
      'L’oste chiude a chiave la porta di ingresso quando scende la nebbia fuori',
    ],
  },
  {
    id: 'porto',
    label: 'Porto / Costa',
    shortDesc: 'Moli, contrabbando e maree',
    sampleHooks: [
      'Una nave senza bandiera attracca all’alba ma nessuno scende a terra',
      'Un carico di reliquie viene scaricato di nascosto dietro al magazzino del sale',
      'La marea bassa rivela l’ingresso di una grotta con una lanterna ancora accesa',
    ],
  },
  {
    id: 'corte',
    label: 'Corte / Castello',
    shortDesc: 'Nobili, protocollo e intrighi',
    sampleHooks: [
      'Un invitato al banchetto viene avvelenato prima del brindisi ufficiale',
      'Una dama di corte consegna un biglietto con un sigillo spezzato',
      'Un ritratto di famiglia nella galleria è stato sostituito con un messaggio cifrato',
    ],
  },
  {
    id: 'mare',
    label: 'Viaggio per Mare',
    shortDesc: 'Navi, bonaccia, scogliere e isole',
    sampleHooks: [
      'Una fitta nebbia porta una campana che suona come se provenisse da sott’acqua',
      'La bussola inizia a ruotare e l’equipaggio minaccia l’ammutinamento',
      'Un naufrago legato a un relitto chiede aiuto ma nasconde una ferita innaturale',
    ],
  },
  {
    id: 'foresta',
    label: 'Foresta / Giungla',
    shortDesc: 'Sentieri antichi, radure e predatori',
    sampleHooks: [
      'Tutti i suoni del bosco si interrompono all’improvviso lungo il sentiero',
      'Un accampamento ancora caldo è stato abbandonato in tutta fretta',
      'Un cervo bianco ferito da una freccia runica fissa i PG senza fuggire',
    ],
  },
  {
    id: 'montagna',
    label: 'Montagne / Passi',
    shortDesc: 'Valichi, caverne, freddo e miniere',
    sampleHooks: [
      'Una valanga scopre l’arco di pietra di un santuario dimenticato',
      'Fumo nero sale da un rifugio abbandonato sul sentiero del passo',
      'Eco di canti metallici risuona dalla parete di roccia prima del tramonto',
    ],
  },
  {
    id: 'deserto',
    label: 'Deserto / Rovine',
    shortDesc: 'Dune, oasi, templi sepolti e tempeste',
    sampleHooks: [
      'Una tempesta di sabbia rivela la sommità di un obelisco con incisioni fresche',
      'L’acqua dell’oasi è scomparsa e attorno ci sono impronte umane verso il nulla',
      'Una carovana ferma offre acqua in cambio della scorta fino alla prossima duna',
    ],
  },
  {
    id: 'palude',
    label: 'Palude / Acquitrini',
    shortDesc: 'Nebbie, passerelle e culti nascosti',
    sampleHooks: [
      'Lanterne verdastre guidano i PG fuori dal sentiero sicuro tra le mangrovie',
      'Una barca vuota scivola verso il gruppo con una campana avvolta in stracci',
      'Una vecchia capanna su palafitte espone una bandiera di tregua appena issata',
    ],
  },
  {
    id: 'strada',
    label: 'Strada / Carovana',
    shortDesc: 'Imboscate, ponti e stazioni di posta',
    sampleHooks: [
      'Un carro rovesciato blocca il ponte ma le tracce mostrano un’esca ben preparata',
      'Una pattuglia chiede un pedaggio insolito e ispeziona solo i cavalli',
      'Un pellegrino avverte i PG che la prossima locanda ha cambiato gestione stanotte',
    ],
  },
  {
    id: 'sottosuolo',
    label: 'Sottosuolo / Dungeon',
    shortDesc: 'Gallerie, cripte e miniere profonde',
    sampleHooks: [
      'Un muro crollato apre una galleria dove qualcuno ha appena spento delle torce',
      'Si odono colpi ritmici provenire da dietro una porta di ferro sigillata',
      'Un diario fresco giace vicino a un bivio marcato con tre simboli diversi',
    ],
  },
];

export const QUICK_QUEST_DURATIONS: Array<{ id: QuickQuestDuration; label: string; detail: string }> = [
  { id: 'lampo', label: 'Lampo', detail: '15–30 min · 1–2 scene' },
  { id: 'mini', label: 'Mini-quest', detail: '1–2 ore · 2–3 scene' },
  { id: 'sessione', label: 'Sessione', detail: '3+ ore · 3–4 scene' },
];

export const QUICK_QUEST_TONES: Array<{ id: QuickQuestTone; label: string }> = [
  { id: 'misto', label: 'Misto' },
  { id: 'mistero', label: 'Mistero / Indagine' },
  { id: 'azione', label: 'Azione / Imboscata' },
  { id: 'sopravvivenza', label: 'Sopravvivenza' },
  { id: 'intrigo', label: 'Intrigo Sociale' },
  { id: 'horror', label: 'Horror / Tensione' },
];

export const QUICK_QUEST_TRUTH_MODES: Array<{
  id: QuickQuestTruthMode;
  label: string;
  helper: string;
}> = [
  { id: 'normal', label: 'Spunto libero', helper: 'L’IA sceglie la verità narrativa più efficace.' },
  { id: 'true_rumor', label: 'Diceria VERA', helper: 'Il nucleo dello spunto è reale (con possibili complicazioni).' },
  { id: 'false_rumor', label: 'Diceria FALSA', helper: 'Depistaggio, trappola, equivoco o manipolazione: la realtà è diversa.' },
];

export interface QuickQuestSeedPayload {
  hookText: string;
  truthMode: QuickQuestTruthMode;
  situation?: string;
  sourceLabel?: string;
  focus?: string;
  createdAt: number;
}

const SEED_STORAGE_KEY = 'dnd_quick_quest_seed_v1';

export function queueQuickQuestSeed(payload: Omit<QuickQuestSeedPayload, 'createdAt'>): void {
  if (typeof window === 'undefined') return;
  const full: QuickQuestSeedPayload = { ...payload, createdAt: Date.now() };
  try {
    sessionStorage.setItem(SEED_STORAGE_KEY, JSON.stringify(full));
  } catch {}
  window.dispatchEvent(new CustomEvent('dnd-quick-quest-seed', { detail: full }));
}

export function consumeQuickQuestSeed(): QuickQuestSeedPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SEED_STORAGE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(SEED_STORAGE_KEY);
    const parsed = JSON.parse(raw) as QuickQuestSeedPayload;
    if (!parsed || typeof parsed.hookText !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getSituationLabel(id: string): string {
  return QUICK_QUEST_SITUATIONS.find((s) => s.id === id)?.label || id || 'Situazione libera';
}

export function formatQuickQuestToMarkdown(
  quest: QuickQuestOutput,
  input?: Partial<QuickQuestInput>
): string {
  const situationText =
    input?.customSituation?.trim() ||
    quest.situationLabel ||
    getSituationLabel(input?.situation || '');

  const truthLabel =
    input?.truthMode === 'false_rumor'
      ? 'Diceria FALSA (Depistaggio)'
      : input?.truthMode === 'true_rumor'
        ? 'Diceria VERA'
        : 'Spunto libero';

  const lines: string[] = [];
  lines.push(`# ${quest.title}`);
  lines.push('');
  lines.push(`**Contesto:** ${situationText} | **Veridicità spunto:** ${truthLabel} | **Party:** ${input?.partySize || 4} PG Liv. ${input?.partyLevel || 3}`);
  if (input?.hookText?.trim()) {
    lines.push(`**Spunto di partenza:** ${input.hookText.trim()}`);
  }
  lines.push('');
  lines.push('## Da Leggere ai Giocatori');
  lines.push(`> ${quest.readAloudHook.replace(/\n+/g, '\n> ')}`);
  lines.push('');
  lines.push('## Verità del Dungeon Master');
  lines.push(quest.dmTruth);
  if (quest.rumorResolutionNote?.trim()) {
    lines.push('');
    lines.push(`**Esito Diceria:** ${quest.rumorResolutionNote.trim()}`);
  }
  lines.push('');
  lines.push('## PNG Chiave');
  lines.push(`- **${quest.npc.name}** (${quest.npc.role})`);
  lines.push(`- **Tratto:** ${quest.npc.trait}`);
  lines.push(`- **Segreto:** ${quest.npc.secret}`);
  lines.push('');
  lines.push('## Scene e Bivi Rapidi');
  quest.scenes.forEach((scene, idx) => {
    lines.push(`### ${idx + 1}. ${scene.title}`);
    lines.push(scene.summary);
    if (scene.skillCheck?.trim()) {
      lines.push(`- **Prova suggerita:** ${scene.skillCheck.trim()}`);
    }
    if (scene.choices?.length) {
      lines.push('- **Opzioni dei PG:**');
      scene.choices.forEach((c) => lines.push(`  - ${c}`));
    }
    if (scene.twist?.trim()) {
      lines.push(`- **Imprevisto / Colpo di scena:** ${scene.twist.trim()}`);
    }
    lines.push('');
  });
  lines.push(`## Incontro / Minaccia: ${quest.encounter.title}`);
  lines.push(`- **Minaccia:** ${quest.encounter.threat}`);
  lines.push(`- **Tattica:** ${quest.encounter.tactics}`);
  if (quest.encounter.escapeOption?.trim()) {
    lines.push(`- **Via non violenta / Fuga:** ${quest.encounter.escapeOption.trim()}`);
  }
  if (quest.encounter.xpEstimate > 0) {
    lines.push(`- **PX Stimati:** ${quest.encounter.xpEstimate}`);
  }
  lines.push('');
  if (quest.rewards?.length) {
    lines.push('## Ricompense e Indizi');
    quest.rewards.forEach((r) => lines.push(`- ${r}`));
    lines.push('');
  }
  if (quest.nextHook?.trim()) {
    lines.push('## Aggancio Futuro');
    lines.push(quest.nextHook.trim());
  }

  return lines.join('\n').trim();
}
