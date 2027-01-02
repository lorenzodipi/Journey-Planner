# Journey Planner — istruzioni per agenti

Prima di toccare il codice leggi le linee guida in [docs/linee-guida](docs/linee-guida/README.md): prodotto, regole generali, modali e moduli, accessibilità, CSS e stile, lingue. Qui sotto c'è il riassunto delle regole da seguire sempre e dei controlli da rifare a ogni modifica.

## Come si lavora con Lorenzo
- Rispondi **in italiano**, in modo sintetico. Alla fine: che cosa è cambiato, che cosa hai controllato, che cosa non hai potuto provare (per esempio un dispositivo vero).
- Chiedi prima di azioni distruttive o ambigue (la pubblicazione, a controlli passati, non lo è: vedi «Sicurezza e repo»). Fai solo ciò che è richiesto: un'analisi o un mock non toccano il codice; quello che noti ma non ti è stato chiesto lo segnali, non lo fai.
- Se una domanda resta senza risposta, non procedere su quel punto.

## Sicurezza e repo
- Lavora solo su `main` di `lorenzodipi/Journey-Planner`. **Mai** modificare `stefanoVeni/iceland-roadtrip`: non è di Lorenzo.
- La repo è **pubblica**: mai committare dati personali, email, file `.env*`, la chiave `service_role` di Supabase.
- Ogni push pubblica il sito e costruisce l'APK. L'IPA iOS **non** parte più da sola: la lancia Lorenzo a mano (Actions > «App iOS (IPA per SideStore)» > Run workflow).
- **Pubblicazione automatica**: a lavoro finito e con i controlli sotto passati, commit e push su `main` si fanno da soli, senza chiedere. Si ferma solo se Lorenzo dice esplicitamente di non pubblicare (o di aspettare), o se un controllo non passa.
- Commit in italiano e descrittivi, con i trailer `Co-Authored-By` e `Claude-Session` della sessione. Dopo il push `origin/main` deve coincidere con `HEAD`.

## Prima di ogni push (NRT)
1. `npx tsc --noEmit -p .`
2. `npx vitest run`
3. `npm run test:sql` se tocchi lo schema.
4. Confronto pixel per pixel prima/dopo (base presa con `git stash`) delle pagine principali sui telefoni.
5. Per modifiche grandi l'NRT si fa **almeno due volte**.

Rumore noto del confronto: i pin della mappa nella pagina di un giorno e una riga di 1 px sotto la barra in alto (dissolvenza). Cambiano a ogni giro anche senza modifiche: tutto il resto deve essere identico.

## Telefoni: non cambiano
- Sotto i 600 px l'app è quella di sempre. Una modifica pensata per pieghevoli o computer **non deve cambiare un pixel sui telefoni**, salvo che sia la correzione di un bug: va verificato con il confronto pixel per pixel, non a occhio.
- Larghezze da controllare: **320, 344, 360, 390, 412** (telefoni), **600, 690, 839** (pieghevole in verticale), **882 con la piega** e **1280** (pieghevole in orizzontale, computer). Sempre in chiaro **e** scuro.
- Controlla anche che nulla esca dai bordi (testi sotto le icone, pulsanti sopra le frecce, scorrimento orizzontale). Nelle card in colonna (600–690 px la colonna è larga ~260–310 px) controlla anche che testi e componenti non si sovrappongano, a card chiuse e aperte, e con nomi e codici molto lunghi: la finestra è larga ma la carta no, quindi le misure vanno legate alla carta (container query), non a `vw`.
- **Testo ingrandito** (Android): una pagina o un foglio nuovo si prova anche con il testo al 130%, 150% e 200% (regole in `05-css-e-stile`, «Testo di sistema ingrandito»): niente fuori schermo, tagliato o sovrapposto; riquadri con testo a `min-height`, righe su una riga con `data-adatta`.

## Finestre e pieghevoli (dettagli in 05-css-e-stile)
- **< 600**: telefono.
- **600–839**: vista stretta, come il telefono (una colonna, barra delle schede in basso). Regola: dove il menu è in basso la vista è stretta, dove è laterale è larga; colonne e griglie nascono da 840 px, mai da 600.
- **≥ 840** (e non a libro mezzo aperto): barra laterale e viste affiancate. Due colonne «a bento» con `Affianca` e `Colonna` di `src/faraway/shell.tsx`. Mai vuoti tra i blocchi. `Colonna mobile` passa sotto la colonna alta solo se ci sta (`spostaADestra`); non va usata dove l'ordine conta (in Spese i pulsanti restano sotto «Da dare» e «Da ricevere»). Gli elenchi di card (Trasporti, Alloggi, Voli, Prenotazioni, Documenti, Viaggi) vanno **a righe**: 1 a sinistra, 2 a destra, 3 sotto l'1 (`Affianca uguali`: due card sulla stessa riga sono di pari altezza **da chiuse**; aprendone una, la vicina resta alta come prima con vuoto sotto; Prenotazioni, con gruppi per giorno di più card, usa `Affianca` senza `uguali`: ogni card ha la sua altezza); anche Dettaglio spese va a righe (`Affianca` senza `pesi`); `pesi` (colonne indipendenti, senza vuoti) solo per Impostazioni e Checklist.
  - **Luoghi**: elenco + mappa (`.fa-lmappa`). Card a tre colonne: freccia sopra, «Maps» sotto, stesso bordo destro. «Ingrandisci» porta la mappa a tutta pagina (`.fa-mapgrande`), «Riduci» torna indietro.
  - **Giorni**: elenco + giorno scelto (`.fa-gaccanto`, `.fa-gpanel`). All'apertura il primo giorno, o oggi durante il viaggio; toccando un giorno l'indirizzo si sostituisce.
  - Regola in `src/faraway/mappaAccanto.ts`.
- **Ogni pagina a colonna unica si controlla anche da 840 px in su** (882, 1280): se resta a tutta larghezza si divide con `Affianca`/`Colonna` (elenco delle pagine già fatte in `05-css-e-stile`).
- **A libro mezzo aperto** l'app sta in un segmento ed è un telefono. Le classi del plugin `capacitor-foldable` sono `.fold-vertical`, `--fold-left` e `.horizontal-viewport-segments-2`.
- Stessa riga, stessa altezza: calendarietti, card dei luoghi, riquadri affiancati. Le card strette si adattano con le container query, non con la larghezza della finestra.

## Lingue (dettagli in 06-lingue)
- L'app è in **italiano e inglese**. Ogni testo che si legge passa da `t('Frase italiana intera')` (o `tt` se nel file c'è già un `t`) e ha la sua traduzione in `src/i18n/en.json`: il test `src/i18n/catalogo.test.ts` controlla che non manchi niente. Date, numeri e ordinamenti con `LOCALE`/`LINGUA`, elenchi con `elenco()`.
- **Non si traduce ciò che scrive chi usa l'app** (nomi, note, categorie create a mano). Le categorie proposte dall'app restano salvate in italiano e si mostrano con `nomeCategoria()`.
- NRT con il browser in italiano (`locale: 'it-IT'`); pagine e fogli nuovi si guardano anche in inglese (`en-GB`).

## Interfaccia
- Riusa i componenti di `src/faraway/` e `react-aria-components` prima di scrivere elementi nuovi. `src/ui/` contiene solo i pezzi del primo disegno ancora da portare (mappa del giorno, icone dei mezzi, avvisi): non va usata per cose nuove. Il codice che l'app non raggiunge più si toglie, insieme ai suoi test e al CSS che usava solo lui. Una scelta da un elenco breve è un `<select>` vero (`CampoScelta`), non un testo con suggerimenti. Ogni costo o importo con una valuta si scrive con il convertitore (`CampoCosto` in `src/faraway/CampoImporto.tsx`, come in «Nuova spesa»), non con un campo e un elenco delle valute affiancati. Un elenco troppo lungo da scorrere (aeroporti, paesi, tutte le valute, fusi orari) è un campo in cui si scrive: `CampoCerca` (ComboBox della libreria; al tocco non si apre niente, scrivendo compaiono al massimo 8 voci sotto il campo, codice esatto per primo).
- Chiaro e scuro sempre; nel tema scuro cambia solo la palette. Spaziature a multipli di 8 px. WCAG 2.2 AA: aree di tocco da 44 px, etichette uniche (un foglio e il suo campo non hanno lo stesso nome), `aria-label` sui pulsanti con sola icona.
- **Mai un foglio sopra un foglio, se si può**: blocchi, elenchi e campi in più stanno nella stessa pagina del foglio. «Nuovo viaggio» è a passi con riepilogo (`NuovoViaggio.tsx`), «Modifica viaggio» è un foglio solo (03-modali-e-moduli, «Fogli a passi»).
- **Lente di ricerca nella barra**: aprendo il campo la lente diventa una X (`PulsanteIcona` con `expanded`, «Chiudi la ricerca»); vale in tutte le pagine con la ricerca nella barra (02-regole-generali, «Navigazione»).
- **Caricamenti** (dettagli in `02-regole-generali`, «Caricamenti»): i salvataggi in sottofondo (spunte, «fatto», stato, spese) non mostrano **nessun** caricamento; le scritture che aspettano il server (`run`, e `attendi()` fuori da `run`) coprono **tutta** la pagina, fogli compresi (`BarraAttesa`: `<dialog>` modale con la rotellina al centro, tasto indietro bloccato). Mai un indicatore piccolo che lascia toccare il resto, mai numeri.
- **Ogni campo ha un segnaposto**, generico: mai nomi di posti, città o persone vere («es. Nome del posto», non «es. Fushimi Inari»). `segnaposto()` in `src/faraway/base.tsx` fa da riserva.
- **Mai errori tecnici a schermo** (Postgres, PostgREST, JavaScript: «invalid input syntax…», «column … does not exist»): ogni errore mostrato passa da `describeError()` (`src/lib/db.ts`), che tiene i messaggi dell'app e traduce gli altri. Gli id finti dell'app (le spese automatiche «stay:uuid», «flight:uuid»…) non vanno mai in una colonna uuid: per i pagamenti c'è `riferimentoSpesa()`.
- «Indietro» (freccia, swipe, tasto di Android: stessa regola `genitore()` in `src/lib/indietro.ts`) torna alla pagina da cui si è arrivati se è una pagina dell'app, altrimenti sale alla madre (Le mie spille → Profilo; pagine nuove in `PAGINE`/`MADRE_PROPRIA`). Tornando indietro la pagina madre ritrova la posizione di scorrimento (`src/lib/posizioni.ts`); una pagina aperta da una voce riparte dall'alto. **Giorni** ritrova la posizione anche cambiando scheda; alla prima entrata (nessuna posizione ricordata) porta il giorno di oggi a metà schermata (`data-parti-da`, `partenza()` in `posizioni.ts`).

## Supabase
- Migrazioni in `supabase/migrations/NNNN_nome.sql`, additive e rilanciabili. Si salvano su Git e le esegue Claude su Supabase; se mancano i permessi, si chiede a Lorenzo. L'app deve funzionare anche prima della migrazione.
- **Scritture sui dati veri solo con il consenso esplicito di Lorenzo**, anche per correggere dati sbagliati (per esempio luoghi con città «Chiyoda» invece di «Tokyo»).
- **Backup prima di ogni modifica grossa** al database o alle impostazioni (migrazioni che cambiano o tolgono colonne, permessi, funzioni o policy; scritture su molte righe; Auth, Storage, segreti), sempre se possibile. Dati: copia delle tabelle toccate nello schema `backup`, che l'API non espone (`create table backup.<tabella>_<AAAAMMGG> as table public.<tabella>`). Funzioni, policy e permessi: si salva la definizione attuale (`pg_get_functiondef`, `pg_policies`) prima di cambiarla. Impostazioni del pannello: si annotano i valori attuali nel messaggio a Lorenzo. Mai su Git: la repo è pubblica. Se il backup non si può fare, lo si dice prima di procedere.
- Nome del profilo: `user_metadata.display_name`, cioè il «Display name» in Authentication → Users, con una copia sul telefono in demo. Nessuna tabella. È il nome proposto in ogni nuovo viaggio; nel viaggio vale quello del viaggiatore.
- Dati sul telefono: ogni dato dell'account usa una chiave `jp.…` e al logout (o al cambio account) si cancella tutto con `cancellaDatiLocali()` (`src/lib/datiLocali.ts`); restano solo tema, ora e unità, stile mappa. Per cambiare cosa resta si modifica `CHIAVI_DA_TENERE`. Controllo da rifare se tocchi auth o salvi qualcosa in locale.
- **Chi lascia il viaggio** (0078, 0079) resta in elenco con spese e rimborsi (`left_at`) ma non conta nelle voci nuove: nei fogli si usano `presenti`, `sceglibili` e `perChiIniziale` (`src/lib/presenti.ts`), non `trip.travelers`. Una persona si toglie solo con `togli_viaggiatore()`.
- **Visualizzatore** (`viewer`, 0049): legge solo ciò che serve a seguire il viaggio. Una tabella nuova con soldi o dati privati legge con `is_trip_participant`, una colonna di costo o di dati privati nuova (come Wi-Fi e codice d'accesso degli alloggi, 0052) va nei trigger di `trip_costs`, ogni azione nuova si nasconde con `soloLettura(trip)` (`src/lib/ruolo.ts`). Regole in `02-regole-generali`.
- **Funzioni `SECURITY DEFINER`** (0066): mai chiamabili senza accesso. Ogni funzione nuova fa `revoke execute … from public, anon` nella sua migrazione (il test SQL lo controlla); i file caricati restano PDF e immagini fino a 10 MB anche sul server. Un servizio esterno nuovo va aggiunto alla CSP di `public/_headers` (dal 22/12 blocca davvero). **Ogni controllo dell'app ha il suo sul server** (0078): importi, permessi, link, file, inviti **e limiti al numero di chiamate** (0081: il conto sta sul server, mai solo nell'app); ogni tabella o azione nuova aggiunge al test SQL una chiamata malevola che deve essere rifiutata.
- **Google Maps Platform** solo dalla funzione `google` di Supabase (chiave del server nei segreti, mai su Git né in chat): ricerca luoghi, link di Maps (anche corti), foto dei luoghi, meteo (Weather API: ore in cache 1 ora, giorni 24 ore, anche sul telefono), tempi con i mezzi pubblici (Routes API: mai salvati, solo in memoria, con la fonte «Google Maps»; **solo per il premium**, tabella `premium` della 0068: la funzione risponde `premium` a chi non ce l'ha, l'app usa `usePremium`; le righe le scrive Claude solo su richiesta esplicita di Lorenzo). Le **mappe** sono Google Maps JavaScript API sul sito (`src/lib/googleMaps.ts`, chiave pubblica `VITE_GOOGLE_MAPS_KEY` limitata per sito, mai in chat) e **Maps SDK nativo nell'app** per Luoghi e mappa del giorno (`src/ui/MapViewNativo.tsx`, chiavi nelle Variables `GOOGLE_MAPS_ANDROID_KEY`/`GOOGLE_MAPS_IOS_KEY`; senza chiave l'app usa la mappa del sito; il riepilogo di fine viaggio resta sempre JavaScript): servono la rete e niente di Google finisce fuori dall'app (l'immagine da condividere non ha la mappa). Pin nativi in PNG da `scripts/pin-nativi.mjs`; su Android il «buco» nella pagina è `src/lib/bucoMappa.ts`. Si salvano solo `google_place_id` e le coordinate (rinnovate dal server entro 30 giorni); nome, indirizzo e città li scrive chi usa l'app (riquadro «Su Google Maps» per copiarli). Niente foto né risultati di Google salvati sul telefono. I quartieri di Tokyo diventano «Tokyo». Regole in `02-regole-generali`, «Google Maps».

## Provare in locale
- Senza le variabili Supabase l'app parte in **demo** con dati fittizi; senza `VITE_GOOGLE_MAPS_KEY` al posto delle mappe c'è un messaggio (per provare i pin si blocca lo script di Google e se ne serve uno finto, vedi `src/lib/googleMaps.ts`: `window.google.maps` con `Map`, `marker.AdvancedMarkerElement`, `Polyline`, `Circle`, `Point`, `LatLngBounds`, `event`). Avvio: `npx vite --port 5199 --strictPort --host 127.0.0.1`, indirizzo `http://127.0.0.1:5199/Journey-Planner/`.
- Nei test con Playwright blocca le richieste esterne (`https`), fissa l'orologio per avere prima, durante e dopo il viaggio, e prova anche i casi vuoti (viaggio senza tappe, senza giorni).

## Documentazione
- Quando una regola cambia, aggiorna il file giusto in `docs/linee-guida/` **nello stesso commit**, e questo file se cambia una regola di lavoro o un controllo.
