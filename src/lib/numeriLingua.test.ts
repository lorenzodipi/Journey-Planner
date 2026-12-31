// Gli importi scritti a mano con l'app in inglese: «17,857» sono diciassettemila, non 17,86 (e in italiano resta come prima).
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { _impostaPerTest } from '../i18n'
import { calcola, leggiImporto, premi } from './calcolo'
import { corrispondeSpesa } from './cercaImporto'
import { fieldText } from './fx'
import { amountToText, formatMoney, parseAmount, parseRate, testoNumero } from './money'

afterEach(() => _impostaPerTest('it', 'it-IT', {}))

describe('importi in inglese', () => {
  beforeEach(() => _impostaPerTest('en', 'en-GB', {}))
  it('la virgola separa le migliaia, il punto i decimali', () => {
    for (const [s, n] of [['17,857', 17857], ['1,234.50', 1234.5], ['3,000', 3000], ['1,234,567', 1234567], ['12.5', 12.5], ['1.234', 1.23], ['300', 300]] as const) expect(parseAmount(s)).toBe(n)
  })
  it('la virgola dei decimali vale ancora, se non può essere un gruppo di migliaia', () => {
    expect(parseAmount('12,5')).toBe(12.5)
    expect(parseAmount('0,125')).toBe(0.13)
    expect(parseAmount('1.234,50')).toBe(1234.5)
  })
  it('ciò che l\'app scrive nei campi si rilegge uguale', () => {
    for (const n of [0.5, 12.5, 1234.5, 17857, 1234567.89]) {
      expect(parseAmount(amountToText(n))).toBe(n)
      expect(parseAmount(testoNumero(n))).toBe(n)
      expect(parseAmount(n.toLocaleString('en-GB'))).toBe(n)
    }
    expect(formatMoney(17857, 'JPY')).toContain('17,857')
  })
  it('calcoli e tastierino con il punto', () => {
    expect(calcola('1,200.50+0.50')).toBe(1201)
    expect(leggiImporto('17,857÷2')).toBe(8928.5)
    let t = ''
    for (const k of ['.', '.', '5', '+', '1', '.', '×', '2']) t = premi(t, k)
    expect(t).toBe('0.5+1×2')
  })
  it('ricerca per importo', () => {
    expect(corrispondeSpesa('17,857', [], [{ valore: 17857, decimali: 0 }])).toBe(true)
    expect(corrispondeSpesa('1.5', [], [{ valore: 1.5, decimali: 2 }])).toBe(true)
  })
  it('il cambio accetta punto e virgola', () => {
    expect(fieldText(1.085)).toBe('1.09')
    expect(parseRate('1.085')).toBe(1.085)
    expect(parseRate('1,085')).toBe(1.085)
  })
  it('gruppi indiani', () => {
    _impostaPerTest('en', 'en-IN', {})
    expect(parseAmount('1,23,456.50')).toBe(123456.5)
    expect(parseAmount('1,23,456')).toBe(123456)
  })
})

describe('importi in italiano', () => {
  it('come prima, e 0.125 non sono 125', () => {
    for (const [s, n] of [['17.857', 17857], ['1.234,50', 1234.5], ['12,5', 12.5], ['12.5', 12.5], ['1,234', 1.23], ['0.125', 0.13], ['1,234.50', 1234.5]] as const) expect(parseAmount(s)).toBe(n)
    for (const n of [0.5, 1234.5, 17857]) expect(parseAmount(n.toLocaleString('it-IT'))).toBe(n)
  })
})
