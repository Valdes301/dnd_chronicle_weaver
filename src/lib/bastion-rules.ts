import type {
  BastionOrder,
  BastionSpace,
  BastionBasicFacilityInstance,
} from '@/lib/types';

export interface BastionSpaceMeta {
  id: BastionSpace;
  label: string;
  labelEn: string;
  maxSquares: number;
  buildCostGp: number;
  buildDays: number;
  enlargeTo?: BastionSpace;
  enlargeCostGp?: number;
  enlargeDays?: number;
}

export interface BastionOrderMeta {
  id: BastionOrder;
  label: string;
  labelEn: string;
  description: string;
  badgeClass: string;
}

export interface BasicFacilityDefinition {
  id: string;
  name: string;
  nameEn: string;
  description: string;
}

export interface SpecialFacilityDefinition {
  id: string;
  name: string;
  nameEn: string;
  level: 5 | 9 | 13 | 17;
  prerequisite: string | null;
  space: BastionSpace;
  enlargeableTo?: BastionSpace[];
  enlargeCostGp?: number;
  enlargeNote?: string;
  orders: Exclude<BastionOrder, 'maintain'>[];
  primaryOrder: Exclude<BastionOrder, 'maintain'>;
  hirelings: number;
  summary: string;
  orderEffect: string;
  passiveBenefit?: string;
  addsDefenders?: boolean;
}

export interface BastionEventDefinition {
  id: string;
  min: number;
  max: number;
  title: string;
  titleEn: string;
  severity: 'neutral' | 'positive' | 'warning' | 'danger';
  summary: string;
  mechanics: string;
}

export const BASTION_TURN_DAYS = 7;

export const BASTION_DEFENSIVE_WALL_RULES = {
  costPerSquareGp: 250,
  daysPerSquare: 10,
  heightFeet: 20,
  attackDiceReduction: 2,
};

export const BASTION_ACQUISITION_TABLE: Array<{
  level: number;
  totalSpecialFacilities: number;
  newGained: number;
}> = [
  { level: 5, totalSpecialFacilities: 2, newGained: 2 },
  { level: 9, totalSpecialFacilities: 4, newGained: 2 },
  { level: 13, totalSpecialFacilities: 5, newGained: 1 },
  { level: 17, totalSpecialFacilities: 6, newGained: 1 },
];

export const BASTION_SPACE_INFO: Record<BastionSpace, BastionSpaceMeta> = {
  cramped: {
    id: 'cramped',
    label: 'Angusto',
    labelEn: 'Cramped',
    maxSquares: 4,
    buildCostGp: 500,
    buildDays: 20,
    enlargeTo: 'roomy',
    enlargeCostGp: 500,
    enlargeDays: 25,
  },
  roomy: {
    id: 'roomy',
    label: 'Spazioso',
    labelEn: 'Roomy',
    maxSquares: 16,
    buildCostGp: 1000,
    buildDays: 45,
    enlargeTo: 'vast',
    enlargeCostGp: 2000,
    enlargeDays: 80,
  },
  vast: {
    id: 'vast',
    label: 'Vasto',
    labelEn: 'Vast',
    maxSquares: 36,
    buildCostGp: 3000,
    buildDays: 125,
  },
};

export const BASTION_ORDERS: Record<BastionOrder, BastionOrderMeta> = {
  craft: {
    id: 'craft',
    label: 'Artigianato',
    labelEn: 'Craft',
    description: 'I dipendenti fabbricano oggetti comuni, equipaggiamento, pozioni, pergamene o oggetti magici consentiti dalla struttura.',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  empower: {
    id: 'empower',
    label: 'Potenziamento',
    labelEn: 'Empower',
    description: 'Attiva un beneficio temporaneo, un Talismano (Charm) o un bonus speciale per il PG o gli alleati.',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
  harvest: {
    id: 'harvest',
    label: 'Raccolta',
    labelEn: 'Harvest',
    description: 'Raccoglie risorse naturali, erbe, componenti, veleni o ingredienti prodotti dalla struttura.',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  maintain: {
    id: 'maintain',
    label: 'Manutenzione',
    labelEn: 'Maintain',
    description: 'Ordine generale all’intero Bastione (quando non dai ordini alle singole strutture): il DM tira 1d100 sulla tabella Eventi del Bastione.',
    badgeClass: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
  },
  recruit: {
    id: 'recruit',
    label: 'Reclutamento',
    labelEn: 'Recruit',
    description: 'Recluta Difensori del Bastione, contatti, apprendisti, creature o specialisti.',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  research: {
    id: 'research',
    label: 'Ricerca',
    labelEn: 'Research',
    description: 'Raccoglie informazioni, lore, voci, segreti o genera testi e scoperte utili.',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  },
  trade: {
    id: 'trade',
    label: 'Commercio',
    labelEn: 'Trade',
    description: 'Acquista, vende o gestisce merci e scorte, generando profitto o rifornimenti (es. Armeria).',
    badgeClass: 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30',
  },
};

export const BASIC_FACILITIES: BasicFacilityDefinition[] = [
  {
    id: 'bedroom',
    name: 'Camera da Letto',
    nameEn: 'Bedroom',
    description: 'Alloggio confortevole per riposare nel Bastione (1 letto o più secondo lo spazio).',
  },
  {
    id: 'courtyard',
    name: 'Cortile',
    nameEn: 'Courtyard',
    description: 'Spazio esterno aperto, ideale per addestramento, giardino ornamentale o raduno.',
  },
  {
    id: 'dining_room',
    name: 'Sala da Pranzo',
    nameEn: 'Dining Room',
    description: 'Ambiente per pasti, banchetti e incontri formali con ospiti e alleati.',
  },
  {
    id: 'kitchen',
    name: 'Cucina',
    nameEn: 'Kitchen',
    description: 'Focolare, dispensa e piani di lavoro per preparare pasti e rifornire il personale.',
  },
  {
    id: 'parlor',
    name: 'Salotto',
    nameEn: 'Parlor',
    description: 'Stanza per ricevere visitatori, discutere affari o rilassarsi.',
  },
  {
    id: 'storage',
    name: 'Magazzino',
    nameEn: 'Storage',
    description: 'Deposito semplice per equipaggiamento, casse e scorte varie non commerciali.',
  },
];

export const SPECIAL_FACILITIES: SpecialFacilityDefinition[] = [
  // === LIVELLO 5 (9 strutture) ===
  {
    id: 'arcane_study',
    name: 'Studio Arcano',
    nameEn: 'Arcane Study',
    level: 5,
    prerequisite: 'Capacità di usare un Focus Arcano o uno strumento come Focus da Incantatore',
    space: 'roomy',
    orders: ['craft'],
    primaryOrder: 'craft',
    hirelings: 1,
    passiveBenefit: 'Dopo un Riposo Lungo nel Bastione ottieni un Talismano per lanciare Identificare (Identifica).',
    summary: 'Biblioteca arcana personale per lo studio e la creazione di oggetti magici o foci.',
    orderEffect: 'Artigianato: crea Focus Arcano (gratis, 7 gg), Libro (10 MO), oppure oggetti magici Comuni/Non Comuni (secondo le regole DMG).',
  },
  {
    id: 'armory',
    name: 'Armeria',
    nameEn: 'Armory',
    level: 5,
    prerequisite: null,
    space: 'roomy',
    orders: ['trade'],
    primaryOrder: 'trade',
    hirelings: 1,
    summary: 'Rastrelliere di armi e armature per equipaggiare i Difensori del Bastione.',
    orderEffect: 'Commercio (Rifornire): 100 MO + 100 MO per Difensore (costo dimezzato se hai una Fucina). Negli Attacchi tiri d8 invece di d6 per le perdite (si consuma dopo l’attacco).',
  },
  {
    id: 'barrack',
    name: 'Caserma',
    nameEn: 'Barrack',
    level: 5,
    prerequisite: null,
    space: 'roomy',
    enlargeableTo: ['vast'],
    enlargeCostGp: 2000,
    enlargeNote: 'Ampliabile a Vasta (2.000 MO) per ospitare fino a 25 Difensori invece di 12.',
    orders: ['recruit'],
    primaryOrder: 'recruit',
    hirelings: 1,
    addsDefenders: true,
    summary: 'Alloggi militari che ospitano fino a 12 Difensori del Bastione (25 se Vasta).',
    orderEffect: 'Reclutamento: recluta fino a 4 nuovi Difensori del Bastione gratuiti (fino alla capienza massima).',
  },
  {
    id: 'garden',
    name: 'Giardino',
    nameEn: 'Garden',
    level: 5,
    prerequisite: null,
    space: 'roomy',
    enlargeableTo: ['vast'],
    enlargeCostGp: 2000,
    enlargeNote: 'Ampliabile a Vasto (2.000 MO) per mantenere due tipologie di giardino contemporaneamente.',
    orders: ['harvest'],
    primaryOrder: 'harvest',
    hirelings: 1,
    summary: 'Giardino decorativo, alimentare, erboristico o velenoso (scegli la tipologia).',
    orderEffect: 'Raccolta: ottieni mazzi/scorte, 100 MO di cibo/fiori, Pozione di Guarigione (Erbe) o Veleno Base (Velenoso) gratis in 7 gg.',
  },
  {
    id: 'library',
    name: 'Biblioteca',
    nameEn: 'Library',
    level: 5,
    prerequisite: null,
    space: 'roomy',
    orders: ['research'],
    primaryOrder: 'research',
    hirelings: 1,
    summary: 'Collezione di volumi, mappe e cronache su vari campi del sapere.',
    orderEffect: 'Ricerca: il dipendente ricerca un argomento (fino a 3 informazioni/segreti accurati secondo la discrezione del DM).',
  },
  {
    id: 'sanctuary',
    name: 'Santuario',
    nameEn: 'Sanctuary',
    level: 5,
    prerequisite: 'Capacità di usare un Simbolo Sacro o Focus Druidico come Focus da Incantatore',
    space: 'roomy',
    orders: ['craft'],
    primaryOrder: 'craft',
    hirelings: 1,
    passiveBenefit: 'Dopo un Riposo Lungo nel Bastione ottieni un Talismano per lanciare Parola Guaritrice.',
    summary: 'Altare e luogo sacro per la devozione e la creazione di oggetti sacri.',
    orderEffect: 'Artigianato: crea un Focus Druidico o Simbolo Sacro (gratis, 7 gg).',
  },
  {
    id: 'smithy',
    name: 'Fucina',
    nameEn: 'Smithy',
    level: 5,
    prerequisite: null,
    space: 'roomy',
    orders: ['craft'],
    primaryOrder: 'craft',
    hirelings: 2,
    passiveBenefit: 'Dimezza il costo per rifornire un’Armeria del Bastione.',
    summary: 'Forgia completa gestita da due dipendenti specializzati nella lavorazione del metallo.',
    orderEffect: 'Artigianato: forgia equipaggiamento metallico (a metà prezzo), munizioni o armi/armature magiche idonee.',
  },
  {
    id: 'storehouse',
    name: 'Deposito Commerciale',
    nameEn: 'Storehouse',
    level: 5,
    prerequisite: null,
    space: 'roomy',
    orders: ['trade'],
    primaryOrder: 'trade',
    hirelings: 1,
    summary: 'Magazzino mercantile attrezzato per conservare e vendere beni e merci.',
    orderEffect: 'Commercio: compra o vende fino a 500 MO di merci non magiche (1.000 MO al Lv 9, 2.500 MO al Lv 13, 5.000 MO al Lv 17) con margine di profitto.',
  },
  {
    id: 'workshop',
    name: 'Laboratorio Artigiano',
    nameEn: 'Workshop',
    level: 5,
    prerequisite: null,
    space: 'roomy',
    enlargeableTo: ['vast'],
    enlargeCostGp: 2000,
    enlargeNote: 'Ampliabile a Vasto (2.000 MO) per aumentare i tipi di attrezzi e il numero di dipendenti.',
    orders: ['craft'],
    primaryOrder: 'craft',
    hirelings: 1,
    passiveBenefit: 'Dopo un Riposo Lungo nel Bastione ottieni Ispirazione Eroica (una volta per turno dopo aver lavorato almeno 1 giorno).',
    summary: 'Officina attrezzata con set di attrezzi da artigiano a scelta.',
    orderEffect: 'Artigianato: realizza oggetti costruibili con gli attrezzi presenti (o oggetti magici idonei con tempo/costi ridotti).',
  },

  // === LIVELLO 9 (10 strutture) ===
  {
    id: 'gaming_hall',
    name: 'Sala da Gioco',
    nameEn: 'Gaming Hall',
    level: 9,
    prerequisite: null,
    space: 'vast',
    orders: ['trade'],
    primaryOrder: 'trade',
    hirelings: 4,
    summary: 'Bisca elegante con tavoli da gioco e intrattenimento per clientela facoltosa.',
    orderEffect: 'Commercio (Notte di Gioco): tira 1d100 per determinare i guadagni (da 1d6×10 MO fino a 10d6×10 MO).',
  },
  {
    id: 'greenhouse',
    name: 'Serra',
    nameEn: 'Greenhouse',
    level: 9,
    prerequisite: null,
    space: 'roomy',
    orders: ['harvest'],
    primaryOrder: 'harvest',
    hirelings: 1,
    passiveBenefit: 'Ospita un Frutto Ristoratore al giorno (equivalente a Ristorare Inferiore).',
    summary: 'Serra vetrata per piante rare, veleni esotici ed erbe medicinali.',
    orderEffect: 'Raccolta: produce gratuitamente una Pozione di Guarigione (Superiore) o un veleno raro (Assassino, Malice, Pale Tincture o Truth Serum).',
  },
  {
    id: 'laboratory',
    name: 'Laboratorio Alchemico',
    nameEn: 'Laboratory',
    level: 9,
    prerequisite: null,
    space: 'roomy',
    orders: ['craft'],
    primaryOrder: 'craft',
    hirelings: 1,
    summary: 'Laboratorio con alambicchi e reagenti per distillazioni alchemiche e veleni.',
    orderEffect: 'Artigianato: crea scorte di Scorte da Alchimista/oggetti alchemici (fino a metà prezzo) o un veleno (Burnt Othur Fumes, Essence of Ether o Torpor).',
  },
  {
    id: 'sacristy',
    name: 'Sacrestia',
    nameEn: 'Sacristy',
    level: 9,
    prerequisite: 'Capacità di usare un Simbolo Sacro o Focus Druidico come Focus da Incantatore',
    space: 'roomy',
    orders: ['craft'],
    primaryOrder: 'craft',
    hirelings: 1,
    passiveBenefit: 'Consente di recuperare un slot incantesimo (fino al 5° livello) tramite riposo/preghiera 1 volta tra un turno e l’altro.',
    summary: 'Cappella di preparazione e consacrazione di reliquie e acqua santa.',
    orderEffect: 'Artigianato: crea Acqua Santa (gratis, potenziabile con MO) o una Reliquia sacra/oggetto magico idoneo.',
  },
  {
    id: 'scriptorium',
    name: 'Scriptorium',
    nameEn: 'Scriptorium',
    level: 9,
    prerequisite: null,
    space: 'roomy',
    orders: ['craft'],
    primaryOrder: 'craft',
    hirelings: 1,
    summary: 'Sala degli amanuensi con leggii, pergamene e inchiostri pregiati.',
    orderEffect: 'Artigianato: trascrive copie di libri, produce documenti/cartografia o crea una Pergamena Magica (fino al 3° livello).',
  },
  {
    id: 'stable',
    name: 'Scuderia',
    nameEn: 'Stable',
    level: 9,
    prerequisite: null,
    space: 'roomy',
    enlargeableTo: ['vast'],
    enlargeCostGp: 2000,
    enlargeNote: 'Ampliabile a Vasta (2.000 MO) per raddoppiare gli stalli (da 3 creature Grandi a 6).',
    orders: ['trade'],
    primaryOrder: 'trade',
    hirelings: 1,
    summary: 'Stalle curate per ospitare cavalcature ordinarie o rare (3 Grandi, 6 se Vasta).',
    orderEffect: 'Commercio: acquista o rivende cavalcature con profitto (+20% a Lv 9, +50% a Lv 13, +100% a Lv 17).',
  },
  {
    id: 'teleportation_circle',
    name: 'Cerchio di Teletrasporto',
    nameEn: 'Teleportation Circle',
    level: 9,
    prerequisite: null,
    space: 'roomy',
    orders: ['recruit'],
    primaryOrder: 'recruit',
    hirelings: 1,
    passiveBenefit: 'Funziona come Cerchio di Teletrasporto permanente del Bastione.',
    summary: 'Camera runica incisa con un sigillo arcano permanente di viaggio istantaneo.',
    orderEffect: 'Reclutamento: invita un incantatore PNG amichevole (fino a GS 10) a visitare il Bastione per lanciare un incantesimo utile.',
  },
  {
    id: 'theatre',
    name: 'Teatro',
    nameEn: 'Theatre',
    level: 9,
    prerequisite: null,
    space: 'vast',
    orders: ['empower'],
    primaryOrder: 'empower',
    hirelings: 1,
    summary: 'Palcoscenico con platea per spettacoli, concerti e prove sceniche.',
    orderEffect: 'Potenziamento: prepara uno spettacolo; dopo la prova i PG ottengono un Dado Teatro (d6, d8 al Lv 13, d10 al Lv 17) spendibile su prove/attacchi/TS.',
  },
  {
    id: 'training_area',
    name: 'Area di Addestramento',
    nameEn: 'Training Area',
    level: 9,
    prerequisite: null,
    space: 'vast',
    orders: ['empower'],
    primaryOrder: 'empower',
    hirelings: 1,
    summary: 'Cortile tattico con manichini, ostacoli e aree di sparring.',
    orderEffect: 'Potenziamento: allenamento di 8 ore al giorno per 7 gg che concede un beneficio tattico (Esperto d’Armi, Difesa, Mobilità, Combattente o Iniziativa) fino al turno successivo.',
  },
  {
    id: 'trophy_room',
    name: 'Sala dei Trofei',
    nameEn: 'Trophy Room',
    level: 9,
    prerequisite: null,
    space: 'roomy',
    orders: ['research'],
    primaryOrder: 'research',
    hirelings: 1,
    summary: 'Galleria celebrativa delle imprese del PG con reperti e cimeli di mostri.',
    orderEffect: 'Ricerca: ottiene informazioni su una creatura/leggenda o scopre un ninnolo magico minore/indizio legato ai trofei esposti.',
  },

  // === LIVELLO 13 (6 strutture) ===
  {
    id: 'archive',
    name: 'Archivio',
    nameEn: 'Archive',
    level: 13,
    prerequisite: null,
    space: 'roomy',
    enlargeableTo: ['vast'],
    enlargeCostGp: 2000,
    enlargeNote: 'Ampliabile a Vasto (2.000 MO) per ospitare un secondo Libro di Riferimento.',
    orders: ['research'],
    primaryOrder: 'research',
    hirelings: 1,
    passiveBenefit: 'Un Libro di Riferimento custodito concede Vantaggio a prove di Arcano, Storia, Natura, Indagare o Religione nel Bastione.',
    summary: 'Deposito sicuro di tomi rari, codici proibiti e documenti antichi.',
    orderEffect: 'Ricerca: raccoglie informazioni approfondite e difficilmente reperibili tramite i dipendenti dell’archivio.',
  },
  {
    id: 'meditation_chamber',
    name: 'Camera di Meditazione',
    nameEn: 'Meditation Chamber',
    level: 13,
    prerequisite: null,
    space: 'cramped',
    orders: ['empower'],
    primaryOrder: 'empower',
    hirelings: 1,
    summary: 'Stanza silenziosa e armonica progettata per il raccoglimento mentale e spirituale.',
    orderEffect: 'Potenziamento: meditando per 7 giorni ottieni Vantaggio su due tipi di Tiri Salvezza scelti casualmente fino al turno successivo.',
  },
  {
    id: 'menagerie',
    name: 'Serraglio',
    nameEn: 'Menagerie',
    level: 13,
    prerequisite: null,
    space: 'vast',
    orders: ['recruit'],
    primaryOrder: 'recruit',
    hirelings: 2,
    addsDefenders: true,
    summary: 'Recinti e habitat per ospitare fino a 4 creature Grandi (o equivalenti) che agiscono come Difensori.',
    orderEffect: 'Reclutamento: acquisisce una bestia o mostruosità addestrabile (costo variabile per GS, fino a GS 3) da assegnare alla difesa.',
  },
  {
    id: 'observatory',
    name: 'Osservatorio',
    nameEn: 'Observatory',
    level: 13,
    prerequisite: 'Capacità di usare un Focus da Incantatore',
    space: 'roomy',
    orders: ['empower'],
    primaryOrder: 'empower',
    hirelings: 1,
    passiveBenefit: 'Dopo un Riposo Lungo nel Bastione ottieni un Talismano per lanciare Contattare Altro Piano (1 volta).',
    summary: 'Torre con telescopio e strumenti astronomici per scrutare le stelle e i piani.',
    orderEffect: 'Potenziamento: concede un Talismano di Visione del Vero o Chiaroveggenza/Scrutare (secondo il tiro/scelta da manuale).',
  },
  {
    id: 'pub',
    name: 'Locanda / Taverna',
    nameEn: 'Pub',
    level: 13,
    prerequisite: null,
    space: 'roomy',
    enlargeableTo: ['vast'],
    enlargeCostGp: 2000,
    enlargeNote: 'Ampliabile a Vasto (2.000 MO) per aumentare capienza e dipendenti.',
    orders: ['research'],
    primaryOrder: 'research',
    hirelings: 1,
    passiveBenefit: 'Offre Specialità della Casa magica temporanea (scegliibile tra le bevande da manuale).',
    summary: 'Taverna vivace collegata al Bastione, centro di voci e incontri locali.',
    orderEffect: 'Ricerca: il gestore e i clienti forniscono informazioni, voci e contatti nell’arco di 10 miglia (fino a 50 miglia).',
  },
  {
    id: 'reliquary',
    name: 'Reliquiario',
    nameEn: 'Reliquary',
    level: 13,
    prerequisite: 'Capacità di usare un Simbolo Sacro o Focus Druidico come Focus da Incantatore',
    space: 'cramped',
    orders: ['harvest'],
    primaryOrder: 'harvest',
    hirelings: 1,
    passiveBenefit: 'Dopo un Riposo Lungo nel Bastione ottieni un Talismano per lanciare Ristorare Superiore.',
    summary: 'Cripta sacra che custodisce reliquie venerate e oggetti benedetti.',
    orderEffect: 'Raccolta: produce un Talismano sacro che sostituisce una componente materiale costosa fino a 1.000 MO (1 uso).',
  },

  // === LIVELLO 17 (4 strutture) ===
  {
    id: 'demiplane',
    name: 'Semipiano',
    nameEn: 'Demiplane',
    level: 17,
    prerequisite: 'Capacità di usare un Focus Arcano o uno strumento come Focus da Incantatore',
    space: 'vast',
    orders: ['empower'],
    primaryOrder: 'empower',
    hirelings: 1,
    passiveBenefit: 'Resilienza Arcana: terminando un Riposo Lungo nel Semipiano ottieni PF temporanei pari a 5 × livello del PG.',
    summary: 'Dimensione tascabile personale accessibile da una porta arcana del Bastione.',
    orderEffect: 'Potenziamento: plasma un oggetto non magico (fino a 5 MO) o manifesta il potere protettivo del semipiano.',
  },
  {
    id: 'guildhall',
    name: 'Sede di Gilda',
    nameEn: 'Guildhall',
    level: 17,
    prerequisite: 'Maestria (Expertise) in almeno un’abilità',
    space: 'vast',
    orders: ['recruit'],
    primaryOrder: 'recruit',
    hirelings: 1,
    summary: 'Quartier generale di una gilda (circa 50 membri) guidata dal PG.',
    orderEffect: 'Reclutamento: invia gli agenti della gilda in missione per ottenere favori, risorse, oggetti o informazioni su vasta scala.',
  },
  {
    id: 'sanctum',
    name: 'Sancta Sanctorum',
    nameEn: 'Sanctum',
    level: 17,
    prerequisite: 'Capacità di usare un Simbolo Sacro o Focus Druidico come Focus da Incantatore',
    space: 'roomy',
    orders: ['empower'],
    primaryOrder: 'empower',
    hirelings: 1,
    passiveBenefit: 'Dopo un Riposo Lungo nel Bastione ottieni un Talismano per lanciare Guarigione (Heal) e puoi designarlo come rifugio di Parola di Richiamo.',
    summary: 'Luogo di somma sacralità, apice della potenza divina o druidica del Bastione.',
    orderEffect: 'Potenziamento: rafforza il legame sacro o rinnova i benefici protettivi per il PG e gli alleati devoti.',
  },
  {
    id: 'war_room',
    name: 'Sala della Guerra',
    nameEn: 'War Room',
    level: 17,
    prerequisite: 'Privilegio Stile di Combattimento o Difesa Senza Armatura',
    space: 'vast',
    orders: ['recruit'],
    primaryOrder: 'recruit',
    hirelings: 2,
    summary: 'Sala strategica con mappe militari e tavolo tattico per guidare compagnie armate.',
    orderEffect: 'Reclutamento: raduna tenenti Veterani o un’unità di 100 soldati/guardie pronti per imprese militari su scala regionale.',
  },
];

export const BASTION_EVENTS_TABLE: BastionEventDefinition[] = [
  {
    id: 'all_is_well',
    min: 1,
    max: 50,
    title: 'Tutto Procede Bene',
    titleEn: 'All Is Well',
    severity: 'neutral',
    summary: 'Nulla di anomalo turba il Bastione. I dipendenti svolgono le loro mansioni senza intoppi.',
    mechanics: 'Nessun effetto meccanico. Puoi aggiungere un piccolo dettaglio narrativo di vita quotidiana.',
  },
  {
    id: 'attack',
    min: 51,
    max: 55,
    title: 'Attacco!',
    titleEn: 'Attack',
    severity: 'danger',
    summary: 'Una forza ostile assalta il Bastione mentre il personaggio è assente.',
    mechanics: 'Tira 6d6 (−2 dadi se completamente cintato da Mura Difensive). Se l’Armeria è rifornita usa d8 al posto dei d6 (poi si esaurisce). Ogni "1" uccide 1 Difensore del Bastione. A 0 Difensori, 1 struttura speciale viene danneggiata e resta inattiva per 1 turno.',
  },
  {
    id: 'criminal_hireling',
    min: 56,
    max: 58,
    title: 'Dipendente Criminale',
    titleEn: 'Criminal Hireling',
    severity: 'warning',
    summary: 'Uno dei dipendenti ha un passato criminale e autorità o cacciatori di taglie bussano alla porta.',
    mechanics: 'Paga una tangente/cauzione (decidi col DM) oppure consegna il dipendente perdendo temporaneamente lo staff della struttura.',
  },
  {
    id: 'extraordinary_opportunity',
    min: 59,
    max: 63,
    title: 'Opportunità Straordinaria',
    titleEn: 'Extraordinary Opportunity',
    severity: 'positive',
    summary: 'Si presenta un’occasione rara (festival, asta, carovana o scoperta locale).',
    mechanics: 'Puoi investire 500 MO per cogliere l’opportunità (ritira un evento migliore, ottieni un beneficio temporaneo o nuova risorsa concordata col DM) oppure rifiutare.',
  },
  {
    id: 'friendly_visitors',
    min: 64,
    max: 72,
    title: 'Visitatori Amichevoli',
    titleEn: 'Friendly Visitors',
    severity: 'positive',
    summary: 'Viaggiatori, pellegrini o carovane chiedono di usare una struttura del Bastione per un breve periodo.',
    mechanics: 'Offrono 1d6 × 100 MO per il permesso di utilizzo temporaneo della struttura.',
  },
  {
    id: 'guest',
    min: 73,
    max: 76,
    title: 'Ospite',
    titleEn: 'Guest',
    severity: 'positive',
    summary: 'Un personaggio stimato o bizzarro soggiorna nel Bastione per un turno.',
    mechanics: 'Lascia un vantaggio: lettera di raccomandazione, piccolo dono in oro, 1 nuovo Difensore o un mostro/alleato amichevole.',
  },
  {
    id: 'lost_hirelings',
    min: 77,
    max: 79,
    title: 'Dipendenti Scomparsi',
    titleEn: 'Lost Hirelings',
    severity: 'warning',
    summary: 'Alcuni dipendenti lasciano il Bastione o spariscono misteriosamente.',
    mechanics: 'Una struttura speciale perde il personale e non può eseguire ordini nel prossimo Turno Bastione finché non viene rimpiazzato.',
  },
  {
    id: 'magical_discovery',
    min: 80,
    max: 83,
    title: 'Scoperta Magica',
    titleEn: 'Magical Discovery',
    severity: 'positive',
    summary: 'I dipendenti scoprono o creano accidentalmente un oggetto incantato.',
    mechanics: 'Ottieni 1 Pozione o Pergamena Magica di rarità Non Comune (a scelta/tiro del DM).',
  },
  {
    id: 'refugees',
    min: 84,
    max: 91,
    title: 'Rifugiati',
    titleEn: 'Refugees',
    severity: 'positive',
    summary: 'Rifugiati chiedono asilo temporaneo in una struttura base o nel cortile del Bastione.',
    mechanics: 'Se ospitati, offrono 1d6 × 100 MO per l’aiuto ricevuto (o prestazioni di lavoro/informazioni).',
  },
  {
    id: 'request_for_aid',
    min: 92,
    max: 98,
    title: 'Richiesta d’Aiuto',
    titleEn: 'Request for Aid',
    severity: 'warning',
    summary: 'Un leader locale chiede aiuto al Bastione per fronteggiare una crisi nei dintorni.',
    mechanics: 'Invia Difensori del Bastione (tira 1d6 per ciascuno inviato): se il totale è 10+, la crisi è risolta e ricevi 1d6 × 100 MO di ricompensa.',
  },
  {
    id: 'treasure',
    min: 99,
    max: 100,
    title: 'Tesoro!',
    titleEn: 'Treasure',
    severity: 'positive',
    summary: 'Una fortunata scoperta o donazione riempie le casse del Bastione.',
    mechanics: 'Il Bastione ottiene un oggetto di valore o un tesoro casuale (da tabella Tesori DMG 2024).',
  },
];

export function getMaxSpecialFacilitiesForLevel(level: number): number {
  if (level >= 17) return 6;
  if (level >= 13) return 5;
  if (level >= 9) return 4;
  if (level >= 5) return 2;
  return 0;
}

export function getSpecialFacilityById(id: string): SpecialFacilityDefinition | undefined {
  return SPECIAL_FACILITIES.find((f) => f.id === id);
}

export function getBasicFacilityById(id: string): BasicFacilityDefinition | undefined {
  return BASIC_FACILITIES.find((f) => f.id === id);
}

export function getBastionEventForRoll(roll: number): BastionEventDefinition {
  const clamped = Math.max(1, Math.min(100, Math.floor(roll)));
  return (
    BASTION_EVENTS_TABLE.find((e) => clamped >= e.min && clamped <= e.max) ||
    BASTION_EVENTS_TABLE[0]
  );
}

export function rollAttackEvent(params: {
  hasDefensiveWalls: boolean;
  armoryStocked: boolean;
}) {
  const diceCount = Math.max(1, 6 - (params.hasDefensiveWalls ? BASTION_DEFENSIVE_WALL_RULES.attackDiceReduction : 0));
  const dieSides = params.armoryStocked ? 8 : 6;
  const rolls: number[] = [];
  let defendersLost = 0;
  for (let i = 0; i < diceCount; i++) {
    const r = Math.floor(Math.random() * dieSides) + 1;
    rolls.push(r);
    if (r === 1) defendersLost += 1;
  }
  return {
    diceNotation: `${diceCount}d${dieSides}`,
    diceCount,
    dieSides,
    rolls,
    defendersLost,
  };
}

export function getDefaultStarterBasicFacilities(): BastionBasicFacilityInstance[] {
  return [
    {
      instanceId: 'starter-basic-1',
      facilityId: 'bedroom',
      customName: 'Alloggio Padronale',
      space: 'cramped',
      isStarterFree: true,
      notes: 'Struttura base gratuita iniziale (Angusta) alla creazione del Bastione al 5° livello.',
    },
    {
      instanceId: 'starter-basic-2',
      facilityId: 'courtyard',
      customName: 'Cortile Centrale',
      space: 'roomy',
      isStarterFree: true,
      notes: 'Struttura base gratuita iniziale (Spaziosa) alla creazione del Bastione al 5° livello.',
    },
  ];
}
