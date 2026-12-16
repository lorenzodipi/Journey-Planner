// Mappa vera sotto «Le città del viaggio» (riepilogo di fine viaggio). Ferma, senza gesti: la pagina scorre sopra.
// Si carica solo quando serve. Quando la mappa è pronta passa a chi la usa la posizione di ogni città in percentuale del
// riquadro, così pin e linea stanno proprio sopra le città. Senza rete (o senza chiave) resta il disegno di sempre.
// Nell'immagine di «Condividi il riepilogo» la mappa di Google non entra mai: lì c'è solo il disegno (condividiImmagine.ts).
import { useEffect, useRef } from 'react'
import { creaMappa, useGoogleMaps, useTemaMappa } from '../lib/googleMaps'

export default function MappaCitta({ punti, onPosizioni }: { punti: { lat: number; lng: number }[]; onPosizioni: (p: { x: number; y: number }[] | null) => void }) {
  const stato = useGoogleMaps()
  const tema = useTemaMappa()
  const el = useRef<HTMLDivElement>(null)
  const onPos = useRef(onPosizioni)
  onPos.current = onPosizioni
  const chiave = punti.map((p) => `${p.lat},${p.lng}`).join(';')

  useEffect(() => {
    const box = el.current
    if (stato !== 'pronta' || !box || punti.length === 0) return
    const m = creaMappa(box, { center: punti[0], zoom: 5, tema, tipo: 'mappa', interattiva: false })
    // posizione di ogni città nel riquadro, in percentuale: dalla proiezione di Google e dagli angoli visibili
    const posizioni = () => {
      const w = box.clientWidth
      const h = box.clientHeight
      const proiezione = m.getProjection()
      const limiti = m.getBounds()
      const zoom = m.getZoom()
      if (!w || !h || !proiezione || !limiti || zoom == null) return
      const nord = limiti.getNorthEast().lat()
      const ovest = limiti.getSouthWest().lng()
      const angolo = proiezione.fromLatLngToPoint({ lat: nord, lng: ovest })
      if (!angolo) return
      const scala = 2 ** zoom
      onPos.current(
        punti.map((p) => {
          const q = proiezione.fromLatLngToPoint(p)
          let dx = (q?.x ?? 0) - angolo.x
          if (dx < 0) dx += 1 // il riquadro attraversa la linea del cambio di data
          return { x: ((dx * scala) / w) * 100, y: ((((q?.y ?? 0) - angolo.y) * scala) / h) * 100 }
        }),
      )
    }
    const inquadra = () => {
      const w = box.clientWidth
      const h = box.clientHeight
      if (!w || !h) return
      const b = new google.maps.LatLngBounds()
      for (const p of punti) b.extend(p)
      // spazio intorno: i pin e (con poche città) le etichette accanto restano dentro il riquadro
      const lato = punti.length >= 5 ? 32 : Math.round(w * 0.24)
      m.setOptions({ maxZoom: 9 })
      m.fitBounds(b, { top: 32, bottom: 32, left: lato, right: lato })
    }
    m.addListener('idle', posizioni)
    inquadra()
    let ultima = `${box.clientWidth}x${box.clientHeight}`
    const osserva = new ResizeObserver(() => {
      const ora = `${box.clientWidth}x${box.clientHeight}`
      if (ora === ultima) return
      ultima = ora
      inquadra()
    })
    osserva.observe(box)
    return () => {
      osserva.disconnect()
      onPos.current(null)
      google.maps.event.clearInstanceListeners(m)
      box.replaceChildren()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stato, tema, chiave])

  return <div ref={el} className="dp-carta" aria-hidden="true" />
}
