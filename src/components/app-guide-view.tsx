'use client';

import React, { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Beer,
  Bluetooth,
  BookMarked,
  BookOpen,
  BrainCircuit,
  Compass,
  Crown,
  Database,
  Hammer,
  KeyRound,
  LayoutGrid,
  Lock,
  Mail,
  Map,
  MapPin,
  Package,
  Palette,
  QrCode,
  Radio,
  ScrollText,
  Search,
  Server,
  Shield,
  Skull,
  Smartphone,
  Sparkles,
  Store,
  Sword,
  Trophy,
  UserCircle,
  Users,
  Wand,
} from 'lucide-react';

interface GuideSection {
  id: string;
  category: string;
  title: string;
  badge: string;
  icon: any;
  summary: string;
  details: string[];
  tips?: string;
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'piattaforme',
    category: 'Architettura & Avvio',
    title: 'Multi-Piattaforma: Docker/Web, PWA e App Android (APK)',
    badge: 'Sistema',
    icon: Smartphone,
    summary:
      'Tessitore di Cronache funziona identicamente sia come server self-hosted (PC, NAS Synology/Unraid, Docker, Cloud Run) sia come App Android nativa completamente offline con database SQLite integrato sul telefono.',
    details: [
      'Docker & Browser Web: tutti i giocatori sulla stessa rete Wi-Fi o tramite dominio/Cloudflare Tunnel possono collegarsi con il browser al server del Master.',
      'PWA Installabile: da Chrome, Safari o Edge puoi cliccare "Installa App" per usarla a schermo intero come app nativa.',
      'Android APK Standalone: installando l’APK su smartphone o tablet hai tutto il database localizzato in memoria (SQLite Capacitor). Le immagini vengono salvate sul filesystem del dispositivo.',
      'Configurazione Chiave IA (BYOK su Mobile): sull’APK Android puoi inserire in sicurezza la tua chiave personale Google Gemini (Stato Sistema & API) salvata nella memoria cifrata locale.',
    ],
    tips: 'Tutte le schede vengono precaricate all’avvio per garantire passaggi istantanei senza schermate di caricamento intermedie.',
  },
  {
    id: 'bacheca-pin',
    category: 'Sicurezza & Ruoli',
    title: 'Bacheca del Gruppo, Modalità Master / Giocatore & Sigillo PIN',
    badge: 'Sicurezza',
    icon: Lock,
    summary:
      'La Bacheca del Gruppo è la schermata iniziale condivisa al tavolo: mostra subito i Personaggi Giocanti (livello, PF, EXP) e il Riassunto delle Cronache, proteggendo gli appunti segreti del Master.',
    details: [
      'Modalità Giocatore (Icona Spada Verde in alto a destra): nasconde automaticamente le schede segrete del DM, i segreti di luoghi e PNG e le azioni di modifica avanzate.',
      'Modalità Dungeon Master (Icona Corona Dorata): sblocca l’accesso completo alla creazione di quest, NPC segreti, bestiario, backup e pannello di Sistema.',
      'PIN & Password di Emergenza: configurabili dal lucchetto in alto a destra o da Sistema → Gestione & Backup. Se nessun PIN è configurato, la modalità giocatore mostra esclusivamente la Bacheca.',
      'Sigillo Schermo Rapido & Auto-Lock: tocca il lucchetto in alto a destra per sigillare subito lo schermo se ti allontani dal tablet/PC, oppure imposta il timer di blocco automatico per inattività.',
      'Ripristino Backup Intelligente: quando carichi un backup su un nuovo dispositivo o dopo un reset, il dispositivo che esegue il ripristino mantiene automaticamente i privilegi Master senza scivolare in modalità Giocatore.',
    ],
  },
  {
    id: 'tavolo-live',
    category: 'Condivisione Live',
    title: 'Tavolo Live Unificato: 3 Sistemi di Collegamento tra Dispositivi',
    badge: 'Live Sync',
    icon: Radio,
    summary:
      'In Sistema → Schede Giocatori → Centro Trasmissione Tavolo Live il Master dispone di 3 canali complementari per condividere la campagna con i giocatori in tempo reale, filtrando qualsiasi spoiler prima dell’invio.',
    details: [
      '1. Tavolo Live P2P (Codice / QR — Nessun Server Richiesto): il Master tocca "Avvia Tavolo Live P2P" e riceve un codice breve (es. TAV-4829AB) e un QR Code. I giocatori su App Android o Browser toccano "Unisciti al Tavolo", inseriscono il codice o scansionano il QR e ricevono i dati in tempo reale tramite canale diretto WebRTC (supporta anche immagini e ritratti).',
      '2. Tavolo Offline Android (Nearby Connections — Zero Internet): su App Android (APK), il Master può attivare "Trasmetti Offline (Nearby)". Gli smartphone Android nella stessa stanza si collegano via Bluetooth Low Energy e Wi-Fi Direct anche in luoghi senza segnale né router.',
      '3. Server Docker / LAN / Proxy (QR Browser): se il Master ospita l’app su Docker/PC, può mostrare il QR con l’URL locale o Cloudflare Tunnel per far entrare tablet e PC via browser.',
      'Controllo Granulare Per Dispositivo (Master / Giocatore / Isola): da Sistema → Schede Giocatori vedi tutti i dispositivi (sia Server che connessi P2P/Nearby). Puoi assegnare il ruolo Master, Giocatore oppure "Isola" (schermo bloccato istantaneamente), personalizzare le sezioni visibili per singolo giocatore, o nascondere specifici PNG e Luoghi.',
    ],
    tips: 'Il filtro anti-spoiler sui collegamenti P2P e Nearby avviene direttamente sul dispositivo del Master prima di trasmettere i pacchetti: PNG segreti, campi nascosti e note non ancora lette non lasciano mai il telefono del DM.',
  },
  {
    id: 'storia-quest-oracolo',
    category: 'Regia & Narrazione',
    title: 'Storia & Cronache, Crea Nuova Quest Granulare, Oracolo & PX',
    badge: 'Master IA',
    icon: Compass,
    summary:
      'Strumenti completi per progettare sessioni coerenti con il passato della campagna, interrogare il lore di Forgotten Realms e calcolare automaticamente i Punti Esperienza.',
    details: [
      'Storia & Cronache (ScrollText): gestisci gli Archi Narrativi attivi e passati, importa o scrivi resoconti di sessione, riordina gli episodi, genera con l’IA il Riassunto globale e scansiona le note per estrarre PNG, Mostri e Tesori.',
      'Crea Nuova Quest (Granulare): seleziona esattamente quali PG coinvolgere (includendo Ideali, Legami, Difetti e Statistiche), quali PNG con il rispettivo ruolo (amico, nemico, doppiogiochista), luoghi, oggetti, incantesimi e agganci alle sessioni precedenti per far scrivere all’IA una sessione su misura.',
      'Oracolo AI: chat persistente specializzata sulle regole ufficiali D&D 5e, Lore dei Forgotten Realms e struttura della tua campagna attiva.',
      'Assegna PX Party (5e): distribuisci automaticamente gli XP di sessione e i bonus di interpretazione ai PG selezionati, calcolando in automatico gli avanzamenti di livello secondo la tabella 5e.',
    ],
  },
  {
    id: 'personaggi-png',
    category: 'Eroi & Abitanti',
    title: 'Personaggi Giocanti (PG), Anagrafe dei PNG & Emporio dei Volti',
    badge: 'Personaggi',
    icon: Users,
    summary:
      'Archivio completo degli eroi del gruppo e di tutti i PNG incontrati con visibilità differenziata tra Dungeon Master e Giocatori.',
    details: [
      'Personaggi Giocanti (PG): schede complete con classe, sottoclasse/archetipo, razza, caratteristiche (FOR/DES/COS/INT/SAG/CAR), PF, CA, PX, sfondo, tratti, incantesimi e abilità.',
      'Anagrafe dei PNG: directory centrale con ricerca, filtri per attitudine (Amico, Neutrale, Nemico), Diario delle Gesta riordinabile per ogni personaggio, elaborazione profonda con IA ed esportazione Pergamena/Handout PNG ad alta risoluzione.',
      'Privacy granulare dei PNG: per ogni singolo PNG puoi nascondere l’intera scheda in modalità Giocatore oppure oscurare singoli campi (es. "Segreto del DM", "Allineamento", "Gancio Incontro", "Diario") finché il gruppo non li scopre.',
      'Emporio dei Volti: generatore IA istantaneo di PNG completi di segreto, tic memorabile, occupazione e aspetto fisico.',
    ],
  },
  {
    id: 'mondo-combattimento',
    category: 'Mondo & Scontri',
    title: 'Architetto di Mondi, Botteghe, Arena del Destino, Tesori & Taverna',
    badge: 'Creatività',
    icon: MapPin,
    summary:
      'Suite di generatori istantanei e salvabili per costruire luoghi sensoriali, mercanti, incontri tattici, tesori bilanciati e spunti improvvisati al volo.',
    details: [
      'Architetto di Mondi: genera luoghi su scala Micro, Medio o Macro completi di dettagli visivi, uditivi, olfattivi, segreti del DM e planimetria SVG esportabile in PNG. I luoghi possono essere nascosti selettivamente per dispositivo.',
      'Botteghe ed Empori: crea mercanti e inventari speciali (alchimista, armaiolo, emporio magico, contrabbandiere, mercante itinerante) pescando dal compendio o inventando oggetti con l’IA (inclusi oggetti maledetti).',
      'Arena del Destino (Combattimenti): configura gruppi di nemici per ruolo e razza scegliendo la difficoltà (Facile, Medio, Difficile, Mortale); l’IA genera scenario, statistiche sintetiche (CA, PF, azioni), strategia nemica e PX totali.',
      'Generatore di Tesori: crea bottini tematici per scarso, medio, ricco o budget esatto in monete d’oro.',
      'Taverna & Improvvisazione: assistente lampo al tavolo per dicerie, nomi di locande, spunti improvvisati ed eventi imprevisti.',
    ],
  },
  {
    id: 'lore-manuali',
    category: 'Enciclopedia & Regole',
    title: 'Lore & Ambientazione, Manuale di Gioco, Compendi & Importatore IA',
    badge: 'Archivio',
    icon: BookMarked,
    summary:
      'Tutta la conoscenza del mondo di gioco e delle regole 5e sempre consultabile offline, arricchita da un estrattore visivo da PDF e immagini.',
    details: [
      'Lore & Ambientazione: dossier canonici categorizzati per Città, Storia, Personaggi, Fazioni ed Ere con controllo conflitti cronologici, versionamento storico e ripristino versioni.',
      'Compendio Homebrew: gestisci le regole casalinghe della campagna (attive o disattive); le regole attive vengono automaticamente passate ai generatori IA.',
      'Manuale & Compendi Ufficiali (Abilità, Armeria, Oggetti Magici, Bestiario, Incantesimi): database completi consultabili offline, con gestione possesso oggetti per la campagna ed espansione personalizzata.',
      'Importazione Intelligente: carica PDF, testo o immagini di pagine di manuali per estrarre automaticamente mostri, incantesimi, oggetti e ritagliare token/ritratti pronti da salvare nel database.',
    ],
  },
  {
    id: 'carte-lettere-mappe',
    category: 'Handout & Stampa',
    title: 'Crea Carte Complete, Ordini e Lettere, Mappe & Sfondi',
    badge: 'Grafica',
    icon: LayoutGrid,
    summary:
      'Produci materiali fisici e digitali pronti da consegnare ai giocatori al tavolo o da esportare come immagini PNG.',
    details: [
      'Genera Carte Complete & Crea Carte (Multiplo): crea mazzi di carte stampabili per oggetti magici e incantesimi della campagna scegliendo cornici e sfondi.',
      'Ordini e Lettere: pergamene personalizzate con intestazione, sigilli in ceralacca, font calligrafici ed esportazione diretta in immagine.',
      'Mappe Vettoriali & Sfondi: genera planimetrie e mappe tattiche, personalizza le texture di sfondo delle carte e gestisci gli sfondi e l’oscuramento della Bacheca e dell’app.',
    ],
  },
  {
    id: 'backup-manutenzione',
    category: 'Dati & Ripristino',
    title: 'Backup Dati & Immagini, Manutenzione & Ricostruzione Compendio IA',
    badge: 'Sicurezza Dati',
    icon: Database,
    summary:
      'Proteggi le tue campagne con esportazioni portabili tra Server Docker, Browser e Android APK, oltre a strumenti automatici di diagnostica.',
    details: [
      'Backup Dati (.json) + Backup Immagini (.json): esporta tutto il database SQLite della campagna (sessioni, PG, PNG, oggetti, luoghi, impostazioni) e separatamente l’archivio immagini in un file portabile.',
      'Ordine di Ripristino Consigliato: su un nuovo dispositivo carica prima il file dei Dati e poi il file delle Immagini per ricollegare automaticamente ogni ritratto ed elemento visivo.',
      'Manutenzione & Ripulitura Selettiva: controlla l’integrità dei collegamenti tra Sessioni ed Entità, elimina selettivamente singole categorie, esegui Vacuum DB o ricostruisci con l’IA PNG, Oggetti e Mostri partendo dal testo delle sessioni.',
      'Modello IA & Log Diagnostici: scegli per ogni sezione quale modello Gemini utilizzare (con supporto a modelli custom), testa le API e ispeziona o copia eventuali errori dal visualizzatore Log.',
    ],
  },
];

export function AppGuideView() {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Tutte');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(GUIDE_SECTIONS.map((s) => s.category)));
    return ['Tutte', ...unique];
  }, []);

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GUIDE_SECTIONS.filter((sec) => {
      if (selectedCategory !== 'Tutte' && sec.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        sec.title.toLowerCase().includes(q) ||
        sec.summary.toLowerCase().includes(q) ||
        sec.category.toLowerCase().includes(q) ||
        sec.details.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [search, selectedCategory]);

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-br from-amber-950/30 via-stone-900/90 to-stone-950 border border-amber-500/30">
        <CardHeader className="p-4 sm:p-6 pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <CardTitle className="font-headline text-xl sm:text-2xl text-amber-200 flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-amber-400 shrink-0" />
                Guida Completa a Tessitore di Cronache
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm text-stone-300">
                Manuale integrato di tutte le funzioni dell&apos;app, dei permessi Master/Giocatore e dei 3 sistemi Live di condivisione al tavolo.
              </CardDescription>
            </div>
            <Badge variant="outline" className="w-fit border-amber-500/40 text-amber-300 bg-amber-950/40 text-xs">
              {GUIDE_SECTIONS.length} Moduli Documentati
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6 pt-2 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca nella guida (es. P2P, Nearby, PIN, PNG, Backup, Quest, Isola...)"
              className="pl-9 bg-stone-950/80 border-stone-700 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all border ${
                  selectedCategory === cat
                    ? 'bg-amber-600 text-stone-950 border-amber-500 font-bold'
                    : 'bg-stone-900/70 text-stone-300 border-stone-800 hover:border-stone-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {filteredSections.length === 0 ? (
        <Card className="bg-card/60 border-dashed border-stone-800 p-8 text-center text-sm text-muted-foreground">
          Nessun argomento trovato per &quot;{search}&quot;. Prova con un&apos;altra parola chiave.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredSections.map((sec) => {
            const Icon = sec.icon;
            return (
              <Card key={sec.id} className="bg-card/75 backdrop-blur-md border border-border/80 hover:border-amber-500/30 transition-all">
                <CardHeader className="p-4 sm:p-5 pb-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 shrink-0 mt-0.5">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-mono uppercase tracking-wider text-stone-400">
                            {sec.category}
                          </span>
                          <Badge variant="outline" className="text-[10px] border-amber-500/30 text-amber-300 py-0">
                            {sec.badge}
                          </Badge>
                        </div>
                        <CardTitle className="text-base sm:text-lg font-headline text-foreground leading-snug">
                          {sec.title}
                        </CardTitle>
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="p-4 sm:p-5 pt-2 space-y-3">
                  <p className="text-xs sm:text-sm text-stone-300 leading-relaxed font-medium">
                    {sec.summary}
                  </p>
                  <ul className="space-y-2 border-t border-border/50 pt-3">
                    {sec.details.map((item, idx) => {
                      const colonIndex = item.indexOf(':');
                      const hasHeading = colonIndex > 0 && colonIndex < 55;
                      return (
                        <li key={idx} className="text-xs text-stone-300/95 leading-relaxed flex items-start gap-2">
                          <span className="text-amber-400 font-bold mt-0.5">•</span>
                          <span>
                            {hasHeading ? (
                              <>
                                <strong className="text-amber-200">{item.slice(0, colonIndex + 1)}</strong>
                                {item.slice(colonIndex + 1)}
                              </>
                            ) : (
                              item
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {sec.tips && (
                    <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-[11px] text-emerald-200 leading-relaxed flex items-start gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        <strong>Consiglio pratico:</strong> {sec.tips}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
