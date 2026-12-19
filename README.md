# Tessitore di Cronache — Suite Completa per D&D 5e (Master & Giocatori)

> **Data di inizio progettazione app:** 18 Febbraio 2025


**Tessitore di Cronache** è un'applicazione completa, veloce e reattiva per la gestione di campagne di **Dungeons & Dragons 5a Edizione**, progettata per funzionare senza schermate di caricamento intermedie sia su **Server Docker / Browser Web / PWA** sia come **App Android nativa (APK) offline con SQLite locale**.

---

## Indice dei Contenuti

1. [Piattaforme Supportate & Architettura All-in-One](#1-piattaforme-supportate--architettura-all-in-one)
2. [Tavolo Live: I 3 Sistemi Integrati di Condivisione](#2-tavolo-live-i-3-sistemi-integrati-di-condivisione)
3. [Bacheca del Gruppo, Modalità Master/Giocatore & Sicurezza PIN](#3-bacheca-del-gruppo-modalità-mastergiocatore--sicurezza-pin)
4. [Storie, Regia & Funzionalità IA (Opzionali)](#4-storie-regia--funzionalità-ia-opzionali)
5. [Gestione Personaggi, PNG, Luoghi, Botteghe & Scontri](#5-gestione-personaggi-png-luoghi-botteghe--scontri)
6. [Enciclopedia, Manuali Ufficiali 5e & Importazione Intelligente](#6-enciclopedia-manuali-ufficiali-5e--importazione-intelligente)
7. [Materiali di Gioco: Carte Stampabili, Lettere, Mappe & Sfondi](#7-materiali-di-gioco-carte-stampabili-lettere-mappe--sfondi)
8. [Backup Dati/Immagini, Ripristino & Manutenzione Database](#8-backup-datiimmagini-ripristino--manutenzione-database)
9. [Avvio Rapido (Docker, Sviluppo Locale, Android APK)](#9-avvio-rapido-docker-sviluppo-locale-android-apk)

---

> **Intelligenza Artificiale 100% Facoltativa:** Non sei obbligato a utilizzare l'IA né a configurare alcuna API Key per usare **Tessitore di Cronache**. Puoi scrivere, modificare e gestire storie, campagne, personaggi, PNG, oggetti, equipaggiamento e mappe disegnate a mano direttamente nell'app oppure importare i tuoi file personali. Se aggiungi una **Chiave API Google Gemini** (gratuita su Google AI Studio), sblocchi analisi ed estrazione automatica di PNG/oggetti/mostri da testi e PDF, creazione e proposta mappe dalle storie, generazione tesori, quest, luoghi, botteghe, combattimenti e Oracolo AI.

---

## 1. Piattaforme Supportate & Architettura All-in-One

| Piattaforma | Storage & Assets | Motore AI Gemini | Ideale per |
| :--- | :--- | :--- | :--- |
| **Server Docker / NAS / PC** | SQLite server-side (`better-sqlite3`) + cartella persistente `/app/data` | Variabile d'ambiente server `GEMINI_API_KEY_MASTER` | Chi vuole ospitare la campagna su PC, Raspberry Pi, Unraid o Cloud tramite browser |
| **PWA Installabile** | Collegata al server del Master | Lato Server o Locale | Tablet, iPad, PC Windows/macOS installata da browser |
| **App Android Nativa (APK)** | SQLite nativo su telefono + filesystem locale Capacitor | **BYOK (Bring Your Own Key)** salvata nello storage sicuro locale del telefono | Totale autonomia del Master e dei Giocatori anche **100% offline** |

> Tutti i moduli dell'app sono precaricati all'avvio per garantire passaggi immediati e massima reattività su touch e desktop.

---

## 2. Tavolo Live: I 3 Sistemi Integrati di Condivisione

Dalla sezione **Sistema → Schede Giocatori → Centro Trasmissione Tavolo Live** il Master può collegare gli smartphone e tablet dei giocatori applicando in automatico i filtri anti-spoiler **prima** della trasmissione. Dal lato giocatore basta toccare **"Unisciti al Tavolo"** (dalla schermata iniziale o dalla barra laterale).

### Canale 1 — Tavolo Live P2P (Codice Breve / QR — Senza Server)
* **Come funziona**: utilizza **WebRTC DataChannel (PeerJS)** diretto tra il dispositivo del Master e i dispositivi dei giocatori, senza dover installare server Docker.
* **Avvio**: il Master tocca **"Avvia Tavolo Live P2P"** ottenendo un codice breve (es. `TAV-7K2P9M`) e un **QR Code**.
* **Accesso Giocatori**: i giocatori possono inserire il codice a mano, scansionare il QR con la fotocamera o caricare lo screenshot del QR.
* **Cosa sincronizza**: Bacheca, PG (inclusi ritratti/immagini inlinate), Cronache filtrabili, Lore, Incantesimi, Equipaggiamento e aggiornamenti in tempo reale ad ogni modifica del Master.

### Canale 2 — Tavolo Offline Android (Google Nearby Connections — Zero Internet)
* **Come funziona**: tramite plugin nativo Capacitor (`NearbyConnectionsPlugin`) sfrutta **Bluetooth Low Energy + Wi-Fi Direct** per connettere direttamente smartphone Android nella stessa stanza, senza router Wi-Fi né connessione dati.
* **Avvio**: sull'App Android (APK), il Master tocca **"Trasmetti Offline (Nearby)"** e i giocatori toccano **"Unisciti al Tavolo → Offline Vicino → Cerca Tavoli"**.

### Canale 3 — Server Docker / LAN / Reverse Proxy (QR Browser)
* **Come funziona**: per chi ospita il container Docker su rete locale, VPN o Cloudflare Tunnel. Il Master genera il QR con l'URL del server per far entrare immediatamente qualsiasi browser/tablet nella sessione condivisa.

### Controllo Per-Dispositivo (Server + P2P + Nearby Unificati)
Nella scheda **Dispositivi Connessi**, il Master vede in tempo reale ogni telefono o PC collegato (con badge `Live`, `P2P`, `Nearby`):
* **Switch Ruolo Istantaneo**: **Master** (accesso completo), **Giocatore** (filtri attivi), **Isola** (schermo del giocatore sospeso all'istante con messaggio d'attesa del narratore).
* **Permessi Sezioni Dedicati**: scegli se un dispositivo segue la *Pulsantiera Globale* o ha regole personalizzate scheda per scheda.
* **Filtro PNG & Luoghi per Giocatore**: oscura specifici PNG o Luoghi dell'Atlante a singoli giocatori (ottimo per segreti o trame separate).

---

## 3. Bacheca del Gruppo, Modalità Master/Giocatore & Sicurezza PIN

* **Bacheca della Taverna**: schermata iniziale visibile ai giocatori con le schede riassuntive dei Personaggi Giocanti (Livello, PF, EXP) e il Riassunto delle Cronache in formato leggibile.
* **Barra Superiore Unificata**: icona dado d20 a sinistra per la barra laterale, selettore rapido **Vista Giocatori / Modalità DM** e **Sigillo Rapido (Lucchetto)** a destra su tutte le viste.
* **Sigillo PIN & Password di Emergenza**:
  * Configurabili con PIN numerico (4–6 cifre), password di recupero e timer **Auto-Lock** per inattività.
  * Inserimento tramite **Tastierino Magico su schermo** senza attivare la tastiera virtuale del sistema operativo su smartphone.
  * Se il PIN non è ancora configurato, la modalità giocatore mostra esclusivamente la Bacheca del Gruppo.
  * Due modalità per le schede protette: **Nascondi dal menu** oppure **Mostra con Lucchetto + sblocco via PIN**.

---

## 4. Storie, Regia & Funzionalità IA (Opzionali)

* **Storia & Cronache (Manuale, Importazione o IA)**: gestione di Archi Narrativi attivi e archiviati, creazione e modifica diretta delle sessioni dentro l'app, importazione di file/testi personali, riordino e segnalibro sessioni lette. Con una chiave API Gemini attiva puoi inoltre avviare il **riassunto automatico della campagna**, la **scansione delle note per estrarre PNG, mostri e oggetti**, e il pulsante **Proponi Mappe dalla Storia** per analizzare la trama e generare proposte cartografiche mirate.
* **Crea Nuova Quest (Granulare)**: seleziona con precisione i PG partecipanti (scegliendo se includere Ideali, Legami, Difetti, Statistiche, Magie), i PNG con ruolo narrativo (*Amico, Nemico, Doppiogiochista, Compagno Party*), oggetti coinvolti, luoghi di partenza/destinazione, tono narrativo, ritmo, colpi di scena e agganci a sessioni precedenti.
* **Oracolo AI**: assistente conversazionale persistente specializzato in regole D&D 5e, Lore Forgotten Realms e coerenza della campagna attiva (richiede API Key Gemini).
* **Assegna PX Party (5e)**: calcolatore ufficiale degli incrementi XP da sessione e bonus di interpretazione con rilevamento automatico del passaggio di livello.
* **Taverna & Improvvisazione**: generatore lampo al tavolo per dicerie, incontri imprevisti, bevande e idee istantanee.
* **Cosa sblocca una Chiave API Gemini (Gratuita)**: oltre all'Oracolo e alla creazione di quest, permette di **analizzare ed estrarre** PNG/oggetti/mostri/incantesimi da PDF, immagini o note, **generare e proporre mappe** dalle storie, **creare tesori e bottini**, generare nuovi **PNG**, **luoghi/ambientazioni**, **botteghe** e **scontri tattici bilanciati**. Tutto il resto dell'app resta pienamente utilizzabile anche senza chiave API.

---

## 5. Gestione Personaggi, PNG, Luoghi, Botteghe & Scontri

* **Personaggi Giocanti (PG)**: schede complete di razza, classe, sottoclasse/archetipo, livello, PF, CA, caratteristiche 5e, PX, background, incantesimi, abilità e ritratto.
* **Anagrafe dei PNG**: archivio ricercabile e filtrabile per attitudine (*Amico / Neutrale / Nemico*) con **Diario delle Gesta** riordinabile tramite drag-and-drop, elaborazione identità IA, esportazione pergamena **Handout PNG** e nascondimento granulare per intera scheda o per singolo campo (*Segreto, Gancio Incontro, Allineamento, Psicologia, Storia*).
* **Emporio dei Volti (Generatore PNG IA)**: crea nuovi PNG completi di psicologia, tic e segreti del DM in un clic.
* **Architetto di Mondi**: crea luoghi (*Micro, Medio, Macro*) con dettagli sensoriali (vista, udito, olfatto), punti di interesse, segreto del DM e **planimetria SVG** esportabile in PNG.
* **Botteghe ed Empori**: mercanti configurabili (*Alchimista, Armaiolo, Contrabbandiere, Emporio Magico, ecc.*) con oggetti pescati dal compendio e creazioni IA (inclusi oggetti maledetti).
* **Arena del Destino (Combattimenti)**: genera incontri tattici per difficoltà (*Facile, Medio, Difficile, Mortale*) con statistiche sintetiche dei nemici, strategia e XP totali.
* **Generatore di Tesori**: bottini coerenti per fascia di ricchezza o budget esatto in monete d'oro.

---

## 6. Enciclopedia, Manuali Ufficiali 5e & Importazione Intelligente

* **Lore & Ambientazione**: archivio canonico diviso per Città, Storia, Personaggi, Fazioni, Era e Anno DR con verifica conflitti cronologici e **cronologia delle versioni** (rollback supportato).
* **Compendio Homebrew**: gestisci le regole della casa della tua campagna; quelle attive vengono incluse automaticamente come contesto nei generatori IA.
* **Manuali & Compendi Integrati**:
  * **Manuale di Gioco (PHB / DMG)** consultabile offline.
  * **Armeria & Equipaggiamento**, **Oggetti Magici**, **Bestiario**, **Incantesimi** e **Abilità** con tracciamento del possesso da parte del gruppo ed espansioni personalizzate di campagna o di sistema.
* **Importazione Intelligente**: estrai automaticamente mostri, incantesimi, oggetti e regole da PDF, testi incollati o immagini di manuali, con ritaglio integrato di token e ritratti.

---

## 7. Materiali di Gioco: Carte Stampabili, Lettere, Mappe & Sfondi

* **Genera Carte Complete & Crea Carte (Multiplo)**: composizione e stampa/esportazione di carte illustrate per incantesimi, oggetti magici ed equipaggiamento.
* **Ordini e Lettere**: editor calligrafico su pergamena con sigilli personalizzabili ed esportazione immagine ad alta definizione.
* **Studio Cartografico (Mappe)**:
  * **Disegno Manuale & Livelli**: pennelli materici, gomma, timbri, righello, griglia tattica, zoom/pan e gestione livelli senza necessità di IA.
  * **Segnalini Interattivi (Pin) Riposizionabili**: organizza facilmente sulla mappa elementi pescati dal **Database** (*PNG* con ritratto/foto o icona di categoria, *Oggetti*, *Armeria* con armi e armature — anche creabili al momento e salvabili nelle rispettive sezioni), **Scrigno Tesori** e **Note testuali** (anche legate ai singoli segnalini, visibili e richiudibili al tocco).
  * **Generazione & Proposta Mappe IA (con API Key)**: genera mappe vettoriali da descrizione oppure analizza le storie per proporre automaticamente le mappe più adatte.
* **Sfondi & Tema**: personalizza lo sfondo e l'oscuramento della Bacheca, dello sfondo principale e delle carte stampabili.

---

## 8. Backup Dati/Immagini, Ripristino & Manutenzione Database

* **Doppio Backup Portabile (`.json`)**:
  * **Backup Dati**: esporta campagne, sessioni, PG, PNG, oggetti, luoghi, impostazioni di sicurezza e dispositivi.
  * **Backup Immagini**: esporta ritratti, mappe e texture salvate.
* **Ripristino Sicuro con Conservazione Master**: quando ripristini un backup su un dispositivo nuovo o dopo un reset, il dispositivo che carica il backup mantiene automaticamente i permessi **Master** evitando blocchi involontari al riavvio.
* **Manutenzione & Strumenti Avanzati**:
  * *Collega Quest alle Entità* e *Ricostruisci Compendio da Quest & Storie (IA)* per rigenerare automaticamente schede di PNG, Mostri e Oggetti mancanti a partire dalle note delle sessioni.
  * *Ripristino Selettivo Campagna* per svuotare singole categorie, *Vacuum SQLite*, *Gestione Immagini* e *Log Diagnostici*.
  * **Modello IA & BYOK**: selezione granulare del modello Gemini per ogni singola sezione dell'app e gestione chiave personale su mobile.
* **Guida Integrata nell'App**: tutto il manuale operativo è sempre consultabile in italiano direttamente da **Sistema → Guida Completa**.

---

## 9. Avvio Rapido (Docker, Sviluppo Locale, Android APK)

### Sviluppo Locale (Web / Node.js)
```bash
npm install
npm run dev
```
L'applicazione sarà raggiungibile su `http://localhost:3000`. Puoi creare storie e gestire l'intera campagna manualmente fin da subito; se vuoi abilitare le funzioni AI lato server, imposta `GEMINI_API_KEY_MASTER` nel file `.env` oppure nell'environment del container, oppure configura una o più chiavi direttamente dall'app in **Sistema → IA & Chiavi API** (seguendo la guida guidata all'avvio).

### Docker Compose (Installazione & Aggiornamento da Docker Hub)
Salva questo contenuto come `docker-compose.yml` nella cartella del server (lo trovi sempre anche nell'app in **Sistema → Generale & Backup**):

```yaml
version: '3.8'

services:
  tessitore-di-cronache:
    image: homenas301/dnd-chronicle-weaver:latest
    container_name: tessitore-di-cronache
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - HOSTNAME=0.0.0.0
      - DATABASE_URL=file:/app/data/dev.db
      # Chiave globale di base (usata da tutte le sezioni senza chiave dedicata)
      - GEMINI_API_KEY_MASTER=INSERISCI_LA_TUA_CHIAVE_GEMINI
      # Chiavi dedicate opzionali per singola sezione (lascia vuote o rimuovi se usi solo MASTER)
      - GEMINI_API_KEY_STORY=
      - GEMINI_API_KEY_SUMMARY=
      - GEMINI_API_KEY_WORLD=
      - GEMINI_API_KEY_SHOPS=
      - GEMINI_API_KEY_EXTRACTION=
      - GEMINI_API_KEY_IMPORT=
    volumes:
      # Persistenza del database SQLite e degli asset/upload
      - ./data:/app/data
    healthcheck:
      test: ["CMD-SHELL", "curl -fsS http://127.0.0.1:3000/ > /dev/null && curl -fsS http://127.0.0.1:3000/api/bootstrap > /dev/null || exit 1"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 15s
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

Per installare o aggiornare il container:
```bash
docker compose pull && docker compose up -d
```

### Build Docker Standalone
```bash
npm run build:docker
```
Consulta il `Dockerfile` e `GUIDA_ALL_IN_ONE_PIATTAFORME.md` per il deploy su Raspberry Pi, Linux, NAS o Windows Docker con volume persistente su `/app/data`.

### Build App Android Standalone (Capacitor + Nearby Offline)
```bash
npm run build:mobile
node scripts/setup-capacitor-android.mjs
```
Lo script `setup-capacitor-android.mjs` configura automaticamente i permessi Android (`CAMERA`, Bluetooth Low Energy, Wi-Fi Direct / `NEARBY_WIFI_DEVICES`), installa `com.google.android.gms:play-services-nearby`, copia il plugin nativo `NearbyConnectionsPlugin.java` e sincronizza il progetto Android (utilizzato anche nella pipeline GitHub Actions `.github/workflows/android-build.yml`).
