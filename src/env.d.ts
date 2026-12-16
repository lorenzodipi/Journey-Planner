/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_ANON_KEY?: string
  /** Chiave «Faraway app» di Google Maps (pubblica per progettazione, limitata per sito e per API). */
  readonly VITE_GOOGLE_MAPS_KEY?: string
  /** Chiavi della mappa nativa dell'app (src/lib/mappaNativa.ts): solo nella build dell'app. */
  readonly VITE_GOOGLE_MAPS_ANDROID_KEY?: string
  readonly VITE_GOOGLE_MAPS_IOS_KEY?: string
  /** ID mappa (vettoriale) della console Google: serve per i pin e per lo scuro. */
  readonly VITE_GOOGLE_MAP_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare const __BUILD_TIME__: string
/** true nella build per l'app Android/iOS (vite build --mode native) */
declare const __NATIVE__: boolean
