# App Android (APK) e iOS (IPA)

Il sito di Journey Planner viene impacchettato con **Capacitor** in due app:

| | Android | iOS |
|---|---|---|
| File | `JourneyPlanner.apk` (firmato) | `JourneyPlanner.ipa` (non firmato) |
| Costruito da | workflow **App Android (APK)** | workflow **App iOS (IPA per SideStore)** |
| Dove si scarica | Release **android-latest** | Release **ios-latest** |
| Installazione | scarichi l'APK dal telefono | SideStore lo firma con il tuo Apple ID |

Il sito (GitHub Pages) resta com'è e funziona sempre come **piano B**: stessi dati, stesso account.
Le app hanno un archivio locale separato dal sito: la prima volta si fa il login.

Identificativo dell'app: `it.lorenzodipi.journeyplanner` (in `capacitor.config.ts`). Va deciso **prima**
della prima installazione: se cambia, Android e iOS lo considerano un'altra app (si perdono dati locali e aggiornamenti).

## Android

### 1. Crea il keystore (una volta sola, sul tuo PC)

Il keystore è la "firma" dell'app: **non va mai nel repo** e **va salvato in due posti** (es. password manager + chiavetta).
Se lo perdi non potrai più aggiornare l'app installata, solo disinstallarla e reinstallarla.

PowerShell (serve Java; se manca: `winget install EclipseAdoptium.Temurin.21.JDK`):

```powershell
keytool -genkeypair -v -keystore journey-release.keystore -alias journey -keyalg RSA -keysize 2048 -validity 10000
# poi trasforma il file in testo da incollare nei Secrets:
[Convert]::ToBase64String([IO.File]::ReadAllBytes("journey-release.keystore")) | Set-Clipboard
```

`keytool` chiede una password (usa la stessa per keystore e chiave, più semplice) e qualche dato (nome, paese: vanno bene anche valori semplici).

### 2. Metti i Secrets nel repo

GitHub > repo > Settings > Secrets and variables > Actions > **Secrets** > New repository secret:

| Nome | Valore |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | il testo copiato sopra (incolla dagli appunti) |
| `ANDROID_KEYSTORE_PASSWORD` | la password scelta |
| `ANDROID_KEY_ALIAS` | `journey` |
| `ANDROID_KEY_PASSWORD` | la stessa password |

Le **Variables** `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` sono le stesse già usate per Pages.

### 3. Costruisci e installa

1. Parte da sola a ogni commit su `main`; per rilanciarla a mano: Actions > **App Android (APK)** > *Run workflow* (4–8 minuti).
2. Dal telefono apri la pagina Releases del repo > **android-latest** > scarica `JourneyPlanner.apk`.
3. Android chiede di consentire "Installa app sconosciute" per il browser: consenti, poi installa.
4. Gli aggiornamenti si installano **sopra** quella già presente (stessa firma, numero di versione che sale a ogni build).

### Verifica sviluppatore di Google

Google introduce la verifica degli sviluppatori anche per le app installate fuori dal Play Store.
Per uso personale (poche persone) basta l'account **a distribuzione limitata** (gratuito, fino a 20 dispositivi);
si registra il package name `it.lorenzodipi.journeyplanner` con la firma del keystore. Dettagli e date aggiornate:
https://developer.android.com/developer-verification

## iOS (SideStore)

1. Parte da sola a ogni commit su `main`; per rilanciarla a mano: Actions > **App iOS (IPA per SideStore)** > *Run workflow* (10–15 minuti, gira su macOS).
2. Dall'iPhone apri Releases > **ios-latest** e scarica `JourneyPlanner.ipa` (Safari lo salva in File).
3. In SideStore: **+** in alto a sinistra > scegli `JourneyPlanner.ipa`. SideStore lo firma con il tuo Apple ID.
4. Aggiornare: scarichi il nuovo IPA e lo reinstalli dallo stesso modo (stesso identificativo = i dati restano).

Limiti dell'Apple ID gratuito: massimo **3 app attive** (SideStore incluso), **10 App ID a settimana**,
firma valida **7 giorni**. SideStore la rinnova da solo in background se la VPN locale (LocalDevVPN) è attiva e
il telefono è su Wi-Fi: **prima della partenza (21/11) controlla in SideStore la scadenza e rinnova a mano**.
Durante il viaggio, se la firma scade, l'app non si apre finché non si rinnova (serve rete): il sito resta il piano B.

## Cosa cambia nel codice per l'app

- `vite build --mode native` (`npm run build:native`): percorsi relativi e **nessun service worker**
  (i file sono già dentro l'app; gli aggiornamenti arrivano con una nuova installazione).
- Copie offline delle prenotazioni: nella cartella privata dell'app invece che nella Cache del browser.
- Aprire un biglietto: PDF/immagini passano al lettore del telefono. Esportare il backup JSON:
  si apre il foglio "Condividi" (salva in File, Drive, WhatsApp…).
- Icone e splash: `assets/*.png` > `npm run assets:native` (rigenera Android e iOS).
- **Icona dell'app a scelta** (Impostazioni > «Icona dell'app», solo nell'app; plugin `@capawesome/capacitor-app-icon`, codice in `src/lib/iconaApp.ts` e `src/pages/altro/IconaApp.tsx`): Chiara (quella di partenza), Scura, Blu. Le immagini si generano con `python3 scripts/genera-icone.py` (stesso disegno, temi `light`, `dark`, `blu`). Android: un `<activity-alias>` per icona in `AndroidManifest.xml` (`IconaChiara` attivo, gli altri no) con le risorse `ic_launcher_<nome>*`; il cambio riavvia l'app. iOS: un set `Icona<Nome>.appiconset` per icona e `ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES` in Xcode (i nomi non devono iniziare con «AppIcon»); iOS mostra un avviso di conferma. L'icona di partenza (`AppIcon`) **non ha la variante scura** (resta la «tinted»): altrimenti con l'iPhone in tema scuro «Chiara» appariva scura; la scura si sceglie con «Scura». Per aggiungere un'icona: tema in `genera-icone.py`, alias + set, voce in `ICONE`. Da provare su telefono vero (anche con SideStore su iOS): non si può simulare qui.
- **Salvare la password dopo l'accesso**: nella WebView Android il riquadro «Salvare la password?» non compare da solo, perché l'accesso non cambia pagina e Android non vede l'invio del modulo. Dopo un accesso riuscito `src/lib/salvaPassword.ts` chiama il plugin dell'app `SalvaPassword` (`android/app/src/main/java/it/lorenzodipi/journeyplanner/SalvaPassword.java`, registrato in `MainActivity`), che chiede ad Android di salvarla con Credential Manager (`androidx.credentials` in `android/app/build.gradle`). Sul sito ci pensa il browser. **Ritrovarla al login**: la tastiera non la suggerisce, perché nella WebView i campi appartengono a «localhost» e non all'app che l'ha salvata. Per questo la pagina di accesso, appena si apre, chiama `recupera` dello stesso plugin, che apre il riquadro di sistema con le password salvate per l'app: scelta una, si entra subito. Il pulsante «Usa una password salvata» lo riapre se lo si è chiuso. Su iOS non si può: il riquadro di iOS in un'app con WebView richiede un dominio associato (`webcredentials:`, file `apple-app-site-association` nella radice del dominio), che un'app firmata da SideStore con un Apple ID gratuito non può avere; si può sempre riempire a mano dal tasto «Password» sopra la tastiera.

- **Pronta per gli store (iOS)**: il manifest della privacy dell'app è `ios/App/App/PrivacyInfo.xcprivacy` (registrato nel progetto Xcode tra le risorse). Dichiara le API «da dichiarare» dei plugin che non hanno un manifest proprio (oggi solo le date dei file di `@capacitor/filesystem`, motivo `C617.1`) e i dati raccolti (email, nome, id dell'account, contenuti del viaggio, foto e PDF caricati; niente tracciamento; la posizione resta sul telefono). **Un plugin nuovo** che usa UserDefaults, date dei file, spazio libero o tempo di avvio va aggiunto qui; un dato nuovo che si salva sul server, anche. Le etichette privacy in App Store Connect devono dire le stesse cose. In `Info.plist`: `NSCameraUsageDescription`, perché i campi `<input type="file" accept="image/*">` su iPhone offrono «Scatta foto» (senza la frase l'app si chiude), e `ITSAppUsesNonExemptEncryption = false` (solo HTTPS). Ogni frase dei permessi nomina l'app come «Faraway». Il supporto iPad resta (`TARGETED_DEVICE_FAMILY = 1,2`, tutte le orientazioni su iPad): in App Store Connect servono anche gli screenshot iPad.
- **R8 su Android è spento** (`minifyEnabled false`): Play lo chiederà per la qualità tecnica. Va acceso solo provando l'APK su un telefono vero, perché un plugin che usa la reflection (anche `SalvaPassword`) può rompersi solo a runtime; servono eventuali regole in `proguard-rules.pro`.

## Da provare sul telefono vero (prima del 13/11)

- login, apertura senza rete, aggiunta di una tappa offline e sincronizzazione al ritorno della rete
- mappa (tessere), ricerca luogo (Google Maps, tramite la funzione `google` di Supabase), percorsi a piedi, meteo: sono servizi esterni chiamati dall'app
  nativa con origine `https://localhost` (Android) / `capacitor://localhost` (iOS); se uno non risponde ma sul sito sì, è un problema di CORS da sistemare
- aprire un PDF di prenotazione, anche in modalità aereo con "Disponibile offline"
- esportazione backup, area sicura in alto/in basso (tacca, barra gesti), tastiera sui campi in basso

## Se un workflow fallisce

La prima esecuzione è la prova vera: Gradle (Android) e Xcode (iOS) non si possono eseguire fuori da GitHub.
Apri il run fallito, copia le ultime righe rosse del log e mandale: di solito è una correzione di una riga.
