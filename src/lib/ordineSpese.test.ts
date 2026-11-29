import { describe, expect, it } from 'vitest'
import { piuRecentiPrima, poiInseritaPrima } from './ordineSpese'

const s = (id: string, spentAt: string, createdAt?: string) => ({ id, spentAt, createdAt })

describe('ordine delle spese', () => {
  it('il giorno più recente sta sopra', () => {
    const l = [s('a', '2026-11-20T12:00:00Z'), s('b', '2026-11-22T12:00:00Z'), s('c', '2026-11-21T12:00:00Z')]
    expect(l.sort(piuRecentiPrima).map((x) => x.id)).toEqual(['b', 'c', 'a'])
  })

  it('nello stesso giorno l\'ultima inserita sta sopra', () => {
    const g = '2026-11-20T12:00:00Z'
    const l = [s('uno', g, '2026-11-20T08:00:00Z'), s('tre', g, '2026-11-20T18:30:00Z'), s('due', g, '2026-11-20T10:00:00Z')]
    expect(l.sort(piuRecentiPrima).map((x) => x.id)).toEqual(['tre', 'due', 'uno'])
  })

  it('senza data di inserimento non si rompe: le spese di prima vanno in fondo al giorno', () => {
    const g = '2026-11-20T12:00:00Z'
    const l = [s('vecchia', g), s('nuova', g, '2026-11-20T10:00:00Z')]
    expect(l.sort(piuRecentiPrima).map((x) => x.id)).toEqual(['nuova', 'vecchia'])
    expect(poiInseritaPrima({}, {})).toBe(0)
  })
})

describe('formati diversi dello stesso istante', () => {
  it('la spesa appena salvata (…Z) e quelle dal server (+00:00) si ordinano per istante, non per testo', () => {
    const vecchia = { spentAt: '2026-11-29T03:00:00+00:00', createdAt: '2026-11-29T01:00:00.123456+00:00' }
    const nuova = { spentAt: '2026-11-29T03:00:00.000Z', createdAt: '2026-11-29T13:39:00.000Z' }
    expect([vecchia, nuova].sort(piuRecentiPrima)[0]).toBe(nuova)
    expect([nuova, vecchia].sort(piuRecentiPrima)[0]).toBe(nuova)
  })
})
