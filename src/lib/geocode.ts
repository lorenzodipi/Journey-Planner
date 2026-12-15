// Posizione di un luogo da un testo (nome e città), per «Trova le posizioni» dopo un import.
// Passa da Google Maps (funzione «google»): solo place_id e coordinate, che il server rinnova prima dei 30 giorni.
// Prima si usava OpenStreetMap (Nominatim, Photon): tolto con la migrazione 0064.
import { trovaPosizione } from './google'

export interface GeoResult {
  name: string
  address: string
  city: string
  lat: number
  lng: number
  /** Luogo di Google Maps, da salvare insieme alle coordinate. */
  placeId?: string
}

/** Cerca un luogo per testo: al più un risultato, vicino a `near` se indicato. */
export async function searchPlaces(query: string, near?: { lat: number; lng: number }): Promise<GeoResult[]> {
  const r = await trovaPosizione(query, near)
  return r ? [{ name: query, address: '', city: '', lat: r.lat, lng: r.lng, placeId: r.placeId }] : []
}
