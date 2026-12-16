// Linee della mappa del giorno disegnate dentro la mappa di Google (WebGL, nello stesso fotogramma dei tile).
// Le Polyline classiche sulle mappe vettoriali si ridisegnano un attimo dopo la mappa: trascinando con il dito
// «traballano». Con deck.gl in modalità interleaved le linee stanno ferme sulle strade.
// Si carica solo con la mappa del giorno; se WebGL non c'è, chi chiama torna alle Polyline.
import { GoogleMapsOverlay } from '@deck.gl/google-maps'
import { PathLayer } from '@deck.gl/layers'
import { PathStyleExtension } from '@deck.gl/extensions'
import type { DayMapLine } from './MapView'

type Rgba = [number, number, number, number]

/** `#rrggbb` → [r, g, b, a]. */
export function rgb(hex: string, alpha = 255): Rgba {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h.slice(0, 6), 16)
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha] : [61, 134, 255, alpha]
}

const BIANCO: Rgba = [255, 255, 255, Math.round(0.92 * 255)]

function strati(lines: DayMapLine[]) {
  const piene = lines.filter((l) => !l.dashed)
  const tratteggiate = lines.filter((l) => l.dashed)
  // sempre sopra la mappa (anche sopra gli edifici in 3D), come le Polyline di prima
  const comune = { widthUnits: 'pixels' as const, jointRounded: true, getPath: (l: DayMapLine) => l.coords, parameters: { depthCompare: 'always' as const, depthWriteEnabled: false } }
  return [
    // bordo chiaro sotto tutte le linee: le tiene leggibili sulla mappa chiara, scura e satellitare
    new PathLayer<DayMapLine>({ ...comune, id: 'linee-bordo', data: lines, capRounded: true, getColor: BIANCO, getWidth: 8.5 }),
    new PathLayer<DayMapLine>({ ...comune, id: 'linee-piene', data: piene, capRounded: true, getColor: (l) => rgb(l.color), getWidth: 4.5 }),
    new PathLayer<DayMapLine, { getDashArray: (l: DayMapLine) => [number, number]; dashJustified: boolean }>({
      ...comune,
      id: 'linee-tratteggio',
      data: tratteggiate,
      getColor: (l) => rgb(l.color),
      getWidth: 4,
      // trattino e spazio in multipli dello spessore, come prima (2 e 1,4)
      getDashArray: () => [2, 1.4],
      dashJustified: true,
      extensions: [new PathStyleExtension({ dash: true })],
    }),
  ]
}

export interface Linee {
  aggiorna: (lines: DayMapLine[]) => void
  rimuovi: () => void
}

export function creaLinee(m: google.maps.Map, lines: DayMapLine[]): Linee {
  const overlay = new GoogleMapsOverlay({ interleaved: true, layers: strati(lines) })
  overlay.setMap(m)
  return {
    aggiorna: (l) => overlay.setProps({ layers: strati(l) }),
    rimuovi: () => {
      overlay.setMap(null)
      overlay.finalize()
    },
  }
}
