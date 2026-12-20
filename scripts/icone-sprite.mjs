// Aggiunge o rifà nello sprite (src/ui/spriteData.ts) i dischi delle categorie e dei bagagli presi da Font Awesome Free
// (stessa scala e stessi colori di quelli che ci sono già): «i-<id>» disco chiaro con glifo scuro, «i-<id>-w» disco più scuro
// con glifo bianco (pin della mappa), «g-<id>» solo glifo. Uso: node scripts/icone-sprite.mjs, poi node scripts/pin-nativi.mjs.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const fa = createRequire(import.meta.url)('@fortawesome/free-solid-svg-icons')
const file = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'ui', 'spriteData.ts')

// id dello sprite (senza «i-»), icona di Font Awesome, colore del disco
const ICONE = [
  ['cat-food', 'faBowlFood', '#FF7C80'],
  ['cat-fun', 'faGamepad', '#D28AE8'],
  ['cat-restaurant', 'faUtensils', '#FF9F6B'],
  ['cat-attraction', 'faCameraRetro', '#5EC4E8'],
  ['cat-leisure', 'faFaceSmileBeam', '#F2C14E'],
  ['cat-beach', 'faUmbrellaBeach', '#F7B267'],
  ['cat-theater', 'faMasksTheater', '#E58AD0'],
  ['cat-home', 'faHouse', '#C9A6F2'],
  ['cat-church', 'faChurch', '#E89C8C'],
  ['cat-art', 'faPalette', '#9DB4FF'],
  ['cat-monument', 'faArchway', '#D4B98C'],
  ['cat-obelisk', 'faMonument', '#B8C3A0'],
  ['cat-cemetery', 'faDove', '#A9C2D9'],
  ['cat-sport', 'faFutbol', '#7CCB8F'],
  ['cat-fair', 'faTents', '#F5A3A3'],
  ['cat-boat', 'faShip', '#6FC3D9'],
  ['bag-zaino', 'faSuitcase', '#9FD7F2'],
  ['bag-valigia', 'faSuitcaseRolling', '#F6C28B'],
]
const scuro = (hex) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.76).toString(16).padStart(2, '0')).join('').toUpperCase()

let sprite = JSON.parse(readFileSync(file, 'utf8').match(/export const SPRITE = ("(?:[^"\\]|\\.)*")/)[1])
for (const [id, nome, colore] of ICONE) {
  const [w, h, , , d] = fa[nome].icon
  const sc = 13 / Math.max(w, h)
  const g = `<g transform="translate(${(12 - (w * sc) / 2).toFixed(3)} ${(12 - (h * sc) / 2).toFixed(3)}) scale(${sc.toFixed(5)})">`
  const disco = (c) => `<rect width="24" height="24" rx="12" fill="${c}"/>`
  const simboli = {
    [`i-${id}`]: `${disco(colore)}${g}<path d="${d}" fill="#333333"/></g>`,
    [`i-${id}-w`]: `${disco(scuro(colore))}${g}<path d="${d}" fill="#FFFFFF"/></g>`,
    [`g-${id}`]: `${g}<path d="${d}" fill="currentColor"/></g>`,
  }
  for (const [sid, corpo] of Object.entries(simboli)) {
    const nuovo = `<symbol id="${sid}" viewBox="0 0 24 24">${corpo}</symbol>`
    const re = new RegExp(`<symbol id="${sid}" viewBox="0 0 24 24">.*?</symbol>`)
    sprite = re.test(sprite) ? sprite.replace(re, nuovo) : sprite + nuovo
  }
}
const testo = readFileSync(file, 'utf8').replace(/export const SPRITE = ("(?:[^"\\]|\\.)*")/, `export const SPRITE = ${JSON.stringify(sprite)}`)
writeFileSync(file, testo)
console.log(`${ICONE.length * 3} simboli nello sprite`)
