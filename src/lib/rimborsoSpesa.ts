// Rimborso su una spesa (0063, es. il tax free). Lo scontrino resta quello pagato; nei conti la spesa vale al netto:
// il rimborso lo incassa chi ha pagato (con più paganti, in proporzione a quanto ha versato) e si divide come la spesa
// (le quote fisse calano in proporzione; parti uguali e percentuali restano come sono).
// Le spese lette dal database arrivano già al netto (`mapExpenses`): `refund.lordo` tiene lo scontrino di partenza.
import type { DatiRimborso, Expense, ExpenseShare, ModoRimborso } from '../types'
import { decimalsOf } from './fx'
import { scaleTo } from './ripartizione'

const arrotonda = (v: number, currency: string) => {
  const f = 10 ** decimalsOf(currency)
  return Math.round(v * f) / f
}

/** Quanto torna, nella valuta della spesa: mai meno di zero né più dello scontrino. */
export function importoRimborso(lordo: number, currency: string, r: Pick<DatiRimborso, 'mode' | 'value'>): number {
  const v = r.mode === 'percent' ? (lordo * r.value) / 100 : r.value
  return Math.max(0, Math.min(lordo, arrotonda(v, currency)))
}

/** La spesa prima del rimborso (scontrino, paganti e quote di partenza). Tiene `refund` per sapere com'era impostato. */
export function lordo<T extends Expense>(e: T): T {
  if (!e.refund) return e
  const { amount, payers, shares } = e.refund.lordo
  const { payers: _netti, ...resto } = e
  return { ...resto, amount, shares, ...(payers ? { payers } : {}) } as T
}

/** La spesa con il rimborso `r` (o senza, con `null`), partendo dallo scontrino. */
export function conRimborso<T extends Expense>(e: T, r: DatiRimborso | null): T {
  const g = lordo(e)
  const { refund: _vecchio, ...base } = g
  if (!r || !(r.value > 0)) return base as T
  const importo = importoRimborso(g.amount, g.currency, r)
  const netto = arrotonda(g.amount - importo, g.currency)
  const payers = g.payers && g.payers.length > 1 ? scaleTo(g.payers, g.amount, netto) : g.payers
  const shares: ExpenseShare[] =
    g.splitMode === 'fixed' && g.shares.some((s) => s.amount !== undefined)
      ? scaleTo(
          g.shares.map((s) => ({ ...s, amount: s.amount ?? 0 })),
          g.amount,
          netto,
        )
      : g.shares
  return {
    ...base,
    amount: netto,
    shares,
    ...(payers ? { payers } : {}),
    refund: { mode: r.mode, value: r.value, ...(r.note?.trim() ? { note: r.note.trim() } : {}), importo, lordo: { amount: g.amount, shares: g.shares, ...(g.payers ? { payers: g.payers } : {}) } },
  } as T
}

/** Le colonne della 0063 per salvare (o togliere, con `null`) un rimborso. */
export function colonneRimborso(r: DatiRimborso | null): { refund_mode: ModoRimborso | null; refund_value: number | null; refund_note: string | null } {
  if (!r) return { refund_mode: null, refund_value: null, refund_note: null }
  return { refund_mode: r.mode, refund_value: r.value, refund_note: r.note?.trim() ? r.note.trim().slice(0, 120) : null }
}

/** Il rimborso letto da una riga del database, se c'è e ha senso. */
export function rimborsoDaRiga(r: { refund_mode?: string | null; refund_value?: number | string | null; refund_note?: string | null }): DatiRimborso | null {
  const value = r.refund_value == null ? NaN : Number(r.refund_value)
  if ((r.refund_mode !== 'percent' && r.refund_mode !== 'fixed') || !(value > 0)) return null
  return { mode: r.refund_mode, value, ...(r.refund_note ? { note: r.refund_note } : {}) }
}
