// Regole di «Nuovo viaggio» a passi, senza schermo: le date del viaggio nascono da quelle delle nazioni, un cambio per
// ogni valuta (anche se nella stessa nazione si torna), avvisi su nazioni sovrapposte e giorni scoperti.
import type { MezzoViaggio, TripCountry } from '../types'
import { countryByCode, themeForCountry } from './countries'
import { dateAddDays, daysBetween, formatShort } from './dates'
import { parseRate } from './money'
import { paesePrincipale } from './paesi'
import { SOGLIA_PIEDI_MIN } from './spostamenti'
import type { TripInput } from './tripApi'
import { elenco, t } from '../i18n'

/** Una nazione del viaggio mentre la si scrive: la stessa nazione può comparire più volte (Cina, Giappone, di nuovo Cina). */
export interface Tappa {
  id: string
  /** codice ISO, '' finché non è scelta */
  country: string
  startDate: string
  endDate: string
}

const completa = (x: Tappa) => Boolean(x.startDate && x.endDate && x.endDate >= x.startDate)

/** Dal primo giorno della prima nazione all'ultimo dell'ultima; `null` finché non c'è nessuna data valida. */
export function dateDelViaggio(tappe: readonly Tappa[]): { startDate: string; endDate: string; giorni: number } | null {
  const ok = tappe.filter(completa)
  if (!ok.length) return null
  const startDate = ok.reduce((a, x) => (x.startDate < a ? x.startDate : a), ok[0].startDate)
  const endDate = ok.reduce((a, x) => (x.endDate > a ? x.endDate : a), ok[0].endDate)
  return { startDate, endDate, giorni: daysBetween(startDate, endDate) + 1 }
}

export interface Incongruenza {
  /** `sovrapposte`: più di un giorno in comune, va corretto. `scoperti`: giorni senza nazione, è solo un avviso. */
  tipo: 'sovrapposte' | 'scoperti'
  prima: Tappa
  dopo: Tappa
  /** primo e ultimo giorno in comune, o senza nazione */
  da: string
  a: string
  /** nuova data d'inizio di `dopo` che mette a posto le cose, se c'è */
  inizio: string | null
}

/** La prima cosa che non torna tra le date delle nazioni, in ordine di tempo; le sovrapposizioni vengono prima dei buchi. */
export function incongruenza(tappe: readonly Tappa[]): Incongruenza | null {
  const ok = tappe.filter(completa).sort((x, y) => x.startDate.localeCompare(y.startDate) || x.endDate.localeCompare(y.endDate))
  let buco: Incongruenza | null = null
  let prima = ok[0]
  for (const dopo of ok.slice(1)) {
    if (dopo.startDate < prima.endDate) return { tipo: 'sovrapposte', prima, dopo, da: dopo.startDate, a: dopo.endDate < prima.endDate ? dopo.endDate : prima.endDate, inizio: dopo.endDate > prima.endDate ? prima.endDate : null }
    if (!buco && dopo.startDate > dateAddDays(prima.endDate, 1)) buco = { tipo: 'scoperti', prima, dopo, da: dateAddDays(prima.endDate, 1), a: dateAddDays(dopo.startDate, -1), inizio: prima.endDate }
    if (dopo.endDate > prima.endDate) prima = dopo
  }
  return buco
}

/** Cambia l'ultimo giorno di una nazione; quella dopo, se partiva quel giorno, parte dal nuovo. */
export function cambiaFine(tappe: readonly Tappa[], id: string, endDate: string): Tappa[] {
  const i = tappe.findIndex((x) => x.id === id)
  const vecchia = tappe[i]?.endDate
  return tappe.map((x, j) => {
    if (j === i) return { ...x, endDate }
    if (j === i + 1 && vecchia && endDate && x.startDate === vecchia && (!x.endDate || x.endDate >= endDate)) return { ...x, startDate: endDate }
    return x
  })
}

export interface ErroreTappa {
  id: string
  campo: 'nazione' | 'dal' | 'al'
  message: string
}

/** Il primo campo da sistemare prima di andare avanti. */
export function controllaTappe(tappe: readonly Tappa[]): ErroreTappa | null {
  for (const x of tappe) {
    if (!x.country) return { id: x.id, campo: 'nazione', message: t('Scegli la nazione.') }
    if (!x.startDate) return { id: x.id, campo: 'dal', message: t('Scegli il primo giorno.') }
    if (!x.endDate) return { id: x.id, campo: 'al', message: t('Scegli l’ultimo giorno.') }
    if (x.endDate < x.startDate) return { id: x.id, campo: 'al', message: erroreFine(x.startDate) }
  }
  return null
}
export const erroreFine = (inizio: string): string => t('La fine è prima dell\'inizio. Scegli una data dopo il {v0}.', { v0: formatShort(inizio) })

/** «Cina», e dalla seconda volta «Cina, di nuovo». */
export function nomeTappa(tappe: readonly Tappa[], i: number): string {
  const nome = countryByCode(tappe[i].country)?.name ?? ''
  return nome && tappe.slice(0, i).some((x) => x.country === tappe[i].country) ? t('{nome}, di nuovo', { nome }) : nome
}

const nomi = (tappe: readonly Tappa[]) => [...new Set(tappe.map((x) => countryByCode(x.country)?.name ?? '').filter(Boolean))]

/** Il nome del viaggio se non se ne scrive uno: le nazioni, o la prima e quante altre se sono più di tre. */
export function nomeProposto(tappe: readonly Tappa[]): string {
  const n = nomi(tappe)
  return n.length > 3 ? t('{nome} e altre {n} nazioni', { nome: n[0], n: n.length - 1 }) : elenco(n)
}

/** Le valute da cambiare, una volta sola ciascuna, con le nazioni che le usano. */
export function valuteDaCambiare(tappe: readonly Tappa[], casa: string): { valuta: string; nazioni: string[] }[] {
  const out = new Map<string, string[]>()
  for (const x of tappe) {
    const c = countryByCode(x.country)
    if (!c?.currency || c.currency === casa) continue
    const l = out.get(c.currency) ?? []
    if (!l.includes(c.name)) out.set(c.currency, [...l, c.name])
  }
  return [...out].map(([valuta, nazioni]) => ({ valuta, nazioni }))
}
/** Le nazioni dove si paga con la valuta di casa. */
export const senzaCambio = (tappe: readonly Tappa[], casa: string): string[] => nomi(tappe.filter((x) => countryByCode(x.country)?.currency === casa))

export interface Nuovo {
  title: string
  tappe: readonly Tappa[]
  origin: string
  home: string
  /** testo del cambio «1 di casa = N» per valuta */
  cambi: Record<string, string>
  budget: number | null
  mezzo: MezzoViaggio
  /** il mezzo l'ha scelto chi crea il viaggio (o è quello suggerito), non è quello di sempre */
  mezzoDaSalvare: boolean
  soglia: number
}

/** I dati da salvare. Le nazioni vanno in ordine di data, qualunque sia l'ordine in cui sono state scritte. */
export function datiDelViaggio(n: Nuovo): TripInput {
  const date = dateDelViaggio(n.tappe) ?? { startDate: '', endDate: '' }
  const countries: TripCountry[] = [...n.tappe]
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate))
    .map((x, position) => {
      const c = countryByCode(x.country)
      const r = c?.currency && c.currency !== n.home ? parseRate(n.cambi[c.currency] ?? '') : null
      return { id: x.id, country: x.country, name: c?.name ?? '', currency: c?.currency ?? '', timezone: c?.timezone ?? '', startDate: x.startDate, endDate: x.endDate, ...(r ? { fxRate: 1 / r } : {}), position }
    })
  const principale = paesePrincipale({ destination: '', timezone: '', center: { lat: 0, lng: 0 }, startDate: date.startDate, endDate: date.endDate, countries })
  const info = countryByCode(principale.country)
  const estera = principale.currency && principale.currency !== n.home ? principale.currency : ''
  const fxRates: Record<string, number> = {}
  for (const c of countries) if (c.currency && c.currency !== n.home && c.currency !== estera && c.fxRate) fxRates[c.currency] = c.fxRate
  const origine = countryByCode(n.origin)
  return {
    title: (n.title.trim() || nomeProposto(n.tappe)).slice(0, 80),
    destination: principale.name,
    startDate: date.startDate,
    endDate: date.endDate,
    timezone: principale.timezone,
    theme: info ? themeForCountry(info.code) : 'default',
    baseCurrency: n.home,
    localCurrency: estera,
    center: info?.center ?? { lat: 41.9028, lng: 12.4964 },
    ...(n.budget !== null ? { mioBudget: n.budget } : {}),
    ...(origine ? { originCountry: origine.code, originTimezone: origine.timezone } : {}),
    countries,
    fxRate: estera ? (principale.fxRate ?? null) : null,
    fxRates,
    ...(n.mezzoDaSalvare ? { moveMode: n.mezzo } : {}),
    ...(n.soglia !== SOGLIA_PIEDI_MIN ? { walkMaxMin: n.soglia } : {}),
  }
}

/** La nazione del telefono («it-IT» → IT), per proporre da dove si parte; '' se la lingua non la dice. */
export function nazioneDelTelefono(lingue: readonly string[]): string {
  for (const l of lingue) {
    const r = /-([A-Za-z]{2})(?:-|$)/.exec(l)?.[1]?.toUpperCase()
    if (r && countryByCode(r)) return r
  }
  return ''
}
