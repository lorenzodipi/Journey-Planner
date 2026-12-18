import { describe, expect, it } from 'vitest'
import { chiaveCard, debitiPerSpesa, pianoBilancia, totaliAperti } from './debitiSpese'
import { conRimborso } from './rimborsoSpesa'
import type { Expense, Rimborso } from '../types'

const fx = { base: 'EUR' }
const T = [{ id: 'lorenzo' }, { id: 'gaia' }]
const base: Expense = { id: 'e1', label: 'Negozio', amount: 100, currency: 'EUR', paidBy: 'lorenzo', spentAt: '2026-11-20T12:00:00Z', shares: [{ travelerId: 'lorenzo', weight: 1 }, { travelerId: 'gaia', weight: 1 }] }
const conTaxFree = conRimborso(base, { mode: 'percent', value: 10 })
const pagamento = (amount: number, fromId = 'gaia', toId = 'lorenzo', id = 'p1'): Rimborso => ({ id, fromId, toId, amount, currency: 'EUR', paidOn: '2026-11-21', status: 'confermato', createdAt: '2026-11-21T10:00:00Z', expenseId: 'e1' }) as Rimborso

describe('il rimborso di una spesa è una voce a sé', () => {
  it('spesa già saldata per intero: il rimborso resta da dare a chi aveva diviso la spesa', () => {
    const l = debitiPerSpesa([conTaxFree], T, fx, 'lorenzo', [], [pagamento(50)])
    const spesa = l.find((d) => !d.rimborso)!
    const rimb = l.find((d) => d.rimborso)!
    expect([spesa.verso, spesa.importo, spesa.stato]).toEqual(['devono', 50, 'pagato'])
    expect([rimb.verso, rimb.otherId, rimb.importo, rimb.residuo, rimb.stato]).toEqual(['devo', 'gaia', 5, 5, 'da_pagare'])
    expect(chiaveCard(rimb)).not.toBe(chiaveCard(spesa))
    // Gaia lo vede da ricevere
    const g = debitiPerSpesa([conTaxFree], T, fx, 'gaia', [], [pagamento(50)])
    expect(g.find((d) => d.rimborso)).toMatchObject({ verso: 'devono', residuo: 5 })
  })

  it('«Ho pagato» sul rimborso (legato alla spesa, nel verso opposto) chiude il rimborso, non la spesa', () => {
    const l = debitiPerSpesa([conTaxFree], T, fx, 'lorenzo', [], [pagamento(50), pagamento(5, 'lorenzo', 'gaia', 'p2')])
    expect(l.every((d) => d.stato === 'pagato')).toBe(true)
    expect(l.find((d) => d.rimborso)!.pagato).toBe(5)
  })

  it('spesa ancora da saldare: il rimborso si scala e resta da dare solo il netto', () => {
    const l = debitiPerSpesa([conTaxFree], T, fx, 'lorenzo', [], [])
    expect(l.find((d) => !d.rimborso)).toMatchObject({ importo: 50, residuo: 45, scalato: 5, stato: 'da_pagare' })
    expect(l.find((d) => d.rimborso)).toMatchObject({ importo: 5, residuo: 0, scalato: 5, stato: 'pagato' })
    expect(totaliAperti(l)).toEqual({ daDare: 0, daRicevere: 45 })
    expect(pianoBilancia(l, 'lorenzo', 'gaia')).toMatchObject({ daPagare: 45, chiPaga: 'altro', compensato: 0 })
  })

  it('pagata al netto prima del rimborso: tutto chiuso, niente da dare due volte', () => {
    const l = debitiPerSpesa([conTaxFree], T, fx, 'lorenzo', [], [pagamento(45)])
    expect(l.every((d) => d.stato === 'pagato' && d.residuo === 0)).toBe(true)
  })

  it('senza rimborso le voci restano una per spesa', () => {
    const l = debitiPerSpesa([base], T, fx, 'lorenzo', [], [])
    expect(l).toHaveLength(1)
    expect(l[0].rimborso).toBeUndefined()
  })
})
