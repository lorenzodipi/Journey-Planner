import { describe, expect, it } from 'vitest'
import type { Expense } from '../types'
import { expenseOwed, expensePaid } from './budget'
import { colonneRimborso, conRimborso, importoRimborso, lordo, rimborsoDaRiga } from './rimborsoSpesa'
import { mapExpenses, type ExpenseRow } from './moneyData'

const fx = { base: 'JPY', local: 'JPY', rate: 1 }
const tr = [{ id: 'a' }, { id: 'b' }]
const spesa = (x: Partial<Expense> = {}): Expense => ({ id: 'e', label: 'Negozio', amount: 11800, currency: 'JPY', paidBy: 'a', spentAt: '2026-11-24T03:00:00Z', shares: [{ travelerId: 'a', weight: 1 }, { travelerId: 'b', weight: 1 }], ...x })

describe('rimborso su una spesa', () => {
  it('in percentuale, arrotondato ai decimali della valuta e mai oltre lo scontrino', () => {
    expect(importoRimborso(11800, 'JPY', { mode: 'percent', value: 10 })).toBe(1180)
    expect(importoRimborso(7355, 'JPY', { mode: 'percent', value: 10 })).toBe(736)
    expect(importoRimborso(12.35, 'EUR', { mode: 'percent', value: 10 })).toBe(1.24)
    expect(importoRimborso(50, 'EUR', { mode: 'fixed', value: 80 })).toBe(50)
  })

  it('la spesa vale al netto: lo incassa chi ha pagato e si divide come la spesa', () => {
    const e = conRimborso(spesa(), { mode: 'percent', value: 10, note: 'Tax free' })
    expect(e.amount).toBe(10620)
    expect(e.refund).toMatchObject({ importo: 1180, note: 'Tax free', lordo: { amount: 11800 } })
    expect(expensePaid(e, fx)).toEqual([{ travelerId: 'a', amount: 10620 }])
    expect(expenseOwed(e, tr, fx)).toEqual([{ travelerId: 'a', amount: 5310 }, { travelerId: 'b', amount: 5310 }])
  })

  it('con più paganti e quote fisse cala tutto in proporzione', () => {
    const e = conRimborso(spesa({ amount: 100, currency: 'EUR', payers: [{ travelerId: 'a', amount: 60 }, { travelerId: 'b', amount: 40 }], splitMode: 'fixed', shares: [{ travelerId: 'a', weight: 1, amount: 70 }, { travelerId: 'b', weight: 1, amount: 30 }] }), { mode: 'fixed', value: 10 })
    expect(e.amount).toBe(90)
    expect(e.payers).toEqual([{ travelerId: 'a', amount: 54 }, { travelerId: 'b', amount: 36 }])
    expect(e.shares.map((s) => s.amount)).toEqual([63, 27])
  })

  it('si toglie e si cambia sempre partendo dallo scontrino', () => {
    const e = conRimborso(spesa(), { mode: 'percent', value: 10 })
    expect(conRimborso(e, { mode: 'percent', value: 8 }).amount).toBe(10856)
    const via = conRimborso(e, null)
    expect(via.amount).toBe(11800)
    expect(via.refund).toBeUndefined()
    expect(lordo(e).amount).toBe(11800)
    expect(lordo(spesa())).toEqual(spesa())
  })

  it('colonne e righe del database', () => {
    expect(colonneRimborso(null)).toEqual({ refund_mode: null, refund_value: null, refund_note: null })
    expect(colonneRimborso({ mode: 'percent', value: 10, note: '  Tax free ' })).toEqual({ refund_mode: 'percent', refund_value: 10, refund_note: 'Tax free' })
    expect(rimborsoDaRiga({ refund_mode: 'percent', refund_value: '10', refund_note: null })).toEqual({ mode: 'percent', value: 10 })
    expect(rimborsoDaRiga({ refund_mode: 'boh', refund_value: 10 })).toBeNull()
    expect(rimborsoDaRiga({})).toBeNull()
    const riga = { id: 'e', trip_id: 't', day_id: null, label: 'Negozio', category: 'Altro', amount: '11800', currency: 'JPY', fx_rate: null, paid_by: 'a', spent_at: '2026-11-24T03:00:00Z', notes: null, refund_mode: 'percent', refund_value: 10 } as ExpenseRow
    const [letta] = mapExpenses([riga], [{ id: 's1', trip_id: 't', expense_id: 'e', traveler_id: 'a', weight: 1 }, { id: 's2', trip_id: 't', expense_id: 'e', traveler_id: 'b', weight: 1 }] as never, 't')
    expect(letta.amount).toBe(10620)
    expect(letta.refund?.lordo.amount).toBe(11800)
  })
})
