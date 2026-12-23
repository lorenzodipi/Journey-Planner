import type { SupabaseClient } from '@supabase/supabase-js'
import type { BudgetItem, Category } from '../types'
import { client } from './db'
import { budgetColumns, type BudgetInput } from './moneyData'
import { cleanRates } from './money'
import type { RigaPagamento } from './debitiSpese'
import { t } from '../i18n'

// Scritture e letture per budget, spese e tasso di cambio.

export function queryMoney(db: SupabaseClient) {
  return Promise.all([
    db.from('budget_items').select('*').is('deleted_at', null),
    db.from('budget_item_shares').select('*').is('deleted_at', null),
    db.from('expenses').select('*').is('deleted_at', null),
    db.from('expense_shares').select('*').is('deleted_at', null),
    // prima della migrazione 0028 queste tabelle non esistono: l'app funziona lo stesso (un solo pagante, nessuna ricevuta)
    db.from('expense_payers').select('*').then((r) => (r.error && /expense_payers|schema cache|does not exist/i.test(r.error.message) ? { ...r, data: [], error: null } : r)),
    db.from('expense_files').select('*').order('created_at').then((r) => (r.error && /expense_files|schema cache|does not exist/i.test(r.error.message) ? { ...r, data: [], error: null } : r)),
    // prima della migrazione 0029 niente rimborsi: `data: null` = l'app non li mostra e i saldi restano quelli delle spese
    db.from('settlements').select('*').order('created_at').then((r) => (r.error && /settlements|schema cache|does not exist/i.test(r.error.message) ? { ...r, data: null, error: null } : r)),
    db.rpc('my_confirmed_settlements').then((r) => (r.error ? { ...r, data: null, error: null } : r)),
    // budget a persona (0055): prima della migrazione `data: null` = l'app usa il budget del viaggio di prima
    db.from('traveler_budgets').select('traveler_id, trip_id, amount').then((r) => (r.error ? { ...r, data: null, error: null } : r)),
    db.rpc('trip_budget_totals').then((r) => (r.error ? { ...r, data: null, error: null } : r)),
    // previsto a persona (0056): prima della migrazione `data: null` = un previsto solo per categoria, come prima
    db.from('traveler_category_planned').select('traveler_id, category_id, trip_id, amount').then((r) => (r.error ? { ...r, data: null, error: null } : r)),
    db.rpc('trip_category_planned_totals').then((r) => (r.error ? { ...r, data: null, error: null } : r)),
  ])
}

const now = () => new Date().toISOString()

/** Allinea le quote di una voce a quelle scelte nel modulo: aggiunge/aggiorna le scelte, toglie le altre. */
async function syncBudgetShares(tripId: string, itemId: string, input: BudgetInput) {
  const db = client()
  if (input.travelerIds.length > 0) {
    const rows = input.travelerIds.map((id) => {
      const paid = input.paidIds.includes(id)
      return { trip_id: tripId, budget_item_id: itemId, traveler_id: id, paid, paid_at: paid ? now() : null, deleted_at: null }
    })
    const up = await db.from('budget_item_shares').upsert(rows, { onConflict: 'budget_item_id,traveler_id' })
    if (up.error) throw up.error
  }
  let del = db.from('budget_item_shares').delete().eq('budget_item_id', itemId)
  if (input.travelerIds.length > 0) del = del.not('traveler_id', 'in', `(${input.travelerIds.join(',')})`)
  const res = await del
  if (res.error) throw res.error
}

// ---------- rimborsi (#51) ----------

const MIGRATION_0029 = t('Manca la migrazione 0029 sul database: eseguila nell\'SQL Editor di Supabase (file supabase/migrations/0029_rimborsi.sql).')
const needs0029 = (e: { message: string }) => (/settlements|decide_settlement|cancel_settlement|balance_version|schema cache|does not exist/i.test(e.message) ? new Error(MIGRATION_0029) : e)

const MIGRATION_0047 = t('Manca la migrazione 0047 sul database: eseguila nell\'SQL Editor di Supabase (file supabase/migrations/0047_pagamenti_senza_conferma.sql).')
const senza0047 = (e: { message: string }) => /declare_settlements|dispute_settlement|schema cache|does not exist|Could not find/i.test(e.message)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const VOCE = /^(stay|flight|transport|booking):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Il legame di un pagamento con la sua card: una spesa registrata (uuid) o una spesa automatica («tipo:uuid»). Altro: nessuno. */
export function riferimentoSpesa(expenseId: string | undefined): { expense_id: string | null; source?: string } {
  if (expenseId && UUID.test(expenseId)) return { expense_id: expenseId }
  if (expenseId && VOCE.test(expenseId)) return { expense_id: null, source: expenseId }
  return { expense_id: null }
}

/** Dopo la migrazione 0047 i pagamenti valgono subito; prima restano «in attesa di conferma». `undefined` = non l'ho ancora scoperto. */
let immediati: boolean | undefined
export const pagamentiImmediati = () => immediati

/**
 * Registra uno o più pagamenti tra due persone (una sola «Ho pagato» o tutta una «Bilancia»). Valgono subito, il destinatario
 * può contestarli. Senza la migrazione 0047 un solo «Ho pagato» si salva come prima (da confermare); una «Bilancia» no.
 */
export async function declareSettlements(tripId: string, righe: readonly RigaPagamento[], currency: string, paidOn: string): Promise<void> {
  const db = client()
  const { error } = await db.rpc('declare_settlements', {
    _trip: tripId,
    // una spesa registrata va in `expense_id` (uuid); una spesa automatica («stay:uuid»…) in `source` (0053). Prima della
    // 0053 il server ignora `source`: il pagamento si salva lo stesso, senza il legame con la card.
    _rows: righe.map((r) => ({ from: r.fromId, to: r.toId, amount: r.amount, currency, paid_on: paidOn, ...riferimentoSpesa(r.expenseId), compensation: r.compensation ?? false })),
  })
  if (!error) {
    immediati = true
    return
  }
  if (!senza0047(error)) throw needs0029(error)
  immediati = false
  if (righe.length !== 1 || righe[0].compensation) throw new Error(MIGRATION_0047)
  const [r] = righe
  const row: Record<string, unknown> = { trip_id: tripId, from_traveler: r.fromId, to_traveler: r.toId, amount: r.amount, currency, paid_on: paidOn }
  const spesa = riferimentoSpesa(r.expenseId).expense_id
  let res = await db.from('settlements').insert(spesa ? { ...row, expense_id: spesa } : row)
  // senza la migrazione 0042 la colonna non c'è: il pagamento si salva lo stesso, senza il legame con la spesa
  if (res.error && r.expenseId && /expense_id|schema cache|column/i.test(res.error.message)) res = await db.from('settlements').insert(row)
  if (res.error) throw needs0029(res.error)
}

/** Il destinatario contesta un pagamento: smette di contare e la voce torna aperta. */
export async function disputeSettlement(id: string): Promise<void> {
  const { error } = await client().rpc('dispute_settlement', { _id: id })
  if (error) throw senza0047(error) ? new Error(MIGRATION_0047) : needs0029(error)
}

export async function cancelSettlement(id: string): Promise<void> {
  const { error } = await client().rpc('cancel_settlement', { _id: id })
  if (error) throw needs0029(error)
}

/** Versione attuale dei saldi: la conferma vale solo se non è cambiata (COST-038). */
/**
 * Segna come visti dei pagamenti di altri (0057), per ritrovarli visti su ogni dispositivo. Solo id veri (uuid): gli id
 * della demo restano sul telefono. Una riga già presente non si tocca.
 */
export async function segnaPagamentiVisti(tripId: string, refs: readonly string[]): Promise<void> {
  const rows = [...new Set(refs)].filter((r) => UUID.test(r)).map((ref) => ({ trip_id: tripId, ref }))
  if (!UUID.test(tripId) || rows.length === 0) return
  const { error } = await client().from('settlement_seen').upsert(rows, { onConflict: 'user_id,trip_id,ref', ignoreDuplicates: true })
  if (error) throw error
}

export async function fetchBalanceVersion(tripId: string): Promise<string | null> {
  const { data, error } = await client().rpc('balance_version', { _trip: tripId })
  if (error) throw needs0029(error)
  return (data as string | null) ?? null
}

export async function decideSettlement(id: string, accept: boolean, version: string | null): Promise<void> {
  const { error } = await client().rpc('decide_settlement', { _id: id, _accept: accept, _version: version })
  if (error) throw needs0029(error)
}

// ---------- ricevute (#50) ----------

/** Toglie una ricevuta: il file dal bucket privato e la riga. Serve la rete. */
export async function deleteExpenseFile(id: string, path: string): Promise<void> {
  const { removeBookingFile } = await import('./bookingFiles')
  await removeBookingFile(path)
  const { error } = await client().from('expense_files').delete().eq('id', id)
  if (error) throw error
}

// ---------- categorie di spesa ----------

const MIGRATION_0019 = t('Manca la migrazione 0019 sul database: eseguila nell\'SQL Editor di Supabase (file supabase/migrations/0019_spese_previsto_paganti.sql).')

/** Previsto della categoria (0019): la crea se è una categoria base non ancora usata; `null` lo toglie. */
export async function setExpenseCategoryPlanned(tripId: string, label: string, planned: number | null, known: Category[]): Promise<void> {
  const id = await resolveExpenseCategory(tripId, label, known)
  if (!id) return
  const { error } = await client().from('expense_categories').update({ planned }).eq('id', id)
  if (error) throw /planned/i.test(error.message) ? new Error(MIGRATION_0019) : error
}

/**
 * Previsto di una persona per una categoria (0056): la crea se è una categoria base non ancora usata; `null` lo toglie
 * (torna a contare la sua quota stimata). Prima della migrazione si scrive il previsto unico della categoria, come prima.
 */
export async function setTravelerCategoryPlanned(tripId: string, label: string, travelerId: string, amount: number | null, known: Category[]): Promise<void> {
  const id = await resolveExpenseCategory(tripId, label, known)
  if (!id) return
  const db = client()
  const r =
    amount === null
      ? await db.from('traveler_category_planned').delete().eq('traveler_id', travelerId).eq('category_id', id)
      : await db.from('traveler_category_planned').upsert({ traveler_id: travelerId, category_id: id, trip_id: tripId, amount, updated_at: now() }, { onConflict: 'traveler_id,category_id' })
  if (!r.error) return
  if (!/traveler_category_planned|schema cache|does not exist/i.test(r.error.message)) throw r.error
  await setExpenseCategoryPlanned(tripId, label, amount, known)
}

const MIGRATION_0008 = t('Manca la migrazione 0008 sul database: eseguila nell\'SQL Editor di Supabase (file supabase/migrations/0008_expense_categories.sql).')
const needs0008 = (error: { message: string }) => (/expense_categories|category_id/i.test(error.message) ? new Error(MIGRATION_0008) : error)

/** Trova la categoria per nome (senza badare alle maiuscole) o la crea. Nome vuoto = nessuna categoria. */
export async function resolveExpenseCategory(tripId: string, label: string, known: Category[], icon?: string): Promise<string | null> {
  const clean = label.trim()
  if (!clean) return null
  const hit = known.find((c) => c.label.toLowerCase() === clean.toLowerCase())
  if (hit) return hit.id
  const db = client()
  const { data, error } = await db
    .from('expense_categories')
    .insert({ trip_id: tripId, label: clean, position: (known.length + 1) * 1000, ...(icon ? { icon } : {}) })
    .select('id')
    .single()
  if (!error) return (data as { id: string }).id
  // creata nel frattempo da un altro telefono: la recupero
  const found = await db.from('expense_categories').select('id').eq('trip_id', tripId).is('deleted_at', null).ilike('label', clean).limit(1)
  if (found.error || !found.data?.length) throw needs0008(error)
  return (found.data[0] as { id: string }).id
}

/** Categoria scelta in un documento o in una prenotazione (0083), come in una spesa: si crea se manca, si riattiva se è archiviata. */
export async function categoriaDaCollegare(tripId: string, scelta: { label: string; icon?: string } | null, known: Category[]): Promise<string | null> {
  if (!scelta?.label.trim()) return null
  const id = await resolveExpenseCategory(tripId, scelta.label, known, scelta.icon)
  if (id && known.some((c) => c.id === id && c.archived)) await setExpenseCategoryArchived(id, false)
  return id
}

export async function createExpenseCategory(tripId: string, label: string, known: Category[]): Promise<void> {
  const clean = label.trim()
  if (!clean) throw new Error('Scrivi il nome della categoria.')
  if (known.some((c) => c.label.toLowerCase() === clean.toLowerCase())) throw new Error(`La categoria «${clean}» esiste già.`)
  await resolveExpenseCategory(tripId, clean, known)
}

export async function renameExpenseCategory(id: string, label: string, known: Category[]): Promise<void> {
  const clean = label.trim()
  if (!clean) throw new Error('Scrivi il nome della categoria.')
  if (known.some((c) => c.id !== id && c.label.toLowerCase() === clean.toLowerCase())) throw new Error(`Esiste già una categoria «${clean}».`)
  const { error } = await client().from('expense_categories').update({ label: clean }).eq('id', id)
  if (error) throw needs0008(error)
}

/** Archivia (o riattiva) una categoria: resta sulle spese vecchie ma non si propone più (0028). */
export async function setExpenseCategoryArchived(id: string, archived: boolean): Promise<void> {
  const { error } = await client().from('expense_categories').update({ archived_at: archived ? now() : null }).eq('id', id)
  if (error) throw /archived_at/i.test(error.message) ? new Error("Manca la migrazione 0028 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0028_spese_avanzate.sql).") : needs0008(error)
}

/**
 * Elimina una categoria che non ha spese ma ha costi previsti (voci di budget): i costi passano in «Altro», così il
 * previsto totale non cambia, poi la categoria si elimina. Il database blocca l'eliminazione finché qualcosa la usa.
 */
export async function deleteExpenseCategoryMovingBudget(tripId: string, id: string, known: Category[]): Promise<void> {
  const altro = await resolveExpenseCategory(tripId, 'Altro', known)
  const db = client()
  const moved = await db.from('budget_items').update({ category_id: altro, category: 'Altro' }).eq('category_id', id).is('deleted_at', null)
  if (moved.error) throw moved.error
  await setExpenseCategoryDeleted(id, true)
}

export async function setExpenseCategoryDeleted(id: string, deleted: boolean): Promise<void> {
  const { error } = await client().from('expense_categories').update({ deleted_at: deleted ? now() : null }).eq('id', id)
  if (error) throw needs0008(error)
}

// ---------- budget ----------

export async function createBudgetItem(tripId: string, input: BudgetInput, known: Category[]): Promise<void> {
  const db = client()
  const categoryId = await resolveExpenseCategory(tripId, input.category, known)
  const { data, error } = await db.from('budget_items').insert({ trip_id: tripId, ...budgetColumns(input, categoryId) }).select('id').single()
  if (error) throw error
  const id = (data as { id: string }).id
  try {
    await syncBudgetShares(tripId, id, input)
  } catch (e) {
    await db.from('budget_items').update({ deleted_at: now() }).eq('id', id) // niente voci a metà
    throw e
  }
}

export async function updateBudgetItem(item: BudgetItem, tripId: string, input: BudgetInput, known: Category[]): Promise<void> {
  const db = client()
  const categoryId = await resolveExpenseCategory(tripId, input.category, known)
  const { error } = await db.from('budget_items').update(budgetColumns(input, categoryId)).eq('id', item.id)
  if (error) throw error
  await syncBudgetShares(tripId, item.id, input)
}

export async function setBudgetSharePaid(shareId: string, paid: boolean): Promise<void> {
  const { error } = await client().from('budget_item_shares').update({ paid, paid_at: paid ? now() : null }).eq('id', shareId)
  if (error) throw error
}

export async function setBudgetItemDeleted(id: string, deleted: boolean): Promise<void> {
  const { error } = await client().from('budget_items').update({ deleted_at: deleted ? now() : null }).eq('id', id)
  if (error) throw error
}

// ---------- spese ----------
// Creare e modificare una spesa passa dalla coda offline (lib/outboxLocal); qui resta solo l'eliminazione.

export async function setExpenseDeleted(id: string, deleted: boolean): Promise<void> {
  const { error } = await client().from('expenses').update({ deleted_at: deleted ? now() : null }).eq('id', id)
  if (error) throw error
}

// ---------- cambio ----------

/** Salva il tasso del viaggio (richiede la migrazione 0002). `null` lo cancella. */
export async function setTripFxRate(tripId: string, rate: number | null): Promise<void> {
  const { error } = await client().from('trips').update({ fx_rate: rate }).eq('id', tripId)
  if (error) {
    if (/fx_rate/i.test(error.message)) {
      throw new Error('Manca la migrazione 0002 sul database: eseguila nell\'SQL Editor di Supabase (file supabase/migrations/0002_trip_fx.sql).')
    }
    throw error
  }
}

/**
 * Salva i cambi del viaggio: quello della valuta locale e quelli delle valute extra (richiede la migrazione 0012
 * solo se ci sono valute extra). Le valute tolte non compaiono in `extra`.
 */
export async function setTripFxRates(tripId: string, rate: number | null, extra: Record<string, number>): Promise<void> {
  const clean = cleanRates(extra)
  const { error } = await client().from('trips').update({ fx_rate: rate, fx_rates: clean }).eq('id', tripId)
  if (error) {
    if (/fx_rates/i.test(error.message)) {
      throw new Error("Manca la migrazione 0012 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0012_trip_fx_rates.sql).")
    }
    throw error
  }
}

/**
 * Tasso del giorno: quante unità di `base` valgono 1 unità di `local`. Prima la BCE (Frankfurter); se non ha la
 * valuta (es. AED) un ripiego gratuito senza chiave (currency-api via jsDelivr). Se anche questo manca: errore, e il tasso si scrive a mano.
 */
export async function fetchFxRate(local: string, base: string): Promise<number> {
  return (await fetchFxQuote(local, base)).rate
}

/** Con una rete lenta il cambio non resta appeso: dopo 8 secondi si passa al ripiego, poi al tasso del viaggio o a mano. */
const FX_TIMEOUT_MS = 8000
function entro(ms: number): AbortSignal {
  const c = new AbortController()
  setTimeout(() => c.abort(), ms)
  return c.signal
}

/**
 * Versioni del ripiego currency-api da provare: la pubblicazione di ieri e quella di due giorni fa (UTC), mai `@latest`.
 * Il pacchetto esce ogni giorno con la data come etichetta: una versione datata non cambia più dopo l'uscita.
 */
export function versioniCambi(adesso = new Date()): string[] {
  return [1, 2].map((giorni) => new Date(adesso.getTime() - giorni * 86_400_000).toISOString().slice(0, 10))
}

/** Come `fetchFxRate`, ma dice anche da dove viene il tasso e a che ora è stato letto (si salva sulla spesa, #50). */
export async function fetchFxQuote(local: string, base: string): Promise<{ rate: number; source: string; at: string }> {
  if (local.toUpperCase() === base.toUpperCase()) return { rate: 1, source: 'Valuta del viaggio', at: new Date().toISOString() }
  try {
    const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(local)}&symbols=${encodeURIComponent(base)}`, { signal: entro(FX_TIMEOUT_MS) })
    if (res.ok) {
      const json = (await res.json()) as { rates?: Record<string, number> }
      const rate = json.rates?.[base]
      if (rate && rate > 0) return { rate, source: 'BCE', at: new Date().toISOString() }
    }
  } catch {
    // rete assente o servizio fermo: si prova il ripiego
  }
  const low = local.toLowerCase()
  let res: Response | null = null
  for (const versione of versioniCambi()) {
    res = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${versione}/v1/currencies/${low}.json`, { signal: entro(FX_TIMEOUT_MS) }).catch(() => null)
    if (res?.ok) break
  }
  if (!res || !res.ok) throw new Error('Servizio dei cambi non raggiungibile. Scrivi il tasso a mano.')
  const json = (await res.json()) as Record<string, Record<string, number> | string>
  const table = json[low]
  const rate = typeof table === 'object' ? table[base.toLowerCase()] : undefined
  if (!rate || !(rate > 0)) throw new Error(`Nessun tasso ${local}→${base} disponibile. Scrivilo a mano.`)
  return { rate, source: 'Servizio dei cambi', at: new Date().toISOString() }
}

/** Budget di un viaggiatore (0055): il mio, o quello di chi non ha l'account se posso modificare il viaggio. null = lo toglie. */
export async function setTravelerBudget(tripId: string, travelerId: string, amount: number | null): Promise<void> {
  const db = client()
  const r =
    amount === null
      ? await db.from('traveler_budgets').delete().eq('traveler_id', travelerId)
      : await db.from('traveler_budgets').upsert({ traveler_id: travelerId, trip_id: tripId, amount, updated_at: now() }, { onConflict: 'traveler_id' })
  if (r.error) throw /traveler_budgets|schema cache|does not exist/i.test(r.error.message) ? new Error(t('Manca la migrazione 0055 sul database: il budget a persona non si può ancora salvare.')) : r.error
}
