import { describe, expect, it } from 'vitest'
import { categoryIcon, glifoCategoria, PIN_ICONS, type PinIcon } from './categoryIcon'

describe('icona della categoria', () => {
  const cases: [string, PinIcon][] = [
    ['Tempio', 'temple'],
    ['Santuario', 'temple'],
    ['Cibo', 'food'],
    ['Ristorante', 'food'],
    ['Street food', 'food'],
    ['Caffè', 'cafe'],
    ['Shopping', 'shopping'],
    ['Mercato', 'shopping'],
    ['Natura', 'nature'],
    ['Parco', 'nature'],
    ['Parco divertimenti', 'fun'],
    ['Quartiere', 'district'],
    ['Punto panoramico', 'viewpoint'],
    ['Museo', 'museum'],
    ['Castello', 'castle'],
    ['Onsen', 'spa'],
    ['Alloggio', 'stay'],
    ['Casa', 'home'],
    ['Appartamento', 'stay'],
    ['Stazione', 'train'],
    ['Treno', 'train'],
    ['Stazione dei treni', 'train'],
    ['Metro', 'train'],
    ['Aeroporto', 'airport'],
    ['Aeroporto Internazionale del Kansai', 'airport'],
    ['Autobus', 'transit'],
    ['Traghetto', 'transit'],
    ['Porto', 'transit'],
    ['Vita notturna', 'night'],
    ['Supermercato', 'grocery'],
    ['Supermercati', 'grocery'],
    ['Minimarket', 'grocery'],
    ['Benzinaio', 'fuel'],
    ['Benzinai', 'fuel'],
    ['Distributore di carburante', 'fuel'],
    ['Stazione di servizio', 'fuel'],
    ['Regali', 'gift'],
    ['Regalo per la nonna', 'gift'],
    ['Biglietti e ingressi', 'ticket'],
    ['Ingressi', 'ticket'],
    ['Biglietto del treno', 'train'],
    ['Farmacia', 'health'],
    ['Salute e farmacia', 'health'],
    ['Abbigliamento', 'clothes'],
    ['Lavanderia', 'laundry'],
    ['Parcheggio', 'parking'],
    ['Contanti e mance', 'cash'],
    ['Mance', 'cash'],
    ['Prelievo bancomat', 'cash'],
    ['  TEMPIO  ', 'temple'],
    ['', 'pin'],
    ['Boh', 'pin'],
  ]
  it.each(cases)('«%s» → %s', (label, icon) => expect(categoryIcon(label)).toBe(icon))

  it('senza categoria usa il segnaposto', () => {
    expect(categoryIcon(undefined)).toBe('pin')
    expect(categoryIcon(null)).toBe('pin')
  })

  it('ogni icona ha un disegno', () => {
    for (const icon of Object.keys(PIN_ICONS) as PinIcon[]) expect(PIN_ICONS[icon].icon[4]).toBeTruthy()
  })
})

describe('categorie del viaggio: ognuna la sua icona', () => {
  it('attrazione, divertimento, svago, teatro, cibo, casa, alloggio, tempio e cattedrale sono tutte diverse', () => {
    const nomi = ['Attrazione', 'Divertimento', 'Svago', 'Teatro', 'Cibo', 'Casa', 'Alloggio', 'Tempio', 'Cattedrale', 'Museo', 'Scultura', 'cimitero', 'Monumento', 'Spiaggia', 'stadio', 'Fiera', 'Escursione fluviale', 'Natura', 'Relax', 'Stazione', 'Aeroporto', 'Benzinaio', 'Shopping', 'Quartiere', 'Punto Panoramico']
    const icone = nomi.map((n) => categoryIcon(n))
    expect(categoryIcon('Ristorante')).toBe('food')
    expect(icone).not.toContain('pin')
    expect(new Set(icone).size).toBe(nomi.length)
  })
})

describe('glifoCategoria', () => {
  it('dà un glifo dello sprite che esiste', () => {
    expect(glifoCategoria('Tempio')).toBe('g-cat-temple')
    expect(glifoCategoria('Assicurazione')).toBe('g-sez-shield')
    expect(glifoCategoria('')).toBe('g-cat-pin')
  })
})

describe('icone della fila delle spese', () => {
  it('ogni icona sceglibile ha il disco, la variante per la mappa e il glifo nello sprite', async () => {
    const { SPRITE } = await import('../ui/spriteData')
    const { ICONE_CATEGORIA, ICONE_SPESA } = await import('./categoryIcon')
    for (const { id } of ICONE_SPESA) for (const sym of [`i-cat-${id}`, `i-cat-${id}-w`, `g-cat-${id}`]) expect(SPRITE).toContain(`id="${sym}"`)
    for (const { id } of ICONE_CATEGORIA) expect(SPRITE).toContain(`id="i-cat-${id}"`)
    expect(new Set([...ICONE_CATEGORIA, ...ICONE_SPESA].map((x) => x.id)).size).toBe(ICONE_CATEGORIA.length + ICONE_SPESA.length)
  })
})
