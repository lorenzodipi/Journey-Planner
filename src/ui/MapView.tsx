import { useEffect, useRef, type MutableRefObject, type ReactNode } from 'react'
import { Loader } from '../faraway/Loader'
import { creaMappa, creaPin, creaPosizione, inquadra, messaggioMappa, togliPin, useGoogleMaps, useTemaMappa, useTipoMappa, type StatoMappa } from '../lib/googleMaps'
import { t } from '../i18n'
import type { Linee } from './lineeMappa'

// Questo file viene caricato solo quando serve una mappa: l'avvio dell'app resta leggero.
// Le mappe sono quelle di Google Maps (chiara o scura come l'app, con il satellite a richiesta) e servono la rete.

type Pin = google.maps.marker.AdvancedMarkerElement

/** Dove sta la mappa: il suo riquadro, e al suo posto un messaggio (o la rotellina) finché non è pronta. */
function Riquadro({ stato, className, label, boxRef, children }: { stato: StatoMappa; className?: string; label: string; boxRef: MutableRefObject<HTMLDivElement | null>; children?: ReactNode }) {
  return (
    <div className={`jp-mapa${className ? ` ${className}` : ''}`} role="application" aria-label={label}>
      <div ref={boxRef} className="jp-mapa-g" />
      {stato === 'pronta' ? null : (
        <p className="fa-m jp-mapa-msg" role="status">
          {stato === 'carico' ? <Loader size={32} label={t('Caricamento della mappa')} /> : messaggioMappa(stato)}
        </p>
      )}
      {children}
    </div>
  )
}

/** Posizione e zoom da ritrovare quando la mappa si ricrea (cambia il tema). */
interface Vista {
  center: { lat: number; lng: number }
  zoom: number
}

function leggiVista(m: google.maps.Map): Vista | null {
  const c = m.getCenter()
  const zoom = m.getZoom()
  return c && zoom != null ? { center: { lat: c.lat(), lng: c.lng() }, zoom } : null
}

function faPinElement(p: MapPin, selected: boolean): HTMLElement {
  const el = document.createElement('div')
  el.className = 'fa-pin'
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#${p.symbol ?? 'i-cat-pin-w'}"/></svg>`
  el.classList.toggle('on', selected)
  return el
}

function clusterElement(n: number): HTMLElement {
  const el = document.createElement('div')
  el.className = 'fa-pinclu'
  el.textContent = String(n)
  return el
}

export interface MapPin {
  id: string
  lat: number
  lng: number
  name: string
  color: string
  /** Simbolo dello sprite del Design System (es. `i-cat-temple`): il disco del pin. */
  symbol?: string
}

/** Comandi della mappa per i pulsanti della pagina (design system: «La mia posizione», «Ingrandisci»). */
export interface MapApi {
  locate: () => void
  zoomTo: (ids: string[]) => void
  flyTo: (id: string) => void
}

export interface MapViewProps {
  pins: MapPin[]
  center: { lat: number; lng: number }
  selectedId: string | null
  /** `null` quando si tocca la mappa fuori dai pin. */
  onSelect: (id: string | null) => void
  /** Raggruppa i pin troppo vicini in un pallino con il numero (mock Fa-21). */
  cluster?: boolean
  onCluster?: (ids: string[]) => void
  apiRef?: MutableRefObject<MapApi | null>
}

const CLUSTER_PX = 28

/** Mappa con un pin per luogo. Si adatta ai pin visibili quando cambiano i filtri. */
export function MapView({ pins, center, selectedId, onSelect, cluster, onCluster, apiRef }: MapViewProps) {
  const stato = useGoogleMaps()
  const tema = useTemaMappa()
  const [tipo] = useTipoMappa()
  const el = useRef<HTMLDivElement | null>(null)
  const map = useRef<google.maps.Map | null>(null)
  const markers = useRef<Map<string, Pin>>(new Map())
  const vista = useRef<Vista | null>(null)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const pinsRef = useRef(pins)
  pinsRef.current = pins
  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId
  const onClusterRef = useRef(onCluster)
  onClusterRef.current = onCluster
  const fitted = useRef('')
  // la persona ha già spostato o zoomato la mappa: cambiando i pin (filtri, luogo tolto…) l'inquadratura non si rifà da sola
  const mossa = useRef(false)
  // un movimento fatto da noi (inquadra, vai al luogo) non conta come «mossa dalla persona»: dura fino al prossimo «idle»
  const nostro = useRef(true)
  const zoomDisegnato = useRef(-1)
  const tipoRef = useRef(tipo)
  tipoRef.current = tipo

  useEffect(() => {
    if (stato !== 'pronta' || !el.current) return
    const box = el.current
    const m = creaMappa(box, { center: vista.current?.center ?? center, zoom: vista.current?.zoom ?? 11, tema, tipo: tipoRef.current })
    map.current = m
    nostro.current = true
    zoomDisegnato.current = -1
    const posizione = creaPosizione(m)
    m.addListener('click', () => onSelectRef.current(null))
    m.addListener('dragstart', () => (mossa.current = true))
    m.addListener('zoom_changed', () => {
      if (!nostro.current) mossa.current = true
    })
    m.addListener('idle', () => {
      nostro.current = false
      if (cluster && m.getZoom() !== zoomDisegnato.current) placePins()
    })
    if (apiRef) {
      apiRef.current = {
        locate: () => {
          mossa.current = true
          posizione.vai(() => (nostro.current = true))
        },
        flyTo: (id) => {
          const p = pinsRef.current.find((x) => x.id === id)
          if (!p) return
          mossa.current = true
          nostro.current = true
          m.panTo({ lat: p.lat, lng: p.lng })
          if ((m.getZoom() ?? 0) < 15) m.setZoom(15)
        },
        zoomTo: (ids) => {
          const list = pinsRef.current.filter((x) => ids.includes(x.id))
          if (list.length === 0) return
          mossa.current = true
          nostro.current = true
          if (list.length === 1 || list.every((x) => x.lat === list[0].lat && x.lng === list[0].lng)) {
            m.panTo({ lat: list[0].lat, lng: list[0].lng })
            m.setZoom(Math.min(19, (m.getZoom() ?? 11) + 3))
          } else inquadra(m, list, 72, 19)
        },
      }
    }
    placePins()
    return () => {
      vista.current = leggiVista(m)
      posizione.rimuovi()
      for (const mk of markers.current.values()) togliPin(mk)
      markers.current.clear()
      google.maps.event.clearInstanceListeners(m)
      map.current = null
      box.replaceChildren()
      if (apiRef) apiRef.current = null
    }
    // la mappa si crea una volta sola per tema: i pin si ridisegnano da soli
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stato, tema])

  // stradale o satellite: la mappa resta com'è
  useEffect(() => {
    map.current?.setMapTypeId(tipo === 'satellite' ? 'hybrid' : 'roadmap')
  }, [tipo])

  function placePins() {
    const m = map.current
    if (!m) return
    const list = pinsRef.current
    // inquadra tutto solo se cambia l'insieme dei pin (non a ogni selezione) e la persona non ha ancora mosso la mappa:
    // dopo, la mappa resta dov'è anche cambiando filtri o togliendo un luogo. Unica eccezione: nessun pin rimasto è in
    // vista (la mappa sembrerebbe vuota), allora si inquadra.
    const key = list.map((p) => p.id).join(',')
    if (key !== fitted.current && list.length > 0) {
      fitted.current = key
      const limiti = m.getBounds()
      const inVista = mossa.current && limiti != null && list.some((p) => limiti.contains({ lat: p.lat, lng: p.lng }))
      if (!inVista) {
        nostro.current = true
        if (list.length === 1) {
          m.setCenter({ lat: list[0].lat, lng: list[0].lng })
          m.setZoom(15)
        } else inquadra(m, list, 48, 16)
      }
    }
    // pin vicini (meno di 28px) in un pallino col numero; il pin scelto resta sempre da solo
    const proiezione = m.getProjection()
    const zoom = m.getZoom()
    const punti = cluster && proiezione && zoom != null ? 2 ** zoom : 0
    const groups: { pins: MapPin[]; x: number; y: number }[] = []
    for (const p of list) {
      const w = punti ? proiezione!.fromLatLngToPoint({ lat: p.lat, lng: p.lng }) : null
      const x = w ? w.x * punti : 0
      const y = w ? w.y * punti : 0
      const g = w && p.id !== selectedIdRef.current ? groups.find((q) => q.pins[0].id !== selectedIdRef.current && Math.hypot(q.x - x, q.y - y) < CLUSTER_PX) : undefined
      if (g) {
        g.pins.push(p)
        g.x += (x - g.x) / g.pins.length
        g.y += (y - g.y) / g.pins.length
      } else groups.push({ pins: [p], x, y })
    }
    zoomDisegnato.current = punti ? (zoom ?? -1) : -1
    // Cosa deve esserci ora, con una chiave che cambia solo se cambia ciò che si vede: i pin uguali a prima restano
    // dove sono (zoomando non lampeggiano), si aggiungono solo i nuovi e poi si tolgono quelli che non servono più.
    const voci: { chiave: string; crea: () => Pin }[] = []
    for (const g of groups) {
      if (g.pins.length > 1) {
        const ids = g.pins.map((p) => p.id)
        const at = proiezione!.fromPointToLatLng(new google.maps.Point(g.x / punti, g.y / punti))
        if (!at) continue
        voci.push({
          chiave: `c:${ids.join(',')}:${at.lat().toFixed(6)},${at.lng().toFixed(6)}`,
          crea: () => {
            const pin = creaPin(m, { lat: at.lat(), lng: at.lng(), contenuto: clusterElement(ids.length), titolo: ids.length === 1 ? t('1 luogo qui') : t('{n} luoghi qui', { n: ids.length }), cliccabile: true })
            pin.addListener('click', () => onClusterRef.current?.(ids))
            return pin
          },
        })
        continue
      }
      const p = g.pins[0]
      const scelto = p.id === selectedIdRef.current
      voci.push({
        chiave: `p:${p.id}:${p.symbol ?? ''}:${p.name}:${p.lat},${p.lng}:${scelto}`,
        crea: () => {
          const pin = creaPin(m, { lat: p.lat, lng: p.lng, contenuto: faPinElement(p, scelto), titolo: p.name, cliccabile: true, z: scelto ? 10 : undefined })
          pin.addListener('click', () => onSelectRef.current(p.id))
          return pin
        },
      })
    }
    const volute = new Set(voci.map((v) => v.chiave))
    for (const v of voci) if (!markers.current.has(v.chiave)) markers.current.set(v.chiave, v.crea())
    for (const [chiave, mk] of markers.current) {
      if (volute.has(chiave)) continue
      togliPin(mk)
      markers.current.delete(chiave)
    }
  }

  // ridisegna i pin quando cambiano o si sceglie un luogo
  useEffect(() => {
    placePins()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins, selectedId])

  return <Riquadro stato={stato} className="fa-mapgl" label={t('Mappa dei luoghi')} boxRef={el} />
}

// ---------- mappa del giorno ----------

export interface DayMapStop {
  id: string
  n: number
  /** Stato della tappa per il colore del pin (mock Fa-09): fatta, saltata, in corso, dopo. */
  state?: 'done' | 'skip' | 'now' | 'next'
  name: string
  lat: number
  lng: number
}

export interface DayMapLine {
  id: string
  coords: [number, number][] // [lng, lat]
  dashed: boolean
  color: string
}

export interface DayMapEnd {
  id: string
  name: string
  lat: number
  lng: number
}

const STOP_COLOR = '#3d86ff'

/** Le linee di una giornata: un bordo chiaro sotto tutte (le tiene leggibili sulla mappa chiara, scura e satellitare), poi il colore, tratteggiato o pieno. */
function disegnaLinee(m: google.maps.Map, lines: DayMapLine[]): google.maps.Polyline[] {
  const out: google.maps.Polyline[] = []
  for (const l of lines) {
    const path = l.coords.map(([lng, lat]) => ({ lat, lng }))
    out.push(new google.maps.Polyline({ map: m, path, clickable: false, strokeColor: '#ffffff', strokeOpacity: 0.92, strokeWeight: 8.5, zIndex: 1 }))
    out.push(
      l.dashed
        ? new google.maps.Polyline({
            map: m,
            path,
            clickable: false,
            strokeOpacity: 0,
            zIndex: 2,
            icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: l.color, strokeWeight: 4, scale: 4 }, offset: '0', repeat: '14px' }],
          })
        : new google.maps.Polyline({ map: m, path, clickable: false, strokeColor: l.color, strokeOpacity: 1, strokeWeight: 4.5, zIndex: 2 }),
    )
  }
  return out
}

/** Pin numerato: il cerchio è 28 px, l'area da toccare 44 px. Chi lo tocca è il marcatore di Google (che distingue da solo un tocco da un trascinamento). */
function numberElement(stop: DayMapStop): HTMLElement {
  const hit = document.createElement('div')
  hit.className = 'jp-hit'
  hit.dataset.stopId = stop.id
  const dot = document.createElement('div')
  dot.className = 'jp-num'
  if (stop.state) hit.dataset.state = stop.state
  else dot.style.background = STOP_COLOR
  dot.textContent = String(stop.n)
  hit.appendChild(dot)
  return hit
}

function endElement(): HTMLElement {
  const el = document.createElement('div')
  el.className = 'jp-end'
  return el
}

export interface DayMapProps {
  stops: DayMapStop[]
  lines: DayMapLine[]
  ends: DayMapEnd[]
  center: { lat: number; lng: number }
  /** Tappa selezionata (ingrandita sulla mappa). */
  selectedId?: string | null
  /** Tocco su un pin. */
  onSelect?: (stopId: string) => void
  /** Comandi per i pulsanti della pagina: «La mia posizione». */
  apiRef?: MutableRefObject<{ locate: () => void } | null>
}

/** Mappa di una giornata: pin numerati nell'ordine delle tappe, linee tra le tappe e partenze/arrivi dei mezzi. */
export function DayMapView({ stops, lines, ends, center, selectedId, onSelect, apiRef }: DayMapProps) {
  const stato = useGoogleMaps()
  const tema = useTemaMappa()
  const [tipo] = useTipoMappa()
  const el = useRef<HTMLDivElement | null>(null)
  const map = useRef<google.maps.Map | null>(null)
  const markers = useRef<Pin[]>([])
  const stopMarkers = useRef<Map<string, Pin>>(new Map())
  const polilinee = useRef<google.maps.Polyline[]>([])
  const vista = useRef<Vista | null>(null)
  const linesRef = useRef(lines)
  linesRef.current = lines
  const pointsRef = useRef({ stops, ends })
  pointsRef.current = { stops, ends }
  const fitted = useRef('')
  const selectRef = useRef(onSelect)
  selectRef.current = onSelect
  const selectedRef = useRef(selectedId)
  selectedRef.current = selectedId
  const tipoRef = useRef(tipo)
  tipoRef.current = tipo

  function markSelected() {
    for (const [id, pin] of stopMarkers.current) {
      const hit = (pin.content as HTMLElement | null)?.querySelector<HTMLElement>('.jp-hit')
      if (hit) hit.dataset.selected = String(id === selectedRef.current)
    }
  }

  function drawPoints() {
    const m = map.current
    if (!m) return
    for (const mk of markers.current) togliPin(mk)
    markers.current = []
    stopMarkers.current.clear()
    const { stops: s, ends: e } = pointsRef.current
    for (const end of e) markers.current.push(creaPin(m, { lat: end.lat, lng: end.lng, contenuto: endElement(), titolo: end.name }))
    for (const stop of s) {
      const pin = creaPin(m, { lat: stop.lat, lng: stop.lng, contenuto: numberElement(stop), titolo: t('Tappa {n}: {name}', { n: stop.n, name: stop.name }), cliccabile: true, z: 5 })
      pin.addListener('click', () => selectRef.current?.(stop.id))
      markers.current.push(pin)
      stopMarkers.current.set(stop.id, pin)
    }
    markSelected()
    // inquadra tutto solo quando cambia l'insieme dei punti (non quando arrivano i percorsi)
    const key = [...s.map((x) => x.id), ...e.map((x) => x.id)].join(',')
    const all = [...s, ...e]
    if (key !== fitted.current && all.length > 0) {
      fitted.current = key
      if (all.length === 1) {
        m.setCenter({ lat: all[0].lat, lng: all[0].lng })
        m.setZoom(15)
      } else inquadra(m, all, 44, 16)
    }
  }

  // linee in WebGL dentro la mappa (ferme mentre si trascina); finché non sono pronte, o se WebGL manca, le Polyline
  const linee = useRef<Linee | null>(null)

  function drawLines() {
    const m = map.current
    if (!m) return
    if (linee.current) return linee.current.aggiorna(linesRef.current)
    for (const p of polilinee.current) p.setMap(null)
    polilinee.current = disegnaLinee(m, linesRef.current)
  }

  useEffect(() => {
    if (stato !== 'pronta' || !el.current) return
    const box = el.current
    const m = creaMappa(box, { center: vista.current?.center ?? center, zoom: vista.current?.zoom ?? 12, tema, tipo: tipoRef.current, zoomControl: true })
    map.current = m
    // «La mia posizione» dal pulsante della pagina
    const posizione = creaPosizione(m)
    if (apiRef) apiRef.current = { locate: () => posizione.vai() }
    drawPoints()
    drawLines()
    let vivo = true
    import('./lineeMappa').then(
      ({ creaLinee }) => {
        if (!vivo || map.current !== m) return
        try {
          linee.current = creaLinee(m, linesRef.current)
          for (const p of polilinee.current) p.setMap(null)
          polilinee.current = []
        } catch {
          linee.current = null // restano le Polyline
        }
      },
      () => undefined,
    )
    return () => {
      vivo = false
      vista.current = leggiVista(m)
      posizione.rimuovi()
      for (const mk of markers.current) togliPin(mk)
      markers.current = []
      stopMarkers.current.clear()
      for (const p of polilinee.current) p.setMap(null)
      polilinee.current = []
      linee.current?.rimuovi()
      linee.current = null
      google.maps.event.clearInstanceListeners(m)
      map.current = null
      box.replaceChildren()
      if (apiRef) apiRef.current = null
    }
    // la mappa si crea una volta sola per tema
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stato, tema])

  useEffect(() => {
    map.current?.setMapTypeId(tipo === 'satellite' ? 'hybrid' : 'roadmap')
  }, [tipo])

  useEffect(() => {
    drawPoints()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, ends])

  useEffect(() => {
    drawLines()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines])

  useEffect(markSelected, [selectedId])

  return <Riquadro stato={stato} label={t('Mappa della giornata')} boxRef={el} />
}
