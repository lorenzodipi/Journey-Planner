// Tempi con i mezzi pubblici tra due punti (Routes API, computeRoutes con travelMode TRANSIT).
// Solo funzioni pure, senza import di Deno: le prova anche vitest (src/lib/mezziGoogle.test.ts).
// Condizioni di Google: durate e percorsi non si salvano (niente cache); si chiedono solo i campi che servono.

export const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes'
/** Solo durata, distanza e tracciato: i campi base (SKU «Essentials»). */
export const CAMPI_MEZZI = 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline'

export interface Punto {
  lat: number
  lng: number
}

export interface PercorsoMezzi {
  secondi: number
  metri: number
  /** tracciato codificato di Google (polyline), da decodificare sull'app */
  tracciato: string
}

export const puntoValido = (p: unknown): p is Punto => {
  const q = p as { lat?: unknown; lng?: unknown } | null
  return !!q && typeof q.lat === 'number' && typeof q.lng === 'number' && Math.abs(q.lat) <= 90 && Math.abs(q.lng) <= 180
}

/** Il corpo della richiesta a computeRoutes. `quando` = istante di partenza (ISO). */
export function richiestaMezzi(da: Punto, a: Punto, quando: string, lingua: string) {
  return {
    origin: { location: { latLng: { latitude: da.lat, longitude: da.lng } } },
    destination: { location: { latLng: { latitude: a.lat, longitude: a.lng } } },
    travelMode: 'TRANSIT',
    departureTime: quando,
    computeAlternativeRoutes: false,
    languageCode: lingua,
  }
}

/** «1234s» → 1234. */
const secondiDi = (d: unknown): number => {
  const m = typeof d === 'string' ? /^(\d+(?:\.\d+)?)s$/.exec(d) : null
  return m ? Math.round(Number(m[1])) : 0
}

/** La risposta di Google → il percorso, o null se con i mezzi non c'è (nessuna linea, orario senza corse…). */
export function leggiMezzi(r: unknown): PercorsoMezzi | null {
  const route = (r as { routes?: { duration?: string; distanceMeters?: number; polyline?: { encodedPolyline?: string } }[] } | null)?.routes?.[0]
  const secondi = secondiDi(route?.duration)
  if (!route || secondi <= 0) return null
  return { secondi, metri: Math.max(0, Math.round(route.distanceMeters ?? 0)), tracciato: route.polyline?.encodedPolyline ?? '' }
}

/** Una partenza accettabile: ISO valido, non nel passato (con un minuto di margine) e non oltre un anno. */
export function quandoValido(q: unknown, adesso = Date.now()): string | null {
  if (typeof q !== 'string') return null
  const t = Date.parse(q)
  if (!Number.isFinite(t) || t < adesso - 60_000 || t > adesso + 366 * 86_400_000) return null
  return new Date(Math.max(t, adesso)).toISOString()
}
