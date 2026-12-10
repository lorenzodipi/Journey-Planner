// «Condividi» immagine: copia uno o più elementi con i loro stili in un SVG e li disegna su un canvas.
// Attenzioni per WebKit (iPhone), dove l'SVG si disegna in modo diverso dalla pagina:
// - niente ombre delle card: lì escono come blocchi grigi spostati;
// - i testi prendono la misura dal contenuto (non quella copiata), altrimenti una parola appena più larga va a capo e
//   resta tagliata («Vedett», «Jet»);
// - le mappe (canvas) non passano dentro l'SVG come immagini (WebKit spesso non le disegna): si disegnano direttamente
//   sul canvas finale e sopra si rimette solo quello che sta sopra la mappa (pin, linea, crediti).

/** Copia di un elemento con tutti gli stili scritti dentro, senza pulsanti e senza i canvas. */
function copia(node: HTMLElement): HTMLElement {
  const clone = node.cloneNode(true) as HTMLElement
  const inline = (src: Element, dst: Element) => {
    const cs = getComputedStyle(src)
    let css = ''
    // le pillole e gli elementi in riga prendono la larghezza dal testo
    const inRiga = cs.display.startsWith('inline') || (src.parentElement && getComputedStyle(src.parentElement).flexWrap === 'wrap')
    // un testo senza altri elementi dentro prende larghezza e altezza dal contenuto
    const testo = src.children.length === 0 && !!src.textContent?.trim() && !(src instanceof SVGElement)
    for (let i = 0; i < cs.length; i++) {
      const p = cs[i]
      if ((inRiga || testo) && (p === 'width' || p === 'inline-size')) continue
      if (testo && (p === 'height' || p === 'block-size')) continue
      if (p === 'box-shadow') continue
      css += `${p}:${cs.getPropertyValue(p)};`
    }
    dst.setAttribute('style', `${css}box-shadow:none;`)
    for (let i = 0; i < src.children.length; i++) inline(src.children[i], dst.children[i])
  }
  inline(node, clone)
  // i canvas si disegnano a parte (vedi sopra): qui al loro posto resta il vuoto
  clone.querySelectorAll('canvas').forEach((c) => c.remove())
  // via i pulsanti (condividi, chiudi…), non le spille toccabili: quelle sono contenuto
  clone.querySelectorAll('button:not(.fa-spilla-b)').forEach((b) => b.remove())
  // nella copia l'elemento sta nel flusso, anche se sulla pagina è fisso in alto
  clone.style.position = 'static'
  clone.style.margin = '0'
  clone.style.transform = 'none'
  return clone
}

/** Disegna un elemento (già copiato con gli stili) come immagine di `w`×`h` ingrandita di `scale`. */
async function immagine(box: HTMLElement, w: number, h: number, scale: number): Promise<HTMLImageElement> {
  // nitida: il contenuto si ingrandisce dentro l'SVG (transform), così il browser lo disegna già grande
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
  return img
}

/**
 * Immagine PNG di uno o più elementi uno sotto l'altro (per «Condividi»), sullo sfondo della pagina.
 * Fino a 3x, sotto il limite dei canvas di iOS (~16 Mpx).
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
  const scale = Math.max(1, Math.min(3, Math.floor(Math.sqrt(16_000_000 / (w * h)) * 10) / 10))

  // dove finisce ogni elemento nell'immagine
  const origini: { x: number; y: number }[] = []
  let y = pad
  for (const r of rects) {
    origini.push({ x: pad, y })
    y += r.height + gap
  }
  const box = document.createElement('div')
  box.setAttribute('style', `display:flex;flex-direction:column;gap:${gap}px;padding:${pad}px;box-sizing:border-box;width:${w}px;height:${h}px;background:${getComputedStyle(document.body).backgroundColor}`)
  lista.forEach((n, i) => {
    const c = copia(n)
    c.style.width = `${rects[i].width}px`
    c.style.height = `${rects[i].height}px`
    c.style.flex = 'none'
    box.appendChild(c)
  })

  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(w * scale)
  canvas.height = Math.ceil(h * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(await immagine(box, w, h, scale), 0, 0)

  // le mappe: il canvas della mappa, poi sopra solo quello che sta sopra (pin, linea, crediti), su fondo trasparente
  for (const [i, n] of lista.entries()) {
    for (const tela of n.querySelectorAll('canvas')) {
      const cont = (tela.closest('.dp-mappa') as HTMLElement | null) ?? tela.parentElement
      if (!cont) continue
      const rc = cont.getBoundingClientRect()
      const x = origini[i].x + rc.left - rects[i].left
      const yy = origini[i].y + rc.top - rects[i].top
      // ritaglio con gli angoli arrotondati del riquadro della mappa
      const raggio = parseFloat(getComputedStyle(cont).borderTopLeftRadius) || 0
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x * scale, yy * scale, rc.width * scale, rc.height * scale, raggio * scale)
      ctx.clip()
      try {
        const rt = tela.getBoundingClientRect()
        ctx.drawImage(tela, (x + rt.left - rc.left) * scale, (yy + rt.top - rc.top) * scale, rt.width * scale, rt.height * scale)
      } catch {
        // canvas non leggibile: resta il fondo del riquadro
      }
      ctx.restore()
      const sopra = copia(cont)
      sopra.style.background = 'transparent'
      sopra.style.width = `${rc.width}px`
      sopra.style.height = `${rc.height}px`
      sopra.querySelectorAll<HTMLElement>('.dp-carta').forEach((c) => {
        // dentro la mappa resta solo il riquadro dei crediti, senza il fondo della mappa
        c.style.background = 'transparent'
        c.querySelectorAll<HTMLElement>('.maplibregl-canvas-container').forEach((e) => e.remove())
      })
      const wrap = document.createElement('div')
      wrap.setAttribute('style', `width:${rc.width}px;height:${rc.height}px;background:transparent`)
      wrap.appendChild(sopra)
      ctx.drawImage(await immagine(wrap, rc.width, rc.height, scale), x * scale, yy * scale)
    }
  }
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'))
}
