// Tempi veri con i mezzi pubblici tra le tappe (issue #56): li dà Google (Routes API) attraverso la funzione «google».
// Condizioni di Google: durate e percorsi non si salvano. Qui restano solo in memoria finché la pagina è aperta;
// senza rete, in demo o se Google non risponde resta la stima dalla distanza (`spostamento` in spostamenti.ts).
import { istanteLocale } from './notifiche'
import type { MezzoEffettivo } from './spostamenti'
import { percorsoMezzi } from './google'
import { supabase } from './supabase'

export interface TrattoMezzi {
  secondi: number
  metri: number
  /** [lng, lat] lungo il percorso di Google, per la mappa del giorno */
  coords: [number, number][]
}

/** I tratti che chiedono a Google i tempi: «Con i mezzi» (il percorso migliore tra metro, treni e autobus). Metro, autobus o
 *  treno scelti a mano restano stimati: Google dà il percorso migliore, non quello con un mezzo solo. */
export const PUBBLICI: ReadonlySet<MezzoEffettivo> = new Set<MezzoEffettivo>(['transit', 'other'])

/** Decodifica il tracciato di Google (Encoded Polyline Algorithm) in [lng, lat]. */
export function decodificaTracciato(s: string): [number, number][] {
  const out: [number, number][] = []
  let i = 0
  let lat = 0
  let lng = 0
  const numero = (): number | null => {
    let shift = 0
    let res = 0
    let b: number
    do {
      if (i >= s.length) return null
      b = s.charCodeAt(i++) - 63
      res |= (b & 0x1f) << shift
      shift += 5
    } while (b >= 0x20)
    return res & 1 ? ~(res >> 1) : res >> 1
  }
  while (i < s.length) {
    const dLat = numero()
    const dLng = numero()
    if (dLat == null || dLng == null) break
    lat += dLat
    lng += dLng
    out.push([lng / 1e5, lat / 1e5])
  }
  return out
}

const SETTIMANA = 7 * 86_400_000

/**
 * Quando partire, per chiedere a Google un orario con le corse vere: il giorno della tappa all'ora `hhmm` (fuso del viaggio).
 * Se è già passato (viaggio finito, ora di oggi trascorsa) lo stesso giorno della settimana più avanti, che ha gli stessi orari.
 */
export function partenza(ymd: string, hhmm: string, tz: string, adesso: Date): string {
  let t = istanteLocale(ymd, hhmm, tz).getTime()
  if (!Number.isFinite(t)) t = adesso.getTime() + 3_600_000
  if (t < adesso.getTime() + 60_000) t += Math.ceil((adesso.getTime() + 60_000 - t) / SETTIMANA) * SETTIMANA
  return new Date(t).toISOString()
}

const piu = (hhmm: string, min: number): string => {
  const [h, m] = hhmm.split(':').map(Number)
  const t = Math.min(23 * 60 + 59, h * 60 + m + Math.max(0, Math.round(min)))
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
const ora = (v?: string) => (v && /^\d{1,2}:\d{2}/.test(v) ? v.slice(0, 5).padStart(5, '0') : undefined)

/** Quando si lascia una tappa: la fine, o l'inizio più la durata, o l'inizio; senza orari le 10. */
export function oraPartenza(item: { time?: string; endTime?: string; durationMinutes?: number }): string {
  const fine = ora(item.endTime)
  if (fine) return fine
  const inizio = ora(item.time)
  if (inizio) return item.durationMinutes ? piu(inizio, item.durationMinutes) : inizio
  return '10:00'
}

const memoria = new Map<string, Promise<TrattoMezzi | null>>()
const r5 = (n: number) => n.toFixed(5)

/** Il tratto con i mezzi, chiesto una volta sola per pagina aperta (memoria della sessione, non sul telefono). */
export function trattoMezzi(da: { lat: number; lng: number }, a: { lat: number; lng: number }, quando: string): Promise<TrattoMezzi | null> {
  if (!supabase || (typeof navigator !== 'undefined' && navigator.onLine === false)) return Promise.resolve(null)
  const chiave = `${r5(da.lat)},${r5(da.lng)};${r5(a.lat)},${r5(a.lng)}@${quando.slice(0, 13)}`
  let p = memoria.get(chiave)
  if (!p) {
    p = percorsoMezzi(da, a, quando).then(
      (r) => (r ? { secondi: r.secondi, metri: r.metri, coords: r.tracciato ? decodificaTracciato(r.tracciato) : [] } : null),
      () => {
        memoria.delete(chiave) // un errore (rete, limite) si potrà riprovare
        return null
      },
    )
    memoria.set(chiave, p)
  }
  return p
}
