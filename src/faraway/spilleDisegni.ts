// Disegni delle spille in pixel art (#45). Ogni spilla è una moneta smaltata 28×28 pixel con bordo di metallo (bronzo,
// argento, oro), smalto del colore del gruppo e un disegno 16×16 al centro. I disegni si scrivono solo con i riempimenti:
// il contorno scuro, la luce in alto e l'ombra in basso a destra si aggiungono da soli. Da prendere: smalto a scacchi,
// disegno grigio e lucchetto, con i colori del tema (variabili --spilla-… in faraway.css). Spille: `src/lib/spille.ts`.
import type { GruppoSpille, Metallo } from '../lib/spille'

interface Api {
  P: (x: number, y: number, c: string) => void
  R: (x: number, y: number, w: number, h: number, c: string) => void
  ER: (x: number, y: number, w: number, h: number) => void
  D: (cx: number, cy: number, r: number, c: string) => void
  ED: (cx: number, cy: number, r: number) => void
  EL: (cx: number, cy: number, rx: number, ry: number, c: string) => void
  Ring: (cx: number, cy: number, r0: number, r1: number, c: string) => void
  L: (x0: number, y0: number, x1: number, y1: number, c: string, t?: number) => void
  TRI: (cx: number, y0: number, y1: number, k: number, c: string) => void
}
type Disegno = (a: Api) => void

const COL: Record<string, string> = { k: '#1c1f2e', w: '#ffffff', r: '#e0443a', y: '#ffd23f', b: '#3b8fe0', g: '#3fae5f', n: '#8a5a2b', p: '#f58ab0', l: '#cfd5dc', d: '#6b7280', c: '#9fe3f5', a: '#f08a2b', v: '#8c6be0', t: '#f2cf9a', h: '#5b3a1a', m: '#2f7d45' }
const SCURO: Record<string, string> = { r: '#a82a26', y: '#d99a1c', b: '#2560ad', g: '#25803f', n: '#5e3818', p: '#d0588a', l: '#a3abb6', d: '#474d58', c: '#5cbfdc', a: '#c05e16', v: '#5f43b2', t: '#d6a25e', w: '#cfd5dc', h: '#3d2610', m: '#1f5a30' }
const CHIARO: Record<string, string> = { r: '#ff7a6e', y: '#fff2a8', b: '#7ab8f5', g: '#7ed694', n: '#c08a55', p: '#ffc2d8', l: '#ffffff', d: '#9aa1ad', c: '#e0f8ff', a: '#ffb46a', v: '#b49cf5', t: '#fff0d6', h: '#7a5230', m: '#4fa565' }
for (const [k, v] of Object.entries(SCURO)) COL[k + '-'] = v
for (const [k, v] of Object.entries(CHIARO)) COL[k + '+'] = v

const CAMPI: Record<GruppoSpille, [string, string]> = { esplora: ['#cfe8ff', '#a7d1f5'], luoghi: ['#d6f5c9', '#b3e3a0'], cibo: ['#ffdcb8', '#f2bd8a'], mezzi: ['#c9f2ea', '#9fdccf'], ordine: ['#e8d9ff', '#c9b3f2'], tempo: ['#ffd9e6', '#f5b3cb'] }
const METALLI: Record<Metallo, { fuori: string; chiaro: string; medio: string; scuro: string; filo: string; luce: string }> = {
  bronzo: { fuori: '#4a2508', chiaro: '#f0b07a', medio: '#c77a3c', scuro: '#93531f', filo: '#6b3a12', luce: '#ffe0c2' },
  argento: { fuori: '#3d434b', chiaro: '#ffffff', medio: '#d4d9df', scuro: '#9ea6b0', filo: '#7a828c', luce: '#ffffff' },
  oro: { fuori: '#5a3a00', chiaro: '#ffe27a', medio: '#f2c230', scuro: '#c8900c', filo: '#8a5a00', luce: '#fffbe0' },
}
/** Da prendere: i colori cambiano con il tema. */
const GRIGIO = { fuori: 'var(--spilla-fuori)', chiaro: 'var(--spilla-chiaro)', medio: 'var(--spilla-medio)', scuro: 'var(--spilla-scuro)', filo: 'var(--spilla-filo)', luce: 'var(--spilla-luce)' }
const LUCCHETTO = ['..oooo..', '.o....o.', '.o....o.', 'oooooooo', 'obbbbbbo', 'obbooobo', 'obbbobbo', 'obbbbbbo', 'oooooooo']

const G = 16
const N = 28
const C = 13.5

function glifo(disegno: Disegno | undefined, righe: string[] | undefined, extra: Disegno | undefined): (string | null)[][] {
  const g: (string | null)[][] = Array.from({ length: G }, () => Array<string | null>(G).fill(null))
  const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < G && y < G
  const o = righe ? 0 : 1
  const P0 = (x: number, y: number, c: string | null) => {
    if (inb(x, y)) g[y][x] = c
  }
  const P = (x: number, y: number, c: string | null) => P0(x + o, y + o, c)
  const R = (x: number, y: number, w: number, h: number, c: string | null) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(x + i, y + j, c)
  }
  const ogni = (test: (x: number, y: number) => boolean, c: string | null) => {
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if (test(x - o, y - o)) g[y][x] = c
  }
  const D = (cx: number, cy: number, r: number, c: string | null) => ogni((x, y) => Math.hypot(x - cx, y - cy) <= r, c)
  const api: Api = {
    P,
    R,
    ER: (x, y, w, h) => R(x, y, w, h, null),
    D,
    ED: (cx, cy, r) => D(cx, cy, r, null),
    EL: (cx, cy, rx, ry, c) => ogni((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c),
    Ring: (cx, cy, r0, r1, c) => ogni((x, y) => {
      const d = Math.hypot(x - cx, y - cy)
      return d >= r0 && d <= r1
    }, c),
    L: (x0, y0, x1, y1, c, t = 1) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1
      for (let i = 0; i <= n; i++) R(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), t, t, c)
    },
    TRI: (cx, y0, y1, k, c) => {
      for (let y = y0; y <= y1; y++) {
        const h = Math.round((y - y0) * k + 0.5)
        R(cx - h, y, 2 * h, 1, c)
      }
    },
  }
  if (righe) righe.forEach((riga, y) => [...riga].forEach((ch, x) => ch !== '.' && P0(x, y, ch)))
  else disegno?.(api)
  extra?.(api)
  const at = (x: number, y: number) => (inb(x, y) ? g[y][x] : null)
  const out = g.map((r) => r.slice())
  // luce sul bordo in alto, ombra in basso a destra
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++) {
      const c = g[y][x]
      if (!c || c === 'k') continue
      const destra = at(x + 1, y) === c, sinistra = at(x - 1, y) === c, sotto = at(x, y + 1) === c, sopra = at(x, y - 1) === c
      if (((!sotto && sopra) || (!destra && sinistra)) && SCURO[c]) out[y][x] = c + '-'
      else if (!sopra && sotto && CHIARO[c]) out[y][x] = c + '+'
    }
  // contorno
  for (let y = 0; y < G; y++)
    for (let x = 0; x < G; x++)
      if (!g[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inb(x + dx, y + dy) && g[y + dy][x + dx])) out[y][x] = 'k'
  return out
}

/** Disegni ridisegnati a mano su 16×16 (solo i riempimenti). */
const RIGHE: Record<string, string[]> = {
  cittadino: ['................','.....bbbbbb.....','...bbbggbbbbb...','..bbbgggbbbbgb..','..bggggggbbggg..','.bbgggggbbbgggb.','.bbbgggbbbbbggb.','.bbbbggbbbbbbbb.','.bbbbbgbbbgggbb.','.bbbbbbbbggggbb.','.bbbbbbbbgggbbb.','..bbbbbbbggbbb..','..bbbbbbbbgbbb..','...bbbbbbbbbb...','.....bbbbbb.....','................'],
  esploratore: ['................','.....nnnnnn.....','...nnwwwwwwnn...','..nwwwwrrwwwwn..','..nwwwwrrwwwwn..','.nwwwwrrrrwwwwn.','.nwwwwrrrrwwwwn.','.nwwwrryyrrwwwn.','.nwwwddyyddwwwn.','.nwwwwddddwwwwn.','.nwwwwddddwwwwn.','..nwwwwddwwwwn..','..nwwwwddwwwwn..','...nnwwwwwwnn...','.....nnnnnn.....','................'],
  giramondo: ['................','.......ww.......','......wwww......','......wbbw......','......wwww......','......wwww......','.....wwwwww.....','...wwwwwwwwww...','.wwwwwwwwwwwwww.','...dd.wwww.dd...','......wwww......','......wwww......','.....wwwwww.....','....rrwwwwrr....','.......ww.......','................'],
  onsen: ['................','.....r....r.....','....r....r......','....r....r......','.....r....r.....','.....r....r.....','....r....r......','................','.cccccccccccccc.','.bbbbbbbbbbbbbb.','..bbbbbbbbbbbb..','...bbbbbbbbbb...','....bbbbbbbb....','................','................','................'],
  vedetta: ['................','.......nrrr.....','.......nrr......','.......n........','......www.......','.....wwwww......','....wdwwddd.....','...ddddddddd....','..ddddddddddd...','.ddddddddddddd..','.ggggdddddgggg..','.ggggggggggggg..','................','................','................','................'],
  castellano: ['................','.......yy.......','.....mmmmmm.....','....mmmmmmmm....','......whhw......','...mmmmmmmmmm...','..mmmmmmmmmmmm..','....wwwwwwww....','....whwwwwhw....','.mmmmmmmmmmmmmm.','...wwwwwwwwww...','...wwwwhhwwww...','.llllllllllllll.','.llllllllllllll.','................','................'],
  lunapark: ['................','................','......vrrv......','....vvwllwvv....','...vwwwllwwwv...','..vlwwwllwwwlv..','..vwlwwllwwlwv..','.bvllllyyllllvg.','.bvllllyyllllvg.','..vwlwwllwwlwv..','..vlwwwllwwwlv..','...vwwwllwwwv...','....vvwllwvv....','.....dvaavd.....','....dd....dd....','................'],
  gourmet: ['................','...www.www.www..','..wwwwwwwwwwwww.','.wwwwwwwwwwwwww.','.wwwwwwwwwwwwww.','..wwwwwwwwwwww..','...wwwwwwwwww...','...wwwwwwwwww...','...wwwwwwwwww...','...llllllllll...','...wwlwwlwwlw...','...wwlwwlwwlw...','...wwwwwwwwww...','................','................','................'],
  caffe: ['................','.....l...l......','....l...l.......','....l...l.......','.....l...l......','................','..wnnnnnnnnw....','..wwwwwwwwwwww..','..wwwwwwwwww.w..','..wrrrrrrrrw.w..','..wwwwwwwwwwww..','...wwwwwwww.....','.llllllllllll...','................','................','................'],
  compagnia: ['................','................','...hhh....hhh...','..ttttt..ttttt..','..ttttt..ttttt..','...ttt....ttt...','................','..bbbbb..ggggg..','.bbbbbb..gggggg.','.bbbbbb..gggggg.','.bbbbbb..gggggg.','.bbbbbb..gggggg.','................','................','................','................'],
  mattiniero: ['................','................','.......aa.......','...a...aa...a...','....a......a....','......yyyy......','.....yyyyyy.....','.aa..yyyyyy..aa.','.aa..yyyyyy..aa.','.....yyyyyy.....','......yyyy......','....a......a....','...a...aa...a...','.......aa.......','................','................'],
  conti: ['................','.......yy.......','.......yy.......','..yyyyyyyyyyyy..','...y...yy...y...','...y...yy...y...','.yyyyy.yy.yyyyy.','..yyy..yy..yyy..','.......yy.......','.......yy.......','.......yy.......','.....yyyyyy.....','....yyyyyyyy....','................','................','................'],
  cambiavalute: ['................','................','................','.ggggggggggg....','.gmmmmmmmmmg....','.gmggcccggmg....','.gmgcccccgmg....','.gmggcccggmg....','.gmmmmmmmmmg....','.ggggggggggg....','................','................','................','................','................','................'],
  capodanno: ['................','.......rr.......','................','..p....yy....c..','...p...yy...c...','.......yy.......','................','.r.yyy.ww.yyy.r.','.r.yyy.ww.yyy.r.','................','.......yy.......','...c...yy...p...','..c....yy....p..','................','.......rr.......','................'],
  piedi: ['................','..........aa....','.........aaaa...','.........aaaa...','.........aaaa...','..........aaa...','....aa...aaaa...','...aaaa..aaaa...','...aaaa...aa....','...aaaa.........','....aaa.........','...aaaa.........','...aaaa.........','....aa..........','................','................'],
}

const EXTRA: Record<string, Disegno> = {
  cittadino: ({ P }) => { P(4, 3, 'c'); P(3, 4, 'c') },
  cambiavalute: ({ D, Ring, P }) => { D(11, 11, 3.4, 'y'); Ring(11, 11, 1.4, 2.2, 'a'); P(11, 11, 'y') },
}

/** Disegni con le forme, su 14×14 (stanno al centro dei 16×16). */
const DISEGNI: Record<string, Disegno> = {
  curioso: ({ D, Ring, L, P }) => { D(5.5, 5.5, 4.6, 'c'); Ring(5.5, 5.5, 3.7, 4.7, 'd'); L(9, 9, 12, 12, 'n', 2); P(3, 3, 'w'); P(4, 3, 'w'); P(3, 4, 'w') },
  giramondo: ({ R, P }) => { R(6, 1, 2, 11, 'w'); R(2, 6, 10, 2, 'w'); R(1, 7, 12, 1, 'w'); R(4, 10, 6, 2, 'w'); P(6, 1, 'r'); P(7, 1, 'r'); R(6, 3, 2, 2, 'b') },
  esploratore: ({ D, Ring, R }) => { D(6.5, 6.5, 5.5, 'w'); Ring(6.5, 6.5, 4.6, 5.6, 'n'); R(6, 2, 2, 2, 'r'); R(5, 4, 4, 2, 'r'); R(5, 6, 4, 1, 'y'); R(5, 7, 4, 2, 'd'); R(6, 9, 2, 2, 'd') },
  collezionista: ({ D, R }) => { D(6.5, 5, 4.6, 'r'); R(4, 8, 6, 1, 'r'); R(5, 9, 4, 1, 'r'); R(6, 10, 2, 2, 'r'); D(6.5, 5, 1.7, 'w') },
  cittadino: ({ D, R }) => { D(6.5, 6.5, 5.5, 'b'); R(3, 3, 3, 3, 'g'); R(4, 6, 2, 2, 'g'); R(8, 4, 3, 3, 'g'); R(7, 8, 3, 3, 'g') },
  fedelissimo: ({ P }) => { ['..rrr....rrr..', '.rrrrr..rrrrr.', '.rrrrrrrrrrrr.', '.rrrrrrrrrrrr.', '..rrrrrrrrrr..', '...rrrrrrrr...', '....rrrrrr....', '.....rrrr.....', '......rr......'].forEach((riga, j) => [...riga].forEach((ch, i) => { if (ch !== '.') P(i, 3 + j, ch) })); P(3, 4, 'w'); P(2, 5, 'w'); P(2, 6, 'w') },
  siparte: ({ R }) => { R(2, 5, 10, 7, 'a'); R(5, 2, 4, 1, 'n'); R(5, 3, 1, 2, 'n'); R(8, 3, 1, 2, 'n'); R(4, 5, 1, 7, 'n'); R(9, 5, 1, 7, 'n'); R(6, 8, 2, 1, 'y') },
  passaporto: ({ R, D }) => { R(3, 1, 8, 12, 'b'); D(6.5, 5, 2.2, 'y'); R(4, 9, 6, 1, 'y'); R(5, 11, 4, 1, 'y') },
  chiavi: ({ D, ED, L, P }) => { D(3.5, 3.5, 2.8, 'y'); ED(3.5, 3.5, 1); L(5, 5, 11, 11, 'y', 2); P(10, 12, 'y'); P(12, 10, 'y'); P(8, 12, 'y') },
  pellegrino: ({ R }) => { R(0, 1, 14, 1, 'h'); R(1, 2, 12, 1, 'r'); R(2, 4, 10, 1, 'r'); R(3, 3, 2, 10, 'r'); R(9, 3, 2, 10, 'r'); R(6, 3, 2, 1, 'r') },
  museo: ({ R }) => { R(6, 1, 2, 1, 'l'); R(4, 2, 6, 1, 'l'); R(2, 3, 10, 1, 'l'); R(1, 4, 12, 1, 'l'); R(2, 5, 10, 1, 'd'); R(2, 6, 2, 5, 'w'); R(6, 6, 2, 5, 'w'); R(10, 6, 2, 5, 'w'); R(1, 11, 12, 2, 'l') },
  onsen: ({ EL, ER, P }) => { EL(6.5, 8, 5.5, 3.6, 'b'); ER(0, 0, 14, 8); for (const x of [3, 6, 9]) { P(x, 1, 'r'); P(x + 1, 2, 'r'); P(x, 3, 'r'); P(x + 1, 4, 'r'); P(x, 5, 'r') } },
  vedetta: ({ TRI, P, R }) => { TRI(7, 3, 12, 0.65, 'd'); TRI(7, 3, 5, 0.65, 'w'); P(7, 1, 'n'); P(7, 2, 'n'); R(8, 1, 2, 1, 'r') },
  verde: ({ D, R, P }) => { D(6.5, 5, 4.6, 'g'); R(6, 9, 2, 4, 'n'); P(4, 3, 'c'); P(5, 2, 'c'); P(8, 6, 'm'); P(5, 6, 'm') },
  castellano: ({ R, P }) => { R(2, 5, 10, 7, 'l'); R(2, 3, 2, 2, 'l'); R(6, 3, 2, 2, 'l'); R(10, 3, 2, 2, 'l'); R(6, 9, 2, 3, 'h'); P(4, 7, 'h'); P(9, 7, 'h'); R(2, 12, 10, 1, 'd') },
  flaneur: ({ R, P }) => { R(1, 6, 3, 6, 'b'); R(4, 3, 3, 9, 'l'); R(7, 5, 3, 7, 'b'); R(10, 7, 3, 5, 'l'); for (const [x, y] of [[5,5],[5,7],[5,9],[2,8],[2,10],[8,7],[8,9],[11,9],[11,11]]) P(x, y, 'y') },
  shopping: ({ R }) => { R(2, 5, 10, 8, 'p'); R(4, 2, 1, 3, 'n'); R(9, 2, 1, 3, 'n'); R(4, 2, 6, 1, 'n'); R(2, 7, 10, 1, 'w') },
  mercato: ({ Ring, ER, R, P }) => { Ring(6.5, 6.5, 3.4, 4.4, 'n'); ER(0, 6, 14, 8); R(1, 6, 12, 2, 'a'); R(2, 8, 10, 4, 'a'); R(4, 8, 1, 4, 'n'); R(9, 8, 1, 4, 'n'); R(6, 9, 2, 1, 'n'); P(4, 5, 'r'); P(5, 5, 'r'); P(8, 5, 'g'); P(9, 5, 'g') },
  lunapark: ({ Ring, L, P }) => { L(6, 7, 3, 12, 'd'); L(7, 7, 10, 12, 'd'); Ring(6.5, 6, 3.6, 4.7, 'v'); L(3, 6, 10, 6, 'l'); L(6, 2, 6, 10, 'l'); for (const [x, y] of [[6, 1], [11, 6], [6, 11], [2, 6]]) P(x, y, 'y') },
  buongustaio: ({ R, P }) => { R(3, 1, 8, 1, 'a'); R(2, 2, 10, 3, 'a'); P(5, 2, 'w'); P(8, 3, 'w'); P(10, 2, 'w'); R(1, 5, 12, 1, 'g'); R(2, 6, 10, 2, 'h'); R(2, 8, 10, 1, 'y'); R(2, 9, 10, 2, 'a'); R(3, 11, 8, 1, 'a') },
  gourmet: ({ D, R, P }) => { D(4.5, 4, 2.4, 'w'); D(9.5, 4, 2.4, 'w'); D(7, 3, 3, 'w'); R(3, 5, 8, 3, 'w'); R(3, 8, 8, 4, 'w'); R(3, 9, 8, 1, 'l'); P(5, 11, 'l'); P(8, 11, 'l') },
  caffe: ({ R, P }) => { R(2, 5, 8, 7, 'w'); R(3, 5, 6, 1, 'n'); R(10, 6, 2, 1, 'w'); R(11, 7, 1, 3, 'w'); R(10, 10, 2, 1, 'w'); R(1, 12, 10, 1, 'l'); P(4, 2, 'l'); P(5, 3, 'l'); P(6, 2, 'l'); P(7, 3, 'l'); P(5, 1, 'l') },
  pendolare: ({ R, P }) => { R(3, 1, 8, 11, 'b'); R(4, 3, 6, 3, 'c'); R(3, 7, 8, 1, 'w'); P(4, 9, 'y'); P(9, 9, 'y'); P(4, 12, 'd'); P(9, 12, 'd') },
  flyer: ({ R, P }) => { R(1, 3, 12, 8, 'w'); R(1, 3, 8, 2, 'b'); for (const y of [3, 5, 7, 9]) P(9, y, 'l'); R(2, 6, 5, 1, 'd'); R(2, 8, 4, 1, 'd'); P(11, 6, 'b'); R(10, 7, 3, 1, 'b') },
  jetlag: ({ D, Ring, R }) => { D(6.5, 6.5, 5.5, 'w'); Ring(6.5, 6.5, 4.6, 5.6, 'b'); R(6, 3, 1, 4, 'k'); R(6, 6, 3, 1, 'k') },
  piedi: ({ EL }) => { EL(4.5, 8.5, 2.3, 3.8, 'a'); EL(9.5, 5.5, 2.3, 3.8, 'a') },
  marinaio: ({ R }) => { R(6, 1, 1, 8, 'n'); for (let i = 0; i < 7; i++) R(7, 2 + i, Math.min(5, 1 + Math.round(i * 0.7)), 1, 'w'); for (let i = 0; i < 5; i++) { const w = 1 + Math.round(i * 0.8); R(6 - w, 4 + i, w, 1, 'r') } R(2, 9, 10, 2, 'n'); R(3, 11, 8, 1, 'n'); R(1, 12, 12, 1, 'b') },
  pianificatore: ({ R, P }) => { R(2, 2, 10, 10, 'w'); R(2, 2, 10, 3, 'r'); P(4, 1, 'd'); P(9, 1, 'd'); for (const [x, y] of [[3,6],[6,6],[9,6],[3,9],[9,9]]) R(x, y, 2, 2, 'l'); R(6, 9, 2, 2, 'g') },
  perfetta: ({ D, L }) => { D(6.5, 6.5, 5.5, 'g'); L(3, 7, 5, 9, 'w', 2); L(5, 9, 10, 4, 'w', 2) },
  maratoneta: ({ R, P }) => { R(2, 5, 5, 3, 'r'); R(2, 8, 10, 2, 'r'); R(1, 10, 12, 2, 'w'); P(4, 6, 'w'); P(5, 7, 'w'); P(6, 8, 'w'); R(10, 9, 2, 1, 'r') },
  testardo: ({ Ring, ER, R }) => { Ring(6.5, 7, 3.4, 4.6, 'b'); ER(7, 0, 7, 7); R(7, 1, 1, 5, 'b'); R(8, 2, 1, 3, 'b'); R(9, 3, 1, 1, 'b') },
  conti: ({ D, Ring, R, P }) => { D(6.5, 6.5, 5.5, 'y'); Ring(6.5, 6.5, 3.4, 4.4, 'a'); R(6, 4, 2, 6, 'a'); P(3, 3, 'w'); P(3, 4, 'w'); P(4, 3, 'w') },
  contabile: ({ R, P }) => { R(3, 1, 8, 11, 'w'); for (const x of [3, 5, 7, 9]) P(x, 12, 'w'); R(4, 3, 6, 1, 'd'); R(4, 5, 6, 1, 'd'); R(4, 7, 4, 1, 'd'); R(4, 9, 6, 1, 'g') },
  salvadanaio: ({ EL, R, P }) => { EL(6, 7.5, 5, 4, 'p'); R(10, 6, 3, 3, 'p'); R(4, 2, 3, 2, 'p'); R(3, 11, 2, 2, 'p'); R(8, 11, 2, 2, 'p'); P(0, 6, 'p'); R(5, 4, 4, 1, 'k'); P(9, 6, 'k'); P(11, 7, 'r') },
  cambiavalute: ({ R, D, Ring }) => { R(1, 3, 10, 7, 'g'); D(6, 6.5, 2, 'c'); D(9.5, 9.5, 3, 'y'); Ring(9.5, 9.5, 1.5, 2.2, 'a') },
  archivista: ({ R, Ring }) => { R(3, 1, 8, 12, 'w'); R(9, 1, 2, 2, 'l'); R(4, 3, 4, 1, 'd'); R(4, 5, 5, 1, 'd'); Ring(7.5, 9, 1.8, 2.7, 'r') },
  valigia: ({ R }) => { R(2, 2, 10, 11, 'n'); R(3, 4, 8, 8, 'w'); R(5, 1, 4, 3, 'd'); for (const y of [5, 7, 9]) { R(4, y, 2, 1, 'g'); R(7, y, 3, 1, 'd') } },
  compagnia: ({ D, R }) => { D(4.5, 4, 2, 't'); R(2, 7, 5, 5, 'b'); D(9.5, 4, 2, 't'); R(7, 7, 5, 5, 'g') },
  capogruppo: ({ R }) => { R(3, 1, 1, 12, 'n'); R(4, 2, 8, 5, 'a'); R(4, 4, 8, 1, 'y'); R(1, 12, 5, 1, 'd') },
  mattiniero: ({ D, ER, R, P }) => { D(6.5, 9, 3.6, 'y'); ER(0, 10, 14, 4); R(0, 10, 14, 1, 'b'); R(2, 12, 10, 1, 'b'); R(6, 1, 2, 3, 'a'); R(1, 5, 3, 1, 'a'); R(10, 5, 3, 1, 'a'); P(3, 2, 'a'); P(4, 3, 'a'); P(10, 2, 'a'); P(9, 3, 'a') },
  nottambulo: ({ D, ED, P }) => { D(6, 6.5, 5, 'y'); ED(9, 5, 4); P(10, 3, 'w'); P(9, 3, 'w'); P(11, 3, 'w'); P(10, 2, 'w'); P(10, 4, 'w') },
  nomade: ({ R, TRI }) => { R(6, 1, 2, 1, 'n'); TRI(7, 2, 11, 0.6, 'a'); R(6, 8, 2, 4, 'h') },
  lampo: ({ R }) => { R(7, 1, 4, 1, 'y'); R(6, 2, 4, 1, 'y'); R(5, 3, 4, 1, 'y'); R(4, 4, 4, 1, 'y'); R(3, 5, 8, 1, 'y'); R(6, 6, 5, 1, 'y'); R(7, 7, 3, 1, 'y'); R(6, 8, 3, 1, 'y'); R(6, 9, 2, 1, 'y'); R(5, 10, 2, 1, 'y'); R(5, 11, 1, 1, 'y') },
  stagioni: ({ R }) => { R(2, 2, 4, 4, 'g'); R(8, 2, 4, 4, 'y'); R(2, 8, 4, 4, 'a'); R(8, 8, 4, 4, 'c') },
  capodanno: ({ P }) => { const cc = ['y', 'r', 'p', 'c']; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; for (const r of [2, 3.2, 5]) P(Math.round(6.5 + r * Math.cos(a)), Math.round(6.5 + r * Math.sin(a)), cc[k % 4]) } P(6, 6, 'w'); P(7, 7, 'w'); P(6, 7, 'w'); P(7, 6, 'w') },
}

const DOMANDA: Disegno = ({ R }) => {
  R(4, 2, 6, 2, 'd')
  R(9, 3, 2, 3, 'd')
  R(6, 5, 4, 2, 'd')
  R(6, 7, 2, 2, 'd')
  R(6, 10, 2, 2, 'd')
}

export const LATO_SPILLA = N + 2

const cache = new Map<string, [string, string][]>()

/**
 * Pixel della spilla raggruppati per colore: [colore, tracciato SVG]. `metallo` assente = da prendere;
 * `nascosta` = segreta ancora da scoprire (punto interrogativo).
 */
export function pixelSpilla(id: string, gruppo: GruppoSpille, metallo: Metallo | undefined, nascosta = false): [string, string][] {
  const chiave = `${id}|${gruppo}|${metallo ?? ''}|${nascosta ? 1 : 0}`
  const pronta = cache.get(chiave)
  if (pronta) return pronta
  const celle = new Map<string, string>()
  const set = (x: number, y: number, c: string) => celle.set(`${x},${y}`, c)
  const m = metallo ? METALLI[metallo] : GRIGIO
  const campo = CAMPI[gruppo]
  for (let y = 0; y < N + 2; y++) for (let x = 0; x < N + 2; x++) if (Math.hypot(x - 2 - C, y - 2 - C) <= 14) set(x, y, 'var(--spilla-ombra)')
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = x - C, dy = y - C, d = Math.hypot(dx, dy)
      if (d > 14) continue
      if (d > 13) set(x, y, m.fuori)
      else if (d > 11.2) set(x, y, dx + dy < -6 ? m.chiaro : dx + dy > 6 ? m.scuro : m.medio)
      else if (d > 10.4) set(x, y, m.filo)
      else if (metallo) set(x, y, d > 8.8 && dx + dy > 4 ? campo[1] : campo[0])
      else set(x, y, (x + y) % 2 ? 'var(--spilla-campo1)' : 'var(--spilla-campo2)')
    }
  for (const [x, y] of [[6, 5], [7, 4], [5, 6], [8, 4]]) set(x, y, m.luce)
  const gl = nascosta ? glifo(DOMANDA, undefined, undefined) : glifo(DISEGNI[id], RIGHE[id], EXTRA[id])
  const o = (N - G) / 2
  gl.forEach((riga, j) =>
    riga.forEach((ch, i) => {
      if (ch) set(o + i, o + j, metallo ? COL[ch] : ch === 'k' ? 'var(--spilla-contorno)' : 'var(--spilla-disegno)')
    }),
  )
  if (!metallo)
    LUCCHETTO.forEach((riga, j) =>
      [...riga].forEach((ch, i) => {
        if (ch !== '.') set(19 + i, 18 + j, ch === 'o' ? 'var(--spilla-lucchetto)' : 'var(--spilla-lucchetto-corpo)')
      }),
    )
  const perColore = new Map<string, string>()
  for (const [k, c] of celle) {
    const [x, y] = k.split(',')
    perColore.set(c, (perColore.get(c) ?? '') + `M${x} ${y}h1v1h-1z`)
  }
  const out = [...perColore.entries()]
  cache.set(chiave, out)
  return out
}
