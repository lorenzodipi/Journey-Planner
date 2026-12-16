// Mappa nativa su Android: il plugin @capacitor/google-maps mette la mappa DIETRO la WebView, che diventa trasparente.
// La mappa si vede solo dove la pagina non disegna niente: qui si apre un «buco» della forma del riquadro della mappa.
// - html e body diventano trasparenti e sotto la WebView si mette lo sfondo dell'app (plugin SfondoMappa, Java);
// - ogni contenitore della mappa con uno sfondo lo ridisegna con quattro fasce intorno al riquadro (nessun cambio visibile);
// - la mappa nativa è un rettangolo: dove un contenitore arrotondato la taglierebbe (card con gli angoli tondi) quattro
//   «tappi» con il colore che sta dietro coprono gli angoli;
// - se la mappa sta in un foglio a tutta pagina (<dialog>), la pagina sotto si nasconde e il velo diventa trasparente.
// A ogni fotogramma si ricontrolla dove sta il riquadro: se si sposta (scorrimento, card che si aprono) si aggiornano il buco e
// la posizione della mappa nativa. Su iOS non serve: lì la mappa sta dentro la pagina.
import { Capacitor, registerPlugin } from '@capacitor/core'

interface SfondoMappaPlugin {
  colore(o: { colore: string }): Promise<void>
}
const sfondo = registerPlugin<SfondoMappaPlugin>('SfondoMappa')

const PROPRIETA = ['background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'background-origin'] as const
let aperti = 0
let modali = 0

function haSfondo(c: string): boolean {
  if (!c || c === 'transparent') return false
  const a = c.match(/rgba?\([^)]*[,/]\s*([\d.]+%?)\s*\)/)
  if (!a) return true
  return parseFloat(a[1]) > 0
}

/** Apre il buco per la mappa nel riquadro `el`. `sposta` aggiorna la posizione della mappa nativa. Restituisce la chiusura. */
export function apriBuco(el: HTMLElement, sposta: () => void): () => void {
  if (Capacitor.getPlatform() !== 'android') return () => undefined
  const html = document.documentElement
  const canvas = getComputedStyle(html).getPropertyValue('--canvas').trim()
  if (canvas) void sfondo.colore({ colore: canvas }).catch(() => undefined)
  aperti++
  html.classList.add('jp-mappa-nativa')
  const modale = el.closest('dialog') != null
  if (modale) {
    modali++
    html.classList.add('jp-mappa-modale')
  }

  // i contenitori con uno sfondo, dal riquadro fino al body escluso
  const contenitori: { a: HTMLElement; colore: string; prima: [string, string][] }[] = []
  for (let a = el.parentElement; a && a !== document.body && a !== html; a = a.parentElement) {
    const colore = getComputedStyle(a).backgroundColor
    if (!haSfondo(colore)) continue
    contenitori.push({ a, colore, prima: PROPRIETA.map((p) => [a.style.getPropertyValue(p), a.style.getPropertyPriority(p)]) })
  }

  // il contenitore più vicino che taglia la mappa con gli angoli tondi, e il colore che sta dietro di lui
  let taglio: HTMLElement | null = null
  for (let a = el.parentElement; a && a !== document.body && a !== html; a = a.parentElement) {
    const cs = getComputedStyle(a)
    if (cs.overflow === 'visible' && cs.overflowX === 'visible') continue
    if (['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'].some((k) => parseFloat(cs[k as 'borderTopLeftRadius']) > 0)) {
      taglio = a
      break
    }
  }
  let dietro = canvas || 'transparent'
  for (let a = taglio?.parentElement; a && a !== document.body && a !== html; a = a.parentElement) {
    const colore = getComputedStyle(a).backgroundColor
    if (haSfondo(colore)) {
      dietro = colore
      break
    }
  }
  const tappi = taglio ? document.createElement('div') : null
  if (tappi) {
    tappi.setAttribute('aria-hidden', 'true')
    tappi.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:-1;pointer-events:none'
    for (let i = 0; i < 4; i++) tappi.appendChild(document.createElement('div')).style.cssText = 'position:fixed;display:none'
    ;(el.closest('dialog') ?? document.body).appendChild(tappi)
  }

  let ultimo = ''
  let giro = 0
  const ciclo = () => {
    giro = requestAnimationFrame(ciclo)
    const r = el.getBoundingClientRect()
    const chiave = contenitori.map(({ a }) => {
      const q = a.getBoundingClientRect()
      return `${q.left},${q.top},${q.width},${q.height}`
    })
    const k = taglio?.getBoundingClientRect()
    const ora = `${r.left},${r.top},${r.width},${r.height}|${chiave.join('|')}|${k ? `${k.left},${k.top},${k.width},${k.height}` : ''}`
    if (ora === ultimo) return
    const spostata = ultimo.split('|')[0] !== ora.split('|')[0]
    ultimo = ora
    for (const { a, colore } of contenitori) {
      const q = a.getBoundingClientRect()
      const l = r.left - q.left
      const t = r.top - q.top
      const d = l + r.width
      const b = t + r.height
      const g = `linear-gradient(${colore}, ${colore})`
      const s = a.style
      s.setProperty('background-color', 'transparent', 'important')
      s.setProperty('background-image', `${g}, ${g}, ${g}, ${g}`, 'important')
      s.setProperty('background-origin', 'border-box', 'important')
      s.setProperty('background-repeat', 'no-repeat', 'important')
      s.setProperty('background-size', `${q.width}px ${Math.max(0, t)}px, ${q.width}px ${Math.max(0, q.height - b)}px, ${Math.max(0, l)}px ${r.height}px, ${Math.max(0, q.width - d)}px ${r.height}px`, 'important')
      s.setProperty('background-position', `0 0, 0 ${b}px, 0 ${t}px, ${d}px ${t}px`, 'important')
    }
    if (taglio && tappi && k) {
      const cs = getComputedStyle(taglio)
      const angoli = [
        [cs.borderTopLeftRadius, k.left, k.top, '100% 100%'],
        [cs.borderTopRightRadius, k.right, k.top, '0 100%'],
        [cs.borderBottomLeftRadius, k.left, k.bottom, '100% 0'],
        [cs.borderBottomRightRadius, k.right, k.bottom, '0 0'],
      ] as const
      angoli.forEach(([raggio, x, y, centro], i) => {
        const rad = parseFloat(raggio) || 0
        const left = centro.startsWith('0') ? x - rad : x
        const top = centro.endsWith(' 0') ? y - rad : y
        const tocca = rad > 0 && left < r.right && left + rad > r.left && top < r.bottom && top + rad > r.top
        const st = (tappi.children[i] as HTMLElement).style
        st.display = tocca ? 'block' : 'none'
        if (!tocca) return
        st.left = `${left}px`
        st.top = `${top}px`
        st.width = st.height = `${rad}px`
        st.background = `radial-gradient(circle at ${centro}, transparent ${Math.max(0, rad - 0.5)}px, ${dietro} ${rad}px)`
      })
    }
    // foglio a tutta pagina: il velo resta intorno alla mappa (styles.css, ::backdrop)
    if (modale) {
      html.style.setProperty('--jp-buco-l', `${r.left}px`)
      html.style.setProperty('--jp-buco-t', `${r.top}px`)
      html.style.setProperty('--jp-buco-r', `${r.right}px`)
      html.style.setProperty('--jp-buco-b', `${r.bottom}px`)
    }
    if (spostata) sposta()
  }
  ciclo()

  return () => {
    cancelAnimationFrame(giro)
    tappi?.remove()
    for (const { a, prima } of contenitori) PROPRIETA.forEach((p, i) => (prima[i][0] ? a.style.setProperty(p, prima[i][0], prima[i][1]) : a.style.removeProperty(p)))
    aperti = Math.max(0, aperti - 1)
    if (modale) modali = Math.max(0, modali - 1)
    if (aperti === 0) html.classList.remove('jp-mappa-nativa')
    if (modali === 0) {
      html.classList.remove('jp-mappa-modale')
      for (const v of ['--jp-buco-l', '--jp-buco-t', '--jp-buco-r', '--jp-buco-b']) html.style.removeProperty(v)
    }
  }
}
