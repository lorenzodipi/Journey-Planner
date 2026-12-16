// Google Maps JavaScript API: l'unico punto da cui si carica e si crea una mappa.
// Regole (docs/linee-guida/02-regole-generali, «Google Maps»): la chiave dell'app è pubblica per progettazione ma limitata per sito
// e per API; la mappa serve la rete (niente tile salvati sul telefono: i termini di Google non lo permettono); senza chiave, senza rete
// o con la chiave rifiutata al posto della mappa compare un messaggio e il resto dell'app funziona uguale.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { LINGUA, t } from '../i18n'
import { showToast } from '../state/toast'

const CHIAVE = (import.meta.env.VITE_GOOGLE_MAPS_KEY ?? '').trim()
/** ID mappa vettoriale della console Google («Faraway mappa»): non è un segreto. Serve per i pin avanzati e per il tema scuro. */
export const MAP_ID = (import.meta.env.VITE_GOOGLE_MAP_ID ?? '').trim() || '99c6bc504ae102642e82fb50'

export type StatoMappa = 'carico' | 'pronta' | 'senza-chiave' | 'offline' | 'errore'

const EVENTO_RIFIUTO = 'jp-google-maps-rifiutata'
interface FinestraGoogle extends Window {
  __jpGoogleMaps?: () => void
  gm_authFailure?: () => void
}

let rifiutata = false
let caricamento: Promise<void> | null = null

function pronta(): boolean {
  return typeof google !== 'undefined' && Boolean(google.maps?.Map) && Boolean(google.maps?.marker?.AdvancedMarkerElement)
}

async function aggiungiLibrerie(): Promise<void> {
  await google.maps.importLibrary('maps')
  await google.maps.importLibrary('marker')
}

/** Carica lo script di Google una sola volta; se non riesce si può riprovare. */
export function caricaGoogleMaps(): Promise<void> {
  if (!CHIAVE) return Promise.reject(new Error('senza-chiave'))
  if (pronta()) return Promise.resolve()
  caricamento ??= new Promise<void>((resolve, reject) => {
    const w = window as FinestraGoogle
    // Google chiama questa funzione se la chiave è sbagliata o il sito non è tra quelli permessi
    w.gm_authFailure = () => {
      rifiutata = true
      window.dispatchEvent(new Event(EVENTO_RIFIUTO))
    }
    w.__jpGoogleMaps = () => resolve()
    const s = document.createElement('script')
    s.async = true
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(CHIAVE)}&v=quarterly&loading=async&language=${LINGUA}&callback=__jpGoogleMaps`
    s.onerror = () => {
      s.remove()
      reject(new Error('rete'))
    }
    document.head.appendChild(s)
  })
    .then(aggiungiLibrerie)
    .catch((e) => {
      caricamento = null
      throw e
    })
  return caricamento
}

/** Stato di Google Maps per i componenti: li fa ripartire da soli quando torna la rete. */
export function useGoogleMaps(): StatoMappa {
  const [stato, setStato] = useState<StatoMappa>(() => (!CHIAVE ? 'senza-chiave' : rifiutata ? 'errore' : pronta() ? 'pronta' : 'carico'))
  useEffect(() => {
    if (!CHIAVE) return setStato('senza-chiave')
    if (rifiutata) return setStato('errore')
    let vivo = true
    const prova = () => {
      if (pronta()) return setStato('pronta')
      if (navigator.onLine === false) return setStato('offline')
      setStato('carico')
      caricaGoogleMaps().then(
        () => vivo && setStato(rifiutata ? 'errore' : 'pronta'),
        () => vivo && setStato(navigator.onLine === false ? 'offline' : 'errore'),
      )
    }
    const rifiuto = () => vivo && setStato('errore')
    prova()
    window.addEventListener('online', prova)
    window.addEventListener(EVENTO_RIFIUTO, rifiuto)
    return () => {
      vivo = false
      window.removeEventListener('online', prova)
      window.removeEventListener(EVENTO_RIFIUTO, rifiuto)
    }
  }, [])
  return stato
}

/** Il messaggio al posto della mappa quando non c'è (la rotellina mentre si carica la mostra chi chiama). */
export function messaggioMappa(stato: StatoMappa): string {
  if (stato === 'senza-chiave') return t('La mappa non è disponibile in questa versione dell’app.')
  if (stato === 'offline') return t('Per vedere la mappa serve la connessione.')
  return t('Non riesco a caricare la mappa. Riprova tra poco.')
}

// ---------- tema e tipo di mappa ----------

/** Il tema scelto per l'app (chiaro o scuro): la mappa di Google si sceglie alla creazione, quindi si ricrea quando cambia. */
export function useTemaMappa(): 'light' | 'dark' {
  return useSyncExternalStore(
    (cb) => {
      const obs = new MutationObserver(cb)
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
      return () => obs.disconnect()
    },
    () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'),
    () => 'light',
  )
}

export type TipoMappa = 'mappa' | 'satellite'
const CHIAVE_TIPO = 'jp.mapStyle'
const ascoltatori = new Set<() => void>()

function leggiTipo(): TipoMappa {
  try {
    return localStorage.getItem(CHIAVE_TIPO) === 'satellite' ? 'satellite' : 'mappa'
  } catch {
    return 'mappa'
  }
}

let tipoCorrente: TipoMappa = leggiTipo()

/** Mappa stradale o satellitare: una comodità del singolo utente, uguale in tutte le mappe e salvata sul telefono. */
export function useTipoMappa(): [TipoMappa, () => void] {
  const tipo = useSyncExternalStore(
    (cb) => {
      ascoltatori.add(cb)
      return () => void ascoltatori.delete(cb)
    },
    () => tipoCorrente,
    () => 'mappa' as TipoMappa,
  )
  return [
    tipo,
    () => {
      tipoCorrente = tipoCorrente === 'satellite' ? 'mappa' : 'satellite'
      try {
        localStorage.setItem(CHIAVE_TIPO, tipoCorrente)
      } catch {
        /* vale finché la pagina resta aperta */
      }
      ascoltatori.forEach((l) => l())
    },
  ]
}

// ---------- creazione e utilità ----------

export interface OpzioniMappa {
  center: { lat: number; lng: number }
  zoom: number
  tema: 'light' | 'dark'
  tipo: TipoMappa
  /** `false`: mappa solo da guardare (niente gesti né tastiera). */
  interattiva?: boolean
  /** I pulsanti + e − di Google. */
  zoomControl?: boolean
}

export function creaMappa(el: HTMLElement, o: OpzioniMappa): google.maps.Map {
  const interattiva = o.interattiva !== false
  return new google.maps.Map(el, {
    center: o.center,
    zoom: o.zoom,
    maxZoom: 19,
    mapId: MAP_ID,
    colorScheme: o.tema === 'dark' ? 'DARK' : 'LIGHT',
    mapTypeId: o.tipo === 'satellite' ? 'hybrid' : 'roadmap',
    disableDefaultUI: true,
    zoomControl: interattiva && Boolean(o.zoomControl),
    // a sinistra: a destra stanno i pulsanti della pagina (posizione, schermo intero, satellite)
    zoomControlOptions: { position: google.maps.ControlPosition.LEFT_CENTER },
    clickableIcons: false,
    gestureHandling: interattiva ? 'greedy' : 'none',
    keyboardShortcuts: interattiva,
    // come prima: la mappa non si ruota né si inclina
    headingInteractionEnabled: false,
    tiltInteractionEnabled: false,
  })
}

/** Inquadra i punti senza avvicinarsi oltre `maxZoom` (Google non ha un limite solo per questa chiamata). */
export function inquadra(m: google.maps.Map, punti: { lat: number; lng: number }[], padding: number, maxZoom: number): void {
  const b = new google.maps.LatLngBounds()
  for (const p of punti) b.extend(p)
  m.setOptions({ maxZoom })
  m.fitBounds(b, padding)
  google.maps.event.addListenerOnce(m, 'idle', () => m.setOptions({ maxZoom: 19 }))
}

/** Un pin da mettere sulla mappa: `contenuto` è centrato sul punto. */
export function creaPin(m: google.maps.Map, o: { lat: number; lng: number; contenuto: HTMLElement; titolo?: string; cliccabile?: boolean; z?: number }): google.maps.marker.AdvancedMarkerElement {
  // i marcatori di Google ancorano il fondo del contenuto al punto: lo si centra
  const guscio = document.createElement('div')
  guscio.style.transform = 'translate(0, 50%)'
  guscio.appendChild(o.contenuto)
  return new google.maps.marker.AdvancedMarkerElement({
    map: m,
    position: { lat: o.lat, lng: o.lng },
    content: guscio,
    title: o.titolo,
    gmpClickable: o.cliccabile ?? false,
    zIndex: o.z,
  })
}

export function togliPin(pin: google.maps.marker.AdvancedMarkerElement | undefined | null): void {
  if (pin) pin.map = null
}

const NIENTE_POSIZIONE = () => t('Non riesco a trovare dove sei. Controlla che la posizione sia attiva e riprova.')

/** L'avviso quando «La mia posizione» non riesce (anche per la mappa nativa dell'app). */
export function avvisoPosizione(e?: GeolocationPositionError): string {
  return e?.code === 1 ? t('Per mostrare dove sei serve il permesso della posizione: attivalo nelle impostazioni del telefono per Faraway.') : NIENTE_POSIZIONE()
}

/** «La mia posizione»: un punto blu sulla mappa e la mappa che si sposta lì. Senza permesso o segnale lo dice con un avviso. */
export function creaPosizione(m: google.maps.Map) {
  let punto: google.maps.marker.AdvancedMarkerElement | null = null
  let cerchio: google.maps.Circle | null = null
  return {
    vai(prima?: () => void) {
      if (!navigator.geolocation) return showToast(NIENTE_POSIZIONE())
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const c = { lat: pos.coords.latitude, lng: pos.coords.longitude }
          if (!punto) {
            const dot = document.createElement('div')
            dot.className = 'jp-me'
            punto = creaPin(m, { ...c, contenuto: dot, titolo: t('La mia posizione') })
          } else punto.position = c
          if (cerchio) cerchio.setOptions({ center: c, radius: pos.coords.accuracy })
          else cerchio = new google.maps.Circle({ map: m, center: c, radius: pos.coords.accuracy, strokeWeight: 0, fillColor: '#3d86ff', fillOpacity: 0.14, clickable: false })
          prima?.()
          m.panTo(c)
          if ((m.getZoom() ?? 0) < 15) m.setZoom(15)
        },
        (e) => showToast(avvisoPosizione(e)),
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
      )
    },
    rimuovi() {
      togliPin(punto)
      punto = null
      cerchio?.setMap(null)
      cerchio = null
    },
  }
}
