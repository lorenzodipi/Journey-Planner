// Logica dei fogli (docs/linee-guida/03-modali-e-moduli.md): durate del percorso, notti, «Per chi» a riquadri,
// costo sempre totale e conteggio dei campi di «Altri dettagli».
import { t } from '../i18n'

/** «45 min», «3 h», «3 h 29 min», «26 h 5 min». Vuoto se la durata non ha senso (zero, negativa, non un numero). */
export function durataTesto(min: number | null | undefined): string {
  if (min == null || !Number.isFinite(min)) return ''
  const m = Math.round(min)
  if (m <= 0) return ''
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r ? t('{h} h {r} min', { h, r }) : `${h} h`
}

/** Notti tra due date «aaaa-mm-gg»: «1 notte», «5 notti»; vuoto se mancano o non sono in ordine. */
export function nottiTesto(checkIn: string, checkOut: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) return ''
  const n = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000)
  if (!Number.isFinite(n) || n <= 0) return ''
  return n === 1 ? t('1 notte') : t('{n} notti', { n })
}

/** Scelta di «Per chi»: tutti, solo io, solo un'altra persona (viaggi a due) o persone scelte (da tre in su). */
export type ModoPerChi = 'all' | 'me' | `solo:${string}` | 'pick'

/** Il riquadro acceso per una selezione. `scegli` = l'utente ha aperto «Scegli» (resta aperto anche se poi sceglie tutti). */
/* `presenti`: chi è ancora nel viaggio (di base tutti). «Tutti» vuol dire loro; se c'è anche chi è uscito è una scelta a mano. */
export function modoPerChi(sel: readonly string[], all: readonly string[], meId: string | null | undefined, scegli: boolean, presenti: readonly string[] = all): ModoPerChi {
  if (scegli && all.length >= 3) return 'pick'
  const tutti = all.length > 0 && presenti.every((id) => sel.includes(id)) && !all.some((id) => sel.includes(id) && !presenti.includes(id))
  if (tutti || sel.length === 0) return 'all'
  if (sel.length === 1 && meId && sel[0] === meId) return 'me'
  if (sel.length === 1 && all.length === 2) return `solo:${sel[0]}`
  return 'pick'
}

/** Le persone di un riquadro (per «pick» resta la selezione attuale, mai vuota). */
export function selezionePerModo(modo: ModoPerChi, sel: readonly string[], all: readonly string[], meId: string | null | undefined, presenti: readonly string[] = all): string[] {
  if (modo === 'all') return [...presenti]
  if (modo === 'me') return meId ? [meId] : [...all]
  if (modo.startsWith('solo:')) return [modo.slice(5)]
  return sel.length > 0 ? all.filter((id) => sel.includes(id)) : [...all]
}

/** Toglie o rimette una persona nella scelta, senza mai lasciarla vuota; l'ordine è quello del viaggio. */
export function alternaPersona(sel: readonly string[], id: string, all: readonly string[]): string[] {
  if (sel.includes(id)) return sel.length <= 1 ? [...sel] : all.filter((x) => x !== id && sel.includes(x))
  return all.filter((x) => x === id || sel.includes(x))
}

/**
 * Il costo di trasporti, voli e prenotazioni si scrive sempre **totale** (poi si sceglie come dividerlo tra le persone).
 * Le voci salvate prima «a persona» si aprono già con il totale (costo × persone), così al salvataggio diventano totali.
 */
export function costoTotale(cost: number | null | undefined, scope: 'per_person' | 'total' | undefined, persone: number): number | null | undefined {
  if (cost == null || scope !== 'per_person') return cost
  return Math.round(cost * Math.max(1, persone) * 100) / 100
}

/** Quanti campi di «Altri dettagli» sono compilati (testi non vuoti, numeri, liste non vuote, `true`). */
export function compilati(valori: readonly unknown[]): number {
  return valori.filter((v) => (typeof v === 'string' ? v.trim() !== '' : Array.isArray(v) ? v.length > 0 : typeof v === 'number' ? Number.isFinite(v) : v === true)).length
}

/** «Tocca di nuovo» per i segmenti facoltativi: la stessa scelta toglie la scelta. */
export const alterna = <T extends string>(attuale: T | '', scelto: T): T | '' => (attuale === scelto ? '' : scelto)
