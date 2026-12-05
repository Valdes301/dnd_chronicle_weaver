import type { SystemRule } from '@/components/manuale-db';
import * as actions from '@/lib/platform/client-actions';

export const SHEET_MANUAL_RULES: SystemRule[] = [
  // === CARATTERISTICHE & ABILITA ===
  {
    id: 'sheet-stat-strength',
    title: 'Forza (FOR)',
    sourceBook: 'phb',
    chapterTitle: 'Caratteristiche & Abilità',
    tags: ['forza', 'caratteristiche', 'atletica'],
    content: `La **Forza** misura la potenza fisica, l'allenamento atletico e la capacità di esercitare forza bruta.

* **Prove di Forza:** spingere, tirare, sollevare o spezzare oggetti pesanti.
* **Abilità associata:** *Atletica* (scalare, saltare, nuotare in acque agitate, lottare/spingere).
* **Attacchi & Danni:** utilizzata di norma per armi da mischia non dotate della proprietà *Accurata* e per armi da lancio come giavellotti o asce.`,
  },
  {
    id: 'sheet-stat-dexterity',
    title: 'Destrezza (DES)',
    sourceBook: 'phb',
    chapterTitle: 'Caratteristiche & Abilità',
    tags: ['destrezza', 'caratteristiche', 'iniziativa', 'ca'],
    content: `La **Destrezza** misura l'agilità, i riflessi e l'equilibrio.

* **Classe Armatura & Iniziativa:** il modificatore di Destrezza si somma all'Iniziativa e alla CA (salvo armature pesanti o limiti dell'armatura media).
* **Abilità associate:** *Acrobazia*, *Furtività* e *Rapidità di Mano*.
* **Attacchi & Danni:** utilizzata per armi a distanza e armi da mischia con proprietà *Accurata*.`,
  },
  {
    id: 'sheet-stat-constitution',
    title: 'Costituzione (COS)',
    sourceBook: 'phb',
    chapterTitle: 'Caratteristiche & Abilità',
    tags: ['costituzione', 'caratteristiche', 'pf', 'concentrazione'],
    content: `La **Costituzione** rappresenta la salute, la resistenza fisica e la forza vitale.

* **Punti Ferita:** ad ogni livello aggiungi il modificatore di Costituzione ai Punti Ferita massimi ottenuti (retroattivo se la Costituzione cambia).
* **Concentrazione:** quando subisci danni mentre mantieni un incantesimo a Concentrazione, effettui un Tiro Salvezza su Costituzione con CD pari a ` + '`10`' + ` o alla metà dei danni subiti (il valore più alto).
* **Resistenza:** governa TS contro veleni, malattie, freddo/caldo estremo e fatica.`,
  },
  {
    id: 'sheet-stat-intelligence',
    title: 'Intelligenza (INT)',
    sourceBook: 'phb',
    chapterTitle: 'Caratteristiche & Abilità',
    tags: ['intelligenza', 'caratteristiche'],
    content: `L'**Intelligenza** misura l'acume mentale, l'accuratezza della memoria e la capacità di ragionamento logico.

* **Abilità associate:** *Arcano*, *Indagare*, *Natura*, *Religione* e *Storia*.
* **Lancio di Incantesimi:** caratteristica chiave per classi come Maghi e Artefici.`,
  },
  {
    id: 'sheet-stat-wisdom',
    title: 'Saggezza (SAG)',
    sourceBook: 'phb',
    chapterTitle: 'Caratteristiche & Abilità',
    tags: ['saggezza', 'caratteristiche', 'percezione'],
    content: `La **Saggezza** riflette quanto sei sintonizzato con l'ambiente circostante, l'intuito e la forza di volontà.

* **Abilità associate:** *Addestrare Animali*, *Intuizione*, *Medicina*, *Percezione* (e Percezione Passiva) e *Sopravvivenza*.
* **Lancio di Incantesimi:** caratteristica da incantatore per **Ranger**, Chierici e Druidi.`,
  },
  {
    id: 'sheet-stat-charisma',
    title: 'Carisma (CAR)',
    sourceBook: 'phb',
    chapterTitle: 'Caratteristiche & Abilità',
    tags: ['carisma', 'caratteristiche'],
    content: `Il **Carisma** misura la forza di personalità, la capacità di persuadere, comandare o impressionare gli altri.

* **Abilità associate:** *Inganno*, *Intimidire*, *Intrattenimento (Spettacolo)* e *Persuasione*.
* **Lancio di Incantesimi:** caratteristica da incantatore per Bardi, Paladini, Stregoni e Warlock.`,
  },
  {
    id: 'sheet-proficiency-mastery',
    title: 'Competenza, Maestria e Percezione Passiva',
    sourceBook: 'phb',
    chapterTitle: 'Caratteristiche & Abilità',
    tags: ['competenza', 'maestria', 'percezione passiva'],
    content: `* **Bonus di Competenza:** determinato dal livello totale del personaggio (+2 ai liv. 1-4, +3 ai liv. 5-8, +4 ai liv. 9-12, +5 ai liv. 13-16, +6 ai liv. 17-20). Si applica a tiri per colpire, tiri salvezza e abilità in cui sei competente.
* **Maestria (★):** raddoppia il tuo Bonus di Competenza per quella specifica abilità.
* **Percezione Passiva:** calcolata come **10 + Mod. Saggezza + (Competenza/Maestria in Percezione)**. Serve al Master per verificare se noti trappole o imboscate senza tirare i dadi.`,
  },
  {
    id: 'sheet-heroic-inspiration',
    title: 'Ispirazione Eroica',
    sourceBook: 'phb',
    chapterTitle: 'Caratteristiche & Abilità',
    tags: ['ispirazione', 'ritiro'],
    content: `L'**Ispirazione Eroica** premia l'interpretazione, il coraggio e le scelte memorabili al tavolo.

* Puoi possedere **una sola** Ispirazione alla volta.
* Quando spendi l'Ispirazione Eroica, puoi **ritirare un dado** appena lanciato (prova di caratteristica, tiro per colpire o tiro salvezza) oppure cederla a un alleato prima che il risultato venga risolto.`,
  },

  // === COMBATTIMENTO & SALUTE ===
  {
    id: 'sheet-combat-initiative',
    title: 'Iniziativa e Turno',
    sourceBook: 'phb',
    chapterTitle: 'Combattimento & Salute',
    tags: ['iniziativa', 'combattimento', 'turno'],
    content: `All'inizio di ogni combattimento, tutti i partecipanti effettuano una **prova di Destrezza (Iniziativa)** per stabilire l'ordine di turno.

* Nel tuo turno puoi muoverti fino alla tua **Velocità**, compiere **1 Azione**, eventuale **1 Azione Bonus** (se una capacità lo consente) e **1 Reazione** per round.`,
  },
  {
    id: 'sheet-combat-ac',
    title: 'Classe Armatura (CA)',
    sourceBook: 'phb',
    chapterTitle: 'Combattimento & Salute',
    tags: ['ca', 'classe armatura', 'armatura'],
    content: `La **Classe Armatura (CA)** rappresenta quanto è difficile colpirti in combattimento.

* **Senza armatura:** 10 + Mod. Destrezza.
* **Armatura Leggera:** CA armatura + Mod. Destrezza completo.
* **Armatura Media:** CA armatura + Mod. Destrezza (massimo +2).
* **Armatura Pesante:** CA fissa (non somma Destrezza; può richiedere Forza minima).
* **Scudo:** aggiunge **+2 alla CA** finché lo impugni.`,
  },
  {
    id: 'sheet-combat-hp',
    title: 'Punti Ferita, PF Temporanei e Riposo',
    sourceBook: 'phb',
    chapterTitle: 'Combattimento & Salute',
    tags: ['punti ferita', 'pf', 'riposo'],
    content: `* **PF Attuali:** quando scendono a 0 cadi privo di sensi e inizi i *Tiri Salvezza contro Morte*.
* **PF Temporanei:** assorbono i danni prima dei PF reali; non si sommano tra fonti diverse (tieni il valore più alto).
* **Riposo Breve (1 ora):** puoi spendere *Dadi Vita* per recuperare PF.
* **Riposo Lungo (8 ore):** recuperi tutti i PF, fino a metà dei Dadi Vita massimi spesi e gli slot/usi di riposo lungo.`,
  },
  {
    id: 'sheet-combat-hitdice',
    title: 'Dadi Vita',
    sourceBook: 'phb',
    chapterTitle: 'Combattimento & Salute',
    tags: ['dadi vita', 'riposo breve'],
    content: `Possiedi un numero di **Dadi Vita** pari al tuo livello (es. **d10** per il Ranger).

* Durante un **Riposo Breve**, puoi spendere uno o più Dadi Vita: per ciascuno tiri il dado e aggiungi il tuo **Modificatore di Costituzione** recuperando quei PF.
* Al termine di un **Riposo Lungo** recuperi un numero di Dadi Vita spesi pari almeno alla metà del tuo totale (minimo 1).`,
  },
  {
    id: 'sheet-combat-exhaustion',
    title: 'Indebolimento (Livelli 1-6)',
    sourceBook: 'phb',
    chapterTitle: 'Combattimento & Salute',
    tags: ['indebolimento', 'condizioni'],
    content: `L'**Indebolimento** si accumula in livelli da 1 a 6 a causa di fame, freddo estremo, mancanza di sonno o effetti speciali:

* **Livelli 1-5:** penalità progressiva ai tiri d20 / riduzione di velocità e PF massimi (secondo la tabella della campagna).
* **Livello 6:** **Morte**.
* Un **Riposo Lungo** (con cibo e acqua) riduce l'Indebolimento di **1 livello** (o capacità speciali come *Instancabile* anche con Riposo Breve).`,
  },
  {
    id: 'sheet-combat-deathsaves',
    title: 'Tiri Salvezza contro Morte',
    sourceBook: 'phb',
    chapterTitle: 'Combattimento & Salute',
    tags: ['morte', 'tiri salvezza'],
    content: `Quando inizi il tuo turno con **0 Punti Ferita**, effettui un **Tiro Salvezza contro Morte** tirando **1d20** (senza modificatori):

* **10 o più:** 1 Successo (**3 Successi** = sei stabile).
* **9 o meno:** 1 Fallimento (**3 Fallimenti** = muori).
* **20 naturale:** recuperi istantaneamente **1 PF** e torni cosciente.
* **1 naturale:** conta come **2 Fallimenti**.`,
  },
  {
    id: 'sheet-equip-attunement',
    title: 'Sintonie e Oggetti Magici',
    sourceBook: 'phb',
    chapterTitle: 'Equipaggiamento & Magia',
    tags: ['sintonia', 'oggetti magici'],
    content: `Alcuni oggetti magici richiedono la **Sintonia** per sprigionare i propri poteri.

* Puoi essere sintonizzato al massimo con **3 oggetti magici contemporaneamente**.
* Entrare in sintonia (o sciogliere una sintonia) richiede di concentrarsi sull'oggetto durante un **Riposo Breve** (1 ora).`,
  },
  {
    id: 'sheet-magic-slots',
    title: 'Lancio di Incantesimi, Slot e CD',
    sourceBook: 'phb',
    chapterTitle: 'Equipaggiamento & Magia',
    tags: ['incantesimi', 'slot', 'cd'],
    content: `* **CD Tiro Salvezza Incantesimi:** **8 + Bonus Competenza + Mod. Caratteristica da Incantatore**.
* **Bonus di Attacco Incantesimi:** **Bonus Competenza + Mod. Caratteristica da Incantatore**.
* **Slot Incantesimo:** spendi uno slot di livello uguale o superiore a quello dell'incantesimo per lanciarlo. Puoi segnare i trucchetti (liv. 0) come sempre pronti senza consumare slot.`,
  },

  // === PRIVILEGI DI CLASSE RANGER ===
  {
    id: 'sheet-ranger-incantesimi',
    title: 'Incantesimi del Ranger',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'incantesimi'],
    content: `Fin dal **1° livello**, il Ranger attinge alla magia primordiale della natura.

* **Caratteristica da incantatore:** **Saggezza**.
* **Focus:** puoi usare un **Focus Druidico** al posto dei componenti materiali privi di costo.
* **Preparazione:** prepari gli incantesimi dalla lista del Ranger e recuperi tutti gli slot spesi dopo un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-ranger-nemico-prescelto',
    title: 'Nemico Prescelto & Marchio del Cacciatore',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'marchio del cacciatore', 'nemico prescelto'],
    content: `Hai sempre preparato l'incantesimo **Marchio del Cacciatore** (non conta nel limite di incantesimi preparati).

* **Lanci gratuiti:** puoi lanciarlo senza consumare slot un numero di volte indicato dagli **Usi** per **Riposo Lungo** (cresce con il livello del Ranger).
* **Effetto:** con un'**Azione Bonus** marchi un bersaglio entro 27m infliggendogli **1d6 danni extra** ogni volta che lo colpisci con un attacco con arma (e hai vantaggio alle prove per seguirne le tracce).`,
  },
  {
    id: 'sheet-ranger-padronanza-armi',
    title: "Padronanza d'Armi",
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'padronanza', 'armi'],
    content: `L'addestramento marziale ti consente di sfruttare le **Proprietà di Padronanza** delle armi in cui sei competente (di norma 2 armi scelte al 1° livello, modificabili dopo un Riposo Lungo):

* **Lento (es. Arco Lungo):** se colpisci e infliggi danni, riduci di 3m la velocità del bersaglio fino all'inizio del tuo turno successivo.
* **Incalzare / Vex / Nick:** applica l'effetto tattico riportato nelle note dell'arma.`,
  },
  {
    id: 'sheet-ranger-stile-combattimento',
    title: 'Stile di Combattimento',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'stile di combattimento'],
    content: `Al **2° livello** adotti una disciplina marziale o un talento di Stile di Combattimento, ad esempio:

* **Tiro con l'Arco:** ottieni un bonus di **+2 ai tiri per colpire** effettuati con armi a distanza.
* **Combattere con Due Armi / Duellare / Difesa:** bonus specializzati per il tuo stile preferito.`,
  },
  {
    id: 'sheet-ranger-esploratore-esperto',
    title: 'Esploratore Esperto',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'esploratore esperto', 'maestria'],
    content: `Al **2° livello** perfezioni la tua capacità di sopravvivenza:

* **Maestria:** scegli una tua competenza in un'abilità (es. *Sopravvivenza*, *Furtività* o *Percezione*) per raddoppiare il Bonus di Competenza.
* **Lingue:** impari due lingue aggiuntive a tua scelta.`,
  },
  {
    id: 'sheet-ranger-consapevolezza-primordiale',
    title: 'Consapevolezza Primordiale',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'sottoclasse', 'consapevolezza'],
    content: `Dal **3° livello** scegli la tua **Specializzazione / Conclave del Ranger** (es. *Cacciatore*, *Signore delle Bestie*, *Cacciatore delle Tenebre*, *Viandante Fatato*), ottenendo nuovi privilegi ai livelli **3, 7, 11 e 15**.

Usa i campi dedicati nella scheda per annotare le capacità attive della tua sottoclasse.`,
  },
  {
    id: 'sheet-ranger-attacco-extra',
    title: 'Attacco Extra',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'attacco extra'],
    content: `A partire dal **5° livello**, quando compi l'**Azione di Attacco** nel tuo turno puoi effettuare **due attacchi** anziché uno.`,
  },
  {
    id: 'sheet-ranger-girovago',
    title: 'Girovago',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'girovago', 'velocità'],
    content: `Dal **6° livello** la tua velocità sul terreno aumenta di **+3 metri** (se non indossi un'armatura pesante) e ottieni una **Velocità di Arrampicare** e una **Velocità di Nuotare** pari alla tua velocità sul terreno.`,
  },
  {
    id: 'sheet-ranger-maestria',
    title: 'Maestria (Liv. 9)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'maestria', 'abilità'],
    content: `Al **9° livello** guadagni **Maestria** in **due Abilità** in cui sei già competente, raddoppiando il tuo Bonus di Competenza per le prove effettuate con esse.`,
  },
  {
    id: 'sheet-ranger-instancabile',
    title: 'Instancabile',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'instancabile'],
    content: `Dal **10° livello** resisti alle privazioni più estreme:

* **PF Temporanei:** come Azione, puoi conferirti **1d8 + Mod. Saggezza** Punti Ferita Temporanei (un numero di volte per Riposo Lungo pari al tuo Mod. Saggezza, minimo 1).
* **Recupero rapido:** ogni volta che completi un **Riposo Breve**, il tuo livello di **Indebolimento** si riduce di **1**.`,
  },
  {
    id: 'sheet-ranger-cacciatore-implacabile',
    title: 'Cacciatore Implacabile',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'concentrazione', 'marchio del cacciatore'],
    content: `Dal **13° livello**, subire danni non interrompe la tua **Concentrazione** per mantenere l'incantesimo **Marchio del Cacciatore**.`,
  },
  {
    id: 'sheet-ranger-velo-natura',
    title: 'Velo della Natura',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'velo della natura', 'invisibile'],
    content: `Dal **14° livello** puoi attingere alla magia naturale per scomparire alla vista: come **Azione Bonus** diventi **Invisibile** fino alla fine del tuo turno successivo (usi per Riposo Lungo pari al Mod. Saggezza, minimo 1).`,
  },
  {
    id: 'sheet-ranger-precisione-cacciatore',
    title: 'Precisione del Cacciatore',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'vantaggio', 'marchio del cacciatore'],
    content: `Dal **17° livello** ottieni **Vantaggio** ai tiri per colpire contro qualsiasi creatura attualmente marchiata dal tuo **Marchio del Cacciatore**.`,
  },
  {
    id: 'sheet-ranger-sensi-ferini',
    title: 'Sensi Ferini',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'sensi ferini', 'vista cieca'],
    content: `Al **18° livello** i tuoi sensi raggiungono una percezione sovrannaturale: ottieni **Vista Cieca 18m**, permettendoti di percepire ciò che ti circonda senza affidarti alla vista.`,
  },
  {
    id: 'sheet-ranger-dono-epico',
    title: 'Dono Epico',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'dono epico', 'talento'],
    content: `Al **19° livello** ottieni un **Dono Epico** o un talento epico a tua scelta (secondo i requisiti della classe). Usa il riquadro dedicato per annotare il dono scelto e i suoi effetti.`,
  },
  {
    id: 'sheet-ranger-sterminatore',
    title: 'Sterminatore di Nemici',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'sterminatore'],
    content: `Al **20° livello** la tua letalità contro la preda marchiata è massima: il dado danno bonus del tuo **Marchio del Cacciatore** passa da **1d6 a 1d10**.`,
  },
  {
    id: 'sheet-companion-bestia',
    title: 'Compagno Animale (Bestia)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'compagno', 'bestia'],
    content: `Il **Compagno Animale** agisce al tuo stesso turno in combattimento:

* Si muove e usa la propria Reazione autonomamente.
* Con la tua **Azione Bonus** (o sacrificando uno dei tuoi attacchi) puoi ordinargli di effettuare l'azione **Attacco**, **Scatto**, **Disimpegno** o **Aiuto**.
* In molti archetipi (es. *Signore delle Bestie*), CA, PF e bonus di attacco crescono insieme al tuo **Bonus di Competenza**.`,
  },
];

let seedingPromise: Promise<SystemRule[]> | null = null;

export async function loadAndSeedSheetManualRules(forceSyncMissing = false): Promise<SystemRule[]> {
  if (seedingPromise && !forceSyncMissing) return seedingPromise;

  const runner = (async () => {
    try {
      const res = await actions.getSystemRulesAction();
      const saved: SystemRule[] = res?.success && Array.isArray(res.data) ? res.data : [];

      const alreadySeeded =
        typeof window !== 'undefined' &&
        localStorage.getItem('dnd_sheet_rules_seeded_v2') === 'true';

      const missing = SHEET_MANUAL_RULES.filter(
        (seed) =>
          !saved.some(
            (r) =>
              r.id === seed.id ||
              (r.title || '').toLowerCase().trim() === seed.title.toLowerCase().trim()
          )
      );

      if (missing.length > 0 && (!alreadySeeded || forceSyncMissing)) {
        await actions.importSystemRulesAction(missing);
        if (typeof window !== 'undefined') {
          localStorage.setItem('dnd_sheet_rules_seeded_v2', 'true');
        }
        const refreshed = await actions.getSystemRulesAction();
        if (refreshed?.success && Array.isArray(refreshed.data)) {
          return (refreshed.data as SystemRule[]).map((r) => ({
            ...r,
            chapterTitle: r.chapterTitle ? r.chapterTitle.replace(/\s+5e\b/gi, '') : r.chapterTitle,
          }));
        }
        return [...saved, ...missing];
      }

      if (typeof window !== 'undefined' && !alreadySeeded && saved.some((r) => r.id?.startsWith('sheet-'))) {
        localStorage.setItem('dnd_sheet_rules_seeded_v2', 'true');
      }

      const merged = saved.map((r) => ({
        ...r,
        chapterTitle: r.chapterTitle ? r.chapterTitle.replace(/\s+5e\b/gi, '') : r.chapterTitle,
      }));
      for (const seed of SHEET_MANUAL_RULES) {
        if (
          !merged.some(
            (r) =>
              r.id === seed.id ||
              (r.title || '').toLowerCase().trim() === seed.title.toLowerCase().trim()
          )
        ) {
          if (!alreadySeeded) merged.push(seed);
        }
      }
      return merged;
    } catch {
      return SHEET_MANUAL_RULES;
    } finally {
      seedingPromise = null;
    }
  })();

  if (!forceSyncMissing) {
    seedingPromise = runner;
  }
  return runner;
}

export function findManualRule(
  rules: SystemRule[],
  ruleId?: string,
  ruleTitle?: string
): SystemRule | undefined {
  if (ruleId) {
    const byId = rules.find((r) => r.id === ruleId);
    if (byId) return byId;
  }
  const norm = (ruleTitle || '').toLowerCase().trim();
  if (norm) {
    const exact = rules.find((r) => (r.title || '').toLowerCase().trim() === norm);
    if (exact) return exact;
    const partial = rules.find((r) => {
      const t = (r.title || '').toLowerCase().trim();
      return t.includes(norm) || norm.includes(t);
    });
    if (partial) return partial;
  }
  if (ruleId) {
    return SHEET_MANUAL_RULES.find((r) => r.id === ruleId);
  }
  return undefined;
}
