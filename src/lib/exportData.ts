import type { Place, Trip } from '../types'
import { linkMapsDaPlaceId } from './mapsUrl'

// Esportazione dei viaggi in un file JSON: copia di sicurezza leggibile e portabile.
// Contiene tutto quello che vedi nell'app (anche codici di prenotazione): il file va tenuto al sicuro.
// Le coordinate prese da Google non ci sono: dopo un ripristino la posizione si ritrova con «Trova le posizioni».
// I file allegati alle prenotazioni (PDF) non sono inclusi: restano nello Storage.

export const EXPORT_FORMAT = 'journey-planner-export'
export const EXPORT_VERSION = 1

export interface ExportFile {
  format: typeof EXPORT_FORMAT
  version: number
  exportedAt: string
  trips: Trip[]
}

/** Il file non contiene account, email, username né inviti: quelli restano nel database, non nella copia di sicurezza. */
function withoutAccounts(trip: Trip): Trip {
  const { myRole: _role, viewers: _v, invites: _i, ...rest } = trip
  return { ...rest, travelers: trip.travelers.map(({ userId: _u, email: _e, username: _n, ...t }) => t) }
}

/** Le coordinate di Google non possono uscire dall'app (condizioni di Google Maps Platform). Una copia vecchia sul telefono non
 *  dice da dove vengono: con un luogo di Google si considerano sue. */
export const haCoordinateGoogle = (p: Place): boolean => p.coordsGoogle ?? Boolean(p.googlePlaceId)

/** Il link salvato del luogo; se lo ha fatto l'app con le coordinate di Google, lo stesso luogo cercato per nome. */
export function linkSenzaCoordinate(p: Place): string | undefined {
  if (!haCoordinateGoogle(p) || !p.mapsUrl || !p.googlePlaceId) return p.mapsUrl
  return /[?&]query=-?[\d.]+(?:,|%2C)-?[\d.]+(?:&|$)/i.test(p.mapsUrl) ? linkMapsDaPlaceId(p.googlePlaceId, null, null, p.name) : p.mapsUrl
}

/** Il luogo com'è nel file: senza le coordinate prese da Google. Nome, indirizzo, note e luogo di Google restano, e quelle messe a mano o importate anche. */
function perIlFile(p: Place): Place {
  const { coordsGoogle: _c, ...resto } = p
  return haCoordinateGoogle(p) ? { ...resto, mapsUrl: linkSenzaCoordinate(p), lat: null, lng: null } : resto
}

function senzaCoordinateGoogle(trip: Trip): Trip {
  return { ...trip, places: trip.places.map(perIlFile), ...(trip.archivedPlaces ? { archivedPlaces: trip.archivedPlaces.map(perIlFile) } : {}) }
}

export function buildExport(trips: Trip[], now: Date = new Date()): ExportFile {
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), trips: trips.map((t) => senzaCoordinateGoogle(withoutAccounts(t))) }
}

export const slug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40)

export function exportFileName(trips: Trip[], now: Date = new Date()): string {
  const day = now.toISOString().slice(0, 10)
  const name = trips.length === 1 ? slug(trips[0].title) || 'viaggio' : 'tutti-i-viaggi'
  return `journey-planner-${name}-${day}.json`
}

export function serializeExport(file: ExportFile): string {
  return JSON.stringify(file, null, 2)
}

/** Fa scaricare il file dal browser; nell'app Android/iOS apre il foglio di condivisione (Salva in File, Drive…). */
export function scaricaFile(fileName: string, content: string, tipo: string): void | Promise<void> {
  if (__NATIVE__) return import('./nativeFiles').then((m) => m.shareTextFile(fileName, content))
  const url = URL.createObjectURL(new Blob([content], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const downloadJson = (fileName: string, content: string) => scaricaFile(fileName, content, 'application/json')
