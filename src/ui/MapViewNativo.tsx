// Mappa nativa dell'app (Maps SDK per Android e iOS tramite @capacitor/google-maps): stesse proprietà e stessi comandi di
// MapView e DayMapView (src/ui/MapView.tsx), che restano per il sito e per le build senza chiave (src/lib/mappaNativa.ts).
// Cosa cambia rispetto alla mappa del sito (scelta di Lorenzo del 16/12, per non pagare i caricamenti nell'app):
// - i pin sono immagini PNG disegnate dallo stesso CSS (scripts/pin-nativi.mjs), senza animazione quando si sceglie;
// - le linee del giorno sono tutte piene (il plugin non le tratteggia);
// - toccando un pin la mappa lo porta al centro (comportamento di Google, il plugin non lo permette di togliere).
// I gruppi di pin vicini restano i nostri (stesso calcolo di prima, con la proiezione di Mercatore fatta qui).
import { createElement, useEffect, useRef, useState, type MutableRefObject } from 'react'
import { Capacitor } from '@capacitor/core'
import { GoogleMap, LatLngBounds, MapType, type Marker } from '@capacitor/google-maps'
import { Loader } from '../faraway/Loader'
import { avvisoPosizione, messaggioMappa, useTemaMappa, useTipoMappa, type TipoMappa } from '../lib/googleMaps'
import { chiaveMappaNativa } from '../lib/mappaNativa'
import { apriBuco } from '../lib/bucoMappa'
import { showToast } from '../state/toast'
import { t } from '../i18n'
import type { DayMapLine, DayMapProps, MapPin, MapViewProps } from './MapView'
import { daMondo, dentro, mondo } from './mappaNativaCalcoli'

type Stato = 'carico' | 'pronta' | 'offline' | 'errore'
type Punto = { lat: number; lng: number }
interface Vista {
  center: Punto
  zoom: number
}

// ---------- immagini dei pin ----------

/** Riquadri delle immagini in punti (gli stessi di scripts/pin-nativi.mjs). */
const BOX = { pin: 40, pinOn: 52, gruppo: 40, tappa: 48, fine: 24, me: 28 }
const MAX_TAPPA = 60
const ANDROID = Capacitor.getPlatform() === 'android'

/** Un'immagine di risorse-native/mappa centrata sul punto. Le immagini sono a 3x: su Android si passano alla mappa senza
 *  ridimensionarle (il plugin le ridimensiona «a scalini»), su iOS alla misura giusta in punti. */
function icona(nome: string, box: number, tema: 'light' | 'dark' | null): Pick<Marker, 'iconUrl' | 'iconSize' | 'iconAnchor'> {
  const lato = ANDROID ? (box * 3 + 0.01) / (window.devicePixelRatio || 3) : box
  return { iconUrl: `mappa/${nome}${tema ? `-${tema}` : ''}.png`, iconSize: { width: lato, height: lato }, iconAnchor: { x: lato / 2, y: lato / 2 } }
}

const simbolo = (p: MapPin) => (p.symbol ?? 'i-cat-pin-w').replace(/^i-cat-/, '').replace(/-w$/, '')

// ---------- creazione ----------

/** Lo scuro della mappa nativa: lo stile «notte» di Google (sul sito lo fa l'ID mappa con colorScheme DARK). */
const STILE_SCURO = [
  { elementType: 'geometry', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#242f3e' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#746855' }] },
  { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#263c3f' }] },
  { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#6b9a76' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#38414e' }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: '#212a37' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#9ca5b3' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#746855' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#1f2835' }] },
  { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#f3d19c' }] },
  { featureType: 'transit', elementType: 'geometry', stylers: [{ color: '#2f3948' }] },
  { featureType: 'transit.station', elementType: 'labels.text.fill', stylers: [{ color: '#d59563' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#17263c' }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#515c6d' }] },
  { featureType: 'water', elementType: 'labels.text.stroke', stylers: [{ color: '#17263c' }] },
]

let contatore = 0

function creaNativa(el: HTMLElement, o: { center: Punto; zoom: number; tema: 'light' | 'dark'; tipo: TipoMappa }): Promise<GoogleMap> {
  return GoogleMap.create({
    id: `jp-mappa-${++contatore}`,
    element: el,
    apiKey: chiaveMappaNativa(),
    forceCreate: true,
    config: {
      center: o.center,
      zoom: Math.round(o.zoom),
      maxZoom: 19,
      mapTypeId: o.tipo === 'satellite' ? 'hybrid' : 'roadmap',
      ...(o.tema === 'dark' ? { styles: STILE_SCURO } : {}),
    },
  })
}

const tipoNativo = (tipo: TipoMappa) => (tipo === 'satellite' ? MapType.Hybrid : MapType.Normal)

/** Stato della rete per la mappa: senza connessione il messaggio di sempre, e si riprova quando torna. */
function useRete(): [boolean, number] {
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  const [giro, setGiro] = useState(0)
  useEffect(() => {
    const su = () => (setOnline(true), setGiro((g) => g + 1))
    const giu = () => setOnline(false)
    window.addEventListener('online', su)
    window.addEventListener('offline', giu)
    return () => {
      window.removeEventListener('online', su)
      window.removeEventListener('offline', giu)
    }
  }, [])
  return [online, giro]
}

// ---------- pin e linee ----------

interface Voce {
  chiave: string
  marker: Marker
  azione?: () => void
}

/** I pin sulla mappa: aggiunge i nuovi e toglie quelli che non servono più (prima aggiunge, così niente lampeggia). */
class Segnaposti {
  private ids = new Map<string, string>()
  private azioni = new Map<string, () => void>()
  private coda: Promise<void> = Promise.resolve()
  constructor(private m: GoogleMap) {}

  imposta(voci: Voce[]): void {
    this.coda = this.coda
      .then(async () => {
        const volute = new Set(voci.map((v) => v.chiave))
        const nuove = voci.filter((v) => !this.ids.has(v.chiave))
        const via = [...this.ids].filter(([k]) => !volute.has(k))
        if (nuove.length) {
          const ids = await this.m.addMarkers(nuove.map((v) => v.marker))
          nuove.forEach((v, i) => this.ids.set(v.chiave, ids[i]))
        }
        if (via.length) {
          await this.m.removeMarkers(via.map(([, id]) => id))
          for (const [k, id] of via) {
            this.ids.delete(k)
            this.azioni.delete(id)
          }
        }
        for (const v of voci) {
          const id = this.ids.get(v.chiave)
          if (!id) continue
          if (v.azione) this.azioni.set(id, v.azione)
          else this.azioni.delete(id)
        }
      })
      .catch(() => undefined)
  }

  tocco(markerId: string): void {
    this.azioni.get(markerId)?.()
  }
}

// ---------- proiezione e inquadratura ----------

interface Mappa {
  m: GoogleMap
  seg: Segnaposti
  zoom: number
  limiti: LatLngBounds | null
  /** Zoom massimo per l'inquadratura in corso: la mappa nativa non ha un limite solo per `fitBounds`. */
  limite: number | null
}

/** Inquadra i punti senza avvicinarsi oltre `maxZoom` (il limite si applica appena la mappa si ferma). */
function inquadra(r: Mappa, punti: Punto[], padding: number, maxZoom: number): void {
  const lats = punti.map((p) => p.lat)
  const lngs = punti.map((p) => p.lng)
  const sw = { lat: Math.min(...lats), lng: Math.min(...lngs) }
  const ne = { lat: Math.max(...lats), lng: Math.max(...lngs) }
  r.limite = maxZoom
  const px = ANDROID ? Math.round(padding * (window.devicePixelRatio || 1)) : padding
  void r.m.fitBounds(new LatLngBounds({ southwest: sw, northeast: ne, center: { lat: (sw.lat + ne.lat) / 2, lng: (sw.lng + ne.lng) / 2 } }), px).catch(() => undefined)
}

/** Da chiamare quando la mappa si ferma: applica il limite dell'inquadratura. `true` se ha dovuto allontanare. */
function rispettaLimite(r: Mappa, zoom: number): boolean {
  const lim = r.limite
  r.limite = null
  if (lim == null || zoom <= lim) return false
  void r.m.setCamera({ zoom: lim, animate: false }).catch(() => undefined)
  return true
}

/** «La mia posizione»: punto blu, cerchio della precisione e mappa che si sposta lì. */
function creaPosizione(r: () => Mappa | null) {
  let punto: string | null = null
  let cerchio: string | null = null
  return {
    vai(prima?: () => void) {
      if (!navigator.geolocation) return showToast(avvisoPosizione())
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const x = r()
          if (!x) return
          const c = { lat: pos.coords.latitude, lng: pos.coords.longitude }
          try {
            if (punto) await x.m.removeMarkers([punto])
            if (cerchio) await x.m.removeCircles([cerchio])
            ;[punto] = await x.m.addMarkers([{ coordinate: c, ...icona('me', BOX.me, null), zIndex: 20 }])
            ;[cerchio] = await x.m.addCircles([{ center: c, radius: pos.coords.accuracy, strokeWeight: 0, fillColor: '#3d86ff', fillOpacity: 0.14, clickable: false }])
            prima?.()
            await x.m.setCamera({ coordinate: c, zoom: Math.max(x.zoom, 15), animate: true })
          } catch {
            showToast(avvisoPosizione())
          }
        },
        (e) => showToast(avvisoPosizione(e)),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
      )
    },
  }
}

// ---------- riquadro ----------

function Riquadro({ stato, className, label, boxRef }: { stato: Stato; className?: string; label: string; boxRef: MutableRefObject<HTMLElement | null> }) {
  return (
    <div className={`jp-mapa${className ? ` ${className}` : ''}`} role="application" aria-label={label}>
      {createElement('capacitor-google-map', { ref: boxRef, className: 'jp-mapa-g' })}
      {stato === 'pronta' ? null : (
        <p className="fa-m jp-mapa-msg" role="status">
          {stato === 'carico' ? <Loader size={32} label={t('Caricamento della mappa')} /> : messaggioMappa(stato)}
        </p>
      )}
    </div>
  )
}

/** Crea la mappa nativa nel riquadro (di nuovo quando cambia il tema o torna la rete) e la distrugge quando si esce. */
function useMappaNativa(box: MutableRefObject<HTMLElement | null>, centro: Punto, zoomIniziale: number, avvio: (r: Mappa) => Promise<void> | void, fine: () => void): [Stato, MutableRefObject<Mappa | null>, MutableRefObject<Vista | null>] {
  const tema = useTemaMappa()
  const [tipo] = useTipoMappa()
  const [online, giro] = useRete()
  const [stato, setStato] = useState<Stato>(online ? 'carico' : 'offline')
  const rif = useRef<Mappa | null>(null)
  const vista = useRef<Vista | null>(null)
  const tipoRef = useRef(tipo)
  tipoRef.current = tipo
  const avvioRef = useRef(avvio)
  avvioRef.current = avvio
  const fineRef = useRef(fine)
  fineRef.current = fine

  useEffect(() => {
    const el = box.current
    if (!el) return
    if (!online) return setStato('offline')
    setStato('carico')
    let vivo = true
    let chiudiBuco = () => undefined as void
    let creata: GoogleMap | null = null
    creaNativa(el, { center: vista.current?.center ?? centro, zoom: vista.current?.zoom ?? zoomIniziale, tema, tipo: tipoRef.current }).then(
      async (m) => {
        creata = m
        if (!vivo) return void m.destroy().catch(() => undefined)
        const r: Mappa = { m, seg: new Segnaposti(m), zoom: vista.current?.zoom ?? zoomIniziale, limiti: null, limite: null }
        rif.current = r
        // su Android la mappa sta dietro la pagina: buco trasparente e posizione da seguire (bucoMappa.ts)
        chiudiBuco = apriBuco(el, () => (m as unknown as { updateMapBounds: () => void }).updateMapBounds())
        await m.setOnMarkerClickListener((d) => r.seg.tocco(d.markerId))
        await avvioRef.current(r)
        if (vivo) setStato('pronta')
      },
      () => vivo && setStato('errore'),
    )
    return () => {
      vivo = false
      chiudiBuco()
      fineRef.current()
      rif.current = null
      void creata?.destroy().catch(() => undefined)
    }
    // la mappa si crea una volta per tema (e quando torna la rete): pin e linee si ridisegnano da soli
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tema, online, giro])

  // stradale o satellite: la mappa resta com'è
  useEffect(() => {
    void rif.current?.m.setMapType(tipoNativo(tipo)).catch(() => undefined)
  }, [tipo])

  return [stato, rif, vista]
}

// ---------- mappa dei luoghi ----------

const CLUSTER_PX = 28

export function MapView({ pins, center, selectedId, onSelect, cluster, onCluster, apiRef }: MapViewProps) {
  const tema = useTemaMappa()
  const box = useRef<HTMLElement | null>(null)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const pinsRef = useRef(pins)
  pinsRef.current = pins
  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId
  const onClusterRef = useRef(onCluster)
  onClusterRef.current = onCluster
  const temaRef = useRef(tema)
  temaRef.current = tema
  const fitted = useRef('')
  // la persona ha già spostato o zoomato la mappa: cambiando i pin l'inquadratura non si rifà da sola
  const mossa = useRef(false)

  const [stato, rif, vista] = useMappaNativa(
    box,
    center,
    11,
    async (r) => {
      fitted.current = ''
      const posizione = creaPosizione(() => rif.current)
      await r.m.setOnMapClickListener(() => onSelectRef.current(null))
      await r.m.setOnCameraMoveStartedListener((d) => {
        if (d.isGesture) mossa.current = true
      })
      await r.m.setOnCameraIdleListener((d) => {
        r.zoom = d.zoom
        r.limiti = d.bounds
        vista.current = { center: { lat: d.latitude, lng: d.longitude }, zoom: d.zoom }
        if (rispettaLimite(r, d.zoom)) return
        if (cluster) placePins()
      })
      if (apiRef) {
        apiRef.current = {
          locate: () => {
            mossa.current = true
            posizione.vai()
          },
          flyTo: (id) => {
            const p = pinsRef.current.find((x) => x.id === id)
            if (!p) return
            mossa.current = true
            void r.m.setCamera({ coordinate: { lat: p.lat, lng: p.lng }, zoom: Math.max(r.zoom, 15), animate: true }).catch(() => undefined)
          },
          zoomTo: (ids) => {
            const list = pinsRef.current.filter((x) => ids.includes(x.id))
            if (list.length === 0) return
            mossa.current = true
            if (list.length === 1 || list.every((x) => x.lat === list[0].lat && x.lng === list[0].lng))
              void r.m.setCamera({ coordinate: { lat: list[0].lat, lng: list[0].lng }, zoom: Math.min(19, r.zoom + 3), animate: true }).catch(() => undefined)
            else inquadra(r, list, 72, 19)
          },
        }
      }
      placePins()
    },
    () => {
      if (apiRef) apiRef.current = null
    },
  )

  function placePins() {
    const r = rif.current
    if (!r) return
    const list = pinsRef.current
    const tm = temaRef.current
    // inquadra tutto solo se cambia l'insieme dei pin e la persona non ha ancora mosso la mappa (o nessun pin è in vista)
    const key = list.map((p) => p.id).join(',')
    if (key !== fitted.current && list.length > 0) {
      fitted.current = key
      const inVista = mossa.current && r.limiti != null && list.some((p) => dentro(r.limiti!, p))
      if (!inVista) {
        if (list.length === 1) void r.m.setCamera({ coordinate: { lat: list[0].lat, lng: list[0].lng }, zoom: 15 }).catch(() => undefined)
        else inquadra(r, list, 48, 16)
      }
    }
    // pin vicini (meno di 28 px) in un pallino col numero; il pin scelto resta sempre da solo
    const sel = selectedIdRef.current
    const groups: { pins: MapPin[]; x: number; y: number }[] = []
    for (const p of list) {
      const w = cluster ? mondo(p, r.zoom) : null
      const g = w && p.id !== sel ? groups.find((q) => q.pins[0].id !== sel && Math.hypot(q.x - w.x, q.y - w.y) < CLUSTER_PX) : undefined
      if (g && w) {
        g.pins.push(p)
        g.x += (w.x - g.x) / g.pins.length
        g.y += (w.y - g.y) / g.pins.length
      } else groups.push({ pins: [p], x: w?.x ?? 0, y: w?.y ?? 0 })
    }
    const voci: Voce[] = groups.map((g) => {
      if (g.pins.length > 1) {
        const ids = g.pins.map((p) => p.id)
        const at = daMondo(g.x, g.y, r.zoom)
        const n = ids.length > 99 ? 'molti' : String(ids.length)
        return { chiave: `c:${ids.join(',')}:${n}:${tm}:${at.lat.toFixed(6)},${at.lng.toFixed(6)}`, marker: { coordinate: at, ...icona(`gruppo-${n}`, BOX.gruppo, tm), zIndex: 3 }, azione: () => onClusterRef.current?.(ids) }
      }
      const p = g.pins[0]
      const on = p.id === sel
      return {
        chiave: `p:${p.id}:${simbolo(p)}:${on}:${tm}:${p.lat},${p.lng}`,
        marker: { coordinate: { lat: p.lat, lng: p.lng }, ...icona(`pin-${simbolo(p)}${on ? '-on' : ''}`, on ? BOX.pinOn : BOX.pin, tm), zIndex: on ? 10 : 2 },
        azione: () => onSelectRef.current(p.id),
      }
    })
    r.seg.imposta(voci)
  }

  // ridisegna i pin quando cambiano o si sceglie un luogo
  useEffect(() => {
    placePins()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins, selectedId])

  return <Riquadro stato={stato} className="fa-mapgl" label={t('Mappa dei luoghi')} boxRef={box} />
}

// ---------- mappa del giorno ----------

/** Le linee di una giornata: un bordo chiaro sotto tutte, poi il colore (tutte piene: il plugin non tratteggia). */
function polilinee(lines: DayMapLine[]) {
  const out = []
  for (const l of lines) {
    const path = l.coords.map(([lng, lat]) => ({ lat, lng }))
    out.push({ path, strokeColor: '#ffffff', strokeOpacity: 0.92, strokeWeight: 8.5, zIndex: 1, clickable: false })
    out.push({ path, strokeColor: l.color, strokeOpacity: 1, strokeWeight: l.dashed ? 4 : 4.5, zIndex: 2, clickable: false })
  }
  return out
}

export function DayMapView({ stops, lines, ends, center, selectedId, onSelect, apiRef }: DayMapProps) {
  const tema = useTemaMappa()
  const box = useRef<HTMLElement | null>(null)
  const pointsRef = useRef({ stops, ends })
  pointsRef.current = { stops, ends }
  const linesRef = useRef(lines)
  linesRef.current = lines
  const selectRef = useRef(onSelect)
  selectRef.current = onSelect
  const selectedRef = useRef(selectedId)
  selectedRef.current = selectedId
  const temaRef = useRef(tema)
  temaRef.current = tema
  const fitted = useRef('')
  const linee = useRef<string[]>([])
  const codaLinee = useRef<Promise<void>>(Promise.resolve())

  const [stato, rif, vista] = useMappaNativa(
    box,
    center,
    12,
    async (r) => {
      fitted.current = ''
      linee.current = []
      const posizione = creaPosizione(() => rif.current)
      if (apiRef) apiRef.current = { locate: () => posizione.vai() }
      await r.m.setOnCameraIdleListener((d) => {
        r.zoom = d.zoom
        r.limiti = d.bounds
        vista.current = { center: { lat: d.latitude, lng: d.longitude }, zoom: d.zoom }
        rispettaLimite(r, d.zoom)
      })
      drawPoints()
      drawLines()
    },
    () => {
      if (apiRef) apiRef.current = null
    },
  )

  function drawPoints() {
    const r = rif.current
    if (!r) return
    const { stops: s, ends: e } = pointsRef.current
    const tm = temaRef.current
    const sel = selectedRef.current
    const voci: Voce[] = []
    for (const end of e) voci.push({ chiave: `e:${end.id}:${end.lat},${end.lng}`, marker: { coordinate: { lat: end.lat, lng: end.lng }, ...icona('fine', BOX.fine, null), zIndex: 3 } })
    for (const stop of s) {
      const nome = stop.n <= MAX_TAPPA ? `tappa-${stop.n}-${stop.state ?? 'none'}` : 'pin-pin'
      const box = stop.n <= MAX_TAPPA ? BOX.tappa : BOX.pin
      voci.push({
        chiave: `s:${stop.id}:${nome}:${tm}:${stop.lat},${stop.lng}`,
        marker: { coordinate: { lat: stop.lat, lng: stop.lng }, ...icona(nome, box, tm), zIndex: 5 },
        azione: () => selectRef.current?.(stop.id),
      })
      // la tappa scelta: un alone sotto (sul sito la tappa si ingrandisce)
      if (stop.id === sel) voci.push({ chiave: `a:${stop.id}:${tm}:${stop.lat},${stop.lng}`, marker: { coordinate: { lat: stop.lat, lng: stop.lng }, ...icona('tappa-alone', BOX.tappa, tm), zIndex: 4 } })
    }
    r.seg.imposta(voci)
    // inquadra tutto solo quando cambia l'insieme dei punti (non quando arrivano i percorsi)
    const key = [...s.map((x) => x.id), ...e.map((x) => x.id)].join(',')
    const all = [...s, ...e]
    if (key !== fitted.current && all.length > 0) {
      fitted.current = key
      if (all.length === 1) void r.m.setCamera({ coordinate: { lat: all[0].lat, lng: all[0].lng }, zoom: 15 }).catch(() => undefined)
      else inquadra(r, all, 44, 16)
    }
  }

  function drawLines() {
    const r = rif.current
    if (!r) return
    const nuove = polilinee(linesRef.current)
    codaLinee.current = codaLinee.current
      .then(async () => {
        if (linee.current.length) await r.m.removePolylines(linee.current)
        linee.current = nuove.length ? await r.m.addPolylines(nuove) : []
      })
      .catch(() => undefined)
  }

  useEffect(() => {
    drawPoints()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stops, ends, selectedId])

  useEffect(() => {
    drawLines()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines])

  return <Riquadro stato={stato} label={t('Mappa della giornata')} boxRef={box} />
}
