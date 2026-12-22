// «Indietro» in alto a sinistra e swipe dal bordo: non tornano alla pagina precedente, ma salgono alla
// pagina madre della sezione (es. da un giorno a «Giorni», anche dopo aver scorso tre giorni di fila).
// Per non riempire la cronologia, ogni cambio di pagina ricorda da dove si è arrivati (history.state.from):
// se si arriva da un'altra pagina dell'app si torna lì (indietro nella cronologia), altrimenti si sale alla madre sostituendo la pagina.
import { navigate as hashNavigate } from 'wouter/use-hash-location'
import { segnaRitorno } from './posizioni'

/** Percorso attuale senza query («/giorni/d1»). */
export const percorsoAttuale = () => '/' + location.hash.replace(/^#?\/?/, '').split('?')[0]

/** Pagine che non salgono alla scheda della loro sezione: il Registro modifiche si apre dalle Impostazioni e torna lì. */
const MADRE_PROPRIA: Record<string, string> = {
  '/altro/registro': '/altro/impostazioni',
  '/altro/account/password': '/altro/account',
  '/altro/account/spille': '/altro/account',
  '/altro/account/amici': '/altro/account',
  '/altro/account/amici/cerca': '/altro/account/amici',
  // fuori dall'account: tutte salgono ad «Accedi», il codice torna all'email
  '/iscrizione': '/',
  '/iscrizione/conferma': '/',
  '/recupero': '/',
  '/recupero/codice': '/recupero',
  '/recupero/nuova': '/',
  '/privacy': '/',
  '/termini': '/',
}

/** Le pagine dell'app, per riconoscere se si è arrivati da una di queste («da» vale solo se è una pagina vera). */
const PAGINE = [
  /^\/$/,
  /^\/giorni(\/[^/]+)?$/,
  /^\/luoghi$/,
  /^\/spese(\/(budget|dettaglio|bilancio))?$/,
  /^\/altro(\/(viaggiatori|alloggi|voli|trasporti|checklist|prenotazioni|documenti|registro|impostazioni|account))?$/,
  /^\/viaggi$/,
  /^\/altro\/account\/(password|amici)$/,
  /^\/(privacy|termini)$/,
]
const ePagina = (p: string) => PAGINE.some((r) => r.test(p))

/** La pagina madre di un percorso (quella dove «Indietro» sale senza altre indicazioni), o `null` per le schede principali. */
function madreDi(p: string): string | null {
  if (MADRE_PROPRIA[p]) return MADRE_PROPRIA[p]
  if (p === '/viaggi') return '/altro'
  const m = p.match(/^\/(giorni|spese|altro|luoghi)\/[^/]+/)
  return m ? `/${m[1]}` : null
}

/**
 * Dove va «Indietro» (freccia in alto, swipe dal bordo, tasto di Android), o `null` per le schede principali (Oggi, Giorni,
 * Luoghi, Spese, Altro). Una pagina aperta da un'altra pagina dell'app (Checklist da Oggi, Alloggi dal giorno, Budget da Altro,
 * Profilo da Viaggi…) torna a quella; altrimenti sale alla sua madre. `da` è la pagina di partenza (history.state.from).
 * Scorrere tra giorni di fila non cambia `da` (si sostituisce la pagina), quindi dal giorno si torna dove si era entrati.
 */
export function genitore(path: string, da?: string): string | null {
  const pulito = (x: string) => x.split('?')[0].replace(/\/+$/, '') || '/'
  const p = pulito(path)
  const madre = madreDi(p)
  if (!madre) return null
  const d = da ? pulito(da) : undefined
  return d && d !== p && ePagina(d) ? d : madre
}

interface Stato {
  from?: string
}
const statoDi = (s: unknown): Stato => (s && typeof s === 'object' ? (s as Stato) : {})

/**
 * Navigazione dell'app. La query delle rotte (?vista=mappa) sta in location.search: wouter la lascia alla pagina
 * dopo se il nuovo indirizzo non ha «?», quindi qui la si riscrive sempre (vuota se non c'è).
 * Con `push` ricorda la pagina di partenza; con `replace` tiene quella che c'era.
 */
export const navigateClean: typeof hashNavigate = (to, options) => {
  const from = options?.replace ? statoDi(history.state).from : percorsoAttuale()
  hashNavigate(to.includes('?') ? to : `${to}?`, { ...options, state: { ...statoDi(options?.state), from } })
}

/** Sale dove porta «Indietro» (vedi `genitore`): indietro nella cronologia se si arriva da lì, altrimenti la sostituisce a quella attuale. */
export function tornaSu(madre: string): void {
  const da = statoDi(history.state).from
  // `madre` è quella scritta nella pagina, buona se non si sa da dove si arriva; se si è arrivati da un'altra pagina dell'app, si torna lì
  const meta = genitore(percorsoAttuale(), da) ?? madre
  segnaRitorno() // la pagina madre ritrova la posizione di scorrimento che aveva
  if (da === meta) history.back()
  else navigateClean(meta, { replace: true })
}
