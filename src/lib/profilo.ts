// Profilo (#45, mock Fa-47): numeri calcolati dai dati, senza tabelle nuove. Le spille sono in spille.ts.
import { countryByCode } from './countries'
import { parseYmd } from './dates'
import type { Trip } from '../types'
import { LOCALE, t as tt } from '../i18n'

export interface NumeriProfilo {
  viaggi: number
  luoghi: number
  paesi: number
  cibo: number
}

const CIBO = /cibo|ristorant|trattoria|osteria|pizzer|street ?food|food|caff|bar\b|dolci/i

/** Paesi distinti dei viaggi (dai paesi del viaggio #35; senza, dalla destinazione). */
export function paesiVisitati(trips: readonly Pick<Trip, 'countries' | 'destination'>[]): string[] {
  const set = new Set<string>()
  for (const t of trips) {
    const codes = (t.countries ?? []).map((c) => c.country.toUpperCase()).filter(Boolean)
    if (codes.length) codes.forEach((c) => set.add(c))
    else if (t.destination.trim()) set.add(t.destination.trim().toLowerCase())
  }
  return [...set]
}

export function numeriProfilo(trips: readonly Trip[]): NumeriProfilo {
  const luoghi = trips.reduce((n, t) => n + t.places.filter((p) => p.status === 'done').length, 0)
  const cibo = trips.reduce(
    (n, t) => n + t.places.filter((p) => p.status === 'done' && CIBO.test(p.category)).length + t.days.reduce((m, d) => m + d.items.filter((i) => i.kind === 'meal' && i.status === 'done').length, 0),
    0,
  )
  return { viaggi: trips.length, luoghi, paesi: paesiVisitati(trips).length, cibo }
}

export function sottotitoloProfilo(createdAt: string | undefined, trips: readonly Pick<Trip, 'originCountry' | 'startDate'>[]): string {
  const anno = createdAt && !Number.isNaN(Date.parse(createdAt)) ? new Date(createdAt).getFullYear() : null
  const ultimo = [...trips].filter((t) => t.originCountry).sort((a, b) => b.startDate.localeCompare(a.startDate))[0]
  const paese = ultimo ? countryByCode(ultimo.originCountry)?.name : undefined
  return [anno ? tt('Viaggiatore dal {anno}', { anno }) : tt('Viaggiatore'), paese].filter(Boolean).join(' · ')
}

/** I viaggi del percorso: quelli in cui si viaggia (non quelli che si guardano soltanto), dal più lontano nel futuro al primo. */
export function viaggiDelPercorso<T extends Pick<Trip, 'startDate' | 'endDate' | 'myRole'>>(trips: readonly T[]): T[] {
  return trips.filter((t) => t.myRole !== 'viewer').sort((a, b) => b.startDate.localeCompare(a.startDate) || b.endDate.localeCompare(a.endDate))
}

/** I viaggi già in ordine, divisi per anno di partenza. */
export function perAnno<T extends Pick<Trip, 'startDate'>>(viaggi: readonly T[]): { anno: string; viaggi: T[] }[] {
  const gruppi: { anno: string; viaggi: T[] }[] = []
  for (const v of viaggi) {
    const anno = v.startDate.slice(0, 4)
    const ultimo = gruppi[gruppi.length - 1]
    if (ultimo?.anno === anno) ultimo.viaggi.push(v)
    else gruppi.push({ anno, viaggi: [v] })
  }
  return gruppi
}

/** «21 nov – 9 dic», «3 – 17 apr»: senza anno, che sta nel titolo del gruppo. */
export function dateBrevi(trip: Pick<Trip, 'startDate' | 'endDate'>): string {
  const f = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short' })
  const a = parseYmd(trip.startDate)
  const fine = f.format(parseYmd(trip.endDate))
  if (trip.startDate === trip.endDate) return fine
  return `${trip.startDate.slice(0, 7) === trip.endDate.slice(0, 7) ? a.getDate() : f.format(a)} – ${fine}`
}

/** Quante spille si vedono in fila su un viaggio: tutte se stanno nei `posti`, altrimenti l'ultimo posto è «+N». */
export function spilleInFila<T>(spille: readonly T[], posti = 7): { viste: T[]; altre: number } {
  return spille.length <= posti ? { viste: [...spille], altre: 0 } : { viste: spille.slice(0, posti - 1), altre: spille.length - posti + 1 }
}
