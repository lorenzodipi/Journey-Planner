// Mappa vera sotto «Le città del viaggio» (riepilogo di fine viaggio). Ferma, senza gesti: la pagina scorre sopra.
// Si carica solo quando serve (MapLibre è pesante). Quando la mappa è pronta passa a chi la usa la posizione di ogni città
// in percentuale del riquadro, così pin e linea stanno proprio sopra le città. Senza rete resta il disegno di sempre.
import { AttributionControl, LngLatBounds, Map as MLMap, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef } from 'react'

setWorkerUrl(workerUrl)

const STILE = 'https://tiles.openfreemap.org/styles/bright'

export default function MappaCitta({ punti, onPosizioni }: { punti: { lat: number; lng: number }[]; onPosizioni: (p: { x: number; y: number }[] | null) => void }) {
  const el = useRef<HTMLDivElement>(null)
  const onPos = useRef(onPosizioni)
  onPos.current = onPosizioni
  const chiave = punti.map((p) => `${p.lat},${p.lng}`).join(';')

  useEffect(() => {
    const box = el.current
    if (!box || punti.length === 0) return
    let m: MLMap
    try {
      m = new MLMap({
        container: box,
        style: STILE,
        interactive: false,
        attributionControl: false,
        // per «Condividi il riepilogo»: l'immagine copia la mappa dal canvas
        canvasContextAttributes: { preserveDrawingBuffer: true },
        fadeDuration: 0,
      })
    } catch {
      return // niente WebGL: resta il disegno
    }
    m.addControl(new AttributionControl({ compact: true }), 'bottom-right')
    const inquadra = () => {
      const w = box.clientWidth
      const h = box.clientHeight
      if (!w || !h) return
      const b = new LngLatBounds()
      for (const p of punti) b.extend([p.lng, p.lat])
      // spazio intorno: i pin e (con poche città) le etichette accanto restano dentro il riquadro
      const lato = punti.length >= 5 ? 32 : Math.round(w * 0.24)
      m.fitBounds(b, { padding: { top: 32, bottom: 32, left: lato, right: lato }, maxZoom: 9, animate: false })
      onPos.current(punti.map((p) => {
        const q = m.project([p.lng, p.lat])
        return { x: (q.x / w) * 100, y: (q.y / h) * 100 }
      }))
    }
    m.on('load', inquadra)
    m.on('resize', () => m.loaded() && inquadra())
    m.on('error', () => undefined)
    return () => {
      onPos.current(null)
      m.remove()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chiave])

  return <div ref={el} className="dp-carta" aria-hidden="true" />
}
