// Profilo (#45, mock Fa-47): numeri calcolati dai dati, senza tabelle nuove. Le spille sono in spille.ts.
import { countryByCode } from './countries'
import type { Trip } from '../types'
import { t as tt } from '../i18n'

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
