import type { Booking, BudgetItem, Expense, Scope, Trip, Traveler } from '../types'
import { categoriaPrenotazione } from './ricevuta'
import { formatMoney, round2 } from './money'
import { payersOf, scaleTo, splitAmounts } from './ripartizione'
import { LINGUA, t as tt } from '../i18n'

// Calcoli di budget e spese. Tutto è derivato dai dati: nessun totale si digita a mano.
// Le valute: la valuta base del viaggio (es. EUR), la valuta locale (es. JPY) con un tasso
// condiviso, e il tasso scritto sulla singola spesa (ha la precedenza).

export interface FxContext {
  base: string
  local?: string
  /** unità di valuta base per 1 unità della valuta locale */
  rate?: number
  /** cambi delle altre valute del viaggio (unità di valuta base per 1 unità) */
  extra?: Record<string, number>
}

export function fxOf(trip: Pick<Trip, 'baseCurrency' | 'localCurrency' | 'fxRate'> & { fxRates?: Record<string, number> }): FxContext {
  return { base: trip.baseCurrency, local: trip.localCurrency, rate: trip.fxRate, extra: trip.fxRates }
}

/** Importo nella valuta base, oppure `null` se manca il tasso per convertirlo. */
export function toBase(amount: number, currency: string, fx: FxContext): number | null {
  if (currency === fx.base) return round2(amount)
  if (fx.local && currency === fx.local && fx.rate) return round2(amount * fx.rate)
  const extra = fx.extra?.[currency]
  if (extra && extra > 0) return round2(amount * extra)
  return null
}

/** Divide un importo in parti, distribuendo i centesimi di resto alle prime (la somma torna sempre). */
export function splitEvenly(total: number, parts: number): number[] {
  if (parts <= 0) return []
  const cents = Math.round(total * 100)
  const base = Math.floor(cents / parts)
  const rest = cents - base * parts
  return Array.from({ length: parts }, (_, i) => (base + (i < rest ? 1 : 0)) / 100)
}

// ---------- budget ----------

/** Una voce di budget "piatta": vale per le voci inserite a mano e per quelle ricavate da voli, alloggi e trasporti. */
export interface Line {
  key: string
  label: string
  category: string
  amount: number
  currency: string
  scope: Scope
  /** Chi paga e se ha già pagato. Vuoto = tutti i viaggiatori, nessuno ha pagato. */
  shares: { travelerId: string; paid: boolean }[]
  source: 'budget' | 'flight' | 'stay' | 'transport' | 'booking'
}

export function budgetLines(items: BudgetItem[]): Line[] {
  return items.map((i) => ({
    key: i.id,
    label: i.label,
    category: i.category?.trim() || 'Altro',
    amount: i.amount,
    currency: i.currency,
    scope: i.scope,
    shares: i.shares.map((s) => ({ travelerId: s.travelerId, paid: s.paid })),
    source: 'budget' as const,
  }))
}

/** Costi già inseriti in voli, alloggi, trasporti e documenti (prenotazioni), come voci di budget (sola lettura). */
export function logisticsLines<T extends { id: string }>(trip: Pick<Trip, 'flights' | 'stays' | 'transports'> & { bookings?: readonly Booking[]; travelers: readonly T[] }): Line[] {
  const everyone = (paid: boolean) => trip.travelers.map((t) => ({ travelerId: t.id, paid }))
  const lines: Line[] = []
  for (const f of trip.flights)
    if (f.cost != null)
      lines.push({ key: `flight:${f.id}`, label: f.title, category: 'Voli', amount: f.cost, currency: f.currency, scope: f.scope, shares: everyone(f.paid), source: 'flight' })
  for (const s of trip.stays)
    if (s.totalCost != null)
      lines.push({ key: `stay:${s.id}`, label: s.name, category: 'Alloggi', amount: s.totalCost, currency: s.currency, scope: 'total', shares: everyone(s.paid), source: 'stay' })
  for (const t of trip.transports)
    if (t.cost != null)
      lines.push({ key: `transport:${t.id}`, label: `${t.from} → ${t.to}`, category: 'Trasporti', amount: t.cost, currency: t.currency, scope: t.scope, shares: everyone(t.bought), source: 'transport' })
  for (const b of trip.bookings ?? []) {
    if (b.cost == null) continue
    // il costo di un documento è già stato pagato: da chi è indicato (senza indicazioni, da tutti)
    const payers = trip.travelers.filter((t) => b.payerIds?.includes(t.id))
    const who = payers.length > 0 ? payers : trip.travelers
    lines.push({
      key: `booking:${b.id}`,
      label: b.title,
      category: categoriaPrenotazione({ days: [], places: [], categories: [], expenseCategories: [], ...trip }, b),
      amount: b.cost,
      currency: b.currency ?? 'EUR',
      scope: b.scope ?? 'per_person',
      shares: who.map((t) => ({ travelerId: t.id, paid: true })),
      source: 'booking',
    })
  }
  return lines
}

/** Quanto paga ciascuna quota di una voce, nello stesso ordine di `shares`. */
export function shareAmounts(line: Pick<Line, 'amount' | 'scope'>, shareCount: number): number[] {
  return line.scope === 'per_person' ? Array.from({ length: shareCount }, () => round2(line.amount)) : splitEvenly(line.amount, shareCount)
}

export interface PersonTotals {
  travelerId: string
  planned: number
  paid: number
  outstanding: number
}

export interface BudgetSummary {
  planned: number
  paid: number
  outstanding: number
  perTraveler: PersonTotals[]
  /** valute senza tasso: le voci in queste valute non sono nei totali */
  unconverted: string[]
}

export function summarizeLines(lines: Line[], travelers: readonly Pick<Traveler, 'id'>[], fx: FxContext): BudgetSummary {
  const per = new Map<string, PersonTotals>(travelers.map((t) => [t.id, { travelerId: t.id, planned: 0, paid: 0, outstanding: 0 }]))
  const unconverted = new Set<string>()
  for (const line of lines) {
    const shares = line.shares.length > 0 ? line.shares : travelers.map((t) => ({ travelerId: t.id, paid: false }))
    const amounts = shareAmounts(line, shares.length)
    shares.forEach((share, i) => {
      const mine = toBase(amounts[i], line.currency, fx)
      if (mine === null) {
        unconverted.add(line.currency)
        return
      }
      const row = per.get(share.travelerId)
      if (!row) return // viaggiatore rimosso
      row.planned += mine
      if (share.paid) row.paid += mine
      else row.outstanding += mine
    })
  }
  const perTraveler = Array.from(per.values()).map((p) => ({
    travelerId: p.travelerId,
    planned: round2(p.planned),
    paid: round2(p.paid),
    outstanding: round2(p.outstanding),
  }))
  const sum = (k: 'planned' | 'paid' | 'outstanding') => round2(perTraveler.reduce((n, p) => n + p[k], 0))
  return { planned: sum('planned'), paid: sum('paid'), outstanding: sum('outstanding'), perTraveler, unconverted: Array.from(unconverted).sort() }
}

/** Voci raggruppate per categoria, categorie in ordine alfabetico e "Altro" per ultima. */
export function groupByCategory<T extends { category: string }>(lines: T[]): { category: string; lines: T[] }[] {
  const map = new Map<string, T[]>()
  for (const l of lines) map.set(l.category, [...(map.get(l.category) ?? []), l])
  return Array.from(map, ([category, ls]) => ({ category, lines: ls })).sort((a, b) =>
    a.category === 'Altro' ? 1 : b.category === 'Altro' ? -1 : a.category.localeCompare(b.category, LINGUA),
  )
}

// ---------- categorie ----------

export const OTHER_CATEGORY = 'Altro'
const catKey = (label: string) => label.trim().toLowerCase()

export interface CategoryOverview {
  /** nome in minuscolo: unisce le categorie di spesa e quelle ricavate da voli, alloggi e trasporti */
  key: string
  /** categoria vera del viaggio (si può rinominare ed eliminare); assente per Voli, Alloggi… e "Altro" */
  id?: string
  label: string
  color?: string
  /** previsto: somma delle voci di budget della categoria (nella valuta base) */
  planned: number
  /**
   * speso davvero: le spese registrate nella categoria più i costi già pagati di voli, alloggi e trasporti
   * (che non si registrano due volte come spese). Si calcola, non si scrive a mano.
   */
  spent: number
  /** la parte di `spent` che viene da voli, alloggi e trasporti già pagati */
  paidFromSections: number
  /** quanti costi arrivano dalle sezioni Voli/Alloggi/Trasporti e quanti sono già pagati */
  sections: { count: number; paid: number }
  lines: Line[]
  expenses: Expense[]
  /** valute senza tasso: quelle spese non sono nei totali */
  unconverted: string[]
}

/**
 * Una riga per categoria: il "previsto" viene dalle voci di budget, lo "speso" dalle spese registrate.
 * Le categorie create dall'utente compaiono anche se ancora vuote; "Altro" solo se ha qualcosa dentro.
 */
export function categoryOverview(
  trip: Pick<Trip, 'expenseCategories' | 'budget' | 'expenses' | 'flights' | 'stays' | 'transports'> & { bookings?: readonly Booking[]; travelers: readonly { id: string }[] },
  fx: FxContext,
): CategoryOverview[] {
  const map = new Map<string, CategoryOverview>()
  const slot = (label: string, id?: string, color?: string): CategoryOverview => {
    const key = catKey(label)
    let c = map.get(key)
    if (!c) {
      c = { key, id, label: label.trim(), color, planned: 0, spent: 0, paidFromSections: 0, sections: { count: 0, paid: 0 }, lines: [], expenses: [], unconverted: [] }
      map.set(key, c)
    }
    return c
  }
  for (const c of trip.expenseCategories) slot(c.label, c.id, c.color)
  const lines = [...budgetLines(trip.budget), ...logisticsLines(trip)]
  for (const l of lines) slot(l.category).lines.push(l)
  for (const e of trip.expenses) slot(e.category?.trim() || OTHER_CATEGORY).expenses.push(e)

  for (const c of map.values()) {
    const planned = summarizeLines(c.lines, trip.travelers, fx)
    c.planned = planned.planned
    const unconverted = new Set(planned.unconverted)
    let spent = 0
    for (const e of c.expenses) {
      const b = expenseBase(e, fx)
      if (b === null) unconverted.add(e.currency)
      else spent += b
    }
    // voli, alloggi e trasporti: se sono segnati come pagati contano come speso, senza ripeterli tra le spese
    const fromSections = c.lines.filter((l) => l.source !== 'budget')
    const sections = summarizeLines(fromSections, trip.travelers, fx)
    sections.unconverted.forEach((u) => unconverted.add(u))
    c.paidFromSections = sections.paid
    c.sections = { count: fromSections.length, paid: fromSections.filter((l) => l.shares.length > 0 && l.shares.every((s) => s.paid)).length }
    c.spent = round2(spent + sections.paid)
    c.unconverted = Array.from(unconverted).sort()
  }
  return Array.from(map.values())
    .filter((c) => c.id !== undefined || c.lines.length > 0 || c.expenses.length > 0)
    .sort((a, b) => (a.key === catKey(OTHER_CATEGORY) ? 1 : b.key === catKey(OTHER_CATEGORY) ? -1 : a.label.localeCompare(b.label, LINGUA)))
}

/** Quanto di voli, alloggi e trasporti risulta già pagato (nella valuta base): vale come speso senza registrarlo tra le spese. */
export function paidFromSections(
  trip: Pick<Trip, 'flights' | 'stays' | 'transports'> & { bookings?: readonly Booking[]; travelers: readonly { id: string }[] },
  fx: FxContext,
): { paid: number; unconverted: string[] } {
  const s = summarizeLines(logisticsLines(trip), trip.travelers, fx)
  return { paid: s.paid, unconverted: s.unconverted }
}

/**
 * Quanto ha pagato ciascuno, considerando tutto ciò che conta come speso: le spese che ha anticipato più la sua quota
 * di voli, alloggi, trasporti e documenti già pagati.
 */
export function paidByTraveler(
  trip: Pick<Trip, 'expenses' | 'flights' | 'stays' | 'transports'> & { bookings?: readonly Booking[]; travelers: readonly Pick<Traveler, 'id'>[] },
  fx: FxContext,
): Map<string, number> {
  const fromExpenses = summarizeExpenses(trip.expenses, trip.travelers, fx).balances
  const fromSections = summarizeLines(logisticsLines(trip), trip.travelers, fx).perTraveler
  return new Map(trip.travelers.map((t) => [t.id, round2((fromExpenses.find((b) => b.travelerId === t.id)?.paid ?? 0) + (fromSections.find((p) => p.travelerId === t.id)?.paid ?? 0))]))
}

export interface PersonBudget {
  /** il suo previsto: la sua quota di tutte le voci di budget e dei costi inseriti nelle sezioni */
  planned: number
  /** quanto ha speso lui: la sua parte delle spese più la sua quota già pagata di voli, alloggi, trasporti e documenti */
  spent: number
  unconverted: string[]
}

/** Previsto e speso di una sola persona (nella valuta base). */
export function personBudget(
  trip: Pick<Trip, 'budget' | 'expenses' | 'flights' | 'stays' | 'transports'> & { bookings?: readonly Booking[]; travelers: readonly Pick<Traveler, 'id'>[] },
  travelerId: string,
  fx: FxContext,
): PersonBudget {
  const sectionLines = logisticsLines(trip)
  const planned = summarizeLines([...budgetLines(trip.budget), ...sectionLines], trip.travelers, fx)
  const sections = summarizeLines(sectionLines, trip.travelers, fx)
  const expenses = summarizeExpenses(trip.expenses, trip.travelers, fx)
  return {
    planned: planned.perTraveler.find((p) => p.travelerId === travelerId)?.planned ?? 0,
    spent: round2((expenses.spentBy.find((s) => s.travelerId === travelerId)?.amount ?? 0) + (sections.perTraveler.find((p) => p.travelerId === travelerId)?.paid ?? 0)),
    unconverted: Array.from(new Set([...planned.unconverted, ...expenses.unconverted])).sort(),
  }
}

// ---------- spese ----------

/** Importo della spesa nella valuta base: vale il tasso scritto sulla spesa, poi quello del viaggio. */
export function expenseBase(e: Pick<Expense, 'amount' | 'currency' | 'fxRate'>, fx: FxContext): number | null {
  if (e.currency === fx.base) return round2(e.amount)
  if (e.fxRate) return round2(e.amount * e.fxRate)
  return toBase(e.amount, e.currency, fx)
}

/** Spese raggruppate per valuta: importo nella valuta della spesa e controvalore nella base (`null` se manca un cambio). */
export function expensesByCurrency(
  expenses: Pick<Expense, 'amount' | 'currency' | 'fxRate'>[],
  fx: FxContext,
): { currency: string; amount: number; base: number | null }[] {
  const map = new Map<string, { amount: number; base: number | null }>()
  for (const e of expenses) {
    const cur = map.get(e.currency) ?? { amount: 0, base: 0 }
    const b = expenseBase(e, fx)
    map.set(e.currency, { amount: cur.amount + e.amount, base: cur.base === null || b === null ? null : cur.base + b })
  }
  const rank = (c: string) => (c === fx.base ? 0 : c === fx.local ? 1 : 2)
  return Array.from(map, ([currency, v]) => ({ currency, amount: round2(v.amount), base: v.base === null ? null : round2(v.base) })).sort(
    (a, b) => rank(a.currency) - rank(b.currency) || a.currency.localeCompare(b.currency),
  )
}

/**
 * Quota di ciascun viaggiatore nella valuta base. Parti uguali: in proporzione ai pesi (senza quote: tutti);
 * percentuali e importi fissi (0028): come scritti sulla spesa, il resto dei centesimi alla prima persona.
 */
export function expenseOwed(
  e: Pick<Expense, 'amount' | 'currency' | 'fxRate' | 'shares'> & { splitMode?: Expense['splitMode'] },
  travelers: readonly Pick<Traveler, 'id'>[],
  fx: FxContext,
): { travelerId: string; amount: number }[] | null {
  const total = expenseBase(e, fx)
  if (total === null) return null
  const mode = e.splitMode ?? 'equal'
  if (mode !== 'equal' && e.shares.length > 0) {
    const parts = splitAmounts(e.amount, mode, e.shares)
    return scaleTo(
      e.shares.map((s, i) => ({ travelerId: s.travelerId, amount: parts[i] })),
      e.amount,
      total,
    )
  }
  const shares = e.shares.length > 0 ? e.shares : travelers.map((t) => ({ travelerId: t.id, weight: 1 }))
  const weights = shares.map((s) => (s.weight > 0 ? s.weight : 0))
  const sum = weights.reduce((a, b) => a + b, 0)
  if (sum === 0) return []
  // arrotondo ogni quota e assegno il resto all'ultima, così la somma è esatta
  let given = 0
  return shares.map((s, i) => {
    const amount = i === shares.length - 1 ? round2(total - given) : round2((total * weights[i]) / sum)
    given = round2(given + amount)
    return { travelerId: s.travelerId, amount }
  })
}

/** Quanto ha versato ciascun pagante, nella valuta base (uno solo: l'intero importo). */
export function expensePaid(
  e: Pick<Expense, 'amount' | 'currency' | 'fxRate' | 'paidBy' | 'payers'>,
  fx: FxContext,
): { travelerId: string; amount: number }[] | null {
  const base = expenseBase(e, fx)
  if (base === null) return null
  const payers = payersOf(e)
  return payers.length === 1 ? [{ travelerId: payers[0].travelerId, amount: base }] : scaleTo(payers, e.amount, base)
}

export interface Balance {
  travelerId: string
  paid: number
  owed: number
  /** rimborsi confermati: pagati (+) meno ricevuti (−) */
  refunds?: number
  net: number // > 0: deve ricevere; < 0: deve dare
}

export interface Transfer {
  from: string
  to: string
  amount: number
}

export interface ExpenseSummary {
  total: number
  /** quanto "consuma" ciascuno (la sua parte di tutte le spese) */
  spentBy: { travelerId: string; amount: number }[]
  balances: Balance[]
  transfers: Transfer[]
  unconverted: string[]
}

/** Chi deve a chi, con il minor numero di bonifici (le spese senza pagante non contano). */
export function settle(balances: Pick<Balance, 'travelerId' | 'net'>[]): Transfer[] {
  const creditors = balances.filter((b) => b.net > 0.004).map((b) => ({ id: b.travelerId, left: b.net }))
  const debtors = balances.filter((b) => b.net < -0.004).map((b) => ({ id: b.travelerId, left: -b.net }))
  creditors.sort((a, b) => b.left - a.left)
  debtors.sort((a, b) => b.left - a.left)
  const out: Transfer[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const amount = round2(Math.min(debtors[i].left, creditors[j].left))
    if (amount > 0) out.push({ from: debtors[i].id, to: creditors[j].id, amount })
    debtors[i].left = round2(debtors[i].left - amount)
    creditors[j].left = round2(creditors[j].left - amount)
    if (debtors[i].left <= 0.004) i++
    if (creditors[j].left <= 0.004) j++
  }
  return out
}

export function summarizeExpenses(
  expenses: Expense[],
  travelers: readonly Pick<Traveler, 'id'>[],
  fx: FxContext,
  /** Rimborsi confermati (#51): saldo = versato − quote + rimborsi pagati − rimborsi ricevuti (BR-23). */
  settled: readonly { fromId: string; toId: string; amount: number }[] = [],
): ExpenseSummary {
  const spent = new Map<string, number>(travelers.map((t) => [t.id, 0]))
  const paid = new Map<string, number>(travelers.map((t) => [t.id, 0]))
  const owedForBalance = new Map<string, number>(travelers.map((t) => [t.id, 0]))
  const unconverted = new Set<string>()
  let total = 0
  for (const e of expenses) {
    const owed = expenseOwed(e, travelers, fx)
    const base = expenseBase(e, fx)
    const payments = expensePaid(e, fx)
    if (owed === null || base === null || payments === null) {
      unconverted.add(e.currency)
      continue
    }
    total += base
    for (const o of owed) {
      spent.set(o.travelerId, round2((spent.get(o.travelerId) ?? 0) + o.amount))
      if (payments.length > 0) owedForBalance.set(o.travelerId, round2((owedForBalance.get(o.travelerId) ?? 0) + o.amount))
    }
    for (const p of payments) paid.set(p.travelerId, round2((paid.get(p.travelerId) ?? 0) + p.amount))
  }
  const balances = travelers.map((t) => {
    const p = paid.get(t.id) ?? 0
    const o = owedForBalance.get(t.id) ?? 0
    const refunds = round2(settled.reduce((n, r) => n + (r.fromId === t.id ? r.amount : 0) - (r.toId === t.id ? r.amount : 0), 0))
    return { travelerId: t.id, paid: p, owed: o, refunds, net: round2(p - o + refunds) }
  })
  return {
    total: round2(total),
    spentBy: travelers.map((t) => ({ travelerId: t.id, amount: spent.get(t.id) ?? 0 })),
    balances,
    transfers: settle(balances),
    unconverted: Array.from(unconverted).sort(),
  }
}

// ---------- vista per persona (tab in Spese) ----------

/** La spesa riguarda questa persona: l'ha pagata o ne ha una quota (senza quote = tutti). */
export function involvesTraveler(e: Pick<Expense, 'paidBy' | 'shares'> & { payers?: Expense['payers'] }, travelerId: string): boolean {
  if (e.paidBy === travelerId) return true
  if (e.payers?.some((p) => p.travelerId === travelerId && p.amount > 0)) return true
  if (e.shares.length === 0) return true
  return e.shares.some((s) => s.travelerId === travelerId && s.weight > 0)
}

export function expensesOf(expenses: Expense[], travelerId: 'all' | string): Expense[] {
  return travelerId === 'all' ? expenses : expenses.filter((e) => involvesTraveler(e, travelerId))
}

/** Quota di una spesa a carico di una persona (nella valuta base), o null se manca il cambio. */
export function shareOf(
  e: Pick<Expense, 'amount' | 'currency' | 'fxRate' | 'shares'> & { splitMode?: Expense['splitMode'] },
  travelers: readonly Pick<Traveler, 'id'>[],
  travelerId: string,
  fx: FxContext,
): number | null {
  const owed = expenseOwed(e, travelers, fx)
  if (owed === null) return null
  return round2(owed.filter((o) => o.travelerId === travelerId).reduce((n, o) => n + o.amount, 0))
}

export interface PersonSummary {
  /** quanto ha anticipato */
  paid: number
  /** la sua parte di tutte le spese */
  share: number
  /** > 0: deve ricevere; < 0: deve dare */
  net: number
  /** a chi deve dare, e quanto */
  gives: Transfer[]
  /** da chi deve ricevere, e quanto */
  receives: Transfer[]
}

export function personSummary(summary: ExpenseSummary, travelerId: string): PersonSummary {
  const balance = summary.balances.find((b) => b.travelerId === travelerId)
  return {
    paid: balance?.paid ?? 0,
    share: summary.spentBy.find((s) => s.travelerId === travelerId)?.amount ?? 0,
    net: balance?.net ?? 0,
    gives: summary.transfers.filter((t) => t.from === travelerId),
    receives: summary.transfers.filter((t) => t.to === travelerId),
  }
}


// ---------- budget massimo ----------

export type BudgetState = 'ok' | 'warn' | 'over'

export interface BudgetStatus {
  state: BudgetState
  /** speso / tetto (può superare 1) */
  ratio: number
  /** quanto è piena la barra dello speso, 0–100 */
  spentPct: number
  /** dove cade il previsto sulla barra, 0–100 */
  plannedPct: number
  /** tetto − speso (negativo se superato) */
  left: number
  /** di quanto si è oltre il tetto, 0 se non lo si è */
  over: number
}

/**
 * Speso e previsto a confronto con il budget massimo del viaggio (tutti nella valuta base).
 * Sotto l'80 % del tetto tutto bene, tra l'80 e il 100 % attenzione, oltre il tetto superato.
 * `null` se il viaggio non ha un tetto.
 */
export function budgetStatus(limit: number | null | undefined, spent: number, planned: number): BudgetStatus | null {
  if (!limit || !(limit > 0)) return null
  const ratio = spent / limit
  const left = round2(limit - spent)
  return {
    state: ratio > 1 ? 'over' : ratio >= 0.8 ? 'warn' : 'ok',
    ratio,
    spentPct: Math.max(0, Math.min(100, ratio * 100)),
    plannedPct: Math.max(0, Math.min(100, (planned / limit) * 100)),
    left,
    over: left < 0 ? -left : 0,
  }
}

/** «Speso 1.200 € di 3.000 € · restano 1.800 €» oppure, oltre il tetto, «… · +120 € sopra il budget». */
export function budgetLine(status: BudgetStatus, spent: number, limit: number, currency: string): string {
  const head = tt('Speso {v0} di {v1}', { v0: formatMoney(spent, currency), v1: formatMoney(limit, currency) })
  return status.over > 0 ? tt('{head} · +{v1} sopra il budget', { head, v1: formatMoney(status.over, currency) }) : tt('{head} · restano {v1}', { head, v1: formatMoney(status.left, currency) })
}
