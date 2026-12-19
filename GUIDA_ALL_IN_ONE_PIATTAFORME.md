# Guida Completa "All-in-One": Docker, Windows, Android e iOS

Questa guida raccoglie l'architettura, le istruzioni operative e la checklist completa per gestire **Tessitore di Cronache** da **un unico repository GitHub**, mantenendo:
- **Versione Docker (Linux ARM64 / AMD64, Raspberry Pi, Windows Docker)** con database SQLite server-side (`better-sqlite3`), cartella persistente `/app/data` e chiavi Gemini lato server.
- **Versione App Standalone (Android APK/AAB per Play Store e iOS IPA)** basata su **Capacitor**, completamente autonoma e offline per i dati (SQLite nativo + Filesystem nativo del dispositivo), con modello **BYOK (*Bring Your Own Key*)**: ogni utente inserisce e salva in locale sul proprio telefono la propria API Key Gemini.
- **Versione Web / PWA installabile** su Windows, Android, iOS e Linux da browser.

---

## 1. Architettura "Tutto in 1" (Un solo codice, più piattaforme)

| Piattaforma | Modalità | Database & File Immagini | Gestione API Key Gemini | Come si distribuisce / aggiorna |
| :--- | :--- | :--- | :--- | :--- |
| **Linux / Raspberry Pi / NAS** | Server Docker (`BUILD_STANDALONE=true`) | `better-sqlite3` (`data/dev.db`) + `data/assets/` su volume persistente | Variabile `GEMINI_API_KEY_MASTER` lato server (YAML / `.env`) | Immagine Docker da GitHub Actions |
| **Windows** | Docker Desktop oppure Browser / PWA | Come Docker oppure installata come Web App da Edge/Chrome | Server `.env` o BYOK locale | Docker o installazione PWA dal browser |
| **Android (Standalone)** | Capacitor (`BUILD_TARGET=mobile`, static export) | SQLite nativo Capacitor + Filesystem nativo dispositivo | **BYOK**: chiave personale salvata nello storage sicuro del telefono | `.apk` (test diretto) / `.aab` (Google Play Store) via GitHub Actions |
| **iOS (Standalone)** | Capacitor (`BUILD_TARGET=mobile`, static export) | SQLite nativo Capacitor + Filesystem nativo (Keychain iOS) | **BYOK**: chiave personale salvata in iOS Keychain | `.ipa` via runner macOS / Xcode + Apple Developer |

> **Regola di sicurezza Play Store (BYOK):**  
> Non inserire **mai** le tue API Key personali nel codice o nelle build Android/iOS destinate allo store: un APK/AAB può essere decompilato e Google Play Console segnala chiavi esposte nel client. Con il modello **BYOK**, ogni utente usa la propria chiave personale salvata solo sul proprio telefono, quindi:
> - Zero rischi per il tuo credito/quota API.
> - Nessun server intermedio obbligatorio per l'app mobile.
> - Tutte le funzioni non-AI (schede, campagne, inventario, mostri, magie, note, backup JSON) funzionano **100% offline**.

---

## 2. Stato della Migrazione "All-in-One" nel Repository

### Fase 1 (Completata)
- **`next.config.ts` dual-mode**:
  - `BUILD_STANDALONE=true` → genera `output: 'standalone'` per Docker (`Dockerfile`).
  - `BUILD_TARGET=mobile` → genera `output: 'export'` (build statica HTML/JS/CSS per Capacitor/Android/iOS) con `images: { unoptimized: true }` e `trailingSlash: true`.
- **Bridge Piattaforma (`/src/lib/platform/`)**:
  - `runtime.ts`: rilevamento automatico ambiente (`web`, `pwa`, `mobile-native`, `server`) e normalizzazione URL asset.
  - `secure-key-store.ts`: gestione chiave Gemini personale **BYOK** sul dispositivo (usa storage sicuro nativo se disponibile su Capacitor, con fallback Web/WebView isolato).
  - `mobile-gemini-client.ts`: client Gemini diretto (`@google/genai`) per esecuzione standalone su mobile con la chiave dell'utente.
  - `sqlite-schema.ts`: schema SQLite condiviso tra Docker e futuro SQLite nativo mobile.
  - `data-bridge.ts`: contratto unificato per la separazione graduale dal backend Node.js.
- **PWA Base**: `/public/manifest.json` e meta tag `appleWebApp` / `viewportFit: 'cover'` in `src/app/layout.tsx`.
- **Pannello BYOK in Impostazioni (`/src/components/byok-api-key-card.tsx`)**: permette già di inserire, testare e rimuovere la propria API Key personale sul dispositivo.

### Fase 2 (Da eseguire prima della prima build APK standalone)
Perché `output: 'export'` (necessario a Capacitor offline) possa compilare senza errori:
1. Convertire `src/app/page.tsx` da Server Component con query `better-sqlite3` dirette a caricamento dati tramite adapter client/API (`/api/bootstrap` su Docker, SQLite nativo su Mobile).
2. Sostituire progressivamente le chiamate rimanenti a Server Actions (`'use server'` in `src/lib/actions/*`) con chiamate al bridge unificato.
3. Sostituire `pdf-parse` (che richiede Node.js) con un parser JS puro compatibile anche con browser/WebView (es. `pdfjs-dist`) oppure instradarlo tramite Gemini OCR/adapter.

### Fase 3 (Attivazione Capacitor & Build Android automatica)
1. Installare i pacchetti Capacitor nel `package.json`:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor-community/sqlite @capacitor/filesystem @capacitor/preferences
   ```
   *(Opzionale per cifratura nativa Keystore/Keychain: plugin community `capacitor-secure-storage-plugin`.)*
2. Inizializzare Capacitor nella root del progetto:
   ```bash
   npx cap init "Tessitore di Cronache" "com.tuodominio.tessitoredicronache" --web-dir out
   npx cap add android
   ```
3. Aggiungere gli script in `package.json`:
   ```json
   "build:docker": "BUILD_STANDALONE=true next build",
   "build:mobile": "BUILD_TARGET=mobile next build && npx cap sync"
   ```

---

## 3. Come creare l'App Android da GitHub (Workflow unico)

Su GitHub continui a usare **un solo repository** (`.github/workflows/`).

### A) Workflow Docker (già presente)
Il file `.github/workflows/docker-build.yml` compila automaticamente l'immagine Docker su push in `main`.
- Se vuoi supportare sia **Raspberry Pi / ARM64** sia **PC Linux / Windows Docker (x86_64)**, nel file `docker-build.yml` puoi impostare:
  ```yaml
  platforms: linux/amd64,linux/arm64
  ```

### B) Creazione Keystore di firma Android (da fare UNA sola volta)
Per installare l'app o pubblicarla sul Play Store serve un certificato di firma (`.jks` / `.keystore`). **Conserva questo file e le password in un posto sicuro (es. password manager + backup offline): se lo perdi, non potrai più aggiornare l'app sul Play Store.**

Su un qualsiasi PC con Java JDK installato:
```bash
keytool -genkey -v -keystore release-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias tessitore-key
```

Converti il file in Base64 per inserirlo nei **GitHub Secrets**:
- **Linux/macOS:** `base64 -w 0 release-keystore.jks`
- **Windows PowerShell:** `[Convert]::ToBase64String([IO.File]::ReadAllBytes("release-keystore.jks"))`

Aggiungi poi su GitHub → *Settings → Secrets and variables → Actions*:
- `ANDROID_KEYSTORE_BASE64`: stringa Base64 del file `.jks`
- `ANDROID_KEYSTORE_PASSWORD`: password del keystore
- `ANDROID_KEY_ALIAS`: `tessitore-key`
- `ANDROID_KEY_PASSWORD`: password dell'alias

### C) Workflow GitHub Actions per Android (`.github/workflows/android-build.yml` futuro)
Quando la Fase 2 e 3 saranno complete, questo workflow compilerà automaticamente `.apk` (per test diretto) e `.aab` (per Play Store) su un normale runner Linux gratuito:

```yaml
name: Build Android App (APK & AAB)

on:
  workflow_dispatch:
  push:
    tags:
      - 'v*'

jobs:
  android-build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17

      - name: Install dependencies
        run: npm ci --legacy-peer-deps

      - name: Build static Web bundle & sync Capacitor
        env:
          BUILD_TARGET: mobile
        run: |
          npm run build
          npx cap sync android

      - name: Decode Keystore
        run: |
          echo "${{ secrets.ANDROID_KEYSTORE_BASE64 }}" | base64 -d > android/app/release-keystore.jks

      - name: Build signed APK and Play Store AAB
        working-directory: android
        env:
          ANDROID_KEYSTORE_PASSWORD: ${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: ${{ secrets.ANDROID_KEY_ALIAS }}
          ANDROID_KEY_PASSWORD: ${{ secrets.ANDROID_KEY_PASSWORD }}
        run: |
          chmod +x gradlew
          ./gradlew assembleRelease bundleRelease

      - name: Upload APK & AAB Artifacts
        uses: actions/upload-artifact@v4
        with:
          name: tessitore-android-release
          path: |
            android/app/build/outputs/apk/release/*.apk
            android/app/build/outputs/bundle/release/*.aab
```

---

## 4. Checklist Pubblicazione su Google Play Store

1. **Account Google Play Console:** registrazione sviluppatore (costo una tantum ~25 USD).
2. **File da caricare:** usa il file **`.aab`** (*Android App Bundle*), non l'`.apk` (l'APK ti serve solo per installazione diretta sul tuo telefono durante i test).
3. **Privacy Policy obbligatoria (link pubblico):**
   - Specifica chiaramente che tutti i dati delle campagne, schede, immagini e note vengono salvati **esclusivamente in locale sul dispositivo dell'utente**.
   - Specifica che l'app non raccoglie dati personali sui server dello sviluppatore e che, solo quando l'utente inserisce la propria **API Key Google Gemini personale** e avvia una generazione AI, i prompt vengono inviati direttamente alle API di Google Gemini tramite la chiave dell'utente stesso.
4. **Compilazione questionario *Sicurezza dei dati* su Play Console:**
   - Dati raccolti dallo sviluppatore: nessuno (archiviazione locale sul dispositivo).
   - Nota sulle chiamate opzionali verso servizi terzi (Google Gemini API) iniziate dall'utente con propria chiave.
5. **Test chiuso per nuovi account personali:**
   - Per gli account personali creati di recente, Google Play richiede un test chiuso con almeno 12–20 tester attivi per 14 giorni consecutivi prima di sbloccare la pubblicazione in Produzione.
6. **Versioning automatico:** ogni volta che pubblichi un aggiornamento sul Play Store, ricorda di incrementare `versionCode` (intero progressivo) e `versionName` in `android/app/build.gradle`.

---

## 5. Note per iOS e Windows

### iOS (iPhone / iPad)
- **Da browser (subito):** aggiungi a schermata Home da Safari (grazie a `manifest.json` + meta Apple) per usarla a schermo intero come PWA collegata al tuo server Docker.
- **App nativa (`.ipa`):** dallo stesso progetto Capacitor basta eseguire `npx cap add ios` e compilare su un Mac con Xcode (o con un job `macos-latest` su GitHub Actions + account Apple Developer da 99 $/anno). La gestione chiave BYOK userà **iOS Keychain**.

### Windows
- **Via Docker Desktop:** usa esattamente lo stesso `Dockerfile` e volume dati.
- **Via Browser (Edge/Chrome):** installabile come App Desktop (PWA) con icona sul desktop/menu Start.
- **Via Node.js nativo:** funziona con Node 20 LTS e `better-sqlite3`, assicurandosi che `DATABASE_URL` non contenga caratteri non validi nei path Windows.
