// Testi di Termini d'uso e Informativa sulla privacy. GENERATO da una sorgente con le due lingue: per cambiarli si
// cambiano qui e in src/i18n/en.json insieme, e si aggiorna VERSIONE_TESTI_LEGALI in src/lib/legale.ts.
// Bozza da far rivedere a un professionista prima di aprire le iscrizioni a tutti.
import { CONTATTO_PRIVACY, TITOLARE } from '../../lib/legale'
import { t } from '../../i18n'

export type Blocco = { h: string } | { p: string } | { li: string }

const v = { titolare: TITOLARE, email: CONTATTO_PRIVACY }

export const titoloPrivacy = () => t('Informativa sulla privacy')
export const titoloTermini = () => t('Termini d’uso')

export const testiPrivacy = (): Blocco[] => [
    { p: t('Questa informativa spiega quali dati personali tratta Faraway, perché, con chi li condivide e quali sono i tuoi diritti (art. 13 del Regolamento UE 2016/679, «GDPR»).', v) },
    { h: t('Chi tratta i tuoi dati') },
    { p: t('Il titolare del trattamento è {titolare}, persona fisica che sviluppa e gestisce Faraway. Per qualsiasi domanda sui tuoi dati o per esercitare i tuoi diritti scrivi a {email}.', v) },
    { h: t('Quali dati trattiamo') },
    { li: t('Dati dell’account: email, nome, cognome e username che scegli, la password (conservata solo in forma cifrata: nessuno può leggerla), la conferma di avere almeno 14 anni e la data in cui hai accettato i Termini d’uso e questa informativa.', v) },
    { li: t('I contenuti dei viaggi che scrivi tu o chi viaggia con te: viaggi, giorni, tappe, luoghi, note, alloggi (anche codici d’accesso e Wi-Fi), voli, trasporti, prenotazioni, checklist, spese, pagamenti tra viaggiatori e i documenti che carichi (PDF e immagini).', v) },
    { li: t('I nomi delle persone che aggiungi a un viaggio. Se aggiungi qualcun altro, assicurati che sia d’accordo.', v) },
    { li: t('I tuoi amici nell’app: chi hai aggiunto, chi ti ha aggiunto e le richieste in attesa.', v) },
    { li: t('Le domande che fai all’Assistente e il riassunto del viaggio che gli serve per rispondere.', v) },
    { li: t('La posizione del telefono, solo se le dai il permesso: serve sul telefono per mostrarti dove sei sulla mappa e quanto disti da una tappa. Non la salviamo.', v) },
    { li: t('Dati tecnici: indirizzo IP, tipo di dispositivo e orario delle richieste, che i fornitori registrano per far funzionare e proteggere il servizio.', v) },
    { p: t('Non ti chiediamo dati di pagamento né dati particolari (come quelli sulla salute): evita di scriverli nelle note o nei documenti se non servono.', v) },
    { h: t('Perché li trattiamo') },
    { li: t('Per darti il servizio che chiedi creando l’account: organizzare e condividere i viaggi, dividere le spese, conservare i documenti, rispondere alle domande all’Assistente. Base giuridica: esecuzione del contratto (art. 6.1.b GDPR).', v) },
    { li: t('Per la sicurezza: conferma dell’email, protezione da accessi automatici e abusi, controllo delle password già rubate, registri tecnici. Base giuridica: legittimo interesse a proteggere il servizio e chi lo usa (art. 6.1.f GDPR).', v) },
    { li: t('Per rispettare obblighi di legge, quando ce ne sono (art. 6.1.c GDPR).', v) },
    { p: t('Non facciamo pubblicità né profilazione, non vendiamo i dati e non usiamo strumenti di analisi o cookie di profilazione.', v) },
    { h: t('Con chi li condividiamo') },
    { p: t('I dati sono trattati da fornitori che lavorano per conto nostro, solo per quello che serve:', v) },
    { li: t('Supabase: database, accesso e file. I server sono nell’Unione europea (Francoforte, Germania).', v) },
    { li: t('Cloudflare: pubblica il sito e fa la verifica anti-robot. Il controllo delle password già rubate usa Have I Been Pwned, che riceve solo i primi 5 caratteri dell’impronta della password, mai la password.', v) },
    { li: t('Brevo: invia le email di conferma e i codici per la password.', v) },
    { li: t('Google (Google Maps Platform): mappe, ricerca dei luoghi, foto, meteo e tempi con i mezzi pubblici. Riceve l’indirizzo IP e le ricerche.', v) },
    { li: t('Anthropic: risponde alle domande dell’Assistente. Riceve la domanda e il riassunto del viaggio.', v) },
    { li: t('Servizi per i cambi valuta e i percorsi (Frankfurter, OpenStreetMap, jsDelivr): ricevono solo l’indirizzo IP e la richiesta.', v) },
    { p: t('Chi conosce il tuo username intero può trovarti e chiederti l’amicizia: vede solo il tuo nome e lo username. Gli iscritti non si possono sfogliare, e i tuoi viaggi restano nascosti agli amici finché non li inviti e accettano. La tua email non si vede mai, nemmeno a chi viaggia con te.', v) },
    { p: t('Le persone con cui condividi un viaggio vedono i dati di quel viaggio, secondo il ruolo che hanno. Se scarichi l’app da Google Play o dall’App Store, valgono anche le informative di Google e Apple.', v) },
    { h: t('Dati fuori dall’Unione europea') },
    { p: t('Alcuni fornitori (Google, Anthropic, Cloudflare, Have I Been Pwned) possono trattare dati negli Stati Uniti o in altri paesi fuori dall’UE. Il trasferimento si basa sul Data Privacy Framework UE-USA o sulle clausole contrattuali standard approvate dalla Commissione europea.', v) },
    { h: t('Per quanto tempo') },
    { li: t('L’account e i contenuti dei viaggi: finché hai l’account. Quando lo elimini dall’app (Profilo → Elimina l’account), l’account si disattiva subito e togliamo i tuoi dati personali: email, nome, cognome, username, amici, password, accessi e i viaggi di cui sei l’unico partecipante, con i loro file. Nei viaggi condivisi con altri restano le parti che servono agli altri viaggiatori (per esempio le spese divise), con il nome che avevi in quel viaggio ma senza collegamento a un account; il viaggio passa a chi è entrato per primo. Le copie di sicurezza del nostro fornitore possono contenere i dati ancora per un breve periodo, poi si sovrascrivono.', v) },
    { li: t('Le iscrizioni mai confermate: le cancelliamo 24 ore dopo, insieme all’email e al nome.', v) },
    { li: t('Le domande all’Assistente: non le salviamo; teniamo solo il conteggio delle domande per i limiti d’uso. Anthropic le conserva per un periodo limitato secondo le sue condizioni e non le usa per addestrare i suoi modelli.', v) },
    { li: t('I registri tecnici: per il tempo stabilito dai fornitori, di solito da pochi giorni a qualche settimana.', v) },
    { h: t('I tuoi diritti') },
    { p: t('Puoi chiedere in qualsiasi momento di vedere i tuoi dati, correggerli, cancellarli, limitarne l’uso, riceverli in un formato leggibile (portabilità) e opporti ai trattamenti basati sul legittimo interesse. Scrivi a {email}: rispondiamo entro un mese.', v) },
    { p: t('Se pensi che i tuoi dati siano trattati in modo non corretto, puoi fare reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it).', v) },
    { h: t('Età minima') },
    { p: t('Faraway è per chi ha almeno 14 anni (art. 2-quinquies del Codice privacy). Se scopriamo che un account è di una persona più giovane, lo eliminiamo.', v) },
    { h: t('Sul tuo telefono') },
    { p: t('L’app e il sito salvano sul dispositivo la sessione, una copia dei viaggi per funzionare offline e le preferenze (tema, lingua, unità). Sono strumenti tecnici necessari e non richiedono consenso. Uscendo dall’account la copia dei viaggi si cancella.', v) },
    { h: t('Sicurezza') },
    { p: t('Usiamo connessioni cifrate, password conservate solo in forma cifrata, conferma dell’email e regole sul database che fanno vedere a ciascuno solo i viaggi a cui partecipa. Se succede una violazione dei dati, avvisiamo il Garante entro 72 ore e, quando serve, anche te.', v) },
    { h: t('Modifiche') },
    { p: t('Se cambiamo questa informativa aggiorniamo la data qui sotto; per i cambiamenti importanti te lo diciamo nell’app.', v) },
  ]

export const testiTermini = (): Blocco[] => [
    { p: t('Questi termini regolano l’uso di Faraway, l’app e il sito per organizzare viaggi. Creando un account li accetti.', v) },
    { h: t('Chi offre il servizio') },
    { p: t('Faraway è offerto da {titolare}. Per qualsiasi domanda scrivi a {email}.', v) },
    { h: t('L’account') },
    { li: t('Per creare un account devi avere almeno 14 anni e usare un’email tua, che confermi con il link che ti mandiamo.', v) },
    { li: t('L’account è personale: tieni segreta la password e avvisaci se pensi che qualcuno la conosca. Sei responsabile di quello che succede con il tuo account.', v) },
    { li: t('Puoi eliminare l’account quando vuoi. Finché non c’è il pulsante nell’app, scrivi a {email}.', v) },
    { h: t('Il servizio') },
    { li: t('Oggi Faraway è gratuito. Se in futuro ci saranno funzioni a pagamento, prezzi e condizioni ti saranno mostrati prima dell’acquisto, e potrai continuare a usare le funzioni gratuite.', v) },
    { li: t('Facciamo il possibile perché funzioni bene e sempre, ma può avere errori o interruzioni, e le funzioni possono cambiare.', v) },
    { li: t('Orari, mappe, luoghi, meteo, cambi valuta e tempi di viaggio arrivano da servizi esterni e possono essere imprecisi o non aggiornati: per voli, treni, prenotazioni e prezzi controlla sempre le fonti ufficiali.', v) },
    { li: t('I conti delle spese condivise sono un aiuto per mettersi d’accordo tra viaggiatori: non hanno valore fiscale né legale.', v) },
    { h: t('L’Assistente') },
    { p: t('Le risposte dell’Assistente sono scritte da un’intelligenza artificiale: possono essere sbagliate o incomplete. Controlla le informazioni importanti prima di usarle. L’uso dell’Assistente ha dei limiti giornalieri e mensili.', v) },
    { h: t('I tuoi contenuti') },
    { li: t('Quello che scrivi e carichi resta tuo. Ci permetti solo di conservarlo e di mostrarlo a te e alle persone con cui condividi il viaggio, per far funzionare il servizio.', v) },
    { li: t('Carica solo contenuti che hai il diritto di usare. Non inserire dati di altre persone senza che siano d’accordo, né contenuti illegali o offensivi.', v) },
    { li: t('Chi inviti in un viaggio vede e, secondo il ruolo che gli dai, modifica i contenuti di quel viaggio.', v) },
    { h: t('Cosa non si può fare') },
    { p: t('Non usare Faraway per scopi illegali, non provare ad accedere ad account o dati di altri, non aggirare le protezioni, non usare programmi automatici per fare richieste in massa e non rivendere il servizio. Se succede, possiamo sospendere o chiudere l’account.', v) },
    { h: t('Responsabilità') },
    { p: t('Nei limiti consentiti dalla legge, non rispondiamo di danni indiretti né di quelli causati da informazioni di servizi esterni o da interruzioni del servizio. Ti consigliamo di tenere una copia dei dati importanti (in Impostazioni puoi esportarli). Niente in questi termini limita i diritti che la legge ti riconosce come consumatore, né la nostra responsabilità per dolo o colpa grave.', v) },
    { h: t('Modifiche') },
    { p: t('Se cambiamo questi termini te lo diciamo nell’app prima che valgano. Se non li accetti puoi eliminare l’account; continuando a usare Faraway li accetti.', v) },
    { h: t('Legge e foro') },
    { p: t('Valgono la legge italiana e, per i consumatori, il foro del luogo in cui risiedono. Il trattamento dei dati personali è spiegato nell’Informativa sulla privacy.', v) },
  ]
