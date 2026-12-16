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

* **Senza armatura:** 10 + Mod. Destrezza (Barbaro: **10 + DES + COS**; Monaco: **10 + DES + SAG**).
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
    content: `Possiedi un numero di **Dadi Vita** pari al tuo livello (es. **d6** per Mago e Stregone, **d8** per Bardo, Chierico, Druido, Ladro, Monaco e Warlock, **d10** per Ranger, Guerriero e Paladino, **d12** per il Barbaro).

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
    id: 'sheet-equip-carrying-capacity',
    title: 'Capacità di Trasporto & Peso in Kg',
    sourceBook: 'phb',
    chapterTitle: 'Equipaggiamento & Magia',
    tags: ['peso', 'kg', 'trasporto', 'ingombro', 'forza', 'monete'],
    content: `La tua **Capacità di Trasporto massima** indica quanti chilogrammi puoi portare comodamente senza subire penalità al movimento:

* **Formula base (D&D 5e):** **Punteggio di Forza × 7,5 kg** (es. con Forza 14 puoi trasportare fino a **105 kg**).
* **Modificatore Taglia:** **× 0,5** se *Minuscola*, **× 1** se *Piccola* o *Media*, **× 2** se *Grande*, **× 4** se *Enorme*, **× 8** se *Mastodontica*.
* **Monete:** **100 monete** di qualsiasi conio pesano **1 kg** (puoi scegliere nella scheda se includerle o meno nel calcolo).
* **Sovraccarico:** se superi la tua capacità massima di trasporto, la tua **Velocità scende a 1,5 metri** finché non alleggerisci il carico.`,
  },
  {
    id: 'sheet-mastery-drenare',
    title: 'Padronanza: Drenare (Sap / Fiaccare)',
    sourceBook: 'phb',
    chapterTitle: 'Padronanza delle Armi (5e 2024)',
    tags: ['padronanza', 'drenare', 'sap', 'fiaccare', 'armi', 'svantaggio'],
    content: `**Armi tipiche:** Lancia, Mazza, Mazzafrusto, Picco da Guerra, Spada Lunga, Stella del Mattino.

* **Effetto per il Giocatore:** quando colpisci una creatura con quest'arma, essa subisce **Svantaggio al suo prossimo tiro per colpire** effettuato prima dell'inizio del tuo prossimo turno.
* Ottima per proteggere te stesso e gli alleati in prima linea.`,
  },
  {
    id: 'sheet-mastery-graffio',
    title: 'Padronanza: Graffio (Graze)',
    sourceBook: 'phb',
    chapterTitle: 'Padronanza delle Armi (5e 2024)',
    tags: ['padronanza', 'graffio', 'graze', 'armi', 'danni'],
    content: `**Armi tipiche:** Falcione, Spadone.

* **Effetto per il Giocatore:** se il tuo tiro per colpire con quest'arma **manca** una creatura, puoi comunque infliggerle danni pari al **modificatore della caratteristica** usata per effettuare l'attacco (minimo 0; il tipo di danno è lo stesso dell'arma).
* Questo danno può essere aumentato solo aumentando il modificatore di caratteristica.`,
  },
  {
    id: 'sheet-mastery-incalzare',
    title: 'Padronanza: Incalzare (Cleave)',
    sourceBook: 'phb',
    chapterTitle: 'Padronanza delle Armi (5e 2024)',
    tags: ['padronanza', 'incalzare', 'cleave', 'armi', 'attacco extra'],
    content: `**Armi tipiche:** Alabarda, Ascia Bipenne.

* **Effetto per il Giocatore:** **1 volta per turno**, quando colpisci una creatura con un attacco in mischia con quest'arma, puoi effettuare **1 attacco in mischia gratuito** con la stessa arma contro una seconda creatura entro **1,5 m** dalla prima ed entro la tua portata.
* Se questo attacco extra colpisce, tiri i dadi danno dell'arma **senza aggiungere il tuo modificatore di caratteristica** al danno (a meno che il modificatore non sia negativo).`,
  },
  {
    id: 'sheet-mastery-lentezza',
    title: 'Padronanza: Lentezza (Slow / Rallentare)',
    sourceBook: 'phb',
    chapterTitle: 'Padronanza delle Armi (5e 2024)',
    tags: ['padronanza', 'lentezza', 'slow', 'rallentare', 'armi', 'velocità'],
    content: `**Armi tipiche:** Arco Lungo, Balestra Leggera, Fionda, Frusta, Giavellotto, Moschetto, Randello.

* **Effetto per il Giocatore:** se colpisci una creatura con quest'arma e le infliggi danni, puoi ridurre la sua **Velocità di 3 metri** fino all'inizio del tuo prossimo turno.
* Se la creatura viene colpita più volte con armi dotate di *Lentezza*, la riduzione non si somma oltre i 3 metri.`,
  },
  {
    id: 'sheet-mastery-sbilanciare',
    title: 'Padronanza: Sbilanciare (Topple)',
    sourceBook: 'phb',
    chapterTitle: 'Padronanza delle Armi (5e 2024)',
    tags: ['padronanza', 'sbilanciare', 'topple', 'armi', 'prono'],
    content: `**Armi tipiche:** Ascia da Battaglia, Bastone, Lancia da Cavaliere, Mazza Pesante, Tridente.

* **Effetto per il Giocatore:** quando colpisci una creatura con quest'arma, puoi costringerla a effettuare un **Tiro Salvezza su Costituzione** (**CD = 8 + modificatore caratteristica usato per l'attacco + Bonus di Competenza**).
* Se fallisce, la creatura cade **Prona** (concedendo Vantaggio agli attacchi in mischia contro di lei).`,
  },
  {
    id: 'sheet-mastery-scalfire',
    title: 'Padronanza: Scalfire (Nick)',
    sourceBook: 'phb',
    chapterTitle: 'Padronanza delle Armi (5e 2024)',
    tags: ['padronanza', 'scalfire', 'nick', 'armi', 'leggera', 'due armi'],
    content: `**Armi tipiche:** Falcetto, Martello Leggero, Pugnale, Scimitarra.

* **Effetto per il Giocatore:** quando effettui l'attacco extra della proprietà **Leggera**, puoi eseguirlo come parte della tua **Azione di Attacco** anziché spendere la tua **Azione Bonus**!
* Puoi applicare *Scalfire* **1 sola volta per turno** (lasciandoti l'Azione Bonus libera per incantesimi o altre manovre).`,
  },
  {
    id: 'sheet-mastery-spinta',
    title: 'Padronanza: Spinta (Push)',
    sourceBook: 'phb',
    chapterTitle: 'Padronanza delle Armi (5e 2024)',
    tags: ['padronanza', 'spinta', 'push', 'armi', 'movimento'],
    content: `**Armi tipiche:** Balestra Pesante, Martello da Guerra, Picca, Randello Pesante.

* **Effetto per il Giocatore:** quando colpisci una creatura con quest'arma, puoi **spingerla fino a 3 metri** in linea retta lontano da te, purché sia di taglia **Grande o inferiore**.
* Ottima per allontanare nemici dai compagni o spingerli in pericoli ambientali.`,
  },
  {
    id: 'sheet-mastery-vessazione',
    title: 'Padronanza: Vessazione (Vex)',
    sourceBook: 'phb',
    chapterTitle: 'Padronanza delle Armi (5e 2024)',
    tags: ['padronanza', 'vessazione', 'vex', 'armi', 'vantaggio'],
    content: `**Armi tipiche:** Arco Corto, Ascia (da mano), Balestra a Mano, Cerbottana, Dardo, Pistola, Spada Corta, Stocco.

* **Effetto per il Giocatore:** quando colpisci una creatura con quest'arma e le infliggi danni, ottieni **Vantaggio al tuo prossimo tiro per colpire** contro quella stessa creatura prima della fine del tuo prossimo turno.
* Perfetta per concatenare colpi critici o attivare l'*Attacco Furtivo* del Ladro.`,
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
    title: "Padronanza d'Armi (5e 2024)",
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ranger',
    tags: ['ranger', 'padronanza', 'armi', 'drenare', 'graffio', 'incalzare', 'lentezza', 'sbilanciare', 'scalfire', 'spinta', 'vessazione'],
    content: `L'addestramento marziale ti consente di sfruttare le **Proprietà di Padronanza (Weapon Mastery)** delle armi in cui sei competente (modificabili dopo un Riposo Lungo):

* **Drenare (Sap):** il bersaglio colpito ha *Svantaggio* al suo prossimo tiro per colpire.
* **Graffio (Graze):** anche se manchi, infliggi danni pari al tuo modificatore di caratteristica.
* **Incalzare (Cleave):** colpendo un nemico, fai 1 attacco extra contro un bersaglio adiacente a 1,5m (solo dado arma).
* **Lentezza (Slow):** riduci di 3 metri la Velocità del bersaglio colpito fino al tuo prossimo turno.
* **Sbilanciare (Topple):** il bersaglio effettua un TS Costituzione (CD 8 + Mod. Car. + Comp.) o cade *Prono*.
* **Scalfire (Nick):** l'attacco extra dell'arma *Leggera* si compie nell'Azione di Attacco anziché nell'Azione Bonus.
* **Spinta (Push):** spingi una creatura Grande o inferiore fino a 3 metri lontano da te.
* **Vessazione (Vex):** colpendo ottieni *Vantaggio* al tuo prossimo tiro per colpire contro lo stesso bersaglio.`,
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

  // === PRIVILEGI DI CLASSE BARBARO ===
  {
    id: 'sheet-barbaro-ira',
    title: 'Ira (Barbaro)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'ira', 'resistenza', 'danni'],
    content: `Con un'**Azione Bonus** entri in **Ira** (se non indossi un'armatura pesante):

* **Resistenza ai danni:** ottieni Resistenza ai danni **Contundenti, Perforanti e Taglienti**.
* **Danni da Ira:** quando effettui un attacco basato su Forza con un'arma o un colpo senz'armi e infliggi danni, aggiungi il bonus dei **Danni da Ira** (+2 ai liv. 1-8, +3 ai liv. 9-15, +4 ai liv. 16-20).
* **Vantaggio:** hai Vantaggio alle prove di Forza e ai Tiri Salvezza su Forza.
* **Durata & Recupero:** dura fino alla fine del turno successivo (puoi estenderla fino a 10 minuti effettuando un attacco, costringendo un nemico a un TS o usando un'Azione Bonus per mantenerla). Recuperi **1 utilizzo con un Riposo Breve** e tutti gli utilizzi con un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-barbaro-difesa-senza-armatura',
    title: 'Difesa Senza Armatura (Barbaro)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'ca', 'difesa senza armatura'],
    content: `Finché non indossi alcuna armatura, la tua **Classe Armatura base** è pari a **10 + Mod. Destrezza + Mod. Costituzione**. Puoi comunque impugnare uno scudo ottenendo normalmente il relativo bonus alla CA.`,
  },
  {
    id: 'sheet-barbaro-attacco-irruento',
    title: 'Attacco Irruento',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'attacco irruento', 'vantaggio'],
    content: `Dal **2° livello**, quando effettui il primo attacco del tuo turno, puoi scegliere di attaccare in modo irruento: ottieni **Vantaggio** ai tiri per colpire basati su Forza fino all'inizio del tuo turno successivo, ma i tiri per colpire contro di te hanno **Vantaggio** fino all'inizio del tuo turno successivo.`,
  },
  {
    id: 'sheet-barbaro-percezione-pericolo',
    title: 'Percezione del Pericolo',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'percezione del pericolo', 'destrezza'],
    content: `Dal **2° livello**, hai un istinto naturale per i pericoli imminenti: ottieni **Vantaggio ai Tiri Salvezza su Destrezza** (purché tu non abbia la condizione Incapacitato).`,
  },
  {
    id: 'sheet-barbaro-conoscenza-primordiale',
    title: 'Conoscenza Primordiale',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'conoscenza primordiale', 'abilità'],
    content: `Dal **3° livello** ottieni competenza in un'ulteriore abilità della lista del Barbaro. Inoltre, mentre la tua **Ira** è attiva, puoi incanalare la tua connessione primordiale per usare **Forza** (al posto della caratteristica normale) quando effettui prove di **Acrobazia, Furtività, Intimidire, Percezione o Sopravvivenza**.`,
  },
  {
    id: 'sheet-barbaro-cammino-primordiale',
    title: 'Cammino Primordiale (Sottoclasse Barbaro)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'sottoclasse', 'cammino primordiale'],
    content: `Al **3° livello** scegli il tuo **Cammino Primordiale** (es. *Berserker*, *Cuore Selvaggio*, *Albero del Mondo*, *Zelota*), ottenendo privilegi di sottoclasse ai livelli **3, 6, 10 e 14**.`,
  },
  {
    id: 'sheet-barbaro-movimento-veloce',
    title: 'Movimento Veloce',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'movimento veloce', 'velocità'],
    content: `Dal **5° livello**, finché non indossi un'armatura pesante, la tua velocità aumenta di **+3 metri**.`,
  },
  {
    id: 'sheet-barbaro-istinto-ferino',
    title: 'Istinto Ferino',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'istinto ferino', 'iniziativa'],
    content: `Dal **7° livello** hai **Vantaggio ai tiri di Iniziativa** all'inizio di ogni combattimento.`,
  },
  {
    id: 'sheet-barbaro-balzo-istintivo',
    title: 'Balzo Istintivo',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'balzo istintivo', 'ira'],
    content: `Dal **7° livello**, come parte dell'**Azione Bonus** che usi per attivare l'**Ira**, puoi muoverti immediatamente fino a **metà della tua Velocità**.`,
  },
  {
    id: 'sheet-barbaro-colpo-brutale',
    title: 'Colpo Brutale (Liv. 9 / 13 / 17)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'colpo brutale', 'danni'],
    content: `Se usi **Attacco Irruento**, puoi rinunciare al Vantaggio sul tiro per colpire basato su Forza (purché tu non abbia Svantaggio) per infliggere **1d10 danni extra** (+2d10 dal **17° livello**) e applicare un effetto speciale a scelta:

* **Colpo Poderoso (Liv. 9):** spingi il bersaglio fino a 4,5m e puoi muoverti verso di lui fino a metà della tua Velocità senza provocare attacchi di opportunità.
* **Colpo Azzoppante (Liv. 9):** riduci la Velocità del bersaglio di 4,5m fino all'inizio del tuo prossimo turno.
* **Colpo Spezzante (Liv. 13):** il bersaglio subisce penalità al prossimo TS prima dell'inizio del tuo prossimo turno pari al tuo bonus ai Danni da Ira.
* **Colpo Lacerante (Liv. 13):** quando colpisci, un alleato entro 9m ottiene Vantaggio al prossimo attacco contro lo stesso bersaglio (dal liv. 17 scegli **2 effetti** per colpo).`,
  },
  {
    id: 'sheet-barbaro-ira-implacabile',
    title: 'Ira Implacabile',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'ira implacabile', 'pf'],
    content: `Dall'**11° livello**, se scendi a **0 Punti Ferita** mentre sei in Ira e non muori sul colpo, puoi effettuare un **Tiro Salvezza su Costituzione con CD 10** per rimanere invece a un numero di PF pari al **doppio del tuo livello da Barbaro**. Ogni utilizzo successivo prima di un Riposo Breve o Lungo aumenta la CD di **+5** (la CD si resetta a 10 dopo il riposo).`,
  },
  {
    id: 'sheet-barbaro-ira-persistente',
    title: 'Ira Persistente',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'ira persistente', 'iniziativa'],
    content: `Dal **15° livello**:

* Quando tiri l'**Iniziativa**, puoi recuperare tutti gli utilizzi spesi di **Ira** (1 volta per Riposo Lungo).
* Inoltre la tua Ira termina solo se svieni o scegli volontariamente di interromperla (durata fino a 10 minuti senza bisogno di attacchi o azioni di mantenimento).`,
  },
  {
    id: 'sheet-barbaro-potenza-indomabile',
    title: 'Potenza Indomabile',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'potenza indomabile', 'forza'],
    content: `Dal **18° livello**, se il totale di una **prova di Forza** o di un **Tiro Salvezza su Forza** è inferiore al tuo punteggio di **Forza**, puoi usare il tuo punteggio di Forza al posto del totale ottenuto.`,
  },
  {
    id: 'sheet-barbaro-campione-primordiale',
    title: 'Campione Primordiale',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Barbaro',
    tags: ['barbaro', 'campione primordiale', 'forza', 'costituzione'],
    content: `Al **20° livello**, i tuoi punteggi di **Forza** e **Costituzione** aumentano di **+4**, e il loro massimo naturale diventa **25**.`,
  },

  // === PRIVILEGI DI CLASSE BARDO ===
  {
    id: 'sheet-bardo-incantesimi',
    title: 'Incantesimi del Bardo',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'incantesimi', 'trucchetti', 'carisma'],
    content: `Il **Bardo** è un incantatore completo che plasma la magia attraverso musica, parola e arte.

* **Caratteristica da incantatore:** **Carisma**.
* **Trucchetti Conosciuti:** inizi con **2 trucchetti** (3 al liv. 4, 4 al liv. 10); ogni volta che sali di livello come Bardo puoi sostituire 1 trucchetto con un altro.
* **Incantesimi Preparati:** il numero di incantesimi di 1° livello o superiore che prepari cresce salendo di livello (gli incantesimi sempre preparati da privilegi non contano nel limite). Al passaggio di livello puoi sostituire 1 incantesimo preparato con un altro che puoi lanciare.
* **Focus & Slot:** puoi usare uno **Strumento Musicale** come Focus da incantatore e recuperi tutti gli slot spesi dopo un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-bardo-ispirazione-bardica',
    title: 'Ispirazione Bardica',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'ispirazione bardica', 'azione bonus'],
    content: `Con un'**Azione Bonus**, una creatura entro 18m che può vederti o sentirti guadagna un **Dado di Ispirazione Bardica** (massimo 1 per creatura).

* **Effetto:** entro l'ora successiva, se la creatura fallisce una ProvaD20 (attacco, caratteristica o TS), può tirare e aggiungere il Dado di Ispirazione per tentare di superarla.
* **Utilizzi:** pari al tuo **Modificatore di Carisma** (minimo 1), recuperati con un **Riposo Lungo** (e anche con un **Riposo Breve** dal 5° livello).
* **Progressione del Dado:** **d6** (Liv. 1) → **d8** (Liv. 5) → **d10** (Liv. 10) → **d12** (Liv. 15).`,
  },
  {
    id: 'sheet-bardo-factotum',
    title: 'Factotum',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'factotum', 'abilità', 'iniziativa'],
    content: `Dal **2° livello** aggiungi **metà del tuo Bonus di Competenza** (arrotondato per difetto) a qualsiasi prova di Abilità (inclusa l'Iniziativa se non sei già competente) in cui non possiedi già competenza.`,
  },
  {
    id: 'sheet-bardo-maestria',
    title: 'Maestria (Bardo)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'maestria', 'abilità'],
    content: `Al **2° livello** scegli **2 Abilità** in cui sei competente (e altre 2 al **9° livello**): aggiungi **due volte il tuo Bonus di Competenza** alle Prove di Caratteristica effettuate con quelle abilità.`,
  },
  {
    id: 'sheet-bardo-collegio-bardico',
    title: 'Collegio Bardico (Sottoclasse Bardo)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'sottoclasse', 'collegio bardico'],
    content: `Al **3° livello** scegli il tuo **Collegio Bardico** (es. *Collegio della Sapienza*, *Collegio del Valore*, *Collegio della Danza*, *Collegio del Glamour*), ottenendo privilegi di sottoclasse ai livelli **3, 6 e 14**.`,
  },
  {
    id: 'sheet-bardo-fonte-ispirazione',
    title: 'Fonte di Ispirazione',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'fonte di ispirazione', 'riposo breve'],
    content: `Dal **5° livello**:

* Recuperi tutti gli utilizzi spesi di **Ispirazione Bardica** ogni volta che completi un **Riposo Breve** o un **Riposo Lungo**.
* Inoltre puoi spendere **1 Slot Incantesimo** per utilizzare Ispirazione Bardica anche quando hai esaurito i tuoi usi.`,
  },
  {
    id: 'sheet-bardo-controfascino',
    title: 'Controfascino',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'controfascino', 'reazione', 'affascinato', 'spaventato'],
    content: `Dal **7° livello**, quando tu o una creatura entro **18m** da te fallite un **Tiro Salvezza** contro una condizione di **Affascinato** o **Spaventato**, puoi usare la tua **Reazione** per consentire alla creatura di ripetere immediatamente il Tiro Salvezza con **Vantaggio**.`,
  },
  {
    id: 'sheet-bardo-segreti-magici',
    title: 'Segreti Magici',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'segreti magici', 'incantesimi'],
    content: `Dal **10° livello**, la tua padronanza arcana supera i confini della tradizione bardica: ogni volta che prepari o sostituisci incantesimi, puoi scegliere incantesimi anche dalle liste di **Chierico, Druido e Mago**. Quegli incantesimi contano a tutti gli effetti come **Incantesimi da Bardo** per te.`,
  },
  {
    id: 'sheet-bardo-ispirazione-superiore',
    title: 'Ispirazione Superiore',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'ispirazione superiore', 'iniziativa'],
    content: `Dal **18° livello**, se effettui una **Prova di Iniziativa** e hai meno di 2 utilizzi di **Ispirazione Bardica** disponibili, recuperi immediatamente abbastanza utilizzi da averne almeno **2**.`,
  },
  {
    id: 'sheet-bardo-parole-creazione',
    title: 'Parole della Creazione',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Bardo',
    tags: ['bardo', 'parole della creazione', 'parola del potere'],
    content: `Al **20° livello** padroneggi le parole primordiali della realtà:

* Hai sempre preparati **Parola del Potere: Guarire** e **Parola del Potere: Uccidere** (non contano nel numero di incantesimi preparati).
* Quando lanci uno di questi due incantesimi, puoi scegliere anche un **secondo bersaglio** entro **1,5m** dal primo.`,
  },

  // === PRIVILEGI DI CLASSE CHIERICO ===
  {
    id: 'sheet-chierico-incantesimi',
    title: 'Incantesimi del Chierico',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Chierico',
    tags: ['chierico', 'incantesimi', 'trucchetti', 'saggezza'],
    content: `Il **Chierico** è un incantatore completo che canalizza il potere divino tramite la preghiera e il proprio Simbolo Sacro.

* **Caratteristica da incantatore:** **Saggezza**.
* **Trucchetti Conosciuti:** inizi con **3 trucchetti** (4 al liv. 4, 5 al liv. 10; +1 se scegli *Taumaturgo*). Ogni volta che sali di livello come Chierico puoi cambiare un Trucchetto.
* **Incantesimi Preparati:** prepari un numero di incantesimi di 1° livello o superiore pari al valore indicato per il tuo livello. Gli incantesimi sempre preparati da privilegi o dal Dominio Divino non valgono nel conteggio. Dopo un **Riposo Lungo** puoi cambiare la lista dei tuoi incantesimi preparati.
* **Focus & Slot:** puoi usare un **Simbolo Sacro** come Focus da incantatore e recuperi tutti gli slot spesi dopo un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-chierico-ordine-divino',
    title: 'Ordine Divino (Protettore / Taumaturgo)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Chierico',
    tags: ['chierico', 'ordine divino', 'protettore', 'taumaturgo'],
    content: `Al **1° livello** ti dedichi a uno dei seguenti ruoli sacri:

* **Protettore:** ottieni competenza nelle **Armi Marziali** e addestramento nelle **Armature Pesanti**.
* **Taumaturgo:** conosci **1 Trucchetto da Chierico aggiuntivo** e ottieni un bonus alle prove di **Arcano** e **Religione** pari al tuo **Modificatore di Saggezza** (minimo +1).`,
  },
  {
    id: 'sheet-chierico-incanalare-divinita',
    title: 'Incanalare Divinità (Scintilla Divina & Scacciare Non Morti)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Chierico',
    tags: ['chierico', 'incanalare divinità', 'scintilla divina', 'scacciare non morti'],
    content: `Dal **2° livello** puoi incanalare energia divina direttamente dalla tua divinità (la CD è quella dei tuoi Incantesimi; recuperi **1 utilizzo** dopo un **Riposo Breve** e tutti gli usi dopo un **Riposo Lungo**):

* **Scintilla Divina (⬟ Azione):** punti il tuo simbolo sacro verso una creatura entro **9m** per curarle **1d8 + Mod. Saggezza** PF oppure costringerla a un **TS su Costituzione** per infliggerle tali danni **Radiosi** o **Necrotici** (metà danni se supera il TS). I dadi aumentano a **2d8** (Liv. 7), **3d8** (Liv. 13) e **4d8** (Liv. 18).
* **Scacciare Non Morti (⬟ Azione):** esponi il tuo simbolo sacro; ogni **Non Morto** entro **9m** deve superare un **TS su Saggezza** o diventare **Spaventato e Incapacitato** per **1 minuto** (termina se subisce danni o se diventi Incapacitato/Morto).`,
  },
  {
    id: 'sheet-chierico-dominio-divino',
    title: 'Dominio Divino (Sottoclasse Chierico)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Chierico',
    tags: ['chierico', 'sottoclasse', 'dominio divino'],
    content: `Al **3° livello** scegli il tuo **Dominio Divino** (es. *Dominio della Luce*, *Dominio della Vita*, *Dominio della Guerra*, *Dominio dell'Inganno*), ottenendo incantesimi sempre preparati e privilegi di dominio ai livelli **3, 6 e 17**.`,
  },
  {
    id: 'sheet-chierico-bruciare-non-morti',
    title: 'Bruciare Non Morti',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Chierico',
    tags: ['chierico', 'bruciare non morti', 'radiosi'],
    content: `Dal **5° livello**, quando usi **Scacciare Non Morti** tiri un numero di **d8** pari al tuo **Modificatore di Saggezza** (minimo 1d8). Ogni Non Morto che ha fallito il TS di scacciare subisce la somma di quei dadi come **danni Radiosi**, e questo danno non termina l'effetto di Scacciare Non Morti.`,
  },
  {
    id: 'sheet-chierico-colpi-benedetti',
    title: 'Colpi Benedetti (Colpo Benedetto / Incantesimi Potenti)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Chierico',
    tags: ['chierico', 'colpi benedetti', 'incantesimi potenti'],
    content: `Al **7° livello** scegli una delle due opzioni seguenti (entrambe si potenziano al **14° livello**):

* **Colpo Benedetto:** una volta per turno, quando colpisci con un Attacco con Arma, aggiungi **1d8 danni Radiosi o Necrotici** (**2d8** al Liv. 14).
* **Incantesimi Potenti:** aggiungi il tuo **Modificatore di Saggezza** ai danni dei tuoi Trucchetti da Chierico. Al **Liv. 14**, quando infliggi danni a una creatura con un Trucchetto da Chierico, tu o una creatura entro 18m guadagnate **2 × Mod. Saggezza PF Temporanei**.`,
  },
  {
    id: 'sheet-chierico-intervento-divino',
    title: 'Intervento Divino & Intervento Divino Superiore',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Chierico',
    tags: ['chierico', 'intervento divino', 'desiderio'],
    content: `* **Intervento Divino (Liv. 10, ⬟ Azione):** lanci un incantesimo da Chierico di **5° livello o inferiore** senza consumare Slot Incantesimo né componenti Materiali, purché il tempo di lancio non sia Reazione (**1 volta per Riposo Lungo**).
* **Intervento Divino Superiore (Liv. 20):** quando usi Intervento Divino puoi scegliere qualsiasi effetto dell'incantesimo **Desiderio**. Se lo usi in questo modo, non potrai riutilizzare questa capacità per **2d4 Riposi Lunghi**.`,
  },

  // === PRIVILEGI DI CLASSE DRUIDO ===
  {
    id: 'sheet-druido-incantesimi',
    title: 'Incantesimi del Druido',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Druido',
    tags: ['druido', 'incantesimi', 'trucchetti', 'saggezza'],
    content: `Il **Druido** è un incantatore completo che canalizza le forze primordiali della natura tramite un Focus Druidico.

* **Caratteristica da incantatore:** **Saggezza**.
* **Trucchetti Conosciuti:** inizi con **2 trucchetti** (3 al liv. 4, 4 al liv. 10; +1 se scegli *Mago* in Ordine Primordiale). Ogni volta che guadagni un livello da Druido puoi cambiare 1 Trucchetto.
* **Incantesimi Preparati:** prepari un numero di incantesimi di 1° livello o superiore pari al valore indicato per il tuo livello (quelli sempre preparati non contano nel limite). Ad ogni livello in cui il valore aumenta scegli un nuovo incantesimo; dopo un **Riposo Lungo** puoi cambiare la lista degli incantesimi preparati.
* **Focus & Slot:** puoi usare un **Focus Druidico** come Focus e recuperi tutti gli slot spesi dopo un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-druido-druidico',
    title: 'Druidico',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Druido',
    tags: ['druido', 'druidico', 'parlare con gli animali'],
    content: `Conosci la lingua segreta dei Druidi fin dal **1° livello**:

* Hai sempre preparato l'incantesimo **Parlare con gli Animali** (non conta nel limite di incantesimi preparati).
* Puoi lasciare messaggi nascosti comprensibili a chi conosce il **Druidico**: altre creature devono superare una prova con **CD 15** per accorgersi della presenza del messaggio, ma non possono decifrarlo senza magia.`,
  },
  {
    id: 'sheet-druido-ordine-primordiale',
    title: 'Ordine Primordiale (Mago / Custode)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Druido',
    tags: ['druido', 'ordine primordiale', 'mago', 'custode'],
    content: `Al **1° livello** scegli la tua vocazione druidica tra:

* **Mago:** conosci **1 Trucchetto da Druido extra** e aggiungi il tuo **Modificatore di Saggezza** alle prove di **Intelligenza (Arcano o Natura)**.
* **Custode:** ottieni competenza nelle **Armi da Guerra (Marziali)** e addestramento nelle **Armature Medie**.`,
  },
  {
    id: 'sheet-druido-forma-selvatica',
    title: 'Forma Selvatica & Compagno Selvatico',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Druido',
    tags: ['druido', 'forma selvatica', 'compagno selvatico', 'bestia'],
    content: `Dal **2° livello** puoi trasformarti in una Bestia usando un'**Azione Bonus (▲)** (2 usi dal liv. 2, 3 dal liv. 6, 4 dal liv. 17; recuperi **1 uso** con un **Riposo Breve** e tutti con un **Riposo Lungo**):

* **Punti Ferita:** ottieni **PF Temporanei** pari al tuo **Livello da Druido**.
* **Statistiche & Competenze:** sostituisci **Forza e Destrezza** con quelle della Bestia e aggiungi alle tue le competenze della Bestia. Per **Prove e Tiri Salvezza** usi il valore maggiore tra il tuo bonus e quello della Bestia.
* **Incantesimi & Oggetti:** non puoi lanciare incantesimi in Forma Selvatica, ma puoi mantenere la **Concentrazione** su incantesimi già attivi. L'equipaggiamento può essere usato limitatamente all'anatomia della Bestia, cadere a terra o fondersi (quello fuso non funziona).
* **Durata:** dura un numero di ore pari a **Livello Druido / 2**, finché non sei **Morto o Incapacitato**, o finché non termini la forma con un'**Azione Bonus (▲)**.
* **Compagno Selvatico (⬟ Azione):** dal **2° livello** puoi spendere **1 Slot di Forma Selvatica** per lanciare **Trova Famiglio** senza componenti Materiali (il famiglio scompare dopo un **Riposo Lungo**).`,
  },
  {
    id: 'sheet-druido-circolo-druidico',
    title: 'Circolo Druidico (Sottoclasse Druido)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Druido',
    tags: ['druido', 'sottoclasse', 'circolo druidico'],
    content: `Al **3° livello** scegli il tuo **Circolo Druidico** (es. *Circolo della Terra*, *Circolo della Luna*, *Circolo del Mare*, *Circolo delle Stelle*), ottenendo privilegi di sottoclasse ai livelli **3, 6, 10 e 14**.`,
  },
  {
    id: 'sheet-druido-rinascita-selvatica',
    title: 'Rinascita Selvatica',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Druido',
    tags: ['druido', 'rinascita selvatica', 'forma selvatica', 'slot'],
    content: `Dal **5° livello** scambi liberamente energia magica e ferina:

* Una volta per turno, puoi spendere **1 Slot Incantesimo** per attivare **Forma Selvatica** anche se non hai più usi disponibili.
* **1 volta ogni Riposo Lungo**, puoi spendere **1 Slot di Forma Selvatica** per ottenere **1 Slot Incantesimo di 1° Livello**.`,
  },
  {
    id: 'sheet-druido-furia-elementale',
    title: 'Furia Elementale (Colpo Primordiale / Incantesimi Potenti)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Druido',
    tags: ['druido', 'furia elementale', 'colpo primordiale', 'incantesimi potenti'],
    content: `Al **7° livello** scegli una delle due affinità elementali seguenti:

* **Colpo Primordiale:** una volta per turno, quando colpisci con un **Attacco con Arma** o in **Forma Selvatica**, aggiungi **1d8 danni** da **Fuoco, Freddo, Fulmine o Tuono** a tua scelta (sale a **2d8** al **Liv. 14**).
* **Incantesimi Potenti:** aggiungi il tuo **Modificatore di Saggezza** ai danni dei tuoi **Trucchetti da Druido**. Al **Liv. 15**, quando lanci un Trucchetto da Druido con raggio di **3m o superiore**, il raggio diventa **90m**.`,
  },
  {
    id: 'sheet-druido-incantesimi-bestiali',
    title: 'Incantesimi Bestiali',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Druido',
    tags: ['druido', 'incantesimi bestiali', 'forma selvatica'],
    content: `Dal **18° livello** puoi lanciare i tuoi **Incantesimi da Druido** anche mentre sei trasformato in **Forma Selvatica**, purché non richiedano componenti Materiali dotati di un costo specifico.`,
  },
  {
    id: 'sheet-druido-arcidruido',
    title: 'Arcidruido',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Druido',
    tags: ['druido', 'arcidruido', 'forma selvatica', 'slot'],
    content: `Al **20° livello** raggiungi l'apice del potere primordiale:

* **Iniziativa Primordiale:** se non hai più Slot di **Forma Selvatica** quando tiri l'**Iniziativa**, ne recuperi subito **1**.
* **Longevità Naturale:** il tuo corpo invecchia di **1 solo anno** ogni **10 anni** trascorsi.
* **Conversione Arcana:** puoi convertire Slot di **Forma Selvatica** in **Slot Incantesimo** (**1 Forma Selvatica = 2 Livelli di Slot Incantesimo**).`,
  },

  // === PRIVILEGI DI CLASSE GUERRIERO ===
  {
    id: 'sheet-guerriero-stile-combattimento',
    title: 'Stile di Combattimento (Guerriero)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'stile di combattimento', 'armi'],
    content: `Al **1° livello** ottieni un talento di **Stile di Combattimento** a tua scelta, ad esempio:

* **Combattere con Armi Possenti:** ritiri 1 e 2 sui dadi danno delle armi da mischia impugnate a due mani.
* **Difesa:** ottieni **+1 alla Classe Armatura** mentre indossi un'armatura.
* **Duellare:** **+2 ai tiri per i danni** quando impugni un'arma da mischia in una mano e nessuna altra arma.
* **Protezione / Intercettare:** usa la tua Reazione per difendere gli alleati adiacenti.
* **Tiro con l'Arco:** **+2 ai tiri per colpire** con armi a distanza.`,
  },
  {
    id: 'sheet-guerriero-recuperare-energie',
    title: 'Recuperare Energie',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'recuperare energie', 'azione bonus', 'pf'],
    content: `Dal **1° livello** attingi a una riserva di vigore fisico:

* Con un'**Azione Bonus (▲)** recuperi **1d10 + Livello da Guerriero Punti Ferita**.
* **Utilizzi:** **2** (Liv. 1-3), **3** (Liv. 4-9), **4** (Liv. 10-20). Recuperi **1 utilizzo** dopo un **Riposo Breve** e tutti gli utilizzi dopo un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-guerriero-azione-impetuosa',
    title: 'Azione Impetuosa',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'azione impetuosa', 'azione extra'],
    content: `Dal **2° livello**, nel tuo turno puoi spingerti oltre i tuoi limiti normali per eseguire **un'Azione aggiuntiva** (eccetto l'azione **Magia**).

* **Utilizzi:** **1 volta** tra un **Riposo Breve o Lungo** (**2 volte** per riposo a partire dal **17° livello**).`,
  },
  {
    id: 'sheet-guerriero-mente-tattica',
    title: 'Mente Tattica',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'mente tattica', 'abilità', 'recuperare energie'],
    content: `Dal **2° livello**, quando fallisci una **Prova di Abilità**, puoi spendere un utilizzo di **Recuperare Energie** per tirare **1d10** e aggiungerlo alla prova al posto di curarti. Se nonostante l'aggiunta la prova fallisce comunque, l'utilizzo di Recuperare Energie **non viene consumato**.`,
  },
  {
    id: 'sheet-guerriero-archetipo-marziale',
    title: 'Archetipo Marziale (Sottoclasse Guerriero)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'sottoclasse', 'archetipo marziale', 'cavaliere mistico'],
    content: `Al **3° livello** scegli il tuo **Archetipo Marziale** (es. *Campione*, *Maestro di Battaglia*, *Cavaliere Mistico*, *Guerriero Psichico*), ottenendo privilegi di sottoclasse ai livelli **3, 7, 10, 15 e 18**.

Se scegli **Cavaliere Mistico**, sblocchi la lista incantesimi basata su **Intelligenza** nella pagina **Incantesimi** (Slot fino al 4° livello).`,
  },
  {
    id: 'sheet-guerriero-attacco-extra',
    title: 'Attacco Extra (Guerriero)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'attacco extra', 'attacchi'],
    content: `Il Guerriero supera ogni altra classe marziale nel numero di colpi sferrati con l'**Azione di Attacco**:

* **Livello 5:** effettui **2 attacchi**.
* **Livello 11:** effettui **3 attacchi**.
* **Livello 20 (3 Attacchi Extra):** effettui **4 attacchi**.`,
  },
  {
    id: 'sheet-guerriero-spostamento-tattico',
    title: 'Spostamento Tattico',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'spostamento tattico', 'movimento', 'ado'],
    content: `Dal **5° livello**, ogni volta che attivi **Recuperare Energie** con la tua **Azione Bonus (▲)**, puoi anche muoverti fino a **metà della tua Velocità** senza provocare **Attacchi di Opportunità** come parte della stessa Azione Bonus.`,
  },
  {
    id: 'sheet-guerriero-indomito',
    title: 'Indomito',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'indomito', 'tiro salvezza'],
    content: `Dal **9° livello**, se fallisci un **Tiro Salvezza**, puoi scegliere di **ritirarlo** (aggiungendo un bonus pari al tuo **Livello da Guerriero** al nuovo tiro nelle regole 2024; devi tenere il nuovo risultato).

* **Utilizzi:** **1 volta** per **Riposo Lungo** (**2** dal Liv. 13, **3** dal Liv. 17).`,
  },
  {
    id: 'sheet-guerriero-signore-tattiche',
    title: 'Signore delle Tattiche',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'signore delle tattiche', 'padronanza', 'spinta', 'fiaccare', 'rallentare'],
    content: `Dal **9° livello**, quando attacchi con un'arma di cui possiedi la **Padronanza d'Armi**, puoi sostituire la proprietà di padronanza di quell'arma con **Spinta (Push)**, **Fiaccare (Sap)** o **Rallentare (Slow)** per quel singolo attacco.`,
  },
  {
    id: 'sheet-guerriero-attacchi-studiati',
    title: 'Attacchi Studiati',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Guerriero',
    tags: ['guerriero', 'attacchi studiati', 'vantaggio'],
    content: `Dal **13° livello** impari subito dai tuoi errori in combattimento: se **manchi** un tiro per colpire contro una creatura, ottieni **Vantaggio** al tuo **prossimo tiro per colpire** contro lo stesso bersaglio prima della fine del tuo turno successivo.`,
  },

  // === PRIVILEGI DI CLASSE LADRO ===
  {
    id: 'sheet-ladro-attacco-furtivo',
    title: 'Attacco Furtivo',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'attacco furtivo', 'danni', 'vantaggio'],
    content: `Una volta per turno, puoi infliggere danni extra (**1d6** al 1° livello, **+1d6** ogni 2 livelli fino a **10d6** al 19° livello) a una creatura che colpisci con un'arma **a Distanza** o dotata della proprietà **Accurata**, purché:

* Tu abbia **Vantaggio** al tiro per colpire, **oppure**
* Un alleato non **Incapacitato** si trovi entro **1,5m** dal bersaglio e tu non abbia **Svantaggio** al tiro per colpire.

I danni extra sono dello stesso tipo dell'arma usata.`,
  },
  {
    id: 'sheet-ladro-gergo-ladresco',
    title: 'Gergo Ladresco',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'gergo ladresco', 'linguaggi'],
    content: `Conosci il **Gergo Ladresco**, un insieme segreto di dialetti, gerghi e simboli usato da ladri e spie per scambiarsi messaggi nascosti, oltre a **1 Linguaggio aggiuntivo** a tua scelta.`,
  },
  {
    id: 'sheet-ladro-maestria',
    title: 'Maestria (Ladro)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'maestria', 'abilità'],
    content: `Al **1° livello** ottieni **Maestria** in **2 Abilità** in cui sei competente (raddoppiando il Bonus di Competenza per le prove con quelle abilità), e guadagni Maestria in **altre 2 Abilità** al **6° livello**.`,
  },
  {
    id: 'sheet-ladro-azione-scaltra',
    title: 'Azione Scaltra',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'azione scaltra', 'azione bonus'],
    content: `Dal **2° livello**, la tua prontezza di riflessi ti permette di usare un'**Azione Bonus (▲)** in ogni tuo turno per eseguire una tra le azioni **Disimpegno**, **Nascondersi** o **Scatto**.`,
  },
  {
    id: 'sheet-ladro-mira-ferma',
    title: 'Mira Ferma',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'mira ferma', 'azione bonus', 'vantaggio'],
    content: `Dal **3° livello**, puoi spendere un'**Azione Bonus (▲)** per ottenere **Vantaggio** al tuo prossimo tiro per colpire in questo turno.

* Puoi usare questo privilegio solo se **non ti sei ancora mosso** in questo turno, e dopo averlo usato la tua **Velocità diventa 0** fino alla fine del turno.`,
  },
  {
    id: 'sheet-ladro-archetipo-ladresco',
    title: 'Archetipo Ladresco (Sottoclasse Ladro)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'sottoclasse', 'archetipo ladresco', 'mistificatore arcano'],
    content: `Al **3° livello** scegli il tuo **Archetipo Ladresco** (es. *Furfante*, *Assassino*, *Mistificatore Arcano*, *Lama dell'Anima*), ottenendo privilegi di sottoclasse ai livelli **3, 9, 13 e 17**.

Se scegli **Mistificatore Arcano**, utilizzi **Intelligenza** come caratteristica da incantatore nella pagina **Incantesimi** (Slot fino al 4° livello).`,
  },
  {
    id: 'sheet-ladro-schivata-prodigiosa',
    title: 'Schivata Prodigiosa',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'schivata prodigiosa', 'reazione', 'danni'],
    content: `Dal **5° livello**, quando un attaccante che puoi vedere ti colpisce con un tiro per colpire, puoi usare la tua **Reazione (◆)** per **dimezzare i danni** dell'attacco contro di te.`,
  },
  {
    id: 'sheet-ladro-colpo-astuto',
    title: 'Colpo Astuto & Colpi Subdoli',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'colpo astuto', 'colpi subdoli', 'attacco furtivo'],
    content: `Dal **5° livello**, quando infliggi danni da **Attacco Furtivo**, puoi rinunciare a uno o più **d6** di danno per applicare un effetto speciale (CD indicata nella scheda **8 + INT + Competenza**, oppure DES dove concordato col Master):

* **Avvelenamento (Costo 1d6):** il bersaglio effettua un TS COS per non essere **Avvelenato** per 1 minuto (richiede Kit da Avvelenatore; ripete il TS a fine turno).
* **Sbilanciare (Costo 1d6):** il bersaglio effettua un TS DES per non cadere **Prono**.
* **Ritirarsi (Costo 1d6):** subito dopo l'attacco ti muovi fino a metà della tua Velocità senza provocare **Attacchi di Opportunità**.
* **Livello 11:** puoi applicare fino a **2 effetti** sullo stesso Attacco Furtivo pagando entrambi i costi in d6.
* **Colpi Subdoli (Livello 14):** sblocchi **Muovere** (costo **2d6**: se il bersaglio fallisce il TS DES muove di ⬟/▲ senza AdO o simili effetti tattici), **Svenuto** (costo **6d6**: TS COS per non cadere **Privo di Sensi** per 1 minuto o finché subisce danni) e **Accecato** (costo **3d6**: TS COS per non essere **Accecato** fino alla fine del suo prossimo turno).`,
  },
  {
    id: 'sheet-ladro-elusione',
    title: 'Elusione',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'elusione', 'destrezza', 'tiri salvezza'],
    content: `Dal **7° livello**, finché non hai la condizione **Incapacitato**, quando sei soggetto a un effetto che ti permette di effettuare un **Tiro Salvezza su Destrezza** per subire metà danni, non subisci **alcun danno** se superi il tiro e subisci solo **metà danni** se fallisci.`,
  },
  {
    id: 'sheet-ladro-dote-affidabile',
    title: 'Dote Affidabile',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'dote affidabile', 'abilità'],
    content: `Dal **7° livello**, ogni volta che effettui una **Prova di Abilità** in cui sei **Competente**, puoi considerare qualsiasi risultato di **9 o inferiore** sul d20 come un **10**.`,
  },
  {
    id: 'sheet-ladro-mente-sfuggente',
    title: 'Mente Sfuggente',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'mente sfuggente', 'saggezza', 'carisma', 'tiri salvezza'],
    content: `Dal **15° livello** acquisisci una straordinaria lucidità mentale e diventi **Competente nei Tiri Salvezza su Saggezza (SAG) e Carisma (CAR)**.`,
  },
  {
    id: 'sheet-ladro-inafferrabile',
    title: 'Inafferrabile',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'inafferrabile', 'vantaggio'],
    content: `Dal **18° livello**, finché non hai la condizione **Incapacitato**, nessun tiro per colpire contro di te può avere **Vantaggio**.`,
  },
  {
    id: 'sheet-ladro-colpo-di-fortuna',
    title: 'Colpo di Fortuna',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Ladro',
    tags: ['ladro', 'colpo di fortuna', '20 naturale'],
    content: `Al **20° livello**, quando fallisci un **D20Test** (prova di caratteristica, tiro per colpire o tiro salvezza), puoi trasformare il risultato del d20 in un **20 naturale**. Recuperi questo utilizzo dopo un **Riposo Breve o Lungo** (1 volta per Riposo Lungo sulla scheda base).`,
  },

  // === PRIVILEGI DI CLASSE MAGO ===
  {
    id: 'sheet-mago-incantesimi',
    title: 'Incantesimi & Libro degli Incantesimi (Mago)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Mago',
    tags: ['mago', 'incantesimi', 'libro', 'trucchetti', 'intelligenza'],
    content: `Il **Mago** è lo studioso supremo della magia arcana, che conserva il proprio sapere in un **Libro degli Incantesimi**.

* **Caratteristica da incantatore:** **Intelligenza**.
* **Trucchetti Conosciuti:** inizi con **3 trucchetti** (**4** al liv. 4, **5** al liv. 10). Ogni volta che guadagni un livello da Mago puoi cambiare un Trucchetto.
* **Libro degli Incantesimi:** contiene gli incantesimi di 1° livello o superiore che conosci; aggiungi gratuitamente **2 incantesimi** al tuo libro ad ogni nuovo livello da Mago.
* **Incantesimi Preparati:** prepari un numero di incantesimi dal tuo libro pari al valore indicato per il tuo livello (quelli sempre preparati da privilegi non valgono nel conteggio). Dopo un **Riposo Lungo** puoi cambiare gli incantesimi preparati con altri presenti nel tuo libro.
* **Focus & Slot:** puoi usare un **Focus Arcano** come Focus da incantatore e recuperi tutti gli slot spesi dopo un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-mago-recupero-arcano',
    title: 'Recupero Arcano',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Mago',
    tags: ['mago', 'recupero arcano', 'slot', 'riposo breve'],
    content: `Fin dal **1° livello**, una volta per **Riposo Lungo**, quando completi un **Riposo Breve** puoi recuperare **Slot Incantesimo spesi** la cui somma dei livelli sia pari o inferiore alla **metà del tuo Livello da Mago (arrotondato per eccesso)**.

* Nessuno degli slot recuperati può essere di **6° livello o superiore**.`,
  },
  {
    id: 'sheet-mago-adepto-rituali',
    title: 'Adepto dei Rituali',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Mago',
    tags: ['mago', 'adepto dei rituali', 'rituale'],
    content: `Fin dal **1° livello**, puoi lanciare come **Rituale** qualsiasi incantesimo con il Tag **[Rituale]** presente nel tuo **Libro degli Incantesimi**, anche se non lo hai attualmente **Preparato**.`,
  },
  {
    id: 'sheet-mago-studioso',
    title: 'Studioso',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Mago',
    tags: ['mago', 'studioso', 'maestria', 'abilità'],
    content: `Al **2° livello** approfondisci i tuoi studi accademici e guadagni **Maestria (★)** in una Abilità in cui sei già competente, scegliendo tra: **Arcano, Indagare, Medicina, Religione o Storia**.`,
  },
  {
    id: 'sheet-mago-tradizione-arcana',
    title: 'Tradizione Arcana (Sottoclasse Mago)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Mago',
    tags: ['mago', 'sottoclasse', 'tradizione arcana'],
    content: `Al **3° livello** scegli la tua **Tradizione Arcana** (es. *Abiuratore*, *Divinatore*, *Evocatore*, *Illusionista*), ottenendo privilegi di sottoclasse ai livelli **3, 6, 10 e 14**.`,
  },
  {
    id: 'sheet-mago-memorizzare-incantesimi',
    title: 'Memorizzare Incantesimi',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Mago',
    tags: ['mago', 'memorizzare incantesimi', 'riposo breve'],
    content: `Dal **5° livello**, ogni volta che completi un **Riposo Breve**, puoi sostituire **un Incantesimo Preparato** con un altro incantesimo presente nel tuo **Libro degli Incantesimi**.`,
  },
  {
    id: 'sheet-mago-maestria-incantesimi',
    title: 'Maestria negli Incantesimi',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Mago',
    tags: ['mago', 'maestria negli incantesimi', 'riposo lungo'],
    content: `Dal **18° livello**, quando completi un **Riposo Lungo**, puoi scegliere dal tuo libro **1 incantesimo di 1° livello** e **1 incantesimo di 2° livello** (con tempo di lancio Azione) e considerarli sempre **Preparati**. Puoi lanciarli al **minimo del loro livello** senza spendere alcuno **Slot Incantesimo**.`,
  },
  {
    id: 'sheet-mago-incantesimi-personali',
    title: 'Incantesimi Personali',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Mago',
    tags: ['mago', 'incantesimi personali', 'riposo breve'],
    content: `Al **20° livello** padroneggi alla perfezione **3 Incantesimi** dal tuo libro (in genere di 3° livello nella tradizione classica, o secondo le note della scheda): li consideri sempre **Preparati** e, **1 volta ogni Riposo Breve o Lungo**, puoi lanciare ciascuno di questi 3 incantesimi al **minimo del suo livello** senza spendere **Slot Incantesimo**.`,
  },

  // === PRIVILEGI DI CLASSE MONACO ===
  {
    id: 'sheet-monaco-arti-marziali',
    title: 'Arti Marziali',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'arti marziali', 'colpo senzarmi', 'destrezza'],
    content: `Fin dal **1° livello**, finché non equipaggi **Scudi** o **Armi non Leggere**, padroneggi le **Arti Marziali**:

* Puoi usare **Destrezza (DES)** al posto di Forza per i tiri per colpire e i danni dei tuoi **Colpi senz'Armi** e delle **Armi da Monaco**, nonché per la CD delle mosse **Afferra** e **Spinta**.
* **Azione Bonus (▲):** puoi eseguire un attacco extra con un **Colpo senz'Armi**.
* Il dado danno del **Colpo senz'Armi** e delle **Armi da Monaco** aumenta con il livello: **d6** (liv. 1), **d8** (liv. 5), **d10** (liv. 11), **d12** (liv. 17).`,
  },
  {
    id: 'sheet-monaco-difesa-senza-armatura',
    title: 'Difesa Senza Armatura (Monaco)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'difesa senza armatura', 'ca', 'saggezza'],
    content: `Fin dal **1° livello**, finché non indossi **Armature** né impugni **Scudi**, la tua **Classe Armatura** base è pari a **10 + Mod. Destrezza + Mod. Saggezza**.`,
  },
  {
    id: 'sheet-monaco-concentrazione',
    title: 'Concentrazione da Monaco (Punti Focus)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'concentrazione', 'focus', 'pk', 'raffica di colpi'],
    content: `Dal **2° livello** attingi all'energia interiore tramite i **Punti Concentrazione (PK)** (pari al tuo livello da Monaco; CD Focus = **8 + Competenza + SAG**). Recuperi tutti i PK spesi con un **Riposo Breve o Lungo**:

* **Raffica di Colpi (▲, 1 PK):** esegui **2 Attacchi** con **Colpi senz'Armi** come Azione Bonus.
* **Difesa Paziente (▲, 1 PK):** esegui **Schivata** e **Disimpegno** come Azione Bonus (puoi anche usare Disimpegno gratuitamente senza spendere PK dove previsto dalla variante di tavolo, oppure **1 PK** per combinare Schivata + Disimpegno).
* **Passo del Vento:** lo **Scatto** diventa un'Azione Bonus; spendendo **▲ e 1 PK** esegui **Scatto e Disimpegno** raddoppiando la distanza di **Salto** per questo turno.`,
  },
  {
    id: 'sheet-monaco-metabolismo-straordinario',
    title: 'Metabolismo Straordinario',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'metabolismo straordinario', 'iniziativa', 'cura'],
    content: `Dal **2° livello**, **1 volta ogni Riposo Lungo**, quando tiri **Iniziativa** recuperi tutti i tuoi **Punti Concentrazione (PK)** spesi e recuperi PF pari a **1dAM + Livello da Monaco**.`,
  },
  {
    id: 'sheet-monaco-movimento-senza-armatura',
    title: 'Movimento Senza Armatura (Monaco)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'velocità', 'movimento senza armatura'],
    content: `Dal **2° livello**, finché non indossi **Armature** o **Scudi**, la tua **Velocità** aumenta in base al livello da Monaco: **+3m** (liv. 2), **+4,5m** (liv. 6), **+6m** (liv. 10), **+7,5m** (liv. 14), **+9m** (liv. 18).`,
  },
  {
    id: 'sheet-monaco-devia-attacchi',
    title: 'Devia Attacchi',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'devia attacchi', 'reazione', 'danni'],
    content: `Dal **3° livello**, quando vieni colpito da un attacco che infligge danni **Taglienti, Contundenti o Perforanti**, puoi usare la tua **Reazione (◆)** per ridurre il danno di **1d10 + DES + Liv. Monaco** (1d10 + DES nella sintesi rapida).

* Se riduci il danno a **0**, puoi spendere **1 PK** per dirottare il colpo verso un bersaglio entro **1,5m** (mischia) o **18m** (distanza): il bersaglio effettua un **TS DES (CD Focus)** per evitare **2dAM + DES** danni dello stesso tipo (2dAM base).
* **Livello 13:** puoi deviare attacchi di **qualsiasi Tipo di danno**.`,
  },
  {
    id: 'sheet-monaco-tradizione-monastica',
    title: 'Tradizione Monastica (Sottoclasse Monaco)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'sottoclasse', 'tradizione monastica'],
    content: `Al **3° livello** scegli la tua **Tradizione Monastica** (es. *Via della Mano Aperta*, *Via dell'Ombra*, *Via degli Elementi*, *Via della Misericordia*), ottenendo privilegi di sottoclasse ai livelli **3, 6, 11 e 17**.`,
  },
  {
    id: 'sheet-monaco-caduta-lenta',
    title: 'Caduta Lenta',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'caduta lenta', 'reazione', 'caduta'],
    content: `Dal **4° livello**, puoi usare la tua **Reazione (◆)** quando cadi per ridurre qualsiasi danno da caduta che subisci di un ammontare pari a **5 × il tuo Livello da Monaco**.`,
  },
  {
    id: 'sheet-monaco-attacco-extra',
    title: 'Attacco Extra & Colpo Stordente',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'attacco extra', 'colpo stordente', 'stordito'],
    content: `Al **5° livello** ottieni due capacità marziali fondamentali:

* **Attacco Extra:** quando usi l'Azione di **Attacco** nel tuo turno, puoi eseguire **2 attacchi** anziché 1.
* **Colpo Stordente:** **1 volta per Turno**, quando colpisci una creatura con un'**Arma da Monaco** o un **Colpo senz'Armi**, puoi spendere **1 PK** per costringerla a un **TS COS (CD Focus)**. Se fallisce è **Stordito**; se lo supera la sua velocità è dimezzata fino all'inizio del tuo prossimo turno e il prossimo attacco contro di lui ha **Vantaggio**.`,
  },
  {
    id: 'sheet-monaco-colpi-potenziati',
    title: 'Colpi Potenziati',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'colpi potenziati', 'forza', 'danni'],
    content: `Dal **6° livello**, i tuoi **Colpi senz'Armi** possono infliggere danni da **Forza** al posto del loro tipo di danno normale (Contundente).`,
  },
  {
    id: 'sheet-monaco-movimento-acrobatico',
    title: 'Movimento Acrobatico',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'movimento acrobatico', 'superfici'],
    content: `Dal **9° livello**, finché non indossi **Armature** o **Scudi**, ottieni la capacità di muoverti lungo **superfici verticali** e attraverso **superfici liquide** durante il tuo turno senza cadere durante il movimento.`,
  },
  {
    id: 'sheet-monaco-concentrazione-superiore',
    title: 'Concentrazione Superiore',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'concentrazione superiore', 'raffica di colpi', 'difesa paziente'],
    content: `Al **10° livello** i tuoi usi di **Concentrazione da Monaco** si potenziano:

* **Raffica di Colpi:** esegui **3 Attacchi** con Colpi senz'Armi invece di 2.
* **Difesa Paziente:** quando spendi un PK per attivarlo, guadagni **2dAM PF Temporanei**.
* **Passo del Vento:** quando spendi **1 PK** per attivarlo, puoi spostare con te una **creatura consenziente** entro **1,5m** di taglia **Grande o inferiore** senza provocare **Attacchi di Opportunità**.`,
  },
  {
    id: 'sheet-monaco-autorigenerazione',
    title: 'Autorigenerazione',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'autorigenerazione', 'condizioni', 'indebolimento'],
    content: `Dal **10° livello**, non mangiare o bere non ti provoca livelli di **Indebolimento**. Inoltre, alla fine di ogni tuo Turno puoi rimuovere da te stesso una condizione tra **Affascinato**, **Spaventato** o **Avvelenato**.`,
  },
  {
    id: 'sheet-monaco-sopravvivenza-disciplinata',
    title: 'Esperto di Sopravvivenza Disciplinato',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'tiri salvezza', 'competenza'],
    content: `Dal **14° livello** sei **Competente in tutti i Tiri Salvezza** (inclusi i TS contro Morte). Inoltre, quando fallisci un Tiro Salvezza, puoi spendere **1 PK** per **ritirarlo** e tenere il nuovo risultato.`,
  },
  {
    id: 'sheet-monaco-concentrazione-perfetta',
    title: 'Concentrazione Perfetta',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'concentrazione perfetta', 'pk', 'iniziativa'],
    content: `Dal **15° livello**, quando tiri **Iniziativa** e non usi **Metabolismo Straordinario**, se hai **3 PK o meno** recuperi automaticamente fino a raggiungere **4 PK disponibili**.`,
  },
  {
    id: 'sheet-monaco-difesa-superiore',
    title: 'Difesa Superiore',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'difesa superiore', 'resistenza'],
    content: `Dal **18° livello**, all'inizio del tuo Turno puoi spendere **3 PK**: per **1 minuto** hai **Resistenza a tutti i Tipi di danno tranne Forza**. L'effetto termina prima se diventi **Incapacitato**.`,
  },
  {
    id: 'sheet-monaco-corpo-mente',
    title: 'Corpo e Mente',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Monaco',
    tags: ['monaco', 'corpo e mente', 'destrezza', 'costituzione'],
    content: `Al **20° livello**, i tuoi punteggi di **Destrezza (DES)** e **Costituzione (COS)** aumentano di **+4** ciascuno, e il loro massimo naturale diventa **25**.`,
  },

  // === PRIVILEGI DI CLASSE PALADINO ===
  {
    id: 'sheet-paladino-incantesimi',
    title: 'Incantesimi del Paladino',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'incantesimi', 'carisma', 'simbolo sacro'],
    content: `Il **Paladino** è un incantatore divino a progressione dimezzata (**Slot dal 1° al 5° livello**) guidato dal proprio giuramento:

* **Caratteristica da incantatore:** **Carisma** (**CD = 8 + Competenza + CAR**, **Bonus Attacco = Competenza + CAR**).
* **Incantesimi Preparati:** prepari un numero di incantesimi di 1° livello o superiore pari al valore indicato per il tuo livello (quelli sempre preparati da privilegi o Giuramento non valgono nel conteggio). Dopo un **Riposo Lungo** puoi sostituire gli incantesimi preparati.
* **Focus & Slot:** puoi usare un **Simbolo Sacro** come Focus da incantatore e recuperi tutti gli slot spesi alla fine di un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-paladino-imposizione-delle-mani',
    title: 'Imposizione delle Mani',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'imposizione delle mani', 'cura', 'avvelenato'],
    content: `Fin dal **1° livello** possiedi una riserva di **Punti Sacri** pari a **5 × il tuo Livello da Paladino**.

* **Azione Bonus (▲):** tocchi una creatura e la curi di un numero di PF pari ai punti spesi dalla riserva, oppure spendi **5 punti** per rimuoverle la condizione **Avvelenato**.
* Recuperi tutti i punti spesi alla fine di un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-paladino-padronanza-armi',
    title: "Padronanza d'Armi (Paladino)",
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'padronanza armi', 'armi'],
    content: `Fin dal **1° livello**, scegli **2 tipi di Armi** (Semplici o Marziali) in cui sei competente per utilizzarne la relativa **Proprietà di Padronanza**. Puoi cambiare le armi scelte dopo un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-paladino-stile-combattimento',
    title: 'Stile di Combattimento (Paladino)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'stile di combattimento', 'guerriero benedetto'],
    content: `Al **2° livello** ottieni un Talento di **Stile di Combattimento** (es. *Difesa*, *Duellare*, *Combattere con Armi Possenti*, *Protezione*, *Intercettazione*) oppure scegli **Guerriero Benedetto** per imparare **2 Trucchetti da Chierico**.`,
  },
  {
    id: 'sheet-paladino-punizione',
    title: 'Punizione del Paladino',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'punizione divina', 'incantesimi'],
    content: `Dal **2° livello**, consideri sempre preparato l'incantesimo **Punizione Divina** (non conta nel limite di Incantesimi Preparati). **1 volta ogni Riposo Lungo** puoi lanciarlo al 1° livello senza spendere alcuno **Slot Incantesimo**.`,
  },
  {
    id: 'sheet-paladino-incanalare-divinita',
    title: 'Incanalare Divinità (Paladino)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'incanalare divinità', 'senso divino'],
    content: `Dal **3° livello** ottieni **2 utilizzi** di **Incanalare Divinità** (**3 utilizzi** al **11° livello**). Recuperi **1 utilizzo** con un **Riposo Breve** e tutti gli utilizzi con un **Riposo Lungo**.

* **Senso Divino (▲ / ●):** individui nel raggio di **18m** la presenza e la posizione di **Celestiali, Immondi e Non Morti**, oltre a luoghi consacrati o sconsacrati. Dura **10 minuti** o finché diventi **Incapacitato**.
* Eventuali effetti che richiedono un Tiro Salvezza usano la **CD dei tuoi Incantesimi**.`,
  },
  {
    id: 'sheet-paladino-giuramento-sacro',
    title: 'Giuramento Sacro (Sottoclasse Paladino)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'sottoclasse', 'giuramento sacro'],
    content: `Al **3° livello** pronunci il tuo **Giuramento Sacro** (es. *Giuramento di Devozione*, *degli Antichi*, *di Gloria*, *di Vendetta*), ottenendo incantesimi sempre preparati e privilegi di sottoclasse ai livelli **3, 7, 15 e 20**. Puoi annotare i dettami nella Pagina 4 della scheda.`,
  },
  {
    id: 'sheet-paladino-attacco-extra',
    title: 'Attacco Extra (Paladino)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'attacco extra', 'attacco'],
    content: `Dal **5° livello**, ogni volta che esegui l'Azione di **Attacco** durante il tuo turno, puoi effettuare **2 attacchi** invece di 1.`,
  },
  {
    id: 'sheet-paladino-fido-destriero',
    title: 'Fido Destriero',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'fido destriero', 'trova cavalcatura', 'compagno'],
    content: `Dal **5° livello** consideri sempre preparato l'incantesimo **Trova Cavalcatura** (non conta nel limite di Incantesimi Preparati). **1 volta ogni Riposo Lungo** puoi lanciarlo senza spendere alcuno **Slot Incantesimo**. Puoi gestire la cavalcatura nella sezione Compagno di Pagina 4.`,
  },
  {
    id: 'sheet-paladino-aura-protezione',
    title: 'Aura di Protezione',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'aura di protezione', 'tiri salvezza', 'carisma'],
    content: `Dal **6° livello**, finché non hai la condizione **Incapacitato**, tu e i tuoi alleati entro **3m** da te aggiungete il tuo **Modificatore di Carisma (minimo +1)** a tutti i **Tiri Salvezza**.

* Al **18° livello** il raggio dell'aura aumenta a **9m**.`,
  },
  {
    id: 'sheet-paladino-abiurare-nemici',
    title: 'Abiurare Nemici',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'abiurare nemici', 'incanalare divinità', 'spaventato'],
    content: `Dal **9° livello**, puoi usare la tua **Azione (●)** e spendere **1 utilizzo di Incanalare Divinità** per scegliere un numero di creature che vedi entro **18m** fino al tuo **Modificatore di Carisma (minimo 1)**.

* Ogni bersaglio deve superare un **TS su Saggezza (CD Incantesimi)** o essere **Spaventato** per **1 minuto** (o finché subisce danni).
* Finché è Spaventato in questo modo, nel suo turno può compiere solo **una** delle seguenti opzioni: **Muoversi**, eseguire **un'Azione** o eseguire **un'Azione Bonus**.`,
  },
  {
    id: 'sheet-paladino-aura-coraggio',
    title: 'Aura di Coraggio',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'aura di coraggio', 'paura', 'spaventato'],
    content: `Dal **10° livello**, finché non hai la condizione **Incapacitato**, tu e gli alleati entro **3m** (**9m** al liv. 18) siete **immuni alla condizione Spaventato**. Un alleato già Spaventato che entra nell'aura ne sospende gli effetti finché vi rimane.`,
  },
  {
    id: 'sheet-paladino-colpi-radiosi',
    title: 'Colpi Radiosi',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'colpi radiosi', 'radiosi', 'danni'],
    content: `Dall'**11° livello**, i tuoi attacchi infondono potere divino: ogni volta che colpisci una creatura con un'**Arma** o un **Colpo senz'Armi**, infliggi **+1d8 danni Radiosi** extra.`,
  },
  {
    id: 'sheet-paladino-tocco-rigenerante',
    title: 'Tocco Rigenerante',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Paladino',
    tags: ['paladino', 'tocco rigenerante', 'imposizione delle mani', 'condizioni'],
    content: `Dal **14° livello**, quando usi **Imposizione delle Mani**, puoi spendere **5 punti** dalla riserva per rimuovere dal bersaglio una delle seguenti condizioni: **Accecato, Assordato, Affascinato, Spaventato, Stordito o Paralizzato**.`,
  },

  // === PRIVILEGI DI CLASSE STREGONE ===
  {
    id: 'sheet-stregone-incantesimi',
    title: 'Incantesimi dello Stregone',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Stregone',
    tags: ['stregone', 'incantesimi', 'trucchetti', 'carisma', 'focus arcano'],
    content: `Lo **Stregone** è un incantatore arcano completo la cui magia nasce direttamente dalla sua natura innata.

* **Caratteristica da incantatore:** **Carisma** (**CD = 8 + Competenza + CAR**, **Bonus Attacco = Competenza + CAR**).
* **Trucchetti Conosciuti:** inizi con **4 trucchetti** (5 al liv. 4, 6 al liv. 10); ogni volta che guadagni un livello da Stregone puoi sostituire 1 trucchetto con un altro.
* **Incantesimi Preparati:** il numero di incantesimi di 1° livello o superiore preparati sale con il livello da Stregone (quelli sempre preparati da privilegi non valgono nel conteggio). Quando sali di livello puoi scambiare 1 dei tuoi incantesimi con un altro.
* **Focus & Slot:** puoi usare un **Focus Arcano** come Focus e recuperi tutti gli slot spesi alla fine di un **Riposo Lungo**.`,
  },
  {
    id: 'sheet-stregone-stregoneria-innata',
    title: 'Stregoneria Innata',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Stregone',
    tags: ['stregone', 'stregoneria innata', 'azione bonus', 'vantaggio', 'cd'],
    content: `Fin dal **1° livello**, puoi scatenare la tua magia interiore con un'**Azione Bonus (▲)**:

* **Effetto:** la **CD dei tuoi Incantesimi aumenta di +1** e hai **Vantaggio ai Tiri per Colpire** con i tuoi Incantesimi da Stregone.
* **Utilizzi:** **2 volte** per **Riposo Lungo**.`,
  },
  {
    id: 'sheet-stregone-fonte-magica',
    title: 'Fonte Magica (Punti Stregoneria)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Stregone',
    tags: ['stregone', 'fonte magica', 'punti stregoneria', 'ps', 'slot'],
    content: `Dal **2° livello** possiedi una riserva di **Punti Stregoneria (PS)** pari al tuo **Livello da Stregone** (recuperati dopo un Riposo Lungo). Con un'**Azione Bonus (▲)** puoi convertire tra PS e Slot Incantesimo:

* **PS → Slot Incantesimo:** 1° liv. (**2 PS**), 2° liv. (**3 PS**), 3° liv. (**5 PS**), 4° liv. (**6 PS**), 5° liv. (**7 PS**). Gli slot creati svaniscono al termine di un Riposo Lungo.
* **Slot Incantesimo → PS:** ottieni un numero di **PS** pari al **livello dello slot** speso.`,
  },
  {
    id: 'sheet-stregone-metamagia',
    title: 'Metamagia',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Stregone',
    tags: ['stregone', 'metamagia', 'ps', 'incantesimi'],
    content: `Dal **2° livello** impari a modificare i tuoi incantesimi spendendo **Punti Stregoneria** (ottieni nuove opzioni ai livelli **2, 10 e 17**).

* Di norma puoi applicare **una sola Metamagia** per ciascun incantesimo lanciato.
* Ogni volta che aumenti di livello da Stregone puoi sostituire una delle tue Metamagie conosciute con un'altra.`,
  },
  {
    id: 'sheet-stregone-origine-stregonesca',
    title: 'Origine Stregonesca (Sottoclasse Stregone)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Stregone',
    tags: ['stregone', 'sottoclasse', 'origine stregonesca'],
    content: `Al **3° livello** manifesti la tua **Origine Stregonesca** (es. *Stregoneria Draconica*, *Magia Selvaggia*, *Anima Meccanica*, *Stregoneria Aberrante*), ottenendo incantesimi e privilegi ai livelli **3, 6, 14 e 18**.`,
  },
  {
    id: 'sheet-stregone-recupero-stregonesco',
    title: 'Recupero Stregonesco',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Stregone',
    tags: ['stregone', 'recupero stregonesco', 'riposo breve', 'ps'],
    content: `Dal **5° livello**, quando completi un **Riposo Breve**, puoi recuperare fino a un numero di **Punti Stregoneria (PS)** pari alla **metà del tuo Livello da Stregone** (arrotondato per difetto). Puoi usare questo privilegio **1 volta ogni Riposo Lungo**.`,
  },
  {
    id: 'sheet-stregone-stregoneria-incarnata',
    title: 'Stregoneria Incarnata',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Stregone',
    tags: ['stregone', 'stregoneria incarnata', 'metamagia', 'stregoneria innata'],
    content: `Dal **7° livello** domini pienamente la tua essenza arcana:

* Puoi usare un'**Azione Bonus (▲) + 2 PS** per attivare **Stregoneria Innata** anche quando non hai più utilizzi disponibili.
* Mentre **Stregoneria Innata** è attiva, puoi applicare fino a **2 opzioni di Metamagia** su ogni incantesimo che lanci.`,
  },
  {
    id: 'sheet-stregone-apoteosi-arcana',
    title: 'Apoteosi Arcana',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Stregone',
    tags: ['stregone', 'apoteosi arcana', 'metamagia', 'ps'],
    content: `Al **20° livello**, finché la tua **Stregoneria Innata** è attiva, puoi applicare **una Metamagia senza spendere Punti Stregoneria** ogni volta che lanci un incantesimo.`,
  },

  // === PRIVILEGI DI CLASSE WARLOCK ===
  {
    id: 'sheet-warlock-magia-del-patto',
    title: 'Magia del Patto (Warlock)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Warlock',
    tags: ['warlock', 'magia del patto', 'slot', 'trucchetti', 'carisma'],
    content: `Il **Warlock** canalizza poteri concessi da un Patrono Ultraterreno attraverso la **Magia del Patto**:

* **Caratteristica da incantatore:** **Carisma** (**CD = 8 + Competenza + CAR**, **Bonus Attacco = Competenza + CAR**).
* **Trucchetti Conosciuti:** inizi con **2 trucchetti** (3 al liv. 4, 4 al liv. 10); ogni volta che guadagni un livello da Warlock puoi sostituire 1 trucchetto.
* **Slot del Patto:** possiedi pochi slot (1 al liv. 1, 2 dal liv. 2, 3 dal liv. 11, 4 dal liv. 17) ma tutti lanciati al **massimo livello di Slot del Patto** (da 1° fino a 5° al liv. 9) e recuperati dopo ogni **Riposo Breve o Lungo**.
* **Incantesimi Preparati & Focus:** puoi usare un **Focus Arcano** e cambiare un incantesimo preparato ogni volta che sali di livello da Warlock.`,
  },
  {
    id: 'sheet-warlock-suppliche-occulte',
    title: 'Suppliche Occulte',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Warlock',
    tags: ['warlock', 'suppliche occulte', 'invocazioni', 'patto'],
    content: `Dal **1° livello** ottieni **Suppliche Occulte** che potenziano i tuoi trucchetti, concedono i doni del Patto (*Patto della Lama, del Tomo, della Catena*) o capacità esoteriche permanenti.

* Il numero massimo di Suppliche cresce con il livello (**1** al liv. 1, **3** al liv. 2, **5** al liv. 5, **6** al liv. 7, **7** al liv. 9, **8** al liv. 12, **9** al liv. 15, **10** al liv. 18).
* Ogni volta che guadagni un livello da Warlock puoi sostituire una Supplica che conosci con un'altra idonea.`,
  },
  {
    id: 'sheet-warlock-scaltrezza-magica',
    title: 'Scaltrezza Magica',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Warlock',
    tags: ['warlock', 'scaltrezza magica', 'slot', 'rituale'],
    content: `Dal **2° livello** puoi eseguire un rapido **rituale esoterico** (1 minuto) per recuperare la **metà dei tuoi Slot Incantesimo di Magia del Patto** spesi (arrotondato per eccesso). Puoi usare questa capacità **1 volta ogni Riposo Lungo**.`,
  },
  {
    id: 'sheet-warlock-patrono-ultraterreno',
    title: 'Patrono Ultraterreno (Sottoclasse Warlock)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Warlock',
    tags: ['warlock', 'sottoclasse', 'patrono ultraterreno'],
    content: `Al **3° livello** stringi un patto formale con il tuo **Patrono Ultraterreno** (es. *Immondo*, *Signore Fatato*, *Grande Antico*, *Celestiale*), ottenendo incantesimi sempre preparati e privilegi di sottoclasse ai livelli **3, 6, 10 e 14**.`,
  },
  {
    id: 'sheet-warlock-contatta-patrono',
    title: 'Contatta Patrono',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Warlock',
    tags: ['warlock', 'contatta patrono', 'contattare altri piani'],
    content: `Dal **9° livello** consideri l'incantesimo **Contattare Altri Piani** sempre preparato. **1 volta ogni Riposo Lungo** puoi lanciarlo senza consumare slot per contattare direttamente il tuo Patrono, **superando automaticamente il Tiro Salvezza** previsto dall'incantesimo.`,
  },
  {
    id: 'sheet-warlock-arcanum-mistico',
    title: 'Arcanum Mistico (6°–9° Livello)',
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Warlock',
    tags: ['warlock', 'arcanum mistico', 'incantesimi'],
    content: `All'**11° livello** scegli un incantesimo da Warlock di **6° livello** come tuo **Arcanum Mistico**: puoi lanciarlo **1 volta ogni Riposo Lungo** senza consumare Slot del Patto.

* Ottieni ulteriori Arcanum di livello superiore man mano che avanzi: **7° livello** al **Liv. 13**, **8° livello** al **Liv. 15** e **9° livello** al **Liv. 17**.`,
  },
  {
    id: 'sheet-warlock-maestro-occulto',
    title: "Maestro dell'Occulto",
    sourceBook: 'phb',
    chapterTitle: 'Classi & Privilegi: Warlock',
    tags: ['warlock', 'maestro dell occulto', 'scaltrezza magica'],
    content: `Al **20° livello**, quando completi il rituale di **Scaltrezza Magica**, recuperi **tutti** i tuoi Slot Incantesimo di Magia del Patto spesi invece della metà.`,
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
        localStorage.getItem('dnd_sheet_rules_seeded_v14') === 'true';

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
          localStorage.setItem('dnd_sheet_rules_seeded_v14', 'true');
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
        localStorage.setItem('dnd_sheet_rules_seeded_v14', 'true');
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
