// Documenti con visibilità (#52): Tutti · Viaggiatori selezionati · Solo io, un file per più punti dell'app.
import { decimale } from './money'
import type { DocKind, Documento, Traveler, Trip, Visibilita } from '../types'
import { t as tt, tc } from '../i18n'

export const VIS_LABEL: Record<Visibilita, string> = { all: tt('Tutti'), selected: tt('Viaggiatori selezionati'), private: tt('Solo io') }

/** «Viaggiatori selezionati» vuole almeno una persona. */
export function controllaVisibilita(vis: Visibilita, access: readonly string[]): string {
  return vis === 'selected' && access.length === 0 ? tt('Scegli almeno una persona che può vederlo.') : ''
}

const RANGO: Record<Visibilita, number> = { private: 0, selected: 1, all: 2 }

/** La modifica allarga la platea? (BOOK-020: serve un avviso prima). */
export function allarga(prima: Pick<Documento, 'visibility' | 'access'>, dopo: Pick<Documento, 'visibility' | 'access'>): boolean {
  if (RANGO[dopo.visibility] > RANGO[prima.visibility]) return true
  return dopo.visibility === 'selected' && prima.visibility === 'selected' && dopo.access.some((id) => !prima.access.includes(id))
}

export const puoCambiare = (d: Pick<Documento, 'ownerId'>, userId: string | undefined): boolean => !!userId && d.ownerId === userId

/** Chi lo vede, a parole: «Tutti», «Solo tu», «Marta e Giorgio». */
export function chiVede(d: Pick<Documento, 'visibility' | 'access' | 'ownerId'>, travelers: readonly Pick<Traveler, 'id' | 'name' | 'userId'>[], userId: string | undefined): string {
  if (d.visibility === 'all') return tt('Tutti')
  if (d.visibility === 'private') return d.ownerId === userId ? tt('Solo tu') : tt('Solo chi l’ha caricato')
  const nomi = d.access.map((id) => travelers.find((t) => t.id === id)?.name.split(/\s+/)[0]).filter(Boolean) as string[]
  return nomi.length > 0 ? nomi.join(', ') : tc('Nessuno', 'persone')
}

/** Documenti collegati a una voce (alloggio, volo, trasporto, prenotazione…). */
export const perRiferimento = (docs: readonly Documento[] | undefined, kind: DocKind, refId: string): Documento[] =>
  (docs ?? []).filter((d) => d.links.some((l) => l.kind === kind && l.refId === refId))

/** I nomi delle voci a cui è collegato, com'è scritto sulle loro card. Una voce eliminata non compare. */
export function collegatoA(trip: Pick<Trip, 'bookings' | 'days' | 'places' | 'stays' | 'flights' | 'transports'>, d: Pick<Documento, 'links'>): string[] {
  const nome = ({ kind, refId }: Documento['links'][number]): string | undefined => {
    if (kind === 'transport') {
      const x = trip.transports.find((t) => t.id === refId)
      return x && `${x.from} → ${x.to}`
    }
    if (kind === 'stay') return trip.stays.find((s) => s.id === refId)?.name
    if (kind === 'flight') return trip.flights.find((f) => f.id === refId)?.title
    if (kind === 'booking') return trip.bookings.find((b) => b.id === refId)?.title
    if (kind === 'place') return trip.places.find((p) => p.id === refId)?.name
    return trip.days.flatMap((g) => g.items).find((i) => i.id === refId)?.title
  }
  return d.links.map(nome).filter((x): x is string => !!x)
}

/** Quelli non ancora collegati a una voce: si propongono in «Collega» nei fogli di alloggi, voli e trasporti. */
export const senzaCollegamenti = (docs: readonly Documento[] | undefined): Documento[] => (docs ?? []).filter((d) => d.links.length === 0)

export function dimensione(bytes: number | undefined): string {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', decimale())} MB`
}

export const anteprimaImmagine = (d: Pick<Documento, 'mime' | 'name'>): boolean => /^image\//.test(d.mime ?? '') || /\.(png|jpe?g|webp|gif|heic)$/i.test(d.name)
