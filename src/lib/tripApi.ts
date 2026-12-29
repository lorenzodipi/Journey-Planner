import { cleanSpec, type OpeningSpec } from './opening'
import { senzaTaxi } from './mezzi'
import { noteItemRow, schema } from './schema'
import type { BudgetPersone, PrevistiPersone, Category, Day, DayItem, ItemKind, ItemStatus, MemberRole, MezzoTratto, MezzoViaggio, Place, PlacePref, PlaceStatus, ReceivedInvite, StatoInvito, ThemeName, Traveler, Trip, TripCountry } from '../types'
import { todayYmd } from './dates'
import { erroreAmici } from './amici'
import { client } from './db'
import { queryLogistics } from './logisticsApi'
import { queryMoney } from './moneyApi'
import { queryPlanning } from './planningApi'
import { mapActivity, mapBookingLinks, mapBookings, mapChecklist, mapDocuments, mapTicketCodes } from './planningData'
import type { ActivityRow, BookingItemRow, BookingRow, CheckRow, ChecklistRow, DocumentAccessRow, DocumentLinkRow, DocumentRow, TicketCodeRow } from './planningData'
import { mapBudget, mapConfirmed, mapExpenses, mapSettlements } from './moneyData'
import type { BudgetItemRow, BudgetShareRow, ConfirmedSettlementRow, SettlementRow, ExpenseFileRow, ExpensePayerRow, ExpenseRow, ExpenseShareRow } from './moneyData'
import { mapFlights, mapStays, mapTransports } from './logistics'
import type { FlightLegRow, FlightRow, StayRow, TransportRow } from './logistics'
import { conCosti, indiceCosti, type CostoRow } from './costiPrivati'
import { cleanRates } from './money'
import type { Op } from './outbox'
import { DEFAULT_CENTER } from './tripForm'
import { enumerateDates, planDays } from './tripDays'
import { copiaComeModello } from './tripCopy'
import { LINGUA, t as tt } from '../i18n'

export { describeError } from './db'

// Accesso ai dati dei viaggi. La sicurezza non dipende da questo codice ma dalla
// Row Level Security del database: qui si legge e si scrive come utente loggato.

export interface TravelerInput {
  name: string
  color: string
}

/** Chi viaggia alla creazione: chi crea (col proprio account) e gli amici da invitare (id dei loro account, 0080). */
export interface TripPeople {
  self: TravelerInput
  others: string[]
}

interface InviteRow {
  id: string
  trip_id: string
  email: string | null
  /** 0080 */
  user_id?: string | null
  nome?: string | null
  status: StatoInvito
  created_at: string
  expires_at: string
  responded_at: string | null
  /** 0049: senza la migrazione non c'è (= partecipante) */
  role?: MemberRole
}

interface PersonRow {
  user_id: string
  /** dalla 0049 un visualizzatore non vede le email degli altri */
  email: string | null
  role: MemberRole
  /** 0080 */
  nome?: string | null
  username?: string | null
}

export interface TripInput {
  title: string
  destination: string
  startDate: string
  endDate: string
  timezone: string
  theme: ThemeName
  baseCurrency: string
  localCurrency: string
  center: { lat: number; lng: number }
  /** Budget massimo nella valuta base: `undefined` = non toccare la colonna, `null` = toglierlo. */
  budgetLimit?: number | null
  /** Il mio budget (0055), nella valuta base: `undefined` = non toccarlo, `null` = toglierlo. Senza la migrazione va in `budget_limit`. */
  mioBudget?: number | null
  /** Paese e fuso di casa: `undefined` = non toccare le colonne, `null` = toglierli. */
  originCountry?: string | null
  originTimezone?: string | null
  /** Paesi del viaggio (#35); se ci sono, destinazione, fuso, valuta e cambio del viaggio si ricavano dal principale. */
  countries?: TripCountry[]
  /** Cambi delle valute dei paesi diversi dal principale, da unire a `fx_rates` (unità di valuta di casa per 1 unità). */
  fxRate?: number | null
  fxRates?: Record<string, number>
  /** Spostamenti tra le tappe (0045): `undefined` = non toccare le colonne, `null` = tornare al comportamento di base. */
  moveMode?: MezzoViaggio | null
  walkMaxMin?: number | null
}

interface CountryRow {
  id: string
  trip_id: string
  country: string
  name: string
  currency: string
  timezone: string
  start_date: string
  end_date: string
  fx_rate: number | string | null
  position: number
}


interface TravelerRow {
  id: string
  name: string
  color: string
  user_id?: string | null
  position: number
  deleted_at: string | null
  /** 0078 */
  left_at?: string | null
}
interface DayRow {
  id: string
  date: string
  city: string | null
  title: string | null
  notes: string | null
  deleted_at: string | null
  margin_min?: number | null
  start_stay_id?: string | null
  end_stay_id?: string | null
  exclude_stay?: boolean | null
}
interface CategoryRow {
  id: string
  trip_id: string
  label: string
  color: string | null
  position: number
  /** icona scelta, dalla migrazione 0041 */
  icon?: string | null
  /** solo categorie di spesa, dalla migrazione 0019 */
  planned?: number | string | null
  /** dalla migrazione 0028 */
  archived_at?: string | null
}
interface PlaceRow {
  id: string
  trip_id: string
  category_id: string | null
  name: string
  name_local: string | null
  city: string | null
  address: string | null
  lat: number | null
  lng: number | null
  maps_url: string | null
  opening_hours: string | null
  opening_spec?: unknown
  est_cost: number | string | null
  currency: string | null
  status: PlaceStatus
  notes: string | null
  visit_minutes?: number | null
  website?: string | null
  archived_at?: string | null
  google_place_id?: string | null
  google_coords_at?: string | null
}
interface ItemRow {
  id: string
  trip_id: string
  day_id: string
  place_id: string | null
  kind: ItemKind
  title: string
  start_time: string | null
  end_time: string | null
  notes: string | null
  done: boolean
  position: number
  duration_minutes?: number | null
  status?: ItemStatus
  status_changed_at?: string | null
  postponed_from_day_id?: string | null
  participants?: string[] | null
  category_id?: string | null
  time_lock?: 'flexible' | 'locked' | null
  lock_source?: 'manual' | 'booking' | null
  lock_changed_by?: string | null
  lock_changed_at?: string | null
  arrive_mode?: MezzoTratto | 'taxi' | null
  arrive_minutes?: number | null
}
interface TravelerBudgetRow {
  traveler_id: string
  trip_id: string
  amount: number | string
}
interface BudgetTotalRow {
  trip_id: string
  total: number | string
  persone: number
  viaggiatori: number
}

interface CategoryPlannedRow {
  traveler_id: string
  category_id: string
  trip_id: string
  amount: number | string
}
interface CategoryPlannedTotalRow {
  trip_id: string
  category_id: string
  total: number | string
  chi: string[] | null
}

/** Previsto a persona di un viaggio (0056): undefined prima della migrazione o per chi non vede i costi. */
export function mapPrevisti(rows: CategoryPlannedRow[] | null | undefined, totals: CategoryPlannedTotalRow[] | null | undefined, tripId: string): PrevistiPersone | undefined {
  if (!rows || !totals) return undefined
  const righe: PrevistiPersone['righe'] = {}
  for (const r of rows) if (r.trip_id === tripId) (righe[r.category_id] ??= {})[r.traveler_id] = Number(r.amount) || 0
  const totali: PrevistiPersone['totali'] = {}
  for (const r of totals) if (r.trip_id === tripId) totali[r.category_id] = { totale: Number(r.total) || 0, chi: r.chi ?? [] }
  return { righe, totali }
}

/** Budget a persona di un viaggio (0055): undefined prima della migrazione o per chi non vede i costi. */
export function mapBudgets(rows: TravelerBudgetRow[] | null | undefined, totals: BudgetTotalRow[] | null | undefined, tripId: string): BudgetPersone | undefined {
  if (!rows || !totals) return undefined
  const tot = totals.find((r) => r.trip_id === tripId)
  if (!tot) return undefined
  const righe: Record<string, number> = {}
  for (const r of rows) if (r.trip_id === tripId && Number(r.amount) > 0) righe[r.traveler_id] = Number(r.amount)
  return { righe, totale: Number(tot.total) || 0, persone: tot.persone, viaggiatori: tot.viaggiatori }
}

interface Extras {
  places: PlaceRow[]
  categories: CategoryRow[]
  expenseCategories: CategoryRow[]
  items: ItemRow[]
  stays: StayRow[]
  transports: TransportRow[]
  flights: FlightRow[]
  legs: FlightLegRow[]
  budgetItems: BudgetItemRow[]
  budgetShares: BudgetShareRow[]
  expenses: ExpenseRow[]
  expenseShares: ExpenseShareRow[]
  expensePayers?: ExpensePayerRow[]
  expenseFiles?: ExpenseFileRow[]
  /** null = database senza la migrazione 0029 */
  settlements?: SettlementRow[] | null
  confirmedSettlements?: ConfirmedSettlementRow[] | null
  /** null = database senza la migrazione 0055 */
  travelerBudgets?: TravelerBudgetRow[] | null
  budgetTotals?: BudgetTotalRow[] | null
  categoryPlanned?: CategoryPlannedRow[] | null
  categoryPlannedTotals?: CategoryPlannedTotalRow[] | null
  /** pagamenti visti (0057); null = database senza la migrazione */
  seen?: { trip_id: string; ref: string }[] | null
  checklist: ChecklistRow[]
  bookings: BookingRow[]
  ticketCodes?: TicketCodeRow[]
  /** null = database senza la migrazione 0030 */
  documents?: DocumentRow[] | null
  documentAccess?: DocumentAccessRow[]
  documentLinks?: DocumentLinkRow[]
  bookingItems?: BookingItemRow[] | null
  activity?: ActivityRow[] | null
  placePrefs?: { place_id: string; pref: PlacePref }[] | null
  checks?: CheckRow[] | null
  /** costi privati (0049); vuoto senza la migrazione o per un visualizzatore */
  costi?: CostoRow[]
}

interface TripRow {
  id: string
  title: string
  destination: string | null
  start_date: string | null
  end_date: string | null
  timezone: string
  theme: string
  base_currency: string
  local_currency: string | null
  default_margin_min?: number | null
  move_mode?: MezzoViaggio | null
  walk_max_min?: number | null
  archived_at?: string | null
  fx_rate?: number | string | null
  fx_rates?: Record<string, number | string> | null
  budget_limit?: number | string | null
  origin_country?: string | null
  origin_timezone?: string | null
  /** unite da fetchTrips (migrazione 0020) */
  trip_countries?: CountryRow[]
  /** unite da fetchTrips (migrazione 0027) */
  trip_invites?: InviteRow[]
  center_lat: number | null
  center_lng: number | null
  trip_travelers: TravelerRow[]
  days: DayRow[]
}

function mapTrip(row: TripRow, extras: Extras, people: PersonRow[] = [], myId?: string): Trip {
  const travelers: Traveler[] = (row.trip_travelers ?? [])
    .filter((t) => !t.deleted_at)
    .sort((a, b) => a.position - b.position)
    .map((t) => {
      const who = t.user_id ? people.find((p) => p.user_id === t.user_id) : undefined
      return { id: t.id, name: t.name, color: t.color, position: t.position, userId: t.user_id ?? undefined, email: who?.email ?? undefined, ...(who?.username ? { username: who.username } : {}), ...(who?.role ? { role: who.role } : {}), ...(t.left_at && !t.user_id ? { leftAt: t.left_at } : {}) }
    })

  const categories: Category[] = extras.categories
    .filter((c) => c.trip_id === row.id)
    .sort((a, b) => a.position - b.position)
    .map((c) => ({ id: c.id, label: c.label, color: c.color ?? undefined, ...(c.icon ? { icon: c.icon } : {}) }))
  const categoryLabel = new Map(categories.map((c) => [c.id, c.label]))

  const expenseCategories: Category[] = extras.expenseCategories
    .filter((c) => c.trip_id === row.id)
    .sort((a, b) => a.position - b.position || a.label.localeCompare(b.label, LINGUA))
    .map((c) => ({ id: c.id, label: c.label, color: c.color ?? undefined, ...(c.planned != null && Number(c.planned) >= 0 ? { planned: Number(c.planned) } : {}), ...(c.archived_at ? { archived: true } : {}), ...(c.icon ? { icon: c.icon } : {}) }))
  const expenseCategoryLabel = new Map(expenseCategories.map((c) => [c.id, c.label]))

  const allPlaces: (Place & { archived: boolean })[] = extras.places
    .filter((p) => p.trip_id === row.id)
    .map((p) => ({
      archived: !!p.archived_at,
      id: p.id,
      name: p.name,
      nameLocal: p.name_local ?? undefined,
      city: p.city ?? '',
      category: p.category_id ? (categoryLabel.get(p.category_id) ?? '') : '',
      categoryId: p.category_id ?? undefined,
      status: p.status,
      note: p.notes ?? undefined,
      address: p.address ?? undefined,
      mapsUrl: p.maps_url ?? undefined,
      openingHours: p.opening_hours ?? undefined,
      openingSpec: cleanSpec(p.opening_spec),
      estCost: p.est_cost == null ? undefined : Number(p.est_cost),
      currency: p.currency?.trim() || undefined,
      visitMinutes: p.visit_minutes ?? undefined,
      website: p.website?.trim() || undefined,
      lat: p.lat,
      lng: p.lng,
      ...(p.google_place_id ? { googlePlaceId: p.google_place_id, coordsGoogle: p.google_coords_at != null } : {}),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, LINGUA))
  const places: Place[] = allPlaces.filter((p) => !p.archived).map(({ archived: _a, ...p }) => p)
  const archivedPlaces: Place[] = allPlaces.filter((p) => p.archived).map(({ archived: _a, ...p }) => p)

  noteItemRow(extras.items[0])
  const itemsByDay = new Map<string, DayItem[]>()
  for (const it of extras.items.filter((i) => i.trip_id === row.id).sort((a, b) => a.position - b.position)) {
    const list = itemsByDay.get(it.day_id) ?? []
    list.push({
      id: it.id,
      time: it.start_time?.slice(0, 5),
      endTime: it.end_time?.slice(0, 5),
      title: it.title,
      kind: it.kind,
      placeId: it.place_id ?? undefined,
      note: it.notes ?? undefined,
      durationMinutes: it.duration_minutes ?? undefined,
      done: it.status ? it.status === 'done' : it.done,
      status: it.status ?? (it.done ? 'done' : 'todo'),
      statusChangedAt: it.status_changed_at ?? undefined,
      postponedFromDayId: it.postponed_from_day_id ?? undefined,
      participants: it.participants && it.participants.length > 0 ? it.participants : undefined,
      categoryId: it.category_id ?? undefined,
      position: it.position,
      ...(it.time_lock ? { timeLock: it.time_lock, lockSource: it.lock_source ?? undefined, lockChangedBy: it.lock_changed_by ?? undefined, lockChangedAt: it.lock_changed_at ?? undefined } : {}),
      ...(it.arrive_mode ? { arriveMode: senzaTaxi(it.arrive_mode) } : {}),
      ...(it.arrive_minutes != null ? { arriveMinutes: it.arrive_minutes } : {}),
    })
    itemsByDay.set(it.day_id, list)
  }

  const days: Day[] = (row.days ?? [])
    .filter((d) => !d.deleted_at)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      id: d.id,
      date: d.date,
      city: d.city ?? '',
      title: d.title ?? undefined,
      notes: d.notes ?? undefined,
      items: itemsByDay.get(d.id) ?? [],
      ...(d.margin_min != null ? { marginMin: d.margin_min } : {}),
      ...(d.start_stay_id ? { startStayId: d.start_stay_id } : {}),
      ...(d.end_stay_id ? { endStayId: d.end_stay_id } : {}),
      ...(d.exclude_stay ? { excludeStay: true } : {}),
    }))

  const myTravelerId = myId ? travelers.find((t) => t.userId === myId)?.id : undefined
  const fxRates = Object.keys(cleanRates(row.fx_rates)).length > 0 ? cleanRates(row.fx_rates) : undefined
  const countries: TripCountry[] | undefined =
    row.trip_countries && row.trip_countries.length > 0
      ? row.trip_countries
          .slice()
          .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.position - b.position)
          .map((c, i) => {
            const currency = c.currency?.trim().toUpperCase() ?? ''
            // il cambio vero sta nelle colonne del viaggio (le modifica anche «Cambi»); la riga del paese ne tiene una copia
            const fx = currency && currency === row.local_currency?.trim().toUpperCase() && row.fx_rate != null ? Number(row.fx_rate) : (fxRates?.[currency] ?? (c.fx_rate == null ? undefined : Number(c.fx_rate)))
            return { id: c.id, country: c.country ?? '', name: c.name, currency, timezone: c.timezone, startDate: c.start_date, endDate: c.end_date, ...(fx ? { fxRate: fx } : {}), position: i }
          })
      : undefined

  const today = todayYmd()
  return {
    id: row.id,
    ...(countries ? { countries } : {}),
    title: row.title,
    destination: row.destination ?? '',
    startDate: row.start_date ?? days[0]?.date ?? today,
    endDate: row.end_date ?? days[days.length - 1]?.date ?? today,
    timezone: row.timezone,
    theme: (['default', 'japan', 'iceland'].includes(row.theme) ? row.theme : 'default') as ThemeName,
    baseCurrency: row.base_currency.trim(),
    localCurrency: row.local_currency?.trim() || undefined,
    ...(row.archived_at ? { archivedAt: row.archived_at } : {}),
    ...(row.default_margin_min != null ? { defaultMarginMin: row.default_margin_min } : {}),
    ...(row.move_mode === 'walk' || row.move_mode === 'bike' || row.move_mode === 'transit' || row.move_mode === 'car' ? { moveMode: row.move_mode } : {}),
    ...(row.walk_max_min != null ? { walkMaxMin: row.walk_max_min } : {}),
    center: {
      lat: row.center_lat ?? DEFAULT_CENTER.lat,
      lng: row.center_lng ?? DEFAULT_CENTER.lng,
    },
    travelers,
    myRole: myId ? people.find((p) => p.user_id === myId)?.role : undefined,
    ...(people.some((p) => p.role === 'viewer') ? { viewers: people.filter((p) => p.role === 'viewer').map((p) => ({ userId: p.user_id, ...(p.email ? { email: p.email } : {}), ...(p.nome ? { nome: p.nome } : {}), ...(p.username ? { username: p.username } : {}) })) } : {}),
    ...(row.trip_invites ? { invites: row.trip_invites.map((i) => ({ id: i.id, ...(i.email ? { email: i.email } : {}), ...(i.user_id ? { userId: i.user_id } : {}), ...(i.nome ? { nome: i.nome } : {}), status: i.status, createdAt: i.created_at, expiresAt: i.expires_at, ...(i.responded_at ? { respondedAt: i.responded_at } : {}), ...(i.role === 'viewer' ? { role: 'viewer' as const } : {}) })) } : {}),
    days,
    places,
    categories,
    expenseCategories,
    stays: mapStays(extras.stays, row.id),
    transports: mapTransports(extras.transports, row.id),
    flights: mapFlights(extras.flights, extras.legs, row.id),
    budget: mapBudget(extras.budgetItems, extras.budgetShares, row.id, expenseCategoryLabel),
    ...(extras.placePrefs ? { placePrefs: Object.fromEntries(extras.placePrefs.map((r) => [r.place_id, r.pref])) } : {}),
    ...(archivedPlaces.length ? { archivedPlaces } : {}),
    ...(extras.activity ? { activity: mapActivity(extras.activity, row.id) } : {}),
    ...(extras.bookingItems ? { bookingLinks: mapBookingLinks(extras.bookingItems, row.id) } : {}),
    ...(extras.documents ? { documents: mapDocuments(extras.documents, extras.documentAccess ?? [], extras.documentLinks ?? [], row.id, expenseCategoryLabel) } : {}),
    ...(extras.settlements ? { settlements: mapSettlements(extras.settlements, row.id) } : {}),
    ...(extras.confirmedSettlements ? { settled: mapConfirmed(extras.confirmedSettlements, row.id) } : {}),
    ...(mapBudgets(extras.travelerBudgets, extras.budgetTotals, row.id) ? { budgets: mapBudgets(extras.travelerBudgets, extras.budgetTotals, row.id) } : {}),
    ...(mapPrevisti(extras.categoryPlanned, extras.categoryPlannedTotals, row.id) ? { previsti: mapPrevisti(extras.categoryPlanned, extras.categoryPlannedTotals, row.id) } : {}),
    ...(extras.seen ? { pagamentiVisti: extras.seen.filter((r) => r.trip_id === row.id).map((r) => r.ref) } : {}),
    expenses: mapExpenses(extras.expenses, extras.expenseShares, row.id, expenseCategoryLabel, extras.expensePayers, extras.expenseFiles),
    checklist: mapChecklist(extras.checklist, row.id, extras.checks, myTravelerId),
    ...(extras.checks ? { checklistV2: true } : {}),
    ...(myTravelerId ? { myTravelerId } : {}),
    bookings: mapBookings(extras.bookings, row.id, expenseCategoryLabel),
    ...(mapTicketCodes(extras.ticketCodes, row.id) ? { ticketCodes: mapTicketCodes(extras.ticketCodes, row.id) } : {}),
    fxRate: row.fx_rate == null ? undefined : Number(row.fx_rate),
    fxRates,
    budgetLimit: row.budget_limit != null && Number(row.budget_limit) > 0 ? Number(row.budget_limit) : undefined,
    originCountry: row.origin_country?.trim() || undefined,
    originTimezone: row.origin_timezone?.trim() || undefined,
  }
}

/**
 * Gruppi di dati che si possono ricaricare da soli. Dopo una modifica si ricarica solo il gruppo toccato
 * (es. dopo aver salvato un luogo solo i luoghi) invece di tutte le 15 tabelle.
 */
export type Scope = 'trips' | 'places' | 'categories' | 'expenseCategories' | 'items' | 'logistics' | 'money' | 'planning' | 'seen'

/** Il gruppo di una tabella; `null` se non si sa (allora si ricarica tutto, per sicurezza). */
export function scopeOfTable(table: string): Scope | null {
  switch (table) {
    case 'trips':
    case 'days':
    case 'trip_invites':
      return 'trips'
    case 'places':
      return 'places'
    case 'categories':
      return 'categories'
    case 'expense_categories':
      return 'expenseCategories'
    case 'day_items':
      return 'items'
    case 'stays':
    case 'transports':
    case 'flights':
    case 'flight_legs':
      return 'logistics'
    case 'budget_items':
    case 'budget_item_shares':
    case 'expenses':
    case 'expense_shares':
    case 'expense_payers':
    case 'expense_files':
    case 'settlements':
    case 'traveler_budgets':
    case 'traveler_category_planned':
      return 'money'
    case 'settlement_seen':
      return 'seen'
    case 'checklist_items':
    case 'bookings':
    case 'documents':
    case 'document_access':
    case 'document_links':
    case 'ticket_codes':
    case 'booking_items':
    case 'place_prefs':
    case 'activity_log':
    case 'checklist_checks':
      return 'planning'
    default:
      return null
  }
}

/** Quali gruppi di dati toccano delle scritture in coda; `undefined` (= ricarica tutto) se una non è riconosciuta. */
export function scopeOfOps(ops: readonly Op[]): Scope[] | undefined {
  const set = new Set<Scope>()
  for (const op of ops) {
    const scope = (op.k === 'expenseShares' || op.k === 'expensePayers') ? 'money' : scopeOfTable(op.table)
    if (!scope) return undefined
    set.add(scope)
  }
  return set.size > 0 ? [...set] : undefined
}

/** Ultime righe scaricate, per ricaricare solo una parte e riusare il resto. */
let raw: { trips: TripRow[]; extras: Extras; people: Map<string, PersonRow[]> } | null = null

/** Da chiamare all'uscita dall'account: niente dati di un altro utente nella copia in memoria. */
export function forgetFetched(): void {
  raw = null
  for (const k of Object.keys(caricato)) delete caricato[k as Gruppo]
}

// Ordine delle risposte: due ricaricamenti dello stesso gruppo possono arrivare al contrario (uno partito per il tempo reale
// prima della scrittura, l'altro dopo). Una risposta partita prima di un'altra già usata per lo stesso gruppo è vecchia e non
// si usa: altrimenti una tappa appena segnata «Fatta» tornerebbe «Da fare» per un attimo.
type Gruppo = Scope | 'costi'
let seqCarico = 0
const caricato: Partial<Record<Gruppo, number>> = {}

/**
 * Scarica i viaggi. Senza `only` (o se non c'è ancora una copia) ricarica tutto; con `only` ricarica
 * solo quei gruppi e riusa le righe già scaricate per gli altri.
 */
export async function fetchTrips(only?: Scope[]): Promise<Trip[]> {
  const db = client()
  const prev = only && raw ? raw : null
  const inizio = ++seqCarico
  const want = (s: Scope) => !prev || !!only?.includes(s)
  const keep = <T,>(fresh: { data: unknown } | null | undefined, old: T): T => (fresh ? (fresh.data as T) : old)
  // Richieste separate e in parallelo: più semplici e robuste degli "embed" annidati.
  const conCostiPrivati = want('trips') || want('places') || want('items') || want('logistics')
  const [trips, places, categories, expenseCategories, items, logisticsR, moneyR, planningR, costiR, seen] = await Promise.all([
    want('trips')
      ? db
          .from('trips')
          .select('*, trip_travelers(*), days(*)')
          .is('deleted_at', null)
          .order('start_date', { ascending: true, nullsFirst: false })
      : null,
    want('places') ? db.from('places').select('*').is('deleted_at', null) : null,
    want('categories') ? db.from('categories').select('*').is('deleted_at', null) : null,
    // prima della migrazione 0008 la tabella non esiste: l'app funziona lo stesso, senza categorie di spesa
    want('expenseCategories')
      ? db.from('expense_categories').select('*').is('deleted_at', null).then((r) => (r.error && /expense_categories|schema cache|does not exist/i.test(r.error.message) ? { ...r, data: [], error: null } : r))
      : null,
    want('items') ? db.from('day_items').select('*').is('deleted_at', null) : null,
    want('logistics') ? queryLogistics(db) : null,
    want('money') ? queryMoney(db) : null,
    want('planning') ? queryPlanning(db) : null,
    // costi privati (0049): senza la tabella si usano le colonne di sempre
    conCostiPrivati ? db.from('trip_costs').select('kind, ref_id, data').then((r) => (r.error && /trip_costs|schema cache|does not exist/i.test(r.error.message) ? { ...r, data: [], error: null } : r)) : null,
    // pagamenti visti (0057): solo le mie righe; prima della migrazione `data: null` = restano solo sul dispositivo
    want('seen') ? db.from('settlement_seen').select('trip_id, ref').then((r) => (r.error ? { ...r, data: null, error: null } : r)) : null,
  ])
  {
    const results = [trips, places, categories, expenseCategories, items, ...(logisticsR ?? []), ...(moneyR ?? []), ...(planningR ?? []), costiR, seen]
    for (const r of results) if (r?.error) throw r.error
  }
  const vecchio = (g: Gruppo) => !!raw && (caricato[g] ?? 0) > inizio
  const usati: Gruppo[] = []
  const fresco = <T,>(g: Gruppo, r: T): T | null => {
    if (!r) return r
    if (vecchio(g)) return null
    usati.push(g)
    return r
  }
  const tripsF = fresco('trips', trips)
  const placesF = fresco('places', places)
  const categoriesF = fresco('categories', categories)
  const expenseCategoriesF = fresco('expenseCategories', expenseCategories)
  const itemsF = fresco('items', items)
  const logisticsF = fresco('logistics', logisticsR)
  const moneyF = fresco('money', moneyR)
  const planningF = fresco('planning', planningR)
  const costiF = fresco('costi', costiR)
  const seenF = fresco('seen', seen)
  const [stays, transports, flights, legs] = logisticsF ?? []
  const [budgetItems, budgetShares, expenses, expenseShares, expensePayers, expenseFiles, settlements, confirmedSettlements, travelerBudgets, budgetTotals, categoryPlanned, categoryPlannedTotals] = moneyF ?? []
  const [checklist, bookings, checks, documents, documentAccess, documentLinks, ticketCodes, activity, bookingItems, placePrefs] = planningF ?? []
  // per i gruppi non richiesti (o con risposta vecchia) si tengono le righe già scaricate
  const old = raw?.extras
  const extras: Extras = {
    places: keep(placesF, old?.places as PlaceRow[]),
    categories: keep(categoriesF, old?.categories as CategoryRow[]),
    expenseCategories: keep(expenseCategoriesF, old?.expenseCategories as CategoryRow[]),
    items: keep(itemsF, old?.items as ItemRow[]),
    stays: keep(stays, old?.stays as StayRow[]),
    transports: keep(transports, old?.transports as TransportRow[]),
    flights: keep(flights, old?.flights as FlightRow[]),
    legs: keep(legs, old?.legs as FlightLegRow[]),
    budgetItems: keep(budgetItems, old?.budgetItems as BudgetItemRow[]),
    budgetShares: keep(budgetShares, old?.budgetShares as BudgetShareRow[]),
    expenses: keep(expenses, old?.expenses as ExpenseRow[]),
    expenseShares: keep(expenseShares, old?.expenseShares as ExpenseShareRow[]),
    expensePayers: keep(expensePayers, old?.expensePayers as ExpensePayerRow[]),
    expenseFiles: keep(expenseFiles, old?.expenseFiles as ExpenseFileRow[]),
    settlements: keep(settlements, old?.settlements as SettlementRow[] | null),
    confirmedSettlements: keep(confirmedSettlements, old?.confirmedSettlements as ConfirmedSettlementRow[] | null),
    travelerBudgets: keep(travelerBudgets, old?.travelerBudgets as TravelerBudgetRow[] | null),
    budgetTotals: keep(budgetTotals, old?.budgetTotals as BudgetTotalRow[] | null),
    categoryPlanned: keep(categoryPlanned, old?.categoryPlanned as CategoryPlannedRow[] | null),
    categoryPlannedTotals: keep(categoryPlannedTotals, old?.categoryPlannedTotals as CategoryPlannedTotalRow[] | null),
    seen: keep(seenF, old?.seen as { trip_id: string; ref: string }[] | null | undefined),
    checklist: keep(checklist, old?.checklist as ChecklistRow[]),
    bookings: keep(bookings, old?.bookings as BookingRow[]),
    ticketCodes: keep(ticketCodes, old?.ticketCodes as TicketCodeRow[]),
    documents: keep(documents, old?.documents as DocumentRow[] | null),
    documentAccess: keep(documentAccess, old?.documentAccess as DocumentAccessRow[]),
    documentLinks: keep(documentLinks, old?.documentLinks as DocumentLinkRow[]),
    placePrefs: keep(placePrefs, old?.placePrefs as { place_id: string; pref: PlacePref }[] | null),
    activity: keep(activity, old?.activity as ActivityRow[] | null),
    bookingItems: keep(bookingItems, old?.bookingItems as BookingItemRow[] | null),
    checks: keep(checks, old?.checks as CheckRow[] | null),
    costi: keep(costiF, old?.costi as CostoRow[] | undefined),
  }
  const rows = keep(tripsF, raw?.trips as TripRow[])
  // paesi dei viaggi (0020): senza la tabella l'app usa il modello di prima
  if (tripsF) {
    const res = await db.from('trip_countries').select('*')
    const byTrip = new Map<string, CountryRow[]>()
    if (!res.error) for (const c of res.data as CountryRow[]) byTrip.set(c.trip_id, [...(byTrip.get(c.trip_id) ?? []), c])
    else if (!MANCA_TABELLA.test(res.error.message)) throw res.error
    for (const r of rows) r.trip_countries = byTrip.get(r.id)
    // inviti (0027): senza la tabella non ce ne sono
    const inv = await db.from('trip_invites').select('*').order('created_at', { ascending: false })
    const invBy = new Map<string, InviteRow[]>()
    if (!inv.error) for (const i of inv.data as InviteRow[]) invBy.set(i.trip_id, [...(invBy.get(i.trip_id) ?? []), i])
    else if (!MANCA_TABELLA.test(inv.error.message) && !/trip_invites/.test(inv.error.message)) throw inv.error
    for (const r of rows) r.trip_invites = inv.error ? undefined : (invBy.get(r.id) ?? [])
  }
  const myId = (await db.auth.getSession()).data.session?.user.id
  // chi ha accesso: una richiesta per viaggio, solo per i viaggi che non conosco ancora
  const people = new Map<string, PersonRow[]>()
  await Promise.all(
    rows.map(async (r) => {
      const known = prev?.people.get(r.id)
      people.set(r.id, known ?? (await loadPeople(r.id)))
    }),
  )
  raw = { trips: rows, extras, people }
  for (const g of usati) caricato[g] = Math.max(caricato[g] ?? 0, inizio)
  const costi = indiceCosti(extras.costi)
  const vista: Extras = {
    ...extras,
    places: conCosti(extras.places, 'place', costi),
    items: conCosti(extras.items, 'day_item', costi),
    stays: conCosti(extras.stays, 'stay', costi),
    transports: conCosti(extras.transports, 'transport', costi),
    flights: conCosti(extras.flights, 'flight', costi),
  }
  return conCosti(rows, 'trip', costi).map((row) => mapTrip(row, vista, people.get(row.id) ?? [], myId))
}

/** Chi ha accesso al viaggio, con email e ruolo. Se la funzione non c'è ancora (migrazione 0006) l'app funziona lo stesso. */
async function loadPeople(tripId: string): Promise<PersonRow[]> {
  try {
    const { data, error } = await client().rpc('trip_people', { _trip: tripId })
    return error ? [] : ((data ?? []) as PersonRow[])
  } catch {
    return []
  }
}

const MANCA_TABELLA = /trip_countries|schema cache|does not exist/i

/** Scrive i paesi del viaggio sostituendo quelli di prima. Senza la migrazione 0020 un paese solo non serve (basta il modello di prima). */
async function writeCountries(tripId: string, list: TripCountry[] | undefined): Promise<void> {
  if (!list) return
  const db = client()
  const del = await db.from('trip_countries').delete().eq('trip_id', tripId)
  if (del.error) {
    if (!MANCA_TABELLA.test(del.error.message)) throw del.error
    if (list.length > 1) throw new Error("Per più paesi manca la migrazione 0020 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0020_trip_countries.sql).")
    return
  }
  if (list.length === 0) return
  const res = await db.from('trip_countries').insert(
    list.map((c, i) => ({
      trip_id: tripId,
      country: c.country,
      name: c.name.trim(),
      currency: c.currency.trim().toUpperCase(),
      timezone: c.timezone,
      start_date: c.startDate,
      end_date: c.endDate,
      fx_rate: c.fxRate ?? null,
      position: (i + 1) * 1000,
    })),
  )
  if (res.error) throw res.error
}

function tripColumns(input: TripInput) {
  return {
    title: input.title.trim(),
    destination: input.destination.trim() || null,
    start_date: input.startDate,
    end_date: input.endDate,
    timezone: input.timezone.trim() || 'UTC',
    theme: input.theme,
    base_currency: input.baseCurrency.trim().toUpperCase() || 'EUR',
    local_currency: input.localCurrency.trim().toUpperCase() || null,
    center_lat: input.center.lat,
    center_lng: input.center.lng,
    // solo se serve: senza la migrazione 0013 la colonna non esiste e la richiesta fallirebbe
    ...(input.budgetLimit !== undefined ? { budget_limit: input.budgetLimit } : {}),
    // idem per la migrazione 0014
    ...(input.originCountry !== undefined ? { origin_country: input.originCountry, origin_timezone: input.originTimezone ?? null } : {}),
    // cambi dei paesi (#35): il cambio del principale e delle altre valute
    ...(input.fxRate !== undefined ? { fx_rate: input.fxRate } : {}),
    ...(input.fxRates !== undefined ? { fx_rates: input.fxRates } : {}),
    // migrazione 0045: solo se cambiano
    ...(input.moveMode !== undefined ? { move_mode: input.moveMode } : {}),
    ...(input.walkMaxMin !== undefined ? { walk_max_min: input.walkMaxMin } : {}),
  }
}

/**
 * Crea viaggio + viaggiatori + giorni. Chi crea è il primo viaggiatore (col proprio account);
 * gli altri ricevono un invito (0078: nessuno entra senza accettare). Se un passaggio fallisce
 * il viaggio appena creato viene annullato.
 */
export async function createTrip(input: TripInput, people: TripPeople): Promise<string> {
  const db = client()
  const uid = (await db.auth.getSession()).data.session?.user.id
  if (!uid) throw new Error('Sessione scaduta: esci e accedi di nuovo.')
  const { data, error } = await db.from('trips').insert(tripColumns(input)).select('id').single()
  if (error) throw error
  const id = (data as { id: string }).id

  try {
    const me = await db
      .from('trip_travelers')
      .insert({ trip_id: id, name: people.self.name.trim(), color: people.self.color, position: 1000, user_id: uid })
      .select('id')
      .single()
    if (me.error) throw me.error
    if (input.mioBudget) await scriviMioBudget(id, (me.data as { id: string }).id, input.mioBudget)
    if (people.others.length) await invitaAmici(id, people.others)
    const dates = enumerateDates(input.startDate, input.endDate)
    if (dates.length > 0) {
      const res = await db.from('days').insert(dates.map((date) => ({ trip_id: id, date })))
      if (res.error) throw res.error
    }
    await writeCountries(id, input.countries)
  } catch (e) {
    // le righe figlie si eliminano a cascata; se non è permesso, almeno si nasconde il viaggio
    const del = await db.from('trips').delete().eq('id', id)
    if (del.error) await db.from('trips').update({ deleted_at: new Date().toISOString() }).eq('id', id)
    throw e
  }
  return id
}

/** Il mio budget (0055); senza la tabella va nel budget unico del viaggio (0013), come prima. */
async function scriviMioBudget(tripId: string, travelerId: string | undefined, amount: number | null): Promise<void> {
  const db = client()
  if (travelerId) {
    const r =
      amount === null
        ? await db.from('traveler_budgets').delete().eq('traveler_id', travelerId)
        : await db.from('traveler_budgets').upsert({ trip_id: tripId, traveler_id: travelerId, amount, updated_at: new Date().toISOString() }, { onConflict: 'traveler_id' })
    if (!r.error) return
    if (!/traveler_budgets|schema cache|does not exist/i.test(r.error.message)) throw r.error
  }
  await setTripBudgetLimit(tripId, amount)
}

/** Imposta o toglie il budget del viaggio (0013). */
export async function setTripBudgetLimit(id: string, limit: number | null): Promise<void> {
  const { error } = await client().from('trips').update({ budget_limit: limit }).eq('id', id)
  if (error) throw /budget_limit/i.test(error.message) ? new Error("Manca la migrazione 0013 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0013_trip_budget_limit.sql).") : error
}

/** Aggiorna i dati del viaggio e riallinea i giorni alle nuove date senza perdere nulla. */
export async function updateTrip(id: string, input: TripInput): Promise<void> {
  const db = client()
  const { error } = await db.from('trips').update(tripColumns(input)).eq('id', id)
  if (error) throw error
  await writeCountries(id, input.countries)
  if (input.mioBudget !== undefined) {
    const uid = (await db.auth.getSession()).data.session?.user.id
    const me = uid ? await db.from('trip_travelers').select('id').eq('trip_id', id).eq('user_id', uid).is('deleted_at', null).maybeSingle() : null
    await scriviMioBudget(id, (me?.data as { id: string } | null)?.id, input.mioBudget)
  }

  const { data, error: daysError } = await db.from('days').select('id, date, deleted_at').eq('trip_id', id)
  if (daysError) throw daysError
  const existing = (data as Pick<DayRow, 'id' | 'date' | 'deleted_at'>[]).map((d) => ({
    id: d.id,
    date: d.date,
    deleted: d.deleted_at !== null,
  }))
  const plan = planDays(existing, input.startDate, input.endDate)

  if (plan.create.length > 0) {
    const res = await db.from('days').insert(plan.create.map((date) => ({ trip_id: id, date })))
    if (res.error) throw res.error
  }
  if (plan.restore.length > 0) {
    const res = await db.from('days').update({ deleted_at: null }).in('id', plan.restore)
    if (res.error) throw res.error
  }
  if (plan.hide.length > 0) {
    const res = await db.from('days').update({ deleted_at: new Date().toISOString() }).in('id', plan.hide)
    if (res.error) throw res.error
  }
}

/** Archivia o ripristina un viaggio (0036): reversibile, a differenza di eliminare. */
export async function archiveTrip(id: string, archived: boolean): Promise<void> {
  const { error } = await client().from('trips').update({ archived_at: archived ? new Date().toISOString() : null }).eq('id', id)
  if (error) throw /archived_at/i.test(error.message) ? new Error("Manca la migrazione 0036 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0036_viaggi_archiviati.sql).") : error
}

/** Nuovo viaggio dal modello di un altro (TRIP-010): crea il viaggio con le nuove date e copia la struttura. Ritorna l'id. */
export async function duplicateAsTemplate(source: { id: string; startDate: string }, input: TripInput, people: TripPeople, conLogistica: boolean): Promise<string> {
  const id = await createTrip(input, people)
  try {
    await copiaComeModello({ nuovoId: id, vecchioId: source.id, vecchioInizio: source.startDate, nuovoInizio: input.startDate, nuovoFine: input.endDate, conLogistica })
  } catch (e) {
    // niente viaggio a metà: si elimina e si segnala l'errore
    await client().from('trips').delete().eq('id', id)
    throw e
  }
  return id
}

export async function deleteTrip(id: string): Promise<void> {
  const { error } = await client().from('trips').update({ deleted_at: new Date().toISOString() }).eq('id', id)
  if (error) throw error
}

export async function updateDay(id: string, patch: { city: string; title: string; notes: string }): Promise<void> {
  const { error } = await client()
    .from('days')
    .update({
      city: patch.city.trim() || null,
      title: patch.title.trim() || null,
      notes: patch.notes.trim() || null,
    })
    .eq('id', id)
  if (error) throw error
}

/** Collega a un account un viaggiatore che non ne ha ancora uno (solo l'owner, 0080): un amico riceve un invito, chi è già nel viaggio (io, dopo un ripristino) si collega subito. */
export async function linkTraveler(id: string, userId: string): Promise<void> {
  const { error } = await client().rpc('collega_viaggiatore', { _traveler: id, _user: userId })
  if (error) throw new Error(erroreAmici(error))
}

export async function updateTraveler(id: string, input: TravelerInput): Promise<void> {
  const { error } = await client()
    .from('trip_travelers')
    .update({ name: input.name.trim(), color: input.color })
    .eq('id', id)
  if (error) throw error
}

/** Invita uno o più amici con una chiamata sola (0080): partecipanti (solo chi ha creato il viaggio) o visualizzatori (0049, anche i partecipanti). */
export async function invitaAmici(tripId: string, userIds: string[], role: 'editor' | 'viewer' = 'editor'): Promise<void> {
  const { error } = await client().rpc('invita_amici', { _trip: tripId, _users: userIds, _role: role })
  if (error) throw new Error(erroreAmici(error))
}

/** Vero quando si possono invitare visualizzatori (dopo la 0050: i costi non stanno più nelle righe che leggono). */
export async function visualizzatoriAttivi(): Promise<boolean> {
  try {
    const { data, error } = await client().rpc('costi_separati')
    return !error && data === true
  } catch {
    return false
  }
}

/** Un visualizzatore diventa partecipante, con il suo viaggiatore (0049). */
export async function promoteViewer(tripId: string, userId: string): Promise<void> {
  const { error } = await client().rpc('promote_viewer', { _trip: tripId, _user: userId })
  if (error) throw error
}

/** Toglie un visualizzatore: perde l'accesso al viaggio (non ha un viaggiatore). */
export async function removeViewer(tripId: string, userId: string): Promise<void> {
  const del = await client().from('trip_members').delete().eq('trip_id', tripId).eq('user_id', userId).select('user_id')
  if (del.error) throw del.error
  if ((del.data ?? []).length === 0) throw new Error('Non posso togliere questa persona dal viaggio')
}

/** Annulla un invito non ancora accettato. */
export async function cancelInvite(id: string): Promise<void> {
  const { error } = await client().from('trip_invites').delete().eq('id', id)
  if (error) throw error
}

/** Il server si è fermato perché la persona ha dei conti aperti: l'app propone «Togli comunque». */
export const CONTI_APERTI = 'conti_aperti'

/**
 * Toglie una persona dal viaggio (solo chi l'ha creato, 0079): perde l'accesso. Se ha spese, rimborsi o voci del viaggio resta
 * in elenco come «Ha lasciato il viaggio», altrimenti sparisce. Con dei conti aperti serve `comunque`.
 */
export async function removeMember(tripId: string, travelerId: string, comunque = false): Promise<void> {
  const { error } = await client().rpc('togli_viaggiatore', { _trip: tripId, _traveler: travelerId, _comunque: comunque })
  if (!error) return
  if (/conti aperti/i.test(error.message)) throw new Error(CONTI_APERTI)
  if (/resta in elenco/i.test(error.message)) throw new Error(tt('Questa persona ha spese o rimborsi nel viaggio: resta in elenco.'))
  throw error
}

/** Chi ha creato il viaggio ne passa la proprietà a un altro partecipante (0075): lui resta partecipante. */
export async function transferOwnership(tripId: string, userId: string): Promise<void> {
  const { error } = await client().rpc('trasferisci_proprieta', { _trip: tripId, _user: userId })
  if (error) throw error
}

/** Esce dal viaggio (0075), solo con i conti chiusi (0078); il creatore prima passa la proprietà. Il suo nome resta tra i viaggiatori, senza account. */
export async function leaveTrip(tripId: string): Promise<void> {
  const { error } = await client().rpc('esci_dal_viaggio', { _trip: tripId })
  if (error) throw /conti aperti/i.test(error.message) ? new Error(tt('Hai ancora dei conti aperti in questo viaggio: chiudili in Spese prima di uscire.')) : error
}

/** Inviti ricevuti e ancora aperti (funzione my_invites, migrazione 0027); senza la migrazione non ce ne sono. */
export async function fetchReceivedInvites(): Promise<ReceivedInvite[]> {
  try {
    const { data, error } = await client().rpc('my_invites')
    if (error) return []
    return ((data ?? []) as Array<{ id: string; trip_id: string; title: string; destination: string | null; start_date: string | null; end_date: string | null; invited_by_name: string | null; expires_at: string; role?: MemberRole }>).map((r) => ({
      id: r.id,
      tripId: r.trip_id,
      title: r.title,
      destination: r.destination ?? '',
      startDate: r.start_date ?? undefined,
      endDate: r.end_date ?? undefined,
      invitedBy: r.invited_by_name ?? '',
      expiresAt: r.expires_at,
      ...(r.role === 'viewer' ? { role: 'viewer' as const } : {}),
    }))
  } catch {
    return []
  }
}

/** Accetta o rifiuta un invito ricevuto; accettando restituisce l'id del viaggio. */
export async function respondInvite(id: string, accept: boolean): Promise<string | null> {
  const { data, error } = await client().rpc('respond_invite', { _invite: id, _accept: accept })
  if (error) throw error
  return (data as string | null) ?? null
}

// ---------- luoghi e categorie ----------

export interface PlaceInput {
  /** Icona scelta per una categoria nuova (0041). */
  categoryIcon?: string
  name: string
  nameLocal: string
  city: string
  category: string
  status: PlaceStatus
  notes: string
  address: string
  mapsUrl: string
  openingHours: string
  /** Quanto fermarsi, in minuti. `undefined` = non toccare la colonna, `null` = nessuna durata. */
  visitMinutes?: number | null
  /** Orari strutturati (0018). `undefined` = non toccare la colonna. */
  openingSpec?: OpeningSpec | null
  /** Sito ufficiale (0038). `undefined` = non toccare la colonna. */
  website?: string
  lat: number | null
  lng: number | null
  /** Luogo e coordinate presi da Google Maps (0064). `undefined` = non toccare le colonne, `null` = non più di Google. */
  google?: { placeId: string; coordsAt: string } | null
}

/** Trova la categoria per nome (senza badare alle maiuscole) o la crea. */
async function resolveCategory(tripId: string, label: string, known: Category[], icon?: string): Promise<string | null> {
  const clean = label.trim()
  if (!clean) return null
  const hit = known.find((c) => c.label.toLowerCase() === clean.toLowerCase())
  if (hit) {
    // chi ha scelto un'icona per una categoria che esiste già (stesso nome) la cambia: prima veniva ignorata
    if (icon && hit.icon !== icon) await client().from('categories').update({ icon }).eq('id', hit.id)
    return hit.id
  }
  const id = await creaCategoria(tripId, clean, known)
  // l'icona è facoltativa: senza la migrazione 0041 la categoria si crea lo stesso
  if (id && icon) await client().from('categories').update({ icon }).eq('id', id)
  return id
}

async function creaCategoria(tripId: string, clean: string, known: Category[]): Promise<string | null> {
  const db = client()
  const position = (known.length + 1) * 1000
  const { data, error } = await db
    .from('categories')
    .insert({ trip_id: tripId, label: clean, position })
    .select('id')
    .single()
  if (!error) return (data as { id: string }).id
  // già esistente ma non ancora nella cache locale (o nascosta): la recupero
  const found = await db.from('categories').select('id').eq('trip_id', tripId).ilike('label', clean).limit(1)
  if (found.error || !found.data?.length) throw error
  const id = (found.data[0] as { id: string }).id
  await db.from('categories').update({ deleted_at: null }).eq('id', id)
  return id
}

const MIGRATION_0015 =
  tt('Manca la migrazione 0015 sul database: eseguila nell\'SQL Editor di Supabase (file supabase/migrations/0015_visit_duration.sql). Senza, il tempo di permanenza non si può salvare.')
const needs0015 = (error: { message: string }) =>
  /opening_spec/i.test(error.message) ? new Error('Per gli orari esegui la migrazione 0018_luoghi_orari.sql nello SQL Editor di Supabase.') : /visit_minutes|duration_minutes/i.test(error.message) ? new Error(MIGRATION_0015) : error

function placeColumns(input: PlaceInput, categoryId: string | null) {
  return {
    category_id: categoryId,
    name: input.name.trim(),
    name_local: input.nameLocal.trim() || null,
    city: input.city.trim() || null,
    address: input.address.trim() || null,
    lat: input.lat,
    lng: input.lng,
    maps_url: input.mapsUrl.trim() || null,
    opening_hours: input.openingHours.trim() || null,
    status: input.status,
    notes: input.notes.trim() || null,
    // solo se serve: senza la migrazione 0015 la colonna non esiste e la richiesta fallirebbe
    ...(input.visitMinutes !== undefined ? { visit_minutes: input.visitMinutes } : {}),
    ...(input.openingSpec !== undefined ? { opening_spec: input.openingSpec } : {}),
    ...(input.website !== undefined ? { website: input.website.trim() || null } : {}),
    ...(input.google !== undefined ? { google_place_id: input.google?.placeId ?? null, google_coords_at: input.google?.coordsAt ?? null } : {}),
  }
}

/** Archivia o ripristina un luogo (0038); le tappe che lo usano restano. */
export async function archivePlace(id: string, archived: boolean): Promise<void> {
  const { error } = await client().from('places').update({ archived_at: archived ? new Date().toISOString() : null }).eq('id', id)
  if (error) throw /archived_at/i.test(error.message) ? new Error("Manca la migrazione 0038 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0038_luoghi_account.sql).") : error
}

/** La mia preferenza su un luogo (privata, 0038); `null` la toglie. */
export async function setPlacePref(placeId: string, pref: PlacePref | null): Promise<void> {
  const db = client()
  const r = pref ? await db.from('place_prefs').upsert({ place_id: placeId, pref }, { onConflict: 'place_id,user_id' }) : await db.from('place_prefs').delete().eq('place_id', placeId)
  if (r.error) throw /place_prefs|schema cache/i.test(r.error.message) ? new Error("Manca la migrazione 0038 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0038_luoghi_account.sql).") : r.error
}

/** Le mie categorie di luoghi, uguali in tutti i miei viaggi (0038). Senza la migrazione: nessuna. */
export async function accountCategories(): Promise<string[]> {
  const r = await client().from('user_place_categories').select('label').order('label')
  return r.error ? [] : ((r.data ?? []) as { label: string }[]).map((x) => x.label)
}

/** Ricorda una categoria nel mio elenco (senza errori se la migrazione manca). */
export async function rememberCategory(label: string): Promise<void> {
  const clean = label.trim().slice(0, 40)
  if (!clean) return
  await client().from('user_place_categories').upsert({ label: clean }, { onConflict: 'user_id,label', ignoreDuplicates: true })
}

export async function createPlace(tripId: string, input: PlaceInput, known: Category[]): Promise<string> {
  const categoryId = await resolveCategory(tripId, input.category, known, input.categoryIcon)
  void rememberCategory(input.category)
  const { data, error } = await client()
    .from('places')
    .insert({ trip_id: tripId, ...placeColumns(input, categoryId) })
    .select('id')
    .single()
  if (error) throw needs0015(error)
  return (data as { id: string }).id
}

/**
 * Salva il luogo. Se è stato rinominato, le tappe che si chiamano ancora come il vecchio nome (cioè non
 * personalizzate) prendono il nuovo: il luogo e le sue tappe nei giorni restano la stessa cosa.
 */
export async function updatePlace(id: string, tripId: string, input: PlaceInput, known: Category[], oldName?: string): Promise<void> {
  const categoryId = await resolveCategory(tripId, input.category, known, input.categoryIcon)
  void rememberCategory(input.category)
  const db = client()
  const { error } = await db.from('places').update(placeColumns(input, categoryId)).eq('id', id)
  if (error) throw needs0015(error)
  const newName = input.name.trim()
  if (oldName && newName && oldName !== newName) {
    const renamed = await db.from('day_items').update({ title: newName }).eq('place_id', id).eq('title', oldName)
    if (renamed.error) throw renamed.error
  }
}

// ---------- import da Google Maps (.kmz) ----------

export interface ImportResult {
  tripId: string
  /** Luoghi aggiunti. */
  created: string[]
  /** Valori di prima dei luoghi modificati, per annullare. */
  previous: { id: string; name: string; maps_url: string | null; lat: number | null; lng: number | null }[]
}

const UPSERT_CHUNK = 100

/**
 * Applica un piano di import: crea le categorie mancanti, aggiunge i luoghi nuovi e aggiorna link/posizione
 * di quelli esistenti. Si può rilanciare senza duplicare (l'abbinamento è per nome).
 */
export async function importPlaces(
  tripId: string,
  plan: { updates: { id: string; name: string; patch: { mapsUrl?: string; lat?: number; lng?: number } }[]; fresh: PlaceInput[] },
  known: Category[],
  current: { id: string; name: string; mapsUrl?: string; lat: number | null; lng: number | null }[],
): Promise<ImportResult> {
  const db = client()
  const result: ImportResult = { tripId, created: [], previous: [] }

  // categorie: quelle nuove si creano tutte insieme (una richiesta); se qualcosa non va (es. una categoria
  // nascosta con lo stesso nome) si ripiega sul metodo uno per uno, che sa recuperarla
  const labels = [...new Set(plan.fresh.map((i) => i.category.trim()).filter(Boolean))]
  const categoryId = new Map<string, string | null>()
  const have = [...known]
  for (const c of known) categoryId.set(c.label.toLowerCase(), c.id)
  const missing = labels.filter((l) => !categoryId.has(l.toLowerCase()))
  if (missing.length > 0) {
    const created = await db
      .from('categories')
      .insert(missing.map((label, i) => ({ trip_id: tripId, label, position: (known.length + i + 1) * 1000 })))
      .select('id,label')
    if (!created.error) {
      for (const c of created.data as { id: string; label: string }[]) {
        categoryId.set(c.label.toLowerCase(), c.id)
        have.push({ id: c.id, label: c.label })
      }
    }
  }
  for (const label of labels) {
    if (categoryId.has(label.toLowerCase())) continue
    const id = await resolveCategory(tripId, label, have)
    categoryId.set(label.toLowerCase(), id)
    if (id && !have.some((c) => c.id === id)) have.push({ id, label })
  }

  const rows = plan.fresh.map((i) => ({
    trip_id: tripId,
    ...placeColumns(i, categoryId.get(i.category.trim().toLowerCase()) ?? null),
    source: 'import:kmz',
  }))
  for (let i = 0; i < rows.length; i += 50) {
    const { data, error } = await db.from('places').insert(rows.slice(i, i + 50)).select('id')
    if (error) throw error
    result.created.push(...(data as { id: string }[]).map((r) => r.id))
  }

  // link e posizione dei luoghi esistenti: una richiesta ogni 100 luoghi (upsert su id, che aggiorna solo le colonne indicate)
  for (let i = 0; i < plan.updates.length; i += UPSERT_CHUNK) {
    const chunk = plan.updates.slice(i, i + UPSERT_CHUNK)
    // tutte e tre le colonne in ogni riga (con il valore attuale se non cambia): una colonna mancante verrebbe azzerata
    const rows = chunk.map((u) => {
      const now = current.find((p) => p.id === u.id)
      return {
        id: u.id,
        trip_id: tripId,
        name: u.name,
        maps_url: u.patch.mapsUrl ?? now?.mapsUrl ?? null,
        lat: u.patch.lat ?? now?.lat ?? null,
        lng: u.patch.lng ?? now?.lng ?? null,
      }
    })
    const { error } = await db.from('places').upsert(rows, { onConflict: 'id' })
    if (error) throw error
    for (const u of chunk) {
      const before = current.find((p) => p.id === u.id)
      result.previous.push({ id: u.id, name: before?.name ?? u.name, maps_url: before?.mapsUrl ?? null, lat: before?.lat ?? null, lng: before?.lng ?? null })
    }
  }
  return result
}

/** Imposta la posizione di più luoghi insieme (una richiesta ogni 100): usata quando le coordinate si cercano dopo l'import. */
export async function setPlacePositions(
  tripId: string,
  updates: { id: string; name: string; lat: number; lng: number; googlePlaceId?: string }[],
  current: { id: string; name: string; mapsUrl?: string; lat: number | null; lng: number | null }[],
): Promise<void> {
  const daGoogle = updates.filter((u) => u.googlePlaceId)
  const altri = updates.filter((u) => !u.googlePlaceId)
  if (altri.length > 0) await importPlaces(tripId, { updates: altri.map((u) => ({ id: u.id, name: u.name, patch: { lat: u.lat, lng: u.lng } })), fresh: [] }, [], current)
  // posizioni trovate su Google (0064): con il place_id e la data, così il server le rinnova prima dei 30 giorni
  const adesso = new Date().toISOString()
  for (let i = 0; i < daGoogle.length; i += UPSERT_CHUNK) {
    const rows = daGoogle.slice(i, i + UPSERT_CHUNK).map((u) => {
      const now = current.find((p) => p.id === u.id)
      return { id: u.id, trip_id: tripId, name: u.name, maps_url: now?.mapsUrl ?? null, lat: u.lat, lng: u.lng, google_place_id: u.googlePlaceId, google_coords_at: adesso }
    })
    const { error } = await client().from('places').upsert(rows, { onConflict: 'id' })
    if (error) throw error
  }
}

/** Annulla un import: toglie i luoghi aggiunti e rimette link e posizione di prima. */
export async function undoImport(result: ImportResult): Promise<void> {
  const db = client()
  if (result.created.length > 0) {
    const { error } = await db.from('places').update({ deleted_at: new Date().toISOString() }).in('id', result.created)
    if (error) throw error
  }
  for (let i = 0; i < result.previous.length; i += UPSERT_CHUNK) {
    const rows = result.previous.slice(i, i + UPSERT_CHUNK).map((p) => ({ id: p.id, trip_id: result.tripId, name: p.name, maps_url: p.maps_url, lat: p.lat, lng: p.lng }))
    const { error } = await db.from('places').upsert(rows, { onConflict: 'id' })
    if (error) throw error
  }
}

export async function setPlaceStatus(id: string, status: PlaceStatus): Promise<void> {
  const { error } = await client().from('places').update({ status }).eq('id', id)
  if (error) throw error
}

export async function setPlaceDeleted(id: string, deleted: boolean): Promise<void> {
  const { error } = await client()
    .from('places')
    .update({ deleted_at: deleted ? new Date().toISOString() : null })
    .eq('id', id)
  if (error) throw error
}

/** Elimina (o ripristina) più luoghi con UNA richiesta, non una per luogo. */
export async function setPlacesDeleted(ids: string[], deleted: boolean): Promise<void> {
  const at = deleted ? new Date().toISOString() : null
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await client().from('places').update({ deleted_at: at }).in('id', ids.slice(i, i + 200))
    if (error) throw error
  }
}

// ---------- tappe del giorno ----------

export interface ItemInput {
  title: string
  kind: ItemKind
  startTime: string // "HH:MM" oppure ''
  endTime: string
  notes: string
  placeId: string | null
  /** Durata propria. `undefined` = non toccare, `null` = come il luogo collegato. */
  durationMinutes?: number | null
  /** Categoria propria della tappa (0017). `undefined` = non toccare. */
  categoryId?: string | null
  /** Per chi è la tappa, vuoto = tutti (0017). `undefined` = non toccare. */
  participants?: string[]
}

const timeOrNull = (t: string) => (/^\d{2}:\d{2}$/.test(t) ? t : null)

function itemColumns(input: ItemInput) {
  return {
    title: input.title.trim(),
    kind: input.kind,
    start_time: timeOrNull(input.startTime),
    end_time: timeOrNull(input.endTime),
    notes: input.notes.trim() || null,
    place_id: input.placeId,
    ...(input.durationMinutes !== undefined ? { duration_minutes: input.durationMinutes } : {}),
    ...(input.categoryId !== undefined && schema.itemStatus ? { category_id: input.categoryId } : {}),
    ...(input.participants !== undefined && schema.itemStatus ? { participants: input.participants } : {}),
  }
}

/** `id`: scelto dal foglio, così vincolo e costo della tappa nuova si salvano subito dopo (come in modifica). */
export async function createItem(tripId: string, dayId: string, input: ItemInput, position: number, id?: string): Promise<void> {
  const { error } = await client()
    .from('day_items')
    .insert({ ...(id ? { id } : {}), trip_id: tripId, day_id: dayId, position, ...itemColumns(input) })
  if (error) throw needs0015(error)
}

export async function updateItem(id: string, input: ItemInput): Promise<void> {
  const { error } = await client().from('day_items').update(itemColumns(input)).eq('id', id)
  if (error) throw needs0015(error)
}

export async function setItemPositions(list: { id: string; position: number }[]): Promise<void> {
  const db = client()
  const results = await Promise.all(list.map((x) => db.from('day_items').update({ position: x.position }).eq('id', x.id)))
  const failed = results.find((r) => r.error)
  if (failed?.error) throw failed.error
}

/** «Slitta»: nuovi orari di inizio (e di fine, se c'era) per più tappe insieme. */
export async function setItemTimes(list: { id: string; start: string; end: string | null }[]): Promise<void> {
  const db = client()
  const results = await Promise.all(list.map((x) => db.from('day_items').update({ start_time: timeOrNull(x.start), ...(x.end !== null ? { end_time: timeOrNull(x.end) } : {}) }).eq('id', x.id)))
  const failed = results.find((r) => r.error)
  if (failed?.error) throw failed.error
}

export async function setItemDone(id: string, done: boolean): Promise<void> {
  const { error } = await client().from('day_items').update({ done }).eq('id', id)
  if (error) throw error
}

export const MIGRATION_0017 = tt('Per gli stati delle tappe esegui la migrazione 0017_tappe_stati.sql nello SQL Editor di Supabase.')
const needs0017 = (error: { message: string }) => (/status|postponed_from_day_id|participants|source_kind|source_id/i.test(error.message) ? new Error(MIGRATION_0017) : error)

/** Cambia lo stato della tappa e salva l'ora del cambio. Senza la 0017 si possono usare solo «Da fare» e «Fatta». */
export async function setItemStatus(id: string, status: ItemStatus, at: string = new Date().toISOString()): Promise<void> {
  const { error } = await client()
    .from('day_items')
    .update({ status, status_changed_at: at, done: status === 'done' })
    .eq('id', id)
  if (!error) return
  if (/status/i.test(error.message) && (status === 'done' || status === 'todo')) {
    const old = await client().from('day_items').update({ done: status === 'done' }).eq('id', id)
    if (old.error) throw old.error
    return
  }
  throw needs0017(error)
}

/** Sposta la tappa in un altro giorno (in coda). «Rimandata» la riporta a «Da fare» e ricorda il giorno di partenza. */
export async function moveItemToDay(id: string, dayId: string, position: number, postponedFrom?: string): Promise<void> {
  const cols: Record<string, unknown> = { day_id: dayId, position }
  if (postponedFrom) Object.assign(cols, { status: 'todo', status_changed_at: new Date().toISOString(), done: false, postponed_from_day_id: postponedFrom })
  const { error } = await client().from('day_items').update(cols).eq('id', id)
  if (error) throw needs0017(error)
}

/** Per chi è la tappa (vuoto = tutti). */
/** Blocca o sblocca l'orario di una tappa (0032), con autore e ora. Senza la migrazione non fa nulla. */
/** Piano del giorno (0033): margine, alloggio di partenza e di arrivo. `null` = tornare al predefinito. */
export interface PianoGiorno {
  marginMin?: number | null
  startStayId?: string | null
  endStayId?: string | null
  excludeStay?: boolean
  /** margine per tutto il viaggio */
  tripMarginMin?: number | null
}
export async function setDayPlan(tripId: string, dayId: string, p: PianoGiorno): Promise<void> {
  const db = client()
  const col: Record<string, unknown> = {}
  if (p.marginMin !== undefined) col.margin_min = p.marginMin
  if (p.startStayId !== undefined) col.start_stay_id = p.startStayId
  if (p.endStayId !== undefined) col.end_stay_id = p.endStayId
  if (p.excludeStay !== undefined) col.exclude_stay = p.excludeStay
  const miss = (e: { message: string }) => (/margin_min|stay_id|exclude_stay|default_margin_min|schema cache/i.test(e.message) ? new Error("Manca la migrazione 0033 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0033_margini_alloggio_giorno.sql).") : e)
  if (Object.keys(col).length) {
    const r = await db.from('days').update(col).eq('id', dayId)
    if (r.error) throw miss(r.error)
  }
  if (p.tripMarginMin !== undefined) {
    const r = await db.from('trips').update({ default_margin_min: p.tripMarginMin }).eq('id', tripId)
    if (r.error) throw miss(r.error)
  }
}

export async function setItemLock(id: string, lock: 'flexible' | 'locked', source: 'manual' | 'booking', userId?: string): Promise<void> {
  if (!schema.timeLock) throw new Error("Manca la migrazione 0032 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0032_orari_vincolati.sql).")
  const { error } = await client().from('day_items').update({ time_lock: lock, lock_source: lock === 'locked' ? source : null, lock_changed_by: userId ?? null, lock_changed_at: new Date().toISOString() }).eq('id', id)
  if (error) throw error
}

/** Mezzo e durata dello spostamento che porta a una tappa (0045); `null` = quelli del viaggio e la stima. */
export async function setItemArrive(id: string, mode: MezzoTratto | null, minutes: number | null): Promise<void> {
  const { error } = await client().from('day_items').update({ arrive_mode: mode, arrive_minutes: minutes }).eq('id', id)
  if (error) throw /arrive_mode|arrive_minutes|schema cache/i.test(error.message) ? new Error('Per scegliere il mezzo degli spostamenti serve la migrazione 0045 del database.') : error
}

export async function setItemParticipants(id: string, participants: string[]): Promise<void> {
  const { error } = await client().from('day_items').update({ participants }).eq('id', id)
  if (error) throw needs0017(error)
}

/** Elimina (o ripristina) più tappe insieme: quelle dei luoghi eliminati. */
export async function setItemsDeleted(ids: string[], deleted: boolean): Promise<void> {
  const at = deleted ? new Date().toISOString() : null
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await client().from('day_items').update({ deleted_at: at }).in('id', ids.slice(i, i + 200))
    if (error) throw error
  }
}

export async function setItemDeleted(id: string, deleted: boolean): Promise<void> {
  const { error } = await client()
    .from('day_items')
    .update({ deleted_at: deleted ? new Date().toISOString() : null })
    .eq('id', id)
  if (error) throw error
}
