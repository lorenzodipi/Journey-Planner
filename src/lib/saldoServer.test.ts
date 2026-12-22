// L'uscita dal viaggio (0078) si controlla nell'app e sul server: i due calcoli del saldo devono dare lo stesso numero,
// se no qualcuno resterebbe bloccato (o uscirebbe) per sbaglio. Viaggi casuali, stesse righe da una parte e dall'altra.
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { describe, expect, it } from 'vitest'
import type { Trip } from '../types'
import { conCosti, indiceCosti } from './costiPrivati'
import { mapFlights, mapStays, mapTransports } from './logistics'
import { mapConfirmed, mapExpenses } from './moneyData'
import { mapBookings } from './planningData'
import { riassunto } from './spese'
import { contiAperti } from './uscita'

const sql = readFileSync(new URL('../../supabase/migrations/0078_sicurezza_e_uscita.sql', import.meta.url), 'utf8')
const funzione = /create or replace function public\.saldo_viaggiatore[\s\S]*?\n\$\$;/.exec(sql)![0]

let seme = 7
const caso = () => ((seme = (seme * 1103515245 + 12345) % 2147483648) / 2147483648)
const uno = <T,>(l: readonly T[]): T => l[Math.floor(caso() * l.length)]
const soldi = (max = 400) => Math.round((1 + caso() * max) * 100) / 100
let n = 0
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`

type Riga = Record<string, unknown>
const TAB = {
  trips: 'id uuid, base_currency char(3), local_currency char(3), fx_rate numeric, fx_rates jsonb',
  trip_travelers: 'id uuid, trip_id uuid, position float8, deleted_at timestamptz',
  expenses: 'id uuid, trip_id uuid, label text, amount numeric(12,2), currency char(3), fx_rate numeric, split_mode text, paid_by uuid, refund_mode text, refund_value numeric, source_kind text, source_id uuid, spent_at timestamptz, deleted_at timestamptz',
  expense_payers: 'expense_id uuid, traveler_id uuid, amount numeric(14,2)',
  expense_shares: 'expense_id uuid, traveler_id uuid, weight numeric, percent numeric(7,4), amount numeric(14,2), deleted_at timestamptz',
  stays: 'id uuid, trip_id uuid, name text, check_in date, check_out date, currency char(3), for_travelers uuid[], deleted_at timestamptz',
  flights: 'id uuid, trip_id uuid, title text, currency char(3), scope text, for_travelers uuid[], deleted_at timestamptz',
  transports: 'id uuid, trip_id uuid, from_label text, to_label text, currency char(3), scope text, for_travelers uuid[], deleted_at timestamptz',
  bookings: 'id uuid, trip_id uuid, title text, cost numeric(12,2), currency char(3), scope text, for_travelers uuid[], payer_ids uuid[], paid_by uuid, split_mode text, split_shares jsonb, payer_amounts jsonb, deleted_at timestamptz',
  trip_costs: 'kind text, ref_id uuid, trip_id uuid, data jsonb',
  settlements: 'id uuid, trip_id uuid, from_traveler uuid, to_traveler uuid, amount numeric(14,2), currency text',
} as const

function divisione(chi: string[], tot: number): Riga {
  const modo = uno(['equal', 'percent', 'fixed'] as const)
  if (modo === 'equal' || chi.length < 2) return { split_mode: null, split_shares: null }
  const primo = modo === 'percent' ? 30 : Math.round(tot * 25) / 100
  const altri = (modo === 'percent' ? 100 : tot) - primo
  const v = chi.map((_, i) => (i === 0 ? primo : i === 1 ? Math.round(altri * 100) / 100 : 0))
  return { split_mode: modo, split_shares: chi.map((t, i) => ({ travelerId: t, [modo === 'percent' ? 'percent' : 'amount']: v[i] })) }
}
const paganti = (tutti: string[], tot: number): Riga => {
  const k = uno([0, 1, 2, 3])
  if (k === 0) return { paid_by: null, payer_ids: null, payer_amounts: null }
  if (k === 1 || tutti.length < 2) return { paid_by: uno(tutti), payer_ids: null, payer_amounts: null }
  if (k === 2) return { paid_by: null, payer_ids: tutti.slice(0, 2), payer_amounts: null }
  const a = Math.round(tot * 40) / 100
  return { paid_by: tutti[0], payer_ids: tutti.slice(0, 2), payer_amounts: [{ travelerId: tutti[0], amount: a }, { travelerId: tutti[1], amount: Math.round((tot - a) * 100) / 100 }] }
}

function viaggio() {
  const t = id()
  const tutti = Array.from({ length: uno([1, 2, 3, 4]) }, id)
  const valute = ['EUR', 'EUR', 'JPY', 'USD', 'PEN']
  const r: Record<keyof typeof TAB, Riga[]> = {
    trips: [{ id: t, base_currency: 'EUR', local_currency: 'JPY', fx_rate: 0.0062, fx_rates: { USD: 0.92 } }],
    trip_travelers: tutti.map((x, i) => ({ id: x, trip_id: t, position: i, deleted_at: null })),
    expenses: [], expense_payers: [], expense_shares: [], stays: [], flights: [], transports: [], bookings: [], trip_costs: [], settlements: [],
  }
  const per = () => (caso() < 0.5 ? null : tutti.slice(0, 1 + Math.floor(caso() * tutti.length)))
  for (let i = 0; i < 5; i++) {
    const e = id(), tot = soldi(), modo = uno(['equal', 'percent', 'fixed'])
    const reso = caso() < 0.3
    r.expenses.push({ id: e, trip_id: t, label: 'S', amount: tot, currency: uno(valute), fx_rate: caso() < 0.2 ? 0.27 : null, split_mode: modo, paid_by: caso() < 0.9 ? uno(tutti) : null, refund_mode: reso ? uno(['percent', 'fixed']) : null, refund_value: reso ? 10 : null, source_kind: null, source_id: null, spent_at: `2026-05-0${i + 1}T10:00:00Z`, deleted_at: null })
    if (tutti.length > 1 && caso() < 0.3) {
      const a = Math.round(tot * 30) / 100
      r.expense_payers.push({ expense_id: e, traveler_id: tutti[0], amount: a }, { expense_id: e, traveler_id: tutti[1], amount: Math.round((tot - a) * 100) / 100 })
    }
    if (caso() < 0.8 || modo !== 'equal') {
      const primo = modo === 'percent' ? 35 : Math.round(tot * 35) / 100
      const resto = Math.round(((modo === 'percent' ? 100 : tot) - primo) * 100) / 100
      tutti.forEach((x, k) => {
        const v = tutti.length === 1 ? (modo === 'percent' ? 100 : tot) : k === 0 ? primo : k === 1 ? resto : 0
        r.expense_shares.push({ expense_id: e, traveler_id: x, weight: modo === 'equal' ? uno([1, 2]) : 1, percent: modo === 'percent' ? v : null, amount: modo === 'fixed' ? v : null, deleted_at: null })
      })
    }
  }
  for (const kind of ['stay', 'flight', 'transport', 'booking'] as const)
    for (let i = 0; i < 2; i++) {
      const v = id(), costo = soldi(), chi = per(), ambito = kind === 'stay' ? 'total' : uno(['total', 'per_person'])
      const beneficiari = chi ?? tutti
      const tot = ambito === 'per_person' ? Math.round(costo * beneficiari.length * 100) / 100 : costo
      const soldiVoce = { ...paganti(tutti, tot), ...divisione(beneficiari, tot), ...(kind === 'stay' ? { payer_ids: null } : {}) } // un alloggio non ha `payer_ids`
      const base = { id: v, trip_id: t, currency: uno(valute), for_travelers: chi, deleted_at: null }
      if (kind === 'stay') r.stays.push({ ...base, name: 'A', check_in: '2026-05-01', check_out: '2026-05-03' })
      if (kind === 'flight') r.flights.push({ ...base, title: 'V', scope: ambito })
      if (kind === 'transport') r.transports.push({ ...base, from_label: 'a', to_label: 'b', scope: ambito })
      if (kind === 'booking') r.bookings.push({ ...base, title: 'P', scope: ambito, cost: costo, ...soldiVoce })
      else r.trip_costs.push({ kind, ref_id: v, trip_id: t, data: { [kind === 'stay' ? 'total_cost' : 'cost']: costo, [kind === 'transport' ? 'bought' : 'paid']: caso() < 0.8, ...soldiVoce } })
    }
  if (tutti.length > 1) for (let i = 0; i < 2; i++) r.settlements.push({ id: id(), trip_id: t, from_traveler: tutti[i], to_traveler: tutti[1 - i], amount: soldi(80), currency: 'EUR' })
  return { t, tutti, r }
}

function comeApp({ t, tutti, r }: ReturnType<typeof viaggio>): Trip {
  const costi = indiceCosti(r.trip_costs as never)
  return {
    id: t, startDate: '2026-05-01', endDate: '2026-05-10', timezone: 'Europe/Rome', baseCurrency: 'EUR', localCurrency: 'JPY', fxRate: 0.0062, fxRates: { USD: 0.92 },
    travelers: tutti.map((x) => ({ id: x, name: 'x', color: '#000' })), days: [], places: [], categories: [], expenseCategories: [], budget: [], checklist: [],
    expenses: mapExpenses(r.expenses as never, r.expense_shares as never, t, new Map(), r.expense_payers as never),
    stays: mapStays(conCosti(r.stays as never, 'stay', costi), t),
    flights: mapFlights(conCosti(r.flights as never, 'flight', costi), [], t),
    transports: mapTransports(conCosti(r.transports as never, 'transport', costi), t),
    bookings: mapBookings(r.bookings as never, t),
    settled: mapConfirmed(r.settlements as never, t),
  } as unknown as Trip
}

describe('saldo per l’uscita dal viaggio: app e server', () => {
  it('danno lo stesso saldo su viaggi casuali', async () => {
    const db = new PGlite()
    for (const [tab, col] of Object.entries(TAB)) await db.exec(`create table public.${tab} (${col})`)
    await db.exec('create function public.my_confirmed_settlements() returns setof public.settlements language sql stable as $$ select * from public.settlements $$')
    await db.exec(funzione)
    let diversi = 0
    for (let i = 0; i < 60; i++) {
      const v = viaggio()
      for (const [tab, righe] of Object.entries(v.r)) if (righe.length) await db.query(`insert into public.${tab} select * from jsonb_populate_recordset(null::public.${tab}, $1::jsonb)`, [JSON.stringify(righe)])
      const trip = comeApp(v)
      for (const p of v.tutti) {
        const server = Number((await db.query<{ s: string }>('select public.saldo_viaggiatore($1,$2) s', [v.t, p])).rows[0].s)
        const app = riassunto(trip, p).mioSaldo ?? 0
        // al centesimo per voce: 13 voci al massimo
        expect(Math.abs(server - app), `viaggio ${i}: server ${server}, app ${app}`).toBeLessThan(0.2)
        if (Math.abs(app) > 1) diversi++
      }
    }
    expect(diversi).toBeGreaterThan(50) // i viaggi casuali hanno davvero dei conti aperti
  }, 60_000)
})

describe('contiAperti', () => {
  const v = viaggio()
  const base = { ...comeApp(v), travelers: [{ id: 'a', name: 'A', color: '' }, { id: 'b', name: 'B', color: '' }], stays: [], flights: [], transports: [], bookings: [], settled: [], settlements: [] } as unknown as Trip
  const spesa = { id: 'e', label: 'Cena', amount: 40, currency: 'EUR', paidBy: 'a', spentAt: '2026-05-02T10:00:00Z', shares: [] }
  const pagato = { id: 'r', fromId: 'b', toId: 'a', amount: 20, currency: 'EUR', paidOn: '2026-05-03', createdAt: '2026-05-03T10:00:00Z', status: 'confermato', expenseId: 'e' }
  it('senza spese o con tutto pagato si può uscire', () => {
    expect(contiAperti({ ...base, expenses: [] }, 'b')).toBeNull()
    expect(contiAperti({ ...base, expenses: [spesa], settled: [pagato], settlements: [pagato] } as unknown as Trip, 'b')).toBeNull()
  })
  it('chi deve dare e chi deve ricevere restano dentro', () => {
    const t = { ...base, expenses: [spesa] } as unknown as Trip
    expect(contiAperti(t, 'b')).toMatchObject({ daDare: 20, daRicevere: 0 })
    expect(contiAperti(t, 'a')).toMatchObject({ daDare: 0, daRicevere: 20 })
  })
  it('un rimborso in attesa di risposta blocca l’uscita', () => {
    expect(contiAperti({ ...base, expenses: [], settlements: [{ ...pagato, status: 'in_attesa', expenseId: undefined }] } as unknown as Trip, 'b')).toMatchObject({ inAttesa: 1 })
  })
})
