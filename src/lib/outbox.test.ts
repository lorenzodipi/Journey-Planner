import { describe, expect, it, vi } from 'vitest'
import { demoTrip } from '../demo/demoTrip'
import { flushQueue, isTransient, type Entry, type Op } from './outbox'
import { applyQueue, checklistEntry, expenseEntry, rimborsoEntry } from './outboxLocal'
import type { ExpenseInput } from './moneyData'
import type { Trip } from '../types'

const trip: Trip = { ...demoTrip, expenses: [], checklist: [], expenseCategories: [] }

const input: ExpenseInput = {
  label: 'Ramen', category: 'Cibo', amount: 1200, currency: 'JPY', fxRate: 0.0056,
  paidBy: trip.travelers[0]?.id ?? null, spentDate: trip.startDate, notes: '', travelerIds: trip.travelers.map((t) => t.id),
}

const entry = (id: string, ops: Op[], local: Entry['local']): Entry => ({ id, at: 0, label: id, ops, local })

describe('coda offline: invio', () => {
  const op = (n: string): Op => ({ k: 'update', table: 't', id: n, patch: {} })

  it('invia tutto in ordine', async () => {
    const seen: string[] = []
    const r = await flushQueue(
      [entry('a', [op('1'), op('2')], { t: 'item.done', id: 'x', done: true }), entry('b', [op('3')], { t: 'item.done', id: 'y', done: true })],
      async (o) => void seen.push((o as { id: string }).id),
    )
    expect(seen).toEqual(['1', '2', '3'])
    expect(r).toEqual({ sent: ['a', 'b'], failed: [], stopped: false })
  })

  it('un errore di rete ferma tutto e lascia le voci in coda', async () => {
    const exec = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('TypeError: Failed to fetch'))
    const r = await flushQueue(
      [entry('a', [op('1')], { t: 'item.done', id: 'x', done: true }), entry('b', [op('2')], { t: 'item.done', id: 'y', done: true }), entry('c', [op('3')], { t: 'item.done', id: 'z', done: true })],
      exec,
    )
    expect(r.sent).toEqual(['a'])
    expect(r.stopped).toBe(true)
    expect(exec).toHaveBeenCalledTimes(2) // 'c' non è nemmeno tentata: l'ordine conta
  })

  it('un rifiuto definitivo segna solo quella voce', async () => {
    const exec = vi.fn().mockRejectedValueOnce(Object.assign(new Error('new row violates row-level security policy'), { status: 403 })).mockResolvedValue(undefined)
    const r = await flushQueue(
      [entry('a', [op('1')], { t: 'item.done', id: 'x', done: true }), entry('b', [op('2')], { t: 'item.done', id: 'y', done: true })],
      exec,
    )
    expect(r.failed).toEqual([{ id: 'a', error: 'new row violates row-level security policy' }])
    expect(r.sent).toEqual(['b'])
  })

  it('classifica gli errori', () => {
    expect(isTransient(new Error('Failed to fetch'))).toBe(true)
    expect(isTransient(Object.assign(new Error('x'), { status: 503 }))).toBe(true)
    expect(isTransient(Object.assign(new Error('JWT expired'), { status: 401 }))).toBe(true)
    expect(isTransient(Object.assign(new Error('permission denied'), { status: 403 }))).toBe(false)
    expect(isTransient(Object.assign(new Error('duplicate key'), { status: 409 }))).toBe(false)
  })
})

describe('coda offline: vista locale', () => {
  it('una nuova spesa compare subito, con quote e giorno', () => {
    const e = expenseEntry(trip, input)
    // la categoria «Cibo» non esiste ancora: si crea prima della spesa che la usa
    expect(e.ops).toHaveLength(3)
    expect(e.ops[0]).toMatchObject({ k: 'upsert', table: 'expense_categories', row: { label: 'Cibo', trip_id: trip.id } })
    expect(e.ops[1]).toMatchObject({ k: 'upsert', table: 'expenses' })
    const shown = applyQueue([trip], [entry('1', e.ops, e.local)])
    expect(shown[0].expenses).toHaveLength(1)
    expect(shown[0].expenses[0]).toMatchObject({ label: 'Ramen', amount: 1200, currency: 'JPY', category: 'Cibo' })
    expect(shown[0].expenses[0].shares).toHaveLength(trip.travelers.length)
    expect(shown[0].expenseCategories.map((c) => c.label)).toEqual(['Cibo'])
    expect(shown[0].expenses[0].categoryId).toBe(shown[0].expenseCategories[0].id)
  })

  it('una categoria che esiste già (anche con altre maiuscole) non viene creata di nuovo', () => {
    const first = expenseEntry(trip, input)
    const base = applyQueue([trip], [entry('1', first.ops, first.local)])[0]
    const second = expenseEntry(base, { ...input, label: 'Sushi', category: ' cibo ' })
    expect(second.ops).toHaveLength(2) // spesa + quote, nessuna nuova categoria
    const shown = applyQueue([base], [entry('2', second.ops, second.local)])[0]
    expect(shown.expenseCategories).toHaveLength(1)
    expect(shown.expenses.every((x) => x.categoryId === shown.expenseCategories[0].id)).toBe(true)
  })

  it('l\'icona scelta per una categoria che esiste già con lo stesso nome la aggiorna', () => {
    const first = expenseEntry(trip, { ...input, categoryIcon: 'fun' })
    const base = applyQueue([trip], [entry('1', first.ops, first.local)])[0]
    const second = expenseEntry(base, { ...input, label: 'Opera', category: 'cibo', categoryIcon: 'theater' })
    expect(second.ops).toHaveLength(3) // icona + spesa + quote, nessuna nuova categoria
    expect(second.ops[0]).toMatchObject({ k: 'update', table: 'expense_categories', patch: { icon: 'theater' } })
    // senza icona scelta, quella della categoria resta com'è
    const third = expenseEntry(base, { ...input, label: 'Altro', category: 'cibo' })
    expect(third.ops).toHaveLength(2)
  })

  it('la categoria appena creata con il documento non si crea un\'altra volta (0084)', () => {
    const e = expenseEntry(trip, { ...input, category: 'Garanzie', categoryIcon: 'cash', categoryId: 'nuova' })
    expect(e.ops.some((o) => 'table' in o && o.table === 'expense_categories')).toBe(false)
    expect(e.local).toMatchObject({ expense: { category: 'Garanzie', categoryId: 'nuova' } })
  })

  it('senza categoria: nessuna categoria creata e spesa senza collegamento', () => {
    const e = expenseEntry(trip, { ...input, category: '  ' })
    expect(e.ops).toHaveLength(2)
    const shown = applyQueue([trip], [entry('1', e.ops, e.local)])[0]
    expect(shown.expenses[0].categoryId).toBeUndefined()
    expect(shown.expenseCategories).toHaveLength(0)
  })

  it('applicare due volte la stessa voce non duplica', () => {
    const e = expenseEntry(trip, input)
    const q = [entry('1', e.ops, e.local)]
    const once = applyQueue([trip], q)
    const twice = applyQueue(once, q)
    expect(twice[0].expenses).toHaveLength(1)
  })

  it('rimborso in coda: la spesa vale al netto, una modifica lo tiene, si toglie', () => {
    const created = expenseEntry(trip, input)
    const base = applyQueue([trip], [entry('1', created.ops, created.local)])
    const id = base[0].expenses[0].id
    const r = rimborsoEntry([id], { mode: 'percent', value: 10, note: 'Tax free' })
    expect(r.ops[0]).toMatchObject({ k: 'update', table: 'expenses', id, patch: { refund_mode: 'percent', refund_value: 10, refund_note: 'Tax free' } })
    const conR = applyQueue(base, [entry('2', r.ops, r.local)])
    expect(conR[0].expenses[0].amount).toBe(1080)
    // si rilegge due volte senza togliere il rimborso due volte
    expect(applyQueue(conR, [entry('2', r.ops, r.local)])[0].expenses[0].amount).toBe(1080)
    const edit = expenseEntry(conR[0], { ...input, amount: 2000 }, conR[0].expenses[0])
    expect(edit.ops[0]).toMatchObject({ k: 'update', patch: { amount: 2000 } })
    expect((edit.ops[0] as { patch: Record<string, unknown> }).patch).not.toHaveProperty('refund_mode')
    const edited = applyQueue(conR, [entry('3', edit.ops, edit.local)])
    expect(edited[0].expenses[0].amount).toBe(1800)
    const via = rimborsoEntry([id, 'altra'], null)
    expect(via.ops[0]).toMatchObject({ k: 'updateMany', ids: [id, 'altra'], patch: { refund_mode: null, refund_value: null, refund_note: null } })
    expect(applyQueue(edited, [entry('4', via.ops, via.local)])[0].expenses[0].amount).toBe(2000)
  })

  it('modifica ed eliminazione in coda', () => {
    const created = expenseEntry(trip, input)
    const base = applyQueue([trip], [entry('1', created.ops, created.local)])
    const existing = base[0].expenses[0]
    const edit = expenseEntry(base[0], { ...input, label: 'Ramen speciale' }, existing)
    expect(edit.ops[0]).toMatchObject({ k: 'update', id: existing.id })
    expect(edit.ops).toHaveLength(2) // la categoria «Cibo» c'è già
    const edited = applyQueue(base, [entry('2', edit.ops, edit.local)])
    expect(edited[0].expenses[0].label).toBe('Ramen speciale')
    const gone = applyQueue(edited, [entry('3', [], { t: 'expense.deleted', id: existing.id, deleted: true })])
    expect(gone[0].expenses).toHaveLength(0)
  })

  it('checklist: nuova voce, spunta, eliminazione', () => {
    const c = checklistEntry(trip.id, { text: 'Passaporto', kind: 'docs', travelerId: null, dueDate: '' }, 1000)
    let shown = applyQueue([trip], [entry('1', c.ops, c.local)])
    const id = shown[0].checklist[0].id
    expect(shown[0].checklist[0]).toMatchObject({ text: 'Passaporto', done: false })
    shown = applyQueue(shown, [entry('2', [], { t: 'checklist.done', id, done: true })])
    expect(shown[0].checklist[0].done).toBe(true)
    shown = applyQueue(shown, [entry('3', [], { t: 'checklist.deleted', id, deleted: true })])
    expect(shown[0].checklist).toHaveLength(0)
  })

  it('checklist: eliminare più voci insieme è una sola modifica in coda', () => {
    const mk = (text: string, pos: number) => checklistEntry(trip.id, { text, kind: 'docs', travelerId: null, dueDate: '' }, pos)
    const made = [mk('A', 1000), mk('B', 2000), mk('C', 3000)]
    let shown = applyQueue([trip], made.map((m, n) => entry(String(n), m.ops, m.local)))
    const ids = shown[0].checklist.map((c) => c.id)
    expect(ids).toHaveLength(3)
    const bulk: Op = { k: 'updateMany', table: 'checklist_items', ids: ids.slice(0, 2), patch: { deleted_at: 'x' } }
    shown = applyQueue(shown, [entry('9', [bulk], { t: 'checklist.deletedMany', ids: ids.slice(0, 2), deleted: true })])
    expect(shown[0].checklist.map((c) => c.id)).toEqual([ids[2]])
  })

  it('checklist: cambiare la categoria a più voci insieme è una sola modifica in coda', () => {
    const mk = (text: string, pos: number) => checklistEntry(trip.id, { text, kind: 'todo', travelerId: null, dueDate: '', v2: true, category: 'Mak-up' }, pos)
    const made = [mk('A', 1000), mk('B', 2000), mk('C', 3000)]
    let shown = applyQueue([trip], made.map((m, n) => entry(String(n), m.ops, m.local)))
    const ids = shown[0].checklist.map((c) => c.id)
    const bulk: Op = { k: 'updateMany', table: 'checklist_items', ids: ids.slice(0, 2), patch: { category: 'Make-up', kind: 'todo' } }
    shown = applyQueue(shown, [entry('9', [bulk], { t: 'checklist.category', ids: ids.slice(0, 2), category: 'Make-up', kind: 'todo' })])
    expect(shown[0].checklist.map((c) => c.category)).toEqual(['Make-up', 'Make-up', 'Mak-up'])
  })

  it('le voci rifiutate non si vedono', () => {
    const e = expenseEntry(trip, input)
    const rejected: Entry = { ...entry('1', e.ops, e.local), error: 'no' }
    expect(applyQueue([trip], [rejected])[0].expenses).toHaveLength(0)
  })
})
