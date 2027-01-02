# 03 · Modali e moduli

Fogli dal basso, modali al centro e i moduli che contengono. I fogli sono la parte più densa dell'app: le regole qui servono a tenerli ordinati senza togliere informazioni.

## Quale contenitore

| Contenitore | Quando | Componente |
| --- | --- | --- |
| Foglio dal basso | Aggiungere o modificare un elemento, scegliere, filtrare, confermare un'azione recuperabile | `Foglio` (`src/faraway/Foglio.tsx`), `useConferma()` |
| Modale al centro | Confermare un'azione definitiva, comunicare un esito da leggere | `Modale`, `useConfermaCentrata()`, `showAvviso()` (`src/faraway/Modale.tsx`) |
| Messaggio in basso | Esito breve di un'azione, con eventuale «Annulla» | `showToast()` |
| Popover (la «i» di un titolo, il menu a tre puntini) | Spiegazione breve o poche azioni sopra un elemento | `Info`, `MenuAzioni` (`src/faraway/base.tsx`) |
| Spiegazione di un titolo | «i» in fondo alla riga del titolo (`.fa-tinfo`) che apre un riquadro con il testo: cosa conta nel budget, che cos'è il margine tra tappe. Testo breve, con un esempio se serve. È un popover di react-aria, non un `<dialog>`: dentro un foglio nasce nel foglio | `Info` (`src/faraway/base.tsx`); sopra un campo il `Campo` ha la prop `info`, che mette la «i» in fondo alla riga dell'etichetta (per un nome che l'utente sceglie e si confonde con altri, come «Nome del volo») |

**Popover: restano aperti finché non si tocca lo sfondo.** Mentre un popover è aperto tutta la pagina è coperta da un velo trasparente (`Velo`, `.fa-velo`) che non lascia toccare né scorrere niente: il popover si chiude **solo** toccando lo sfondo, con Esc o scegliendo una voce del menu, mai da solo (scorrimento, perdita del focus o ridisegno non lo chiudono: `usePopoverFermo` ignora le chiusure automatiche di react-aria). Toccare lo sfondo chiude solo il popover, non il foglio che c'è sotto. I popover sono `isNonModal`: quelli modali rendono inerte tutto ciò che sta fuori da loro, anche il velo, e il tocco finirebbe sul foglio. Dentro un foglio il velo e il popover nascono nel foglio (strato più alto del browser).

Foglio, modale e messaggio usano `<dialog>` nativo aperto con `showModal()`: focus intrappolato, sfondo inerte, Esc e tasto indietro di Android chiudono. Il foglio si chiude toccando fuori solo se anche il dito è sceso fuori (un elenco che si apre sotto il dito, come quello del campo «Tappa», non lo chiude); gli elenchi a comparsa dentro un foglio nascono nel foglio (`UNSTABLE_portalContainer`), se no resterebbero sotto e inerti.

## Struttura del foglio

- **Testata**: «Chiudi» a sinistra, titolo al centro («Nuovo trasporto», «Modifica alloggio»).
- **Corpo**: scorre da solo, il resto del foglio no. Con un foglio o un modale aperto **la pagina sotto non scorre mai**, nemmeno se il foglio è corto (`useBloccaSotto` in `src/faraway/bloccaSotto.ts` e `html:has(dialog[open])`): un componente con un suo `<dialog>` lo usa anche lui.
- **Campi nei fogli su iPhone**: un trascinamento che parte da un campo di testo non si ferma mai (`eCampoDiTesto` in `bloccaSotto.ts`), se no la pressione lunga (lente, «Incolla», «Seleziona tutto») e lo spostamento del cursore non funzionano. Il foglio non va messo su un livello a parte (`will-change`, `backface-visibility`, `transform` fisso): su WebKit i campi dentro perdono il menu di modifica e un tocco sul campo già attivo può chiudere la tastiera. Il `transform` si mette solo mentre lo si trascina.
- **Piede**: un solo pulsante primario, fisso in basso e sempre visibile («Salva il trasporto»). Le azioni secondarie (Elimina) stanno nel corpo, in fondo.
- Il foglio segue il contenuto fino al 90% dello schermo, poi scorre. Con la tastiera aperta sale sopra di essa.
- Si chiude trascinandolo in basso dalla maniglia o dalla testata: queste due superfici hanno `touch-action: none`, altrimenti il browser prende il gesto come scroll, annulla il trascinamento e il foglio torna su.
- I pulsanti in fondo al foglio (Salva, Elimina) stanno insieme a 8 px, anche quando sono nel corpo: non prendono lo spazio tra le sezioni.

## Mai un foglio sopra un foglio, se si può

Quello che serve a compilare un foglio sta **nella sua pagina**: un blocco in più, un elenco, un campo che si apre sotto la sua riga. Un secondo foglio sopra il primo si evita (resta nei fogli nati prima di questa regola). Anche la domanda prima di perdere i dati sta nello stesso foglio, al posto del contenuto.

## Fogli a passi: «Nuovo viaggio» (`src/pages/viaggio/NuovoViaggio.tsx`)

Un foglio con più argomenti diversi si divide in passi, uno per argomento, con il riepilogo alla fine. «Modifica viaggio» (`ViaggioSheet`) resta un foglio solo.

- **Passi**: Dove e quando · Soldi · Chi viene · Ultime cose · Tutto giusto? (riepilogo). In alto la barra `.fa-passi` e «Passo 2 di 5»; in basso «Indietro» e «Continua» (`.fa-passob`).
- **Si controlla al tocco su «Continua»**, un passo alla volta; il pulsante non si disabilita mai.
- **Riepilogo**: una riga per cosa, toccandola si va al suo passo e il pulsante diventa «Torna al riepilogo».
- **Indietro** (tasto di Android, Esc) torna al passo prima. La X, trascinare giù e toccare fuori chiedono «Uscire senza creare il viaggio?» se si è già scritto qualcosa. Lo fa la prop `trattieni` di `Foglio`.
- **Nazioni**: una sola = i campi nella pagina. Da due in su ogni nazione è un blocco (`.fa-tappa`) nella stessa pagina: chiuso mostra nome e date, aperto i campi; uno aperto alla volta. La stessa nazione può tornare più volte («Cina, di nuovo»). Una nazione nuova parte dall'ultimo giorno di quella prima.
- **Date del viaggio**: vengono dalle nazioni, non si chiedono a parte. Un giorno in comune va bene (quello in cui ci si sposta); più di uno ferma «Continua»; i giorni senza nazione sono solo un avviso. Le due cose propongono la correzione. Regole e test in `src/lib/nuovoViaggio.ts`.
- **Soldi**: budget, poi valuta di casa, poi un cambio per ogni valuta (una riga sola anche se nella nazione si torna), con il codice e non il simbolo: «1 € = 179 JPY», perché yen e yuan hanno lo stesso «¥».
- **Valori già proposti** (nazione di partenza, valuta di casa, cambio, nome): una riga con «Cambia», che apre il campo lì sotto.

## Moduli: l'ordine delle cose

1. **Prima l'essenziale, poi il resto.** In cima i campi senza cui l'elemento non ha senso (che cosa, quando, dove), in fondo quelli che servono raramente. Se un campo può compilare gli altri (il link di Google Maps nell'alloggio, la ricerca nel luogo), viene **per primo**.
2. **Gruppi con un titolo.** Un modulo con più di 8 campi si divide in gruppi, ognuno con un titolo breve: `Gruppo` (`src/faraway/Moduli.tsx`), dentro un modulo con la classe `frm grp`.
   - Trasporto: *Tragitto* · *Costo* · *Biglietto* · *Regole e note* · *Altri dettagli*
   - Volo: *Volo* · *Tratte* · *Costo* · *Bagaglio e regole* · *Altri dettagli*
   - Alloggio: *Dove* · *Quando* · *Costo* · *Camera* (o *Camere*) · *Prenotazione* · *Accesso* · *Wi-Fi* · *Servizi e note* · *Altri dettagli*
   - Prenotazione: *Che cosa* · *Quando* · *Costo* · *Riferimenti* · *Allegato* · *Note* · *Altri dettagli*
   - Luogo: *Trova il luogo* · *Il luogo* · *La visita* · *Posizione* · *Nel viaggio* · *Altri dettagli*
   - Spesa: niente gruppi (meno di 8 campi).
   - **Una cosa per gruppo**: due argomenti diversi (codici d'ingresso e Wi-Fi, fornitore e allegato) sono due gruppi, non un titolo con la «e». Restano insieme solo campi della stessa cosa (le regole del biglietto con le note: *Bagaglio e regole*, *Regole e note*). Il titolo del gruppo non è uguale all'etichetta di un suo campo (per questo *Riferimenti* e non «Fornitore»; un gruppo con un solo campo, come *Note*, nasconde l'etichetta del campo con `hideLabel` e gli dà un nome diverso per il lettore di schermo).
   - **Un aiuto parla solo del suo gruppo**: un testo d'aiuto non nomina ciò che sta in un altro gruppo. Se la stessa regola vale per due gruppi (chi vede codici d'accesso e Wi-Fi) si scrive in tutti e due, ognuno con il suo soggetto («Il Wi-Fi lo vedono solo i viaggiatori…», «I codici d'accesso li vedono…»). Se il gruppo ha già un aiuto sotto il campo, la frase si aggiunge lì invece di fare un secondo paragrafo; l'aiuto sta sotto i campi e prima del link «Aggiungi…».
3. **Sezioni riconoscibili: spazio e una linea.** Tre misure nei token del foglio (`--gap-titolo`, `--gap-campi`, `--gap-sezioni` su `.fa-sheet`): 16 px dal titolo di un gruppo al suo primo campo, 24 px tra i campi dello stesso gruppo, e tra un gruppo e l'altro una **linea sottile** (`--hairline`, 1 px) con 32 px sopra e 32 px sotto. Lo spazio da solo non bastava: nei fogli lunghi i gruppi si confondevano. La linea c'è fra i gruppi (`Gruppo`, «Altri dettagli») e fra le sezioni con `h2` (`.fa-sez`), mai sopra il primo e mai dentro un gruppo (una tratta, una camera restano senza bordo: basta il loro titolo). Il titolo sta sempre più vicino ai suoi campi di quanto i campi lo siano tra loro. Niente `gap` fissi nei fogli: si usano i token.
   - Un link che aggiunge o toglie qualcosa del campo sopra («Aggiungi un altro codice d'ingresso», «Aggiungi una camera», «Togli») ha la classe `riga`: sta a 8 px dal campo (o dal suo aiuto) e a 24 px da quello sotto, con l'area di tocco da 44 px.
4. **«Altri dettagli»** (`AltriDettagli`): l'**ultimo gruppo** del foglio, con i campi rari (terminal, binario, gate, imbarco, fusi, apertura del check-in, contatti, cancellazione, coordinate). Da chiuso è **solo un titolo** come gli altri gruppi, con la freccia e sotto che cosa contiene («Terminal, binario, check-in») o quanti campi sono compilati («2 compilati»): niente fondo, niente card. Aperto mostra i campi sotto, come un gruppo normale. Si apre da solo se in modifica un campo è compilato (non per i campi che si compilano da soli, come le coordinate) e a ogni salvataggio con un errore al suo interno.
5. Il pulsante «Salva» non cambia posto e non si disabilita: si valida al salvataggio e si porta il foglio al primo errore. Unica eccezione «Crea l’account» dell'iscrizione, disattivato finché i campi non sono a posto (scelta di Lorenzo). **Regola generale: quando in una pagina o in un foglio compare un errore, si scorre da soli fino a lui** (`useVaiAllErrore`, già attivo in `Schermata` e `Foglio`): campi con `aria-invalid`, aiuti rossi e `Banner` con l'icona `err` (`data-errore`). Gli errori che arrivano dal server dopo un invio dell'accesso vanno in `ModaleErrore` (`src/faraway/ModaleErrore.tsx`).
6. **Invio non salva.** Il tasto Invio (o «Fine» della tastiera del telefono) in un campo chiude solo la tastiera: il modulo si salva con il suo pulsante (`src/lib/invio.ts`). Il blocco ha due livelli: sul tasto Invio e sull'evento `submit` (passa solo se arriva da un pulsante), perché sul telefono Invio mentre la tastiera completa una parola non arriva come tasto e il modulo partirebbe lo stesso. Vale per ogni modulo, anche quelli nuovi, senza fare niente. Unica eccezione l'accesso (`data-invio`).
7. Un importo dice sempre la sua valuta, in fondo al campo (`trailing` con `.fa-suf`) e nell'aiuto, come il budget nella valuta di casa.

## Componenti dei moduli (`src/faraway/Moduli.tsx`)

| Componente | Quando | Note |
| --- | --- | --- |
| `Percorso` | Partenza → arrivo, check-in → check-out | Due punti su una linea, ognuno con il suo micro-titolo («Partenza», «Arrivo») e i campi «Luogo» o «Aeroporto», «Data», «Ora». In mezzo la durata («3 h 29 min», «5 notti») solo se si può calcolare. Mai etichette come «Partenza, data». |
| `Riquadri` | Una scelta tra poche opzioni importanti: mezzo, tipo, stato, categoria | Riquadri con il glifo dello sprite (`g-tra-*`, `g-cat-*`, `g-sez-*`) o un'icona; una riga sotto può dire la conseguenza. 3 o 4 per riga; sotto i 300 px l'etichetta passa a 12 px. |
| `PerChi` | «Diviso tra» di costi e spese (tra chi si divide il costo; chi ha pagato è «Pagato da») | Una persona: non si mostra. Due: «Tutti», «Solo io», «Solo <l'altra>». Da tre: «Tutti», «Solo io», «Scegli» con l'elenco delle persone e la spunta; la scelta non resta mai vuota («Serve almeno una persona»). Senza «io» nel viaggio, «Solo io» non c'è. |
| `PersoneRiga` (`src/faraway/Persone.tsx`) | Persone nelle righe delle card («Diviso tra», «Dormono qui», «Passeggeri») | Sempre lo stesso formato: pallini con le iniziali, poi «Tutti» se ci sono tutti, altrimenti i nomi. «Dormono qui» non si mostra se sono le stesse persone di «Diviso tra». Il visualizzatore non vede «Diviso tra» (è un dato sul costo) e vede sempre «Dormono qui». |
| `Contatore` | Numeri piccoli: persone, ospiti | − n +: pulsanti da 36 px (area di tocco 44), staccati dal numero. Senza numero si vede «—» in grigio e il «−» resta al suo posto, spento (mai un vuoto). Con `vuoto` il numero si può togliere: sotto il minimo torna «—». |
| `CampoCerca` (`src/faraway/CampoCerca.tsx`) | Scelta da un elenco troppo lungo da scorrere (con `tutteAlTocco`, per un elenco breve come le tappe in «Nuova prenotazione», al tocco si vedono subito tutte le voci): `CampoAeroporto` (aeroporti delle tratte), `CampoPaese` (paese di partenza, paesi del viaggio), `CampoValuta` (valuta di casa), `CampoFuso` (fusi delle tratte) | Al tocco non si apre niente; scrivendo compaiono al massimo 8 voci sotto il campo, nel foglio (un pannello sopra finirebbe dietro il `<dialog>`). Ricerca senza accenti e maiuscole su codice, nome e altri testi (`cercaVoci()` in `src/lib/cerca.ts`): prima il codice esatto, poi chi comincia con il testo. Lasciando il campo senza scegliere torna la voce di prima; con `libero` vale anche il testo scritto (un codice IATA non in elenco), con `facoltativo` il campo vuoto toglie la scelta. Esc chiude l'elenco, non il foglio. Gli elenchi brevi («Pagato da», filtri) restano `<select>` veri; le valute del viaggio stanno nel convertitore. |
| Foglio «Rimborso» (`RimborsoSheet` in `src/pages/spese/RimborsoSheet.tsx`) | Pulsante «Rimborso» della spesa aperta in Dettaglio spese; «+ Rimborso» della selezione | Una spesa: segmenti «Percentuale» e «Importo fisso», percentuale (0–100) o importo con il convertitore, «Motivo» facoltativo, poi il conto in un banner (non si salva niente finché non si tocca il pulsante). Più spese: solo la percentuale, conto per persona e chi deve dare a chi. Con un rimborso già impostato «Togli» in alto a sinistra. Salvataggio in sottofondo con avviso e «Annulla». |
| Campo di ricerca (`Campo type="search"`, `BottoneCancella` in `src/faraway/base.tsx`) | Ogni barra di ricerca dell'app (Dettaglio spese, Luoghi, Giorni, Checklist, Viaggi, Altro, ricerca di un luogo) | Con del testo compare in fondo al campo la **X** che lo toglie tutto e rimette il cursore nel campo (`aria-label` «Cancella il testo», area di tocco 44 px, disco da 24). Si ottiene da sola con `type="search"`; un campo di ricerca scritto a mano usa `BottoneCancella`. La X nativa di WebKit è nascosta, per non averne due. |
| Campo ora della tappa (`Campo cancellabile`) | «Ora» in Nuova tappa / Modifica tappa | Con un'ora scritta, la stessa **X** in fondo al campo la toglie (`aria-label` «Togli l’ora»); il cursore non torna nel campo, perché sul telefono riaprirebbe il selettore. Altri campi la prendono con `cancellabile`. |
| `SegmentiFacoltativi` | Scelta breve che si può lasciare vuota (fermate) | La stessa scelta toccata di nuovo si toglie. |
| `Micro` | Titolo dentro un gruppo (una tratta, l'apertura del check-in) | `h4` (o `h5` dentro una tratta). |

Tra due tappe del giorno lo spostamento è un pulsante senza cornice: icona del mezzo, testo sottolineato nel colore normale («In auto · 45 min») e freccia a destra (›, perché apre un foglio; la freccia in giù resta delle card, che si aprono sul posto), staccato dalle card di 8 px sopra e sotto e con un'area di tocco di 44 px; apre il foglio «Da A a B» con i mezzi a riquadri (ognuno con il suo tempo), la durata vera e «Controlla su Maps». All'apertura è sempre preselezionato il mezzo che si vede tra le tappe: se è quello del viaggio e non è tra i cinque riquadri («Con i mezzi», un traghetto del giorno) ha un riquadro suo in testa, e sceglierlo vuol dire «nessuna scelta» (vale il mezzo del viaggio).

Le chip restano per le scelte multiple e le liste lunghe (pasti e servizi, «Pagato da», «Quanto ci si ferma», «L'ora è»).

## Blocchi che si ripetono

Lo stesso blocco ha **lo stesso nome e lo stesso ordine** in tutti i fogli.

| Blocco | Ordine fisso | Nomi |
| --- | --- | --- |
| Persone e costo | Diviso tra → Costo e Valuta → Pagato → Pagato da. Il costo si scrive sempre **totale**, niente più «Il costo è» (a persona / totale): come dividerlo lo dice «Diviso tra». Le voci salvate prima «a persona» si aprono già moltiplicate per le persone (`costoTotale()` in `src/lib/moduli.ts`) e al salvataggio diventano totali | «Diviso tra», «Costo», «Valuta», «Pagato» |
| Quando | `Percorso`: partenza (o check-in) → arrivo (o check-out), con la durata | «Partenza» / «Arrivo», campi «Data» e «Ora» |
| Codice | Un campo solo | «Codice di prenotazione» |
| Note | In fondo all'ultimo gruppo prima di «Altri dettagli» | «Note» |

## Campi

- Un testo lungo dentro un pulsante (es. il nome del file scelto) sta su una riga con i puntini: `<span className="ell">`.
- Il completamento automatico del browser non colora l'interno del campo (niente riquadro azzurro con i margini ai lati): il campo resta del suo colore.
- Un importo con il convertitore ha due campi veri: un tocco sul lato spento lo accende e apre subito la tastiera.
- Tra i due campi del convertitore (`TraValute`, lo stesso in Oggi e nei fogli) c'è l'uguale nel suo cerchio, al centro, e a destra le frecce «Inverti le valute»: solo l'icona, senza cerchio, area di tocco da 44 px. Scambiano di posto i due campi; ogni cifra resta con la sua valuta, quindi l'importo salvato non cambia. L'ordine non si ricorda: riaprendo, sopra c'è di nuovo la valuta di casa.
- **Costo di una voce** (alloggio, trasporto, volo, prenotazione, tappa): stesso convertitore di «Nuova spesa» (`CampoCosto`, `src/faraway/CampoImporto.tsx`). Sopra la riga della valuta di casa, sotto quella del paese (si invertono con le frecce); si scrive in quella che si vuole e si salva nella valuta in cui si è scritto. Con più valute estere nel viaggio, sopra ci sono i chip per scegliere quale affiancare. Il cambio è quello del viaggio. Niente più campo «Costo» con l'elenco delle valute accanto.

- Ogni campo ha un'**etichetta visibile** (`Campo label=…`). Il segnaposto non la sostituisce mai.
- **Ogni campo ha un segnaposto**, nessuno escluso: `Campo` e i campi vecchi (`TextField`, `TextArea`) ne mettono uno di riserva con `segnaposto()` quando chi li usa non lo dà, e `placeholder=""` non si usa.
- Il segnaposto è un esempio realistico e corto, con «es.»: «es. 15,50», «es. Doppia». Se non c'è un buon esempio dice cosa fare («Incolla il link», «Copialo da Google Maps»). Mai nomi di posti veri (città, quartieri, hotel, numeri di un paese): esempi generici come «Città», «Via e numero», «es. Hotel del centro». Non ripete l'etichetta, non sembra un valore già inserito e sta intero nel campo anche a 320 px (nei campi a metà larghezza circa 16 caratteri).
- Date e orari mostrano il formato del valore: «gg/mm/aaaa» e «hh:mm»; le durate «1h 30min».
- Due campi affiancati (`.fa-2c`) solo se le etichette stanno su una riga e i valori sono corti (data e ora, città e indirizzo). Un nome che può essere lungo (il titolo del volo) va a tutta larghezza. Un campo da solo va a tutta larghezza: niente buchi a metà riga (`.fa-2c.riempi` allarga l'ultimo se sono dispari).
- Data e ora affiancate usano `.dt` (data più larga dell'ora). Sotto i 340 px di modulo le icone di calendario e orologio spariscono, così il valore si legge intero. Un orario scritto a mano («15:00–22:00») va a tutta larghezza.
- Dentro un gruppo (es. una tratta del volo) niente bordo e padding in più: il titolo basta.
- Gruppi di scelta (chip): **vanno a capo** (`.fa-chips.wrap`), non scorrono di lato. Un gruppo di scelta ha la sua etichetta visibile.
- Allegati: mai l'`<input type="file">` del browser in vista. Input nascosto e pulsante secondario («Allega PDF o immagine», «Aggiungi foto o PDF»).
- Interruttori: l'etichetta descrive lo stato acceso («Pagato», «Disponibile offline», «Dura più giorni»), il suggerimento sotto spiega l'effetto. Un campo che serve solo a volte compare quando si accende il suo interruttore («Fino al»).
- Un'informazione compare una volta sola: niente due righe con lo stesso cambio.

## Testi nei fogli

- Titolo: «Nuovo …» o «Modifica …». Pulsante primario: «Salva il …» o «Aggiungi …».
- Errori sotto il campo che li causa, con la soluzione: «Scrivi il prezzo con le cifre, es. 15,50».
- Aiuti sotto il campo, in `.fa-help`, solo se aggiungono qualcosa («Da mostrare a un tassista»).
- Conferma positiva sotto il campo (`positive` di `Campo`, es. «Posizione letta dal link»): solo il testo in verde (`--success`, che ha il suo valore in chiaro e in scuro), senza sfondo né pillola (`.fa-help.ok.okt`). La pillola `.fa-help.ok` resta ai controlli dei versamenti in Spese.

## Modale al centro

- Disco con icona sopra il titolo: cestino rosso per le conferme definitive, spunta verde per gli esiti.
- Ritmo: 24 px dal disco al titolo, 8 px tra titolo e testo (stanno insieme), 24 px dal testo ai pulsanti, 8 px tra un pulsante e l'altro (i pulsanti stanno insieme).
- Le conferme (`alert`) non si chiudono toccando il velo, solo con i pulsanti, Esc o indietro.
- All'apertura il focus va al modale, non al primo pulsante.

- **Modale con due pulsanti sulla stessa riga**: `azioniInRiga` su `Modale` (colonne da almeno 128 px che vanno a capo, anche con il testo ingrandito). Quando un modale ne sostituisce un altro, il primo chiudendosi manda `onClose`: ogni modale chiude tutto solo se è quello in vista (vedi `EliminaAccount`).

- **Campi ora e data**: al clic sul campo si apre sempre il selettore del browser (rotellina dell'ora, calendario della data; `apriSelettore()` in `src/lib/picker.ts`), nell'app, sul telefono e da computer. Una sola icona, quella a sinistra. Da computer, per scrivere l'ora con la tastiera si chiude la rotellina con Esc: con la rotellina di Chrome aperta i tasti vanno a lei, non al campo (scelta di Lorenzo, 20/12).
- **Barra di scorrimento dei fogli**: sottile e discreta (`.fa-sheet>.fb`, `scrollbar-width:thin`), si vede solo da computer.
- **Fogli e modali uno sopra l'altro**: `Foglio` e `Modale` reagiscono solo al proprio `close`/`cancel` (`e.target === e.currentTarget`). Un dialog aperto sopra un altro è suo figlio in React e i suoi eventi risalgono: senza il controllo, chiudere quello sopra (Esc, «Ho capito», X) chiudeva anche quello sotto, perdendo quello che c'era scritto.
