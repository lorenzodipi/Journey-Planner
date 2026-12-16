import { defineConfig } from 'vitest/config'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { cpSync } from 'node:fs'
import { join } from 'node:path'

// Percorso del sito sul web. GitHub Pages lo serve sotto /Journey-Planner/ (valore di riserva);
// su un dominio proprio (Cloudflare) sta alla radice: si imposta la variabile VITE_BASE = / nella build.
const webBase = process.env.VITE_BASE?.trim() || '/Journey-Planner/'

// `vite build --mode native` prepara i file per l'app Android/iOS (Capacitor):
// percorsi relativi, nessun service worker (i file stanno già dentro l'app).
export default defineConfig(({ mode }) => {
  const native = mode === 'native'
  const base = native ? './' : webBase
  return {
  base,
  // data di costruzione: in Impostazioni si vede quale versione sta girando sul telefono
  define: {
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    __NATIVE__: JSON.stringify(native),
  },
  plugins: [
    tailwindcss(),
    // solo nell'app: le immagini dei pin della mappa nativa (scripts/pin-nativi.mjs), lette dal plugin dalla cartella dell'app
    native && {
      name: 'pin-mappa-nativa',
      writeBundle(o: { dir?: string }) {
        if (o.dir) cpSync(join(import.meta.dirname, 'risorse-native', 'mappa'), join(o.dir, 'mappa'), { recursive: true })
      },
    },
    VitePWA({
      // nell'app nativa il modulo virtual:pwa-register resta, ma non fa nulla
      disable: native,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'favicon-64.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'Faraway',
        short_name: 'Faraway',
        description: 'Il tuo planner di viaggio, sempre in tasca.',
        lang: 'it',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FAF6EE',
        theme_color: '#FAF6EE',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // le tessere di mappa già viste restano disponibili offline (nessun download in blocco)
        runtimeCaching: [
          // le copertine dei paesi già viste (Tutti i viaggi) restano disponibili offline, senza scaricarle tutte
          {
            urlPattern: ({ url }) => /\/assets\/[A-Z]{2}-[^/]*\.webp$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'copertine-paesi',
              expiration: { maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  oxc: { jsx: { runtime: 'automatic', importSource: 'react' } },
  build: { target: 'es2022' },
  test: { environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'] },
  }
})
