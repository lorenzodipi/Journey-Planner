// Calcoli della mappa nativa (src/ui/MapViewNativo.tsx) senza il plugin: proiezione di Mercatore e punti in vista.
// Il plugin non dà la proiezione di Google: per raggruppare i pin vicini (come sul sito) la si calcola qui.

type Punto = { lat: number; lng: number }

/** Punto del mondo in pixel allo zoom `z` (Mercatore, come `fromLatLngToPoint` di Google × 2^z). */
export function mondo(p: Punto, z: number) {
  const s = 256 * 2 ** z
  const sin = Math.min(0.9999, Math.max(-0.9999, Math.sin((p.lat * Math.PI) / 180)))
  return { x: ((p.lng + 180) / 360) * s, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * s }
}

export function daMondo(x: number, y: number, z: number): Punto {
  const s = 256 * 2 ** z
  const n = Math.PI - (2 * Math.PI * y) / s
  return { lat: (180 / Math.PI) * Math.atan(Math.sinh(n)), lng: (x / s) * 360 - 180 }
}

export function dentro(b: { southwest: Punto; northeast: Punto }, p: Punto): boolean {
  const { southwest: sw, northeast: ne } = b
  if (p.lat < sw.lat || p.lat > ne.lat) return false
  return sw.lng <= ne.lng ? p.lng >= sw.lng && p.lng <= ne.lng : p.lng >= sw.lng || p.lng <= ne.lng
}
