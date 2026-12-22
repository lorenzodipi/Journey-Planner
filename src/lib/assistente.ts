// Assistente di viaggio (prima versione: solo lettura e aiuto). Il telefono manda la domanda, la conversazione e un riassunto
// del viaggio alla funzione `assistente` di Supabase, che chiama il modello con la chiave che sta solo sul server.
// Senza chiave (o senza la funzione, o in demo) l'app risponde in **modalità prova**: risposte semplici costruite dai dati del
// viaggio, per vedere e provare l'interfaccia. Regole: docs/linee-guida/01-prodotto.md, «Assistente».
import { presenti } from './presenti'
import type { Trip } from '../types'
import { dateInZone } from './flights'
import { formatMoney } from './money'
import { riassunto } from './spese'
import { supabase } from './supabase'
import { LINGUA, LOCALE, t } from '../i18n'

export interface Messaggio {
  ruolo: 'utente' | 'assistente'
  testo: string
}

export interface Risposta {
  testo: string
  /** Risposta di prova (senza modello). */
  prova: boolean
}

/** Che cosa l'assistente può leggere: chi ha il viaggio solo da seguire (visualizzatore) non vede i soldi. */
export interface Visibilita {
  soldi: boolean
  me?: string
}

const giornoLungo = (ymd: string) =>
  new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${ymd}T12:00:00Z`))

const aggiungi = (ymd: string, giorni: number) => {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + giorni)
  return d.toISOString().slice(0, 10)
}

type ViaggioLetto = Pick<Trip, 'title' | 'destination' | 'startDate' | 'endDate' | 'timezone' | 'baseCurrency' | 'days' | 'places' | 'stays' | 'travelers' | 'transports'>

/** Tappe di un giorno in una riga: «09:30 Senso-ji (Tokyo); 12:30 Pranzo». */
function righeTappe(trip: ViaggioLetto, ymd: string): string[] {
  const giorno = trip.days.find((d) => d.date === ymd)
  if (!giorno) return []
  return giorno.items.map((it) => {
    const posto = it.placeId ? trip.places.find((p) => p.id === it.placeId) : undefined
    return `${it.time ? `${it.time.slice(0, 5)} ` : ''}${it.title}${posto?.city ? ` (${posto.city})` : ''}`
  })
}

/**
 * Riassunto del viaggio per il modello: date, giorni con le tappe, alloggi, spostamenti e, se si possono vedere, i soldi.
 * Testo semplice e corto (resta sotto qualche migliaio di parole anche per un viaggio lungo).
 */
export function contestoViaggio(trip: Trip, oggi: string, vis: Visibilita): string {
  const r: string[] = []
  const n = trip.days.findIndex((d) => d.date === oggi)
  r.push(`Viaggio: ${trip.title} — ${trip.destination}. Dal ${trip.startDate} al ${trip.endDate}. Fuso orario della destinazione: ${trip.timezone}.`)
  r.push(`Oggi è ${oggi}${n >= 0 ? ` (giorno ${n + 1} di ${trip.days.length})` : oggi < trip.startDate ? ' (prima della partenza)' : ' (dopo il ritorno)'}.`)
  if (trip.travelers.length > 0) r.push(`Viaggiatori: ${presenti(trip.travelers).map((v) => v.name).join(', ')}.`)
  if (trip.days.length > 0) {
    r.push('Giorni:')
    trip.days.forEach((d, i) => {
      const tappe = righeTappe(trip, d.date)
      r.push(`- Giorno ${i + 1}, ${d.date}${d.city ? `, ${d.city}` : ''}${d.title ? ` «${d.title}»` : ''}: ${tappe.length > 0 ? tappe.join('; ') : 'nessuna tappa'}`)
    })
  }
  if (trip.stays.length > 0) {
    r.push('Alloggi:')
    for (const s of trip.stays) r.push(`- ${s.name}${s.city ? `, ${s.city}` : ''}: dal ${s.checkIn} al ${s.checkOut}${s.address ? `, ${s.address}` : ''}`)
  }
  if (trip.transports.length > 0) {
    r.push('Spostamenti:')
    for (const m of trip.transports) {
      const quando = m.departAt ? dateInZone(m.departAt, trip.timezone) : m.departDate
      r.push(`- ${m.from} → ${m.to}${quando ? `, ${quando}` : ''}`)
    }
  }
  if (vis.soldi) {
    const tot = riassunto(trip, vis.me)
    r.push(`Speso finora da tutto il gruppo: ${formatMoney(tot.speso, trip.baseCurrency)} (${tot.spese.length} spese).${tot.limit ? ` Budget: ${formatMoney(tot.limit, trip.baseCurrency)}.` : ''}`)
  }
  return r.join('\n')
}

const ha = (testo: string, parole: readonly string[]) => parole.some((p) => testo.includes(p))

/** Risposta di prova, senza modello: riconosce poche domande e risponde con i dati del viaggio. */
export function rispostaDiProva(domanda: string, trip: Trip, oggi: string, vis: Visibilita): string {
  const q = domanda.toLowerCase()
  const programma = (ymd: string, quando: string) => {
    const tappe = righeTappe(trip, ymd)
    if (!trip.days.some((d) => d.date === ymd)) return t('{quando} non è un giorno del viaggio.', { quando })
    if (tappe.length === 0) return t('{quando} non ci sono tappe in programma.', { quando })
    return `${t('Ecco il programma di {giorno}:', { giorno: giornoLungo(ymd) })}\n${tappe.map((x) => `- ${x}`).join('\n')}`
  }
  if (ha(q, ['domani', 'tomorrow'])) return programma(aggiungi(oggi, 1), t('Domani'))
  if (ha(q, ['oggi', 'today', 'programma', 'plan'])) return programma(oggi, t('Oggi'))
  if (ha(q, ['spes', 'speso', 'soldi', 'quanto', 'spent', 'spend', 'money', 'budget'])) {
    if (!vis.soldi) return t('Le spese di questo viaggio non sono visibili a chi lo segue soltanto.')
    const tot = riassunto(trip, vis.me)
    return t('Finora avete speso {totale} in {n} spese.', { totale: formatMoney(tot.speso, trip.baseCurrency), n: tot.spese.length }) + (tot.limit ? ` ${t('Il budget è {budget}.', { budget: formatMoney(tot.limit, trip.baseCurrency) })}` : '')
  }
  if (ha(q, ['dormo', 'alloggio', 'albergo', 'hotel', 'stanotte', 'sleep', 'tonight'])) {
    const s = trip.stays.find((x) => x.checkIn <= oggi && oggi < x.checkOut) ?? trip.stays.find((x) => x.checkIn >= oggi)
    if (!s) return t('Non trovo un alloggio per stanotte nel viaggio.')
    return t('Stanotte dormite a {nome}{dove}.', { nome: s.name, dove: s.address ? ` (${s.address})` : s.city ? `, ${s.city}` : '' })
  }
  if (ha(q, ['farmacia', 'medico', 'ospedale', 'guardia', 'clinica', 'pharmacy', 'doctor', 'hospital', 'clinic', 'vicino', 'near'])) {
    return t('In modalità prova non posso cercare posti vicini. Quando l\'assistente sarà attivo userò la tua posizione approssimativa e ti dirò dove andare. Per un\'emergenza chiama subito il numero di emergenza locale.')
  }
  return t('Sono in modalità prova: per ora so rispondere solo su programma di oggi e di domani, alloggio e spese. Quando l\'assistente sarà attivo potrai chiedermi qualsiasi cosa sul viaggio.')
}

/** Il server ha risposto con un testo vero? */
function testoDalServer(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const testo = (data as { testo?: unknown }).testo
  return typeof testo === 'string' && testo.trim() !== '' ? testo : null
}

/** Attesa finta della modalità prova, per vedere la mascotte che pensa (zero nei test). */
let attesaProva = 900
export const _impostaAttesaProva = (ms: number) => {
  attesaProva = ms
}

/** Tetto della funzione (0067): 429 con { codice: 'mese' | 'giorno' }. Qualunque altro errore torna null. */
export async function codiceTetto(error: unknown): Promise<'mese' | 'giorno' | null> {
  const risposta = (error as { context?: unknown })?.context
  if (!(risposta instanceof Response) || risposta.status !== 429) return null
  try {
    const corpo = (await risposta.clone().json()) as { codice?: unknown }
    return corpo.codice === 'mese' || corpo.codice === 'giorno' ? corpo.codice : null
  } catch {
    return null
  }
}

/** Cosa dire quando le domande sono finite. */
export function messaggioTetto(codice: 'mese' | 'giorno'): string {
  return codice === 'mese'
    ? t('Per questo mese hai usato tutte le domande all\'assistente. Ricominciano il primo giorno del mese prossimo.')
    : t('Per oggi hai fatto tutte le domande all\'assistente. Riprova domani.')
}

/**
 * Chiede all'assistente. Non lancia mai: se la funzione non c'è, non ha la chiave o non risponde, torna alla modalità prova.
 */
export async function chiedi(storia: readonly Messaggio[], trip: Trip, oggi: string, vis: Visibilita): Promise<Risposta> {
  const domanda = storia.at(-1)?.testo ?? ''
  if (supabase) {
    try {
      const { data, error } = await supabase.functions.invoke('assistente', {
        body: { lingua: LINGUA, oggi, contesto: contestoViaggio(trip, oggi, vis), messaggi: storia.slice(-12) },
      })
      const tetto = error ? await codiceTetto(error) : null
      if (tetto) return { testo: messaggioTetto(tetto), prova: false }
      const testo = error ? null : testoDalServer(data)
      if (testo) return { testo, prova: false }
    } catch {
      // funzione assente o rete: modalità prova
    }
  }
  if (attesaProva > 0) await new Promise((r) => setTimeout(r, attesaProva))
  return { testo: rispostaDiProva(domanda, trip, oggi, vis), prova: true }
}

/** Testo in blocchi da mostrare: paragrafi ed elenchi puntati («- » o «• » a inizio riga). */
export type Blocco = { tipo: 'p'; testo: string } | { tipo: 'ul'; voci: string[] }

export function blocchi(testo: string): Blocco[] {
  const out: Blocco[] = []
  for (const riga of testo.replace(/\r/g, '').split('\n')) {
    const r = riga.trim()
    if (!r) continue
    const voce = /^[-•*]\s+(.*)$/.exec(r)
    const ultimo = out.at(-1)
    if (voce) {
      if (ultimo?.tipo === 'ul') ultimo.voci.push(voce[1])
      else out.push({ tipo: 'ul', voci: [voce[1]] })
    } else out.push({ tipo: 'p', testo: r })
  }
  return out
}
