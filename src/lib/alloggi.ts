// Alloggi (#39): gruppi per città con le notti, orari di check-in/out leggibili, riga della camera.
import { nightsOf } from './stays'
import type { CameraAlloggio, Stay } from '../types'
import { LINGUA, t as tt } from '../i18n'

export interface GruppoCitta {
  city: string
  nights: number
  stays: Stay[]
}

/** «Kyoto · 3 notti»: gli alloggi raggruppati per città, nell'ordine del primo check-in. */
export function perCitta(stays: Stay[]): GruppoCitta[] {
  const out: GruppoCitta[] = []
  for (const s of [...stays].sort((a, b) => a.checkIn.localeCompare(b.checkIn) || a.name.localeCompare(b.name, LINGUA))) {
    const city = s.city.trim() || tt('Senza città')
    const g = out.find((x) => x.city.toLowerCase() === city.toLowerCase())
    if (g) {
      g.stays.push(s)
      g.nights += nightsOf(s)
    } else out.push({ city, nights: nightsOf(s), stays: [s] })
  }
  return out
}

export const notti = (n: number) => `${n} ${n === 1 ? tt('notte') : tt('notti')}`

const ORA = /^(\d{1,2})[:.](\d{2})$/

/** «15:00» → «dalle 15:00» (check-in) o «entro le 11:00» (check-out); testi già scritti («17:00–22:00», «entro 10:30») restano come sono. */
export function orarioCheck(info: string | undefined, tipo: 'in' | 'out'): string {
  const t = info?.trim() ?? ''
  const m = ORA.exec(t)
  if (!m) return t
  const hhmm = `${m[1].padStart(2, '0')}:${m[2]}`
  return tipo === 'in' ? tt('dalle {hhmm}', { hhmm }) : tt('entro le {hhmm}', { hhmm })
}

/** «4 · Washitsu», «Washitsu», «4» oppure «—»; con più camere i numeri (o i tipi) di tutte: «402 · 405». */
export function cameraDi(s: Pick<Stay, 'room' | 'roomType'> & Partial<Pick<Stay, 'rooms'>>): string {
  if (s.rooms && s.rooms.length > 1) return s.rooms.map((c, i) => c.number || c.type || String(i + 1)).join(' · ')
  const c = s.rooms?.[0]
  if (c) return [c.number, c.type].filter(Boolean).join(' · ') || '—'
  return [s.room?.trim(), s.roomType?.trim()].filter(Boolean).join(' · ') || '—'
}

/** Il nome di una camera fra tante: «Camera 402», o «Camera 2» se non ha il numero. */
export function nomeCamera(c: CameraAlloggio, i: number): string {
  return c.number ? tt('Camera {v0}', { v0: c.number }) : tt('Camera {n}', { n: i + 1 })
}

/** L'etichetta del codice di una camera: «Codice 402», «Codice camera 2», o «Codice della camera» se è una sola. */
export function nomeCodiceCamera(c: CameraAlloggio, i: number, sola: boolean): string {
  if (sola) return tt('Codice della camera')
  return c.number ? tt('Codice {v0}', { v0: c.number }) : tt('Codice camera {n}', { n: i + 1 })
}

/** Le camere dell'alloggio: quelle della 0062, oppure una sola con camera, tipo e chi dorme qui (nessuna se è tutto vuoto). */
export function camereDi(s: Pick<Stay, 'room' | 'roomType' | 'participants' | 'rooms'>): CameraAlloggio[] {
  if (s.rooms?.length) return s.rooms
  if (!s.room?.trim() && !s.roomType?.trim() && !s.participants?.length) return []
  return [{ k: '1', number: s.room?.trim() || undefined, type: s.roomType?.trim() || undefined, people: s.participants ?? [] }]
}

/** «Colazione, cena, cucina» in base a ciò che è incluso. */
export function inclusi(s: Pick<Stay, 'breakfast' | 'dinner' | 'kitchen'>): string {
  return [s.breakfast && tt('Colazione'), s.dinner && tt('Cena'), s.kitchen && tt('Cucina')].filter(Boolean).join(', ')
}
