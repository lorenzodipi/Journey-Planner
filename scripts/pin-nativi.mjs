// Immagini dei pin per la mappa nativa dell'app (plugin @capacitor/google-maps: accetta solo PNG, niente SVG né HTML).
// Si disegnano con il CSS vero dell'app (stessi colori, bordi e ombre della mappa del sito), in chiaro e scuro, a 3x.
// Uscita: risorse-native/mappa/*.png, copiate solo nella build dell'app (vite.config.ts, modalità native).
// Si rilancia quando cambiano i pin, le icone delle categorie o i colori: `node scripts/pin-nativi.mjs`.
// Serve Playwright con Chromium (in locale; nei workflow no: le immagini sono già nella repo).
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Playwright può essere installato a parte (non è una dipendenza dell'app)
const { chromium } = createRequire(import.meta.url)('playwright')
// PNG a tavolozza: da ~7 KB a ~1,7 KB l'una, senza differenze visibili
const sharp = createRequire(import.meta.url)('sharp')
const radice = join(dirname(fileURLToPath(import.meta.url)), '..')
const uscita = join(radice, 'risorse-native', 'mappa')
const leggi = (p) => readFileSync(join(radice, p), 'utf8')

// le stesse misure di src/ui/mappaNativaPin.ts (riquadro dell'immagine in punti, il punto della mappa al centro)
const BOX = { pin: 40, pinOn: 52, gruppo: 40, tappa: 48 }
const MAX_TAPPA = 60
const STATI = ['none', 'done', 'skip', 'next', 'now']

const sprite = JSON.parse(leggi('src/ui/spriteData.ts').match(/export const SPRITE = ("(?:[^"\\]|\\.)*")/)[1])
const simboli = [...new Set([...sprite.matchAll(/id="i-cat-([a-z-]+)-w"/g)].map((m) => m[1]))]
// il CSS vero: token del tema, pin dei luoghi (app.css), tappe e punti (styles.css). Le righe di Tailwind si ignorano.
const css = ['src/faraway/faraway.css', 'src/faraway/app.css', 'src/styles.css'].map((p) => leggi(p).replace(/@(import|plugin|source|theme|custom-variant)[^;]*;/g, '')).join('\n')

function voci() {
  const v = []
  for (const s of simboli) {
    v.push({ nome: `pin-${s}`, box: BOX.pin, html: `<div class="fa-pin"><svg viewBox="0 0 24 24"><use href="#i-cat-${s}-w"/></svg></div>` })
    v.push({ nome: `pin-${s}-on`, box: BOX.pinOn, html: `<div class="fa-pin on"><svg viewBox="0 0 24 24"><use href="#i-cat-${s}-w"/></svg></div>` })
  }
  for (let n = 2; n <= 100; n++) v.push({ nome: `gruppo-${n === 100 ? 'molti' : n}`, box: BOX.gruppo, html: `<div class="fa-pinclu">${n === 100 ? '99+' : n}</div>` })
  for (const st of STATI)
    for (let n = 1; n <= MAX_TAPPA; n++)
      v.push({ nome: `tappa-${n}-${st}`, box: BOX.tappa, html: `<div class="jp-hit"${st === 'none' ? '' : ` data-state="${st}"`}><div class="jp-num"${st === 'none' ? ' style="background:#3d86ff"' : ''}>${n}</div></div>` })
  // tappa scelta: l'alone sotto la tappa (sulla mappa del sito la tappa si ingrandisce con un alone azzurro)
  v.push({ nome: 'tappa-alone', box: BOX.tappa, html: `<div style="width:36px;height:36px;border-radius:50%;box-shadow:0 0 0 4px rgb(11 121 204 / .45),0 2px 8px rgb(0 0 0 / .5)"></div>` })
  return v
}
// uguali nei due temi
const fissi = [
  { nome: 'fine', box: 24, html: '<div class="jp-end"></div>' },
  { nome: 'me', box: 28, html: '<div class="jp-me"></div>' },
]

rmSync(uscita, { recursive: true, force: true })
mkdirSync(uscita, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ deviceScaleFactor: 3, viewport: { width: 400, height: 400 } })
let tot = 0
for (const tema of ['light', 'dark']) {
  const elenco = tema === 'light' ? [...voci(), ...fissi] : voci()
  const corpo = elenco.map((x, i) => `<div class="cella" id="c${i}" style="width:${x.box}px;height:${x.box}px">${x.html}</div>`).join('')
  await page.setContent(`<!doctype html><html data-theme="${tema}"><head><style>${css}
    html,body{background:transparent!important;margin:0}
    body{display:flex;flex-wrap:wrap;gap:4px;padding:4px;font-family:Roboto,"Inter",system-ui,sans-serif}
    .cella{display:grid;place-items:center;flex:none}
    .fa-pin,.jp-hit .jp-num{transition:none!important}
  </style></head><body><svg width="0" height="0" style="position:absolute">${sprite}</svg>${corpo}</body></html>`)
  for (let i = 0; i < elenco.length; i++) {
    const x = elenco[i]
    const file = fissi.includes(x) ? `${x.nome}.png` : `${x.nome}-${tema}.png`
    const png = await page.locator(`#c${i}`).screenshot({ omitBackground: true })
    writeFileSync(join(uscita, file), await sharp(png).png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toBuffer())
    tot++
  }
}
await browser.close()
console.log(`${tot} immagini in ${uscita}`)
