// Tastiera nell'app (iOS e Android). La finestra può non restringersi: su iOS per scelta (resize «none», così sotto
// non compare mai lo sfondo nativo chiaro), su Android da 15 in su perché l'app va da bordo a bordo e la WebView resta
// alta come lo schermo. La parte di finestra coperta dalla tastiera arriva nella variabile CSS --kb: pagine e fogli si
// alzano di tanto. Poi il campo toccato scorre subito sopra la tastiera (`mostraCampo`), anche passando da un campo a
// un altro con la tastiera già aperta. I campi con il tastierino delle operazioni (inputmode «none») fanno da soli.
// Android: le WebView recenti, con l'app da bordo a bordo, restringono da sole la parte visibile della pagina (visualViewport)
// e la spostano per mostrare il campo. Quella parte la tastiera non la copre più per noi: si toglie da --kb, altrimenti
// pagine e fogli si alzano due volte e il campo finisce sopra lo schermo (il campo della percentuale nel foglio «Rimborso»).

/** Spazio fra il campo e la tastiera (o la barra delle schede sopra la tastiera). */
const MARGINE = 16

let coperto = 0
let aperta = false

/** La parte bassa della finestra coperta dalla tastiera, in px (0 a tastiera chiusa). */
export function impostaCoperto(px: number) {
  coperto = Math.max(0, Math.round(px))
  document.documentElement.style.setProperty('--kb', `${coperto}px`)
}

/** Un campo in cui si scrive con la tastiera del telefono (non pulsanti, caselle, date o il tastierino delle operazioni). */
export function apreTastiera(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement | HTMLElement {
  if (!(el instanceof HTMLElement)) return false
  if (el.isContentEditable) return true
  if (el instanceof HTMLTextAreaElement) return !el.readOnly
  if (!(el instanceof HTMLInputElement) || el.readOnly || el.disabled) return false
  if (el.inputMode === 'none') return false
  return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'hidden', 'image', 'date', 'time', 'datetime-local', 'month', 'week'].includes(el.type)
}

/** Il contenitore che scorre più vicino al campo (corpo del foglio o pagina). */
function contenitore(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY
    if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}

/**
 * Porta il campo con il fuoco subito sopra la tastiera (e sopra la barra delle schede, se sta sopra la tastiera).
 * Se il campo è già visibile non si muove niente; un campo più alto dello spazio libero mostra il suo inizio.
 */
export function mostraCampo(el: Element | null = document.activeElement) {
  if (!apreTastiera(el)) return
  requestAnimationFrame(() => {
    const r = el.getBoundingClientRect()
    if (r.height === 0) return
    const vv = window.visualViewport
    let fondo = (vv ? vv.offsetTop + vv.height : window.innerHeight) - coperto
    if (!el.closest('dialog')) {
      const tab = document.querySelector('.fa-tabs')?.getBoundingClientRect()
      if (tab && tab.height > 0 && tab.top < fondo) fondo = tab.top
    }
    const scorre = contenitore(el)
    const radice = scorre === document.scrollingElement || scorre === document.documentElement
    const cima = radice ? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--head-h')) || 0) : scorre.getBoundingClientRect().top
    const giu = r.bottom + MARGINE - fondo
    if (giu <= 0) return
    // mai oltre l'inizio del campo: un campo alto mostra la sua prima riga
    const passo = Math.min(giu, Math.max(0, r.top - cima - MARGINE))
    if (passo <= 0) return
    const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ;(radice ? window : scorre).scrollBy({ top: passo, behavior: calmo ? 'auto' : 'smooth' })
  })
}

export async function setupTastiera(piattaforma: 'ios' | 'android'): Promise<void> {
  const { Keyboard } = await import('@capacitor/keyboard')
  // altezza della finestra a tastiera chiusa: se all'apertura la WebView si è ristretta, quella parte non è coperta
  let senzaTastiera = window.innerHeight
  window.addEventListener('resize', () => {
    if (!aperta) senzaTastiera = window.innerHeight
  })
  // altezza dell'ultima tastiera aperta, per rifare il conto quando la parte visibile della pagina cambia
  let alta = 0
  const conta = () => {
    const ristretta = Math.max(0, senzaTastiera - window.innerHeight)
    const vv = window.visualViewport
    // Android: la parte che la WebView ha già tolto alla pagina visibile (con lo zoom a 1, come nell'app)
    const giaTolta = piattaforma === 'android' && vv ? Math.max(0, window.innerHeight - vv.height * vv.scale) : 0
    impostaCoperto(alta - ristretta - giaTolta)
  }
  const apri = (h: number) => {
    aperta = true
    alta = h
    conta()
    mostraCampo()
  }
  const chiudi = () => {
    aperta = false
    impostaCoperto(0)
  }
  if (piattaforma === 'android')
    window.visualViewport?.addEventListener('resize', () => {
      if (!aperta) return
      conta()
      mostraCampo()
    })
  await Keyboard.addListener('keyboardWillShow', (i) => {
    // da qui il restringimento della finestra (se c'è) è della tastiera, non una nuova altezza a tastiera chiusa
    aperta = true
    // iOS: si alza insieme alla tastiera
    if (piattaforma === 'ios') apri(i.keyboardHeight)
  })
  // Android: a tastiera aperta, quando l'eventuale restringimento della finestra è già avvenuto
  if (piattaforma === 'android') await Keyboard.addListener('keyboardDidShow', (i) => apri(i.keyboardHeight))
  await Keyboard.addListener('keyboardWillHide', chiudi)
  await Keyboard.addListener('keyboardDidHide', chiudi)
  // da un campo all'altro con la tastiera già aperta non arriva un'altra apertura
  document.addEventListener('focusin', (e) => {
    if (aperta) mostraCampo(e.target as Element)
  })
}
