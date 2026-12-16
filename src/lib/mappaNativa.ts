// Mappa nativa dell'app (plugin @capacitor/google-maps, Maps SDK per Android e iOS: gratis senza limiti di caricamenti).
// Si usa solo nell'app installata e solo se la build ha la chiave della sua piattaforma (variabili GOOGLE_MAPS_ANDROID_KEY e
// GOOGLE_MAPS_IOS_KEY su GitHub): senza, e sul sito, resta la mappa di Google Maps JavaScript (src/lib/googleMaps.ts).
// Il riepilogo di fine viaggio («Le città del viaggio», MappaCitta) usa sempre quella JavaScript: lì i pin si disegnano
// sopra la mappa e serve la proiezione, che il plugin non dà.
import { Capacitor } from '@capacitor/core'

const CHIAVI = {
  android: (import.meta.env.VITE_GOOGLE_MAPS_ANDROID_KEY ?? '').trim(),
  ios: (import.meta.env.VITE_GOOGLE_MAPS_IOS_KEY ?? '').trim(),
}

/** La chiave della mappa nativa per questo telefono, o '' (sito, o build senza chiave). */
export function chiaveMappaNativa(): string {
  if (!__NATIVE__ || !Capacitor.isNativePlatform()) return ''
  const p = Capacitor.getPlatform()
  return p === 'android' ? CHIAVI.android : p === 'ios' ? CHIAVI.ios : ''
}

export const usaMappaNativa = (): boolean => chiaveMappaNativa() !== ''

type MapViewComp = typeof import('../ui/MapView').MapView
type DayMapViewComp = typeof import('../ui/MapView').DayMapView

/** La mappa dei luoghi: nativa nell'app (con la chiave), altrimenti quella del sito. */
export function caricaMapView(): Promise<MapViewComp> {
  return usaMappaNativa() ? import('../ui/MapViewNativo').then((m) => m.MapView) : import('../ui/MapView').then((m) => m.MapView)
}

/** La mappa del giorno: nativa nell'app (con la chiave), altrimenti quella del sito. */
export function caricaDayMapView(): Promise<DayMapViewComp> {
  return usaMappaNativa() ? import('../ui/MapViewNativo').then((m) => m.DayMapView) : import('../ui/MapView').then((m) => m.DayMapView)
}
