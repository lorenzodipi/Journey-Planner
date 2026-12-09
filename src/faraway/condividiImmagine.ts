// «Condividi» immagine: copia un elemento con i suoi stili in un SVG e lo disegna su un canvas.
/** Copia di un elemento con tutti gli stili scritti dentro, senza pulsanti e con i canvas (la mappa) fotografati. */
function copia(node: HTMLElement): HTMLElement {
  const clone = node.cloneNode(true) as HTMLElement
  const inline = (src: Element, dst: Element) => {
    const cs = getComputedStyle(src)
    let css = ''
    // le pillole e gli elementi in riga prendono la larghezza dal testo: con la larghezza esatta copiata, nell'immagine
    // il testo (disegnato in modo appena diverso) andrebbe a capo
    const inRiga = cs.display.startsWith('inline') || src.parentElement && getComputedStyle(src.parentElement).flexWrap === 'wrap'
    for (let i = 0; i < cs.length; i++) {
      if (inRiga && (cs[i] === 'width' || cs[i] === 'inline-size')) continue
      css += `${cs[i]}:${cs.getPropertyValue(cs[i])};`
    }
    dst.setAttribute('style', css)
    for (let i = 0; i < src.children.length; i++) inline(src.children[i], dst.children[i])
  }
  inline(node, clone)
  // i canvas (la mappa del riepilogo) si copiano vuoti: al loro posto un'immagine con quello che mostrano
  const tele = node.querySelectorAll('canvas')
  clone.querySelectorAll('canvas').forEach((c, i) => {
    try {
      const img = document.createElement('img')
      img.src = tele[i].toDataURL('image/png')
      img.setAttribute('style', c.getAttribute('style') ?? '')
      c.replaceWith(img)
    } catch {
      c.remove() // canvas non leggibile: meglio senza che vuoto
    }
  })
  // via i pulsanti (condividi, chiudi…), non le spille toccabili: quelle sono contenuto
  clone.querySelectorAll('button:not(.fa-spilla-b)').forEach((b) => b.remove())
  // nella copia l'elemento sta nel flusso, anche se sulla pagina è fisso in alto
  clone.style.position = 'static'
  clone.style.margin = '0'
  clone.style.transform = 'none'
  return clone
}

/**
 * Immagine PNG di uno o più elementi uno sotto l'altro (per «Condividi»), sullo sfondo della pagina: copia il DOM con gli
 * stili in un SVG e lo disegna su un canvas.
 */
export async function nodeToPng(nodi: HTMLElement | (HTMLElement | null)[]): Promise<Blob | null> {
  const lista = (Array.isArray(nodi) ? nodi : [nodi]).filter((n): n is HTMLElement => !!n)
  if (lista.length === 0) return null
  const solo = lista.length === 1
  const pad = solo ? 0 : 16
  const gap = 16
  const rects = lista.map((n) => n.getBoundingClientRect())
  const w = Math.ceil(Math.max(...rects.map((r) => r.width)) + pad * 2)
  const h = Math.ceil(rects.reduce((t, r) => t + r.height, 0) + gap * (lista.length - 1) + pad * 2)
  const box = document.createElement('div')
  box.setAttribute('style', `display:flex;flex-direction:column;gap:${gap}px;padding:${pad}px;box-sizing:border-box;width:${w}px;height:${h}px;background:${getComputedStyle(document.body).backgroundColor}`)
  lista.forEach((n, i) => {
    const c = copia(n)
    c.style.width = `${rects[i].width}px`
    c.style.height = `${rects[i].height}px`
    c.style.flex = 'none'
    box.appendChild(c)
  })
  // nitida: il contenuto si ingrandisce dentro l'SVG (transform), così il browser lo disegna già grande; disegnare
  // un SVG piccolo su un canvas grande (WebKit) lo sgrana. Al massimo 3x e sotto il limite dei canvas di iOS (~16 Mpx).
  const scale = Math.max(1, Math.min(3, Math.floor(Math.sqrt(16_000_000 / (w * h)) * 10) / 10))
  const W = Math.ceil(w * scale)
  const H = Math.ceil(h * scale)
  box.style.transform = `scale(${scale})`
  box.style.transformOrigin = '0 0'
  const sprite = document.querySelector('svg defs')?.outerHTML ?? ''
  const xml = new XMLSerializer().serializeToString(box)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><svg width="0" height="0">${sprite}</svg><foreignObject width="${W}" height="${H}">${xml}</foreignObject></svg>`
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(img, 0, 0)
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
}
