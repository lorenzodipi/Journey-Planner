import { speseDellaTappa } from '../lib/speseTappa'
import { impostaIconeScelte } from '../lib/categoryIcon'
import { createContext } from 'react'
import type { ReactNode } from 'react'
import { cittaDaAlloggi } from '../lib/cittaGiorno'
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { demoTrip } from '../demo/demoTrip'
import { lastUid, useAuth } from '../lib/auth'
import { loadActiveId, loadSnapshot, saveActiveId, saveSnapshot } from '../lib/cache'
import { cancellaDatiLocali } from '../lib/datiLocali'
import { flushQueue, loadQueue, saveQueue, type Entry, type Local, type Op } from '../lib/outbox'
import { execOp } from '../lib/outboxExec'
import { countChange, kindOfCategory } from '../lib/checklist'
import { applyQueue, checklistEntry, deletedPatch, expenseEntry, rimborsoEntry } from '../lib/outboxLocal'
import { showToast } from './toast'
import { planMove } from '../lib/dragOrder'
import { canSwap, changedPositions, orderItems, positionForNew, renumber } from '../lib/itemOrder'
import * as api from '../lib/tripApi'
import * as logistics from '../lib/logisticsApi'
import * as money from '../lib/moneyApi'
import type { RigaPagamento } from '../lib/debitiSpese'
import * as planning from '../lib/planningApi'
import * as restore from '../lib/restoreApi'
import { impostaOfflineFile, syncOfflineFiles } from '../lib/bookingFiles'
import { premiumPerOffline } from '../lib/premium'
import { supabase } from '../lib/supabase'
import { tripCenter } from '../lib/tzCenter'
import type { ImportPlan } from '../lib/kmzPlan'
import type { BookingInput, ChecklistInput } from '../lib/planningData'
import type { BudgetInput, ExpenseInput } from '../lib/moneyData'
import type { FlightInput, StayInput, TransportInput } from '../lib/logistics'
import type { ItemInput, PlaceInput, TravelerInput, TripInput, TripPeople } from '../lib/tripApi'
import { perChiIniziale } from '../lib/presenti'
import { beneficiari } from '../lib/spese'
import type { Booking, BudgetItem, DocKind, Visibilita, ChecklistItem, DatiRimborso, DayItem, Expense, ExpensePayer, ExpenseShare, Flight, ItemStatus, MezzoTratto, PlacePref, PlaceStatus, ReceivedInvite, SplitMode, Trip, Stay, TicketCode, TicketKind } from '../types'
import { schema } from '../lib/schema'
import { t as tt } from '../i18n'

export type TripsStatus = 'loading' | 'ready' | 'error'

/** Costo di una tappa: diventa la spesa collegata. */
export interface ItemCost {
  amount: number
  currency: string
  paidBy: string | null
  /** più paganti con la cifra di ciascuno (la somma fa l'importo); assente = un solo pagante, `paidBy` */
  payers?: ExpensePayer[]
  /** tra chi si divide (vuoto = tutti) */
  travelerIds: string[]
  category: string
  notes?: string
  /** come si divide (uguali, in %, a importi), come in Spese; con `percent`/`fixed` le quote in `shares` */
  splitMode?: SplitMode
  shares?: ExpenseShare[]
  /** nome e giorno della spesa: assenti = quelli della tappa (una spesa collegata dal foglio spesa tiene i suoi) */
  label?: string
  spentDate?: string
}

/** Le preferenze del viaggio con quelle appena toccate sopra (solo per i luoghi di questo viaggio). */
function conPrefLocali(base: Trip['placePrefs'], locali: ReadonlyMap<string, PlacePref | null>, places: readonly { id: string }[]): Trip['placePrefs'] {
  const out: Record<string, PlacePref> = { ...(base ?? {}) }
  for (const p of places) {
    if (!locali.has(p.id)) continue
    const v = locali.get(p.id)
    if (v) out[p.id] = v
    else delete out[p.id]
  }
  return out
}

/** Tappa segnata «Fatta» (con o senza la migrazione 0017). */
const fatta = (i: Pick<DayItem, 'status' | 'done'>): boolean => (i.status ?? (i.done ? 'done' : 'todo')) === 'done'

/** Ogni azione restituisce `null` se è andata bene, altrimenti il messaggio d'errore da mostrare. */
type Result = Promise<string | null>

/** Tempo limite del primo caricamento dei viaggi (#25). */
export const LOAD_TIMEOUT_MS = 15_000

interface TripsValue {
  /** Una scrittura che aspetta il server è in corso (barra d'attesa in cima). */
  inCorso: boolean
  status: TripsStatus
  trips: Trip[]
  active: Trip | null
  /** true se i dati mostrati vengono dalla copia locale (offline o rete assente) */
  stale: boolean
  error: string | null
  /** modifiche fatte senza rete (o non ancora partite) */
  pending: number
  /** id delle righe con modifiche non ancora inviate (voci «In attesa», #49) */
  pendingIds: ReadonlySet<string>
  /** modifiche rifiutate dal server, da scartare */
  failed: Entry[]
  dismissFailed: (id: string) => void
  setActive: (id: string) => void
  /** Ricarica tutto dal server. `true` se ci è riuscita. */
  refresh: () => Promise<boolean>
  createTrip: (input: TripInput, people: TripPeople) => Result
  updateTrip: (id: string, input: TripInput) => Result
  deleteTrip: (id: string) => Result
  archivePlace: (id: string, archived: boolean) => Result
  setPlacePref: (placeId: string, pref: PlacePref | null) => Result
  archiveTrip: (id: string, archived: boolean) => Result
  duplicateTripAsTemplate: (source: { id: string; startDate: string }, input: TripInput, people: TripPeople, conLogistica: boolean) => Result
  /** Crea un viaggio nuovo a partire da un file esportato (e lo rende quello attivo). */
  restoreTrip: (trip: Trip, title: string) => Result
  updateDay: (id: string, patch: { city: string; title: string; notes: string }) => Result
  linkTraveler: (id: string, userId: string) => Result
  /** Invita uno o più amici (0080). */
  invitaAmici: (tripId: string, userIds: string[], role?: 'editor' | 'viewer') => Result
  /** 0049: un visualizzatore diventa partecipante */
  promoteViewer: (tripId: string, userId: string) => Result
  removeViewer: (tripId: string, userId: string) => Result
  cancelInvite: (id: string) => Result
  removeMember: (tripId: string, travelerId: string, comunque?: boolean) => Result
  /** 0075: il creatore passa la proprietà a un altro partecipante */
  transferOwnership: (tripId: string, userId: string) => Result
  /** 0075: esce dal viaggio (il creatore prima passa la proprietà) */
  leaveTrip: (tripId: string) => Result
  /** Inviti ricevuti da accettare o rifiutare. */
  receivedInvites: ReceivedInvite[]
  refreshInvites: () => Promise<void>
  /** Accetta o rifiuta un invito; accettando ricarica i viaggi e restituisce l'id del viaggio. */
  respondInvite: (id: string, accept: boolean) => Promise<{ error?: string; tripId?: string | null }>
  updateTraveler: (id: string, input: TravelerInput) => Result
  createPlace: (tripId: string, input: PlaceInput) => Result
  updatePlace: (id: string, tripId: string, input: PlaceInput) => Result
  setPlaceStatus: (id: string, status: PlaceStatus) => Result
  setPlaceDeleted: (id: string, deleted: boolean) => Result
  /** Più luoghi insieme: una sola richiesta e un solo aggiornamento. */
  /** `tappe`: le tappe dei giorni che usano questi luoghi, eliminate (o ripristinate) insieme. */
  setPlacesDeleted: (ids: string[], deleted: boolean, tappe?: string[]) => Result
  importPlaces: (tripId: string, plan: ImportPlan) => Promise<{ error: string | null; undo: () => Result }>
  /** Il viaggio com'è adesso (non quello dell'ultimo disegno): serve ai lavori lunghi in background. */
  getTrip: (id: string) => Trip | undefined
  /** Imposta la posizione di luoghi che non ne hanno (salta quelli che nel frattempo l'hanno ricevuta). */
  setPlacePositions: (tripId: string, updates: { id: string; name: string; lat: number; lng: number; googlePlaceId?: string }[]) => Result
  createItem: (tripId: string, dayId: string, input: ItemInput, id?: string) => Result
  updateItem: (id: string, input: ItemInput) => Result
  /** «Slitta»: nuovi orari per più tappe insieme (anche per «Annulla»). */
  setItemTimes: (list: { id: string; start: string; end: string | null }[]) => Result
  moveItem: (dayId: string, itemId: string, step: -1 | 1) => Result
  /** Porta una tappa al posto `to` (trascinamento): una sola richiesta, con le sole posizioni cambiate. */
  moveItemTo: (dayId: string, itemId: string, to: number) => Result
  /** Scrive posizioni già calcolate (es. «Ottimizza percorso» e il suo «Annulla»). */
  setItemPositions: (list: { id: string; position: number }[]) => Result
  setItemDone: (id: string, done: boolean) => Result
  /** Stato della tappa (#32): salva anche l'ora del cambio; «Fatta» segna il luogo collegato come visitato. */
  setItemStatus: (tripId: string, id: string, status: ItemStatus) => Result
  /** Sposta la tappa in un altro giorno; con `postpone` diventa «Rimandata» dal giorno di partenza. */
  moveItemToDay: (tripId: string, id: string, toDayId: string, postpone?: boolean) => Result
  setItemParticipants: (id: string, participants: string[]) => Result
  setDayPlan: (tripId: string, dayId: string, p: api.PianoGiorno) => Result
  setItemLock: (id: string, lock: 'flexible' | 'locked', source: 'manual' | 'booking') => Result
  /** Mezzo e durata dello spostamento che porta alla tappa (0045); `null` = quelli del viaggio e la stima. */
  setItemArrive: (id: string, mode: MezzoTratto | null, minutes: number | null) => Result
  /** Costo della tappa = spesa collegata in Spese (#32): crea, aggiorna o (con `null`) elimina la spesa. */
  saveItemCost: (tripId: string, itemId: string, cost: ItemCost | null) => Result
  setItemDeleted: (id: string, deleted: boolean) => Result
  /** Toglie il collegamento alla tappa dalle sue spese (tappa eliminata): le spese restano in Spese. */
  scollegaSpeseTappa: (tripId: string, itemId: string) => Result
  createStay: (tripId: string, input: StayInput) => Result
  updateStay: (id: string, input: StayInput, old?: Stay) => Result
  setStayFlag: (id: string, flag: 'booked' | 'paid', value: boolean) => Result
  setStayDeleted: (id: string, deleted: boolean) => Result
  createTransport: (tripId: string, input: TransportInput) => Result
  updateTransport: (tripId: string, id: string, input: TransportInput) => Result
  setTransportBought: (id: string, bought: boolean) => Result
  setTransportDeleted: (id: string, deleted: boolean) => Result
  createFlight: (tripId: string, input: FlightInput) => Result
  updateFlight: (tripId: string, flight: Flight, input: FlightInput) => Result
  setFlightPaid: (id: string, paid: boolean) => Result
  setFlightDeleted: (id: string, deleted: boolean) => Result
  createBudgetItem: (tripId: string, input: BudgetInput) => Result
  createExpenseCategory: (tripId: string, label: string) => Result
  renameExpenseCategory: (tripId: string, id: string, label: string) => Result
  setExpenseCategoryDeleted: (id: string, deleted: boolean) => Result
  deleteExpenseCategoryMovingBudget: (tripId: string, id: string) => Result
  setExpenseCategoryArchived: (id: string, archived: boolean) => Result
  removeExpenseFile: (id: string, path: string) => Result
  /** Rimborsi (#51): servono la rete e la migrazione 0029. */
  declareSettlements: (tripId: string, righe: readonly RigaPagamento[], currency: string, paidOn: string) => Result
  disputeSettlement: (id: string) => Result
  cancelSettlement: (id: string) => Result
  /** Documenti (#52): servono la rete e la migrazione 0030. */
  createDocument: (tripId: string, input: planning.DocumentoInput) => Result
  updateDocumentVisibility: (id: string, visibility: Visibilita, access: string[]) => Result
  replaceDocumentFile: (id: string, tripId: string, oldPath: string, file: File) => Result
  updateDocumentInfo: (id: string, tripId: string, dati: planning.DatiDocumento) => Result
  deleteDocument: (id: string, path: string) => Result
  linkDocument: (id: string, kind: DocKind, refId: string) => Result
  unlinkDocument: (id: string, kind: DocKind, refId: string) => Result
  decideSettlement: (id: string, accept: boolean, version: string | null) => Result
  balanceVersion: (tripId: string) => Promise<string | null>
  /** Pagamenti di altri segnati come visti su tutti i dispositivi (0057). Senza rete o senza migrazione non fa niente: restano sul dispositivo. */
  segnaPagamentiVisti: (tripId: string, refs: readonly string[]) => Promise<void>
  setExpenseCategoryPlanned: (tripId: string, label: string, planned: number | null) => Result
  /** Previsto a persona (0056): il mio, o quello di chi non ha l'account. `null` torna alla quota stimata. */
  setTravelerCategoryPlanned: (tripId: string, label: string, travelerId: string, amount: number | null) => Result
  setTripBudgetLimit: (tripId: string, limit: number | null) => Result
  /** Budget a persona (0055): il mio, o quello di chi non ha l'account. */
  setTravelerBudget: (tripId: string, travelerId: string, amount: number | null) => Result
  updateBudgetItem: (tripId: string, item: BudgetItem, input: BudgetInput) => Result
  setBudgetSharePaid: (shareId: string, paid: boolean) => Result
  setBudgetItemDeleted: (id: string, deleted: boolean) => Result
  createExpense: (tripId: string, input: ExpenseInput) => Result
  updateExpense: (tripId: string, expense: Expense, input: ExpenseInput) => Result
  /** Rimborso su una o più spese (0063); `null` lo toglie. Si salva in sottofondo, come le spese. */
  setExpenseRefund: (ids: string[], refund: DatiRimborso | null) => Result
  setExpenseDeleted: (id: string, deleted: boolean) => Result
  setFxRate: (tripId: string, rate: number | null) => Result
  /** Cambio della valuta locale e delle valute extra del viaggio, insieme. */
  setFxRates: (tripId: string, rate: number | null, extra: Record<string, number>) => Result
  createChecklistItem: (tripId: string, input: ChecklistInput) => Result
  updateChecklistItem: (id: string, input: ChecklistInput) => Result
  setChecklistDone: (id: string, done: boolean) => Result
  /** Imposta quanti pezzi di una voce con quantità sono già a posto. */
  setChecklistCount: (id: string, count: number) => Result
  setChecklistDeleted: (id: string, deleted: boolean) => Result
  /** Più voci insieme: una sola richiesta. */
  setChecklistManyDeleted: (ids: string[], deleted: boolean) => Result
  /** Cambia la categoria a tutte queste voci in una volta (rinomina, unione, «Altro» quando se ne toglie una). */
  setChecklistCategory: (ids: string[], category: string) => Result
  addChecklistTemplate: (tripId: string) => Result
  /** Copia le voci comuni e la mia lista privata di un altro viaggio, senza spunte (LIST-009). */
  duplicateChecklist: (tripId: string, fromTripId: string) => Result
  createBooking: (tripId: string, input: BookingInput) => Result
  updateBooking: (tripId: string, booking: Booking, input: BookingInput) => Result
  /** Sostituisce le tappe collegate a una prenotazione (0031); scollegare non elimina nulla. */
  setBookingItems: (tripId: string, bookingId: string, itemIds: string[]) => Result
  setBookingDeleted: (id: string, deleted: boolean) => Result
  /** Codice del biglietto (#38): salva o sostituisce l'immagine per un passeggero. */
  saveTicketCode: (tripId: string, kind: TicketKind, refId: string, travelerId: string | null, file: File, old?: TicketCode, leg?: number) => Result
  setTicketCodeLeg: (code: TicketCode, leg: number | null) => Result
  removeTicketCode: (code: TicketCode) => Result
}

/** Tabelle del viaggio di cui si ascoltano le modifiche degli altri (devono avere `trip_id`, tranne `trips`). */
const WATCHED_TABLES = [
  'trips',
  'days',
  'trip_travelers',
  'places',
  'categories',
  'expense_categories',
  'day_items',
  'stays',
  'transports',
  'flights',
  'flight_legs',
  'budget_items',
  'budget_item_shares',
  'expenses',
  'expense_shares',
  'expense_payers',
  'settlements',
  'checklist_items',
  'bookings',
] as const

/**
 * Scritture per la spunta o i pezzi di una voce. Voce comune con la migrazione 0026: la MIA riga di `checklist_checks`
 * (nessuno spunta per conto di altri); altrimenti le colonne della voce, come prima.
 */
function checkOps(trip: Trip, item: ChecklistItem, check: { done: boolean; quantity_done: number | null | undefined }, legacy: Record<string, unknown>): Op[] {
  if (trip.checklistV2 && trip.myTravelerId && !item.private) {
    return [{ k: 'upsert', table: 'checklist_checks', onConflict: 'item_id,traveler_id', row: { item_id: item.id, trip_id: trip.id, traveler_id: trip.myTravelerId, done: check.done, quantity_done: check.quantity_done ?? null } }]
  }
  return [{ k: 'update', table: 'checklist_items', id: item.id, patch: legacy }]
}

/** Due ricaricamenti completi chiesti a meno di questo tempo l'uno dall'altro diventano uno solo. */
const RICARICA_UNITA_MS = 4000

const DEMO_MESSAGE = tt('Anteprima demo: collega Supabase per salvare le modifiche.')
const demoResult: Result = Promise.resolve(DEMO_MESSAGE)

const TripsContext = createContext<TripsValue | null>(null)

export function TripProvider({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const demo = auth.status === 'demo'
  // con i dati salvati (servizio irraggiungibile) si lavora come da dentro: le modifiche restano in coda
  const signedIn = auth.status === 'signed-in' || auth.status === 'saved'

  const [serverTrips, setTrips] = useState<Trip[]>(demo ? [demoTrip] : [])
  const [queue, setQueueState] = useState<Entry[]>(() => (demo ? [] : loadQueue()))
  const queueRef = useRef<Entry[]>(queue)
  const tripsRef = useRef<Trip[]>([])
  // le copie dei file sul telefono sono solo per il premium: appena si sa, si scaricano (o si liberano) quelle che servono
  const uidOffline = auth.session?.user.id
  useEffect(() => {
    let vivo = true
    void premiumPerOffline(uidOffline).then((v) => {
      if (!vivo) return
      impostaOfflineFile(v)
      if (tripsRef.current.length > 0) void syncOfflineFiles(tripsRef.current)
    })
    return () => {
      vivo = false
    }
  }, [uidOffline])
  const flushing = useRef(false)
  // posizioni delle tappe spostate a mano (trascinamento) in attesa della risposta del server: la tappa resta subito dove la si lascia
  const [posLocali, setPosLocali] = useState<ReadonlyMap<string, number>>(() => new Map())
  // preferenze sui luoghi («Da non perdere», «Se c'è tempo») appena toccate: si vedono subito, prima della risposta del server
  const [prefLocali, setPrefLocali] = useState<ReadonlyMap<string, PlacePref | null>>(() => new Map())
  // le tappe di ogni giorno sono sempre nell'ordine mostrato (posizione + orario)
  const trips = useMemo(
    () =>
      applyQueue(serverTrips, queue).map((t) => ({
        ...t,
        ...(prefLocali.size ? { placePrefs: conPrefLocali(t.placePrefs, prefLocali, t.places) } : {}),
        center: tripCenter(t),
        days: t.days.map((d) => ({
          ...d,
          city: d.city || cittaDaAlloggi(t.stays, d.date),
          items: orderItems(posLocali.size ? d.items.map((i) => (posLocali.has(i.id) ? { ...i, position: posLocali.get(i.id) } : i)) : d.items),
        })),
      })),
    [serverTrips, queue, posLocali, prefLocali],
  )
  const [status, setStatus] = useState<TripsStatus>(demo ? 'ready' : 'loading')
  const [stale, setStale] = useState(false)
  const [attese, setAttese] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string | null>(demo ? demoTrip.id : loadActiveId())
  const hasData = useRef(false)
  const [receivedInvites, setReceivedInvites] = useState<ReceivedInvite[]>([])
  const refreshInvites = useCallback(async () => {
    if (demo) return
    setReceivedInvites(await api.fetchReceivedInvites())
  }, [demo])

  // ricaricamento completo in corso o appena partito: tornando online e ricollegando il tempo reale partono insieme due
  // ricaricamenti completi (più di 30 richieste l'uno) per la stessa ragione; il secondo usa il primo
  const completo = useRef<{ alle: number; p: Promise<boolean> } | null>(null)

  /** Ricarica dal server (tutto, o solo i gruppi indicati). `true` se ci è riuscita. */
  const load = useCallback(async (only?: api.Scope[]): Promise<boolean> => {
    if (demo) return false
    if (!only) {
      const c = completo.current
      if (c && Date.now() - c.alle < RICARICA_UNITA_MS) return c.p
      const p = carica()
      const questo = { alle: Date.now(), p }
      completo.current = questo
      // un caricamento fallito non si riusa: «Riprova» deve riprovare davvero
      void p.then((ok) => !ok && completo.current === questo && (completo.current = null))
      return p
    }
    return carica(only)
  }, [demo, refreshInvites]) // eslint-disable-line react-hooks/exhaustive-deps

  async function carica(only?: api.Scope[]): Promise<boolean> {
    try {
      // senza dati sul telefono non si aspetta all'infinito (#25): dopo il tempo limite compare l'errore
      let timer: ReturnType<typeof setTimeout> | undefined
      const limit = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), hasData.current ? 30_000 : LOAD_TIMEOUT_MS)
      })
      const fresh = await Promise.race([api.fetchTrips(only), limit]).finally(() => clearTimeout(timer))
      hasData.current = true
      // subito, non al prossimo disegno: chi ha appena salvato (es. tappa nuova e poi la sua spesa) trova già i dati nuovi
      tripsRef.current = fresh
      setTrips(fresh)
      if (!only || only.includes('trips')) void refreshInvites()
      setStale(false)
      setError(null)
      setStatus('ready')
      saveSnapshot(fresh)
      if (!only || only.includes('planning')) void syncOfflineFiles(fresh) // biglietti marcati "offline" sul telefono
      return true
    } catch (e) {
      // Offline o errore: se ho una copia locale la mostro, altrimenti segnalo l'errore.
      if (hasData.current) {
        setStale(true)
      } else {
        setError(api.describeError(e))
        setStatus('error')
      }
      return false
    }
  }

  const refresh = useCallback(() => load(), [load])

  useEffect(() => {
    if (demo) return
    if (!signedIn) {
      if (auth.status === 'signed-out') {
        // niente dati di un utente rimasti sul dispositivo dopo l'uscita (anche se la sessione è finita da sola)
        cancellaDatiLocali()
        queueRef.current = []
        setQueueState([])
        hasData.current = false
        api.forgetFetched()
        setTrips([])
        setActiveId(null)
        setStatus('loading')
      }
      return
    }
    // entra un account diverso dall'ultimo: dei dati e delle modifiche in coda del precedente non si tiene niente
    const uid = auth.session?.user.id
    const precedente = lastUid()
    if (uid && precedente && precedente !== uid) {
      cancellaDatiLocali()
      queueRef.current = []
      setQueueState([])
    }
    const snapshot = loadSnapshot()
    if (snapshot) {
      hasData.current = true
      setTrips(snapshot.trips)
      setStale(true)
      setStatus('ready')
    }
    void flushThenRefresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, signedIn, auth.status, refresh])

  // Tornando online ricarico i dati
  useEffect(() => {
    if (demo || !signedIn) return
    const onOnline = () => void flushThenRefresh()
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, signedIn, refresh])

  tripsRef.current = trips
  const active = useMemo(() => {
    const a = trips.find((t) => t.id === activeId) ?? trips[0] ?? null
    // le icone scelte per le categorie valgono in tutta l'app (dischi, tappe, mappa): le registro prima del rendering
    impostaIconeScelte(a ? [...a.categories, ...a.expenseCategories] : [])
    return a
  }, [trips, activeId])

  // Modifiche di altre persone (es. Gaia) in tempo reale: Supabase avvisa quando cambia una riga del viaggio aperto
  // e si ricarica solo il gruppo di dati toccato (le raffiche, come un import, diventano un solo ricaricamento).
  // Serve la migrazione 0011 (abilita il tempo reale sulle tabelle); senza, tutto funziona come prima.
  const watchedId = active?.id
  // tabelle nuove seguite solo quando esistono e sono nel tempo reale (la query è andata): una tabella che manca farebbe
  // fallire tutto il canale. I budget a persona entrano nel tempo reale con la 0057.
  const extraWatched = [active?.budgets !== undefined && active?.pagamentiVisti !== undefined ? 'traveler_budgets' : '', active?.previsti !== undefined ? 'traveler_category_planned' : '', active?.pagamentiVisti !== undefined ? 'settlement_seen' : ''].filter(Boolean).join(',')
  useEffect(() => {
    if (demo || !signedIn || !supabase || !watchedId) return
    const db = supabase
    const pending = new Set<api.Scope | 'all'>()
    let timer: ReturnType<typeof setTimeout> | undefined
    let first = true
    const flushChanges = () => {
      const scopes = [...pending]
      pending.clear()
      void load(scopes.includes('all') ? undefined : (scopes as api.Scope[]))
    }
    const onChange = (table: string) => {
      const scope = table === 'trip_travelers' ? 'all' : api.scopeOfTable(table) ?? 'all' // chi ha accesso cambia: si ricarica tutto
      pending.add(scope)
      clearTimeout(timer)
      timer = setTimeout(flushChanges, 600)
    }
    let channel = db.channel(`trip-${watchedId}`)
    for (const table of [...WATCHED_TABLES, ...(extraWatched ? extraWatched.split(',') : [])]) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: table === 'trips' ? `id=eq.${watchedId}` : `trip_id=eq.${watchedId}` }, () => onChange(table))
    }
    channel.subscribe((state) => {
      if (state !== 'SUBSCRIBED') return
      // ricollegato dopo una pausa (app in secondo piano, rete persa): potrebbe essersi perso qualcosa
      if (first) first = false
      else void load()
    })
    return () => {
      clearTimeout(timer)
      void db.removeChannel(channel)
    }
  }, [demo, signedIn, watchedId, load, extraWatched])

  const setActive = useCallback((id: string) => {
    setActiveId(id)
    saveActiveId(id)
  }, [])

  // ---------- coda delle modifiche offline ----------

  const commit = useCallback((next: Entry[]) => {
    queueRef.current = next
    saveQueue(next)
    setQueueState(next)
  }, [])

  /** Invia le modifiche in coda; poi ricarica i dati e toglie dalla vista quelle ormai presenti sul server. */
  const flush = useCallback(async (): Promise<void> => {
    if (demo || !signedIn || flushing.current || !navigator.onLine) return
    if (queueRef.current.length === 0) return
    flushing.current = true
    let stopped = false
    try {
      const res = await flushQueue(queueRef.current, execOp)
      stopped = res.stopped
      if (res.sent.length || res.failed.length) {
        commit(
          queueRef.current.map((e) => {
            const f = res.failed.find((x) => x.id === e.id)
            if (f) return { ...e, error: api.describeError(new Error(f.error)) }
            return res.sent.includes(e.id) ? { ...e, sent: true } : e
          }),
        )
        if (res.failed.length) showToast(tt('{v0} dal server: controlla l\'avviso in alto.', { v0: res.failed.length === 1 ? tt('Una modifica è stata rifiutata') : tt('{length} modifiche sono state rifiutate', { length: res.failed.length }) }))
      }
      // si ricarica una volta sola, a coda svuotata, e solo i gruppi di dati toccati dalle modifiche inviate
      const more = !stopped && queueRef.current.some((e) => !e.error && !e.sent)
      const sentNow = queueRef.current.filter((e) => e.sent)
      if (!more && sentNow.length > 0 && (await load(api.scopeOfOps(sentNow.flatMap((e) => e.ops))))) commit(queueRef.current.filter((e) => !e.sent))
    } finally {
      flushing.current = false
    }
    // qualcosa è stato aggiunto mentre si inviava: riparte, a meno che la rete sia caduta
    if (!stopped && queueRef.current.some((e) => !e.error && !e.sent)) void flush()
  }, [demo, signedIn, commit, load])

  async function flushThenRefresh() {
    await flush()
    await refresh()
  }

  /** Mette una modifica in coda: si vede subito, parte appena c'è rete. Non fallisce mai per mancanza di connessione. */
  const queued = (label: string, ops: Op[], local: Local): Result => {
    if (demo) return demoResult
    commit([...queueRef.current, { id: crypto.randomUUID(), at: Date.now(), label, ops, local }])
    void flush()
    return Promise.resolve(null)
  }

  const unsent = queue.filter((e) => !e.error && !e.sent).length
  const pendingIds = useMemo(() => {
    const ids = new Set<string>()
    for (const e of queue) {
      if (e.error || e.sent) continue
      for (const op of e.ops) {
        if (op.k === 'upsert' && typeof op.row.id === 'string') ids.add(op.row.id)
        else if (op.k === 'update') ids.add(op.id)
        else if (op.k === 'updateMany') op.ids.forEach((id) => ids.add(id))
        else if (op.k === 'expenseShares' || op.k === 'expensePayers') ids.add(op.expenseId)
      }
    }
    return ids
  }, [queue])
  const failed = queue.filter((e) => e.error)

  // riprova ogni tanto finché ci sono modifiche da inviare, e quando l'app torna in primo piano
  useEffect(() => {
    if (demo || !signedIn) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') void flush()
    }
    document.addEventListener('visibilitychange', onVisible)
    const timer = unsent > 0 ? setInterval(() => void flush(), 20_000) : undefined
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      if (timer) clearInterval(timer)
    }
  }, [demo, signedIn, unsent, flush])

  /** Esegue una scrittura, poi ricarica i dati. */
  const run = useCallback(
    async (job: () => Promise<unknown>, scope?: api.Scope[], opzioni?: { inSottofondo?: boolean }): Result => {
      if (demo) return DEMO_MESSAGE
      // finché si aspetta il server la pagina è bloccata (BarraAttesa); i lavori lunghi con la loro schermata di avanzamento no
      const blocca = !opzioni?.inSottofondo
      if (blocca) setAttese((n) => n + 1)
      try {
        return await eseguiERicarica()
      } finally {
        if (blocca) setAttese((n) => Math.max(0, n - 1))
      }
      async function eseguiERicarica(): Result {
        try {
          // tetto di attesa anche prima della richiesta di rete (es. blocco della sessione)
          let timer: ReturnType<typeof setTimeout> | undefined
          const giveUp = new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('timeout')), 25_000)
          })
          try {
            await Promise.race([job(), giveUp])
          } finally {
            clearTimeout(timer)
          }
        } catch (e) {
          console.error('[journey] operazione fallita', e)
          return api.describeError(e)
        }
        await load(scope) // solo i dati toccati dalla modifica (tutto se non indicato)
        return null
      }
    },
    [demo, load],
  )

  /**
   * Il luogo era diventato «Visitato» per una tappa fatta che ora non lo è più (eliminata o tornata da fare): torna
   * «In programma» (o «Da visitare» se non è più in nessuna tappa), a meno che un'altra tappa fatta dello stesso luogo lo tenga visitato.
   */
  const luogoNonPiuVisitato = (tripId: string, item: DayItem): Promise<string | null> => {
    const trip = trips.find((t) => t.id === tripId)
    const place = item.placeId ? trip?.places.find((p) => p.id === item.placeId) : undefined
    if (!trip || !place || place.status !== 'done') return Promise.resolve(null)
    if (trip.days.some((d) => d.items.some((i) => i.id !== item.id && i.placeId === place.id && fatta(i)))) return Promise.resolve(null)
    return queued(tt('Stato del luogo'), [{ k: 'update', table: 'places', id: place.id, patch: { status: 'planned' } }], { t: 'place.status', id: place.id, status: 'planned' })
  }

  const value: TripsValue = {
    inCorso: attese > 0,
    status,
    trips,
    active,
    stale,
    error,
    pending: unsent,
    pendingIds,
    failed,
    dismissFailed: (id) => commit(queueRef.current.filter((e) => e.id !== id)),
    setActive,
    refresh,
    createTrip: (input, people) =>
      run(async () => {
        const id = await api.createTrip(input, people)
        setActive(id)
      }),
    updateTrip: (id, input) => run(() => api.updateTrip(id, input)),
    deleteTrip: (id) => run(() => api.deleteTrip(id)),
    archivePlace: (id, archived) => run(() => api.archivePlace(id, archived), ['places']),
    setPlacePref: async (placeId, pref) => {
      if (demo) return run(() => api.setPlacePref(placeId, pref), ['planning'])
      setPrefLocali((m) => new Map(m).set(placeId, pref))
      const err = await run(() => api.setPlacePref(placeId, pref), ['planning'])
      // a risposta arrivata (e dati ricaricati) vale quella del server; se è andata male torna com'era
      setPrefLocali((m) => {
        if (m.get(placeId) !== pref) return m
        const n = new Map(m)
        n.delete(placeId)
        return n
      })
      return err
    },
    archiveTrip: (id, archived) => run(() => api.archiveTrip(id, archived)),
    duplicateTripAsTemplate: (source, input, people, conLogistica) =>
      run(async () => {
        const id = await api.duplicateAsTemplate(source, input, people, conLogistica)
        setActive(id)
      }),
    restoreTrip: async (trip, title) => {
      if (demo) return DEMO_MESSAGE
      try {
        const id = await restore.restoreTrip(trip, title)
        setActive(id)
      } catch (e) {
        console.error('[journey] ripristino fallito', e)
        return api.describeError(e)
      }
      await refresh()
      return null
    },
    updateDay: (id, patch) => run(() => api.updateDay(id, patch), ['trips']),
    linkTraveler: (id, userId) => run(() => api.linkTraveler(id, userId)),
    invitaAmici: (tripId, userIds, role) => run(() => api.invitaAmici(tripId, userIds, role), ['trips']),
    // chi ha accesso cambia: si ricarica tutto (anche l'elenco delle persone)
    promoteViewer: (tripId, userId) => run(() => api.promoteViewer(tripId, userId)),
    removeViewer: (tripId, userId) => run(() => api.removeViewer(tripId, userId)),
    cancelInvite: (id) => run(() => api.cancelInvite(id), ['trips']),
    // chi ha accesso cambia (e documenti e spese possono passare di mano): si ricarica tutto
    removeMember: (tripId, travelerId, comunque) => run(() => api.removeMember(tripId, travelerId, comunque)),
    transferOwnership: (tripId, userId) => run(() => api.transferOwnership(tripId, userId)),
    leaveTrip: (tripId) => run(() => api.leaveTrip(tripId)),
    receivedInvites,
    refreshInvites,
    respondInvite: async (id, accept) => {
      if (demo) return { error: DEMO_MESSAGE }
      try {
        const tripId = await api.respondInvite(id, accept)
        setReceivedInvites((l) => l.filter((x) => x.id !== id))
        if (accept) await load()
        return { tripId }
      } catch (e) {
        void refreshInvites()
        return { error: api.describeError(e) }
      }
    },
    updateTraveler: (id, input) => run(() => api.updateTraveler(id, input)),
    createPlace: (tripId, input) =>
      run(() => api.createPlace(tripId, input, trips.find((t) => t.id === tripId)?.categories ?? []), ['places', 'categories']),
    updatePlace: (id, tripId, input) =>
      run(() =>
        api.updatePlace(
          id,
          tripId,
          input,
          trips.find((t) => t.id === tripId)?.categories ?? [],
          trips.find((t) => t.id === tripId)?.places.find((p) => p.id === id)?.name,
        ),
        ['places', 'categories', 'items'], // rinominare un luogo può aggiornare anche il titolo delle sue tappe
      ),
    setPlaceStatus: (id, status) => queued(tt('Stato del luogo'), [{ k: 'update', table: 'places', id, patch: { status } }], { t: 'place.status', id, status }),
    setPlaceDeleted: (id, deleted) => run(() => api.setPlaceDeleted(id, deleted), ['places']),
    setPlacesDeleted: (ids, deleted, tappe = []) =>
      ids.length === 0
        ? Promise.resolve(null)
        : run(
            async () => {
              await api.setPlacesDeleted(ids, deleted)
              if (tappe.length) await api.setItemsDeleted(tappe, deleted)
            },
            tappe.length ? ['places', 'items'] : ['places'],
          ),
    getTrip: (id) => tripsRef.current.find((t) => t.id === id),
    setPlacePositions: (tripId, updates) => {
      const current = tripsRef.current.find((t) => t.id === tripId)?.places ?? []
      // solo luoghi che esistono ancora e non hanno già una posizione (qualcuno può averla impostata a mano nel frattempo)
      const todo = updates.filter((u) => current.some((p) => p.id === u.id && p.lat == null && p.lng == null))
      return todo.length === 0 ? Promise.resolve(null) : run(() => api.setPlacePositions(tripId, todo, current), ['places'], { inSottofondo: true })
    },
    importPlaces: async (tripId, plan) => {
      const trip = trips.find((t) => t.id === tripId)
      const box: { done?: api.ImportResult } = {}
      const error = await run(
        async () => {
          box.done = await api.importPlaces(tripId, plan, trip?.categories ?? [], trip?.places ?? [])
        },
        ['places', 'categories'],
        { inSottofondo: true },
      )
      return { error, undo: () => run(async () => (box.done ? api.undoImport(box.done) : undefined), ['places']) }
    },
    createItem: (tripId, dayId, input, id) => {
      const day = trips.find((t) => t.id === tripId)?.days.find((d) => d.id === dayId)
      const position = positionForNew(
        (day?.items ?? []).map((i) => ({ position: i.position ?? 0, time: i.time })),
        input.startTime || undefined,
      )
      return run(() => api.createItem(tripId, dayId, input, position, id), ['items'])
    },
    updateItem: (id, input) => run(() => api.updateItem(id, input), ['items']),
    setItemTimes: (list) => run(() => api.setItemTimes(list), ['items']),
    moveItem: async (dayId, itemId, step) => {
      const day = trips.flatMap((t) => t.days).find((d) => d.id === dayId)
      const items = day?.items ?? []
      const index = items.findIndex((i) => i.id === itemId)
      const to = index + step
      if (index === -1 || to < 0 || to >= items.length) return null
      if (!canSwap(items[index], items[to])) return tt('Queste due tappe hanno orari diversi: l\'ordine segue l\'orario. Cambia l\'orario per spostarle.')
      const next = items.slice()
      ;[next[index], next[to]] = [next[to], next[index]]
      // si rinumera tutto il giorno: le posizioni salvate tornano uguali all'ordine che si vede
      // ma si scrivono solo le posizioni che cambiano davvero (di solito due)
      const changed = changedPositions(items, renumber(next))
      return changed.length === 0 ? null : run(() => api.setItemPositions(changed), ['items'])
    },
    moveItemTo: async (dayId, itemId, to) => {
      const items = trips.flatMap((t) => t.days).find((d) => d.id === dayId)?.items ?? []
      const changed = planMove(items, items.findIndex((i) => i.id === itemId), to)
      if (!changed) return null
      if (demo) return run(() => api.setItemPositions(changed), ['items'])
      // si sposta subito (prima della risposta); se il server dice di no torna dov'era e lo si dice
      const mie = new Map(changed.map((c) => [c.id, c.position]))
      setPosLocali((m) => new Map([...m, ...mie]))
      const err = await run(() => api.setItemPositions(changed), ['items'])
      setPosLocali((m) => {
        const n = new Map(m)
        for (const [id, pos] of mie) if (n.get(id) === pos) n.delete(id)
        return n
      })
      return err ? tt('C\'è stato un problema e la tappa è tornata dov\'era. {v0}', { v0: err }) : null
    },
    setItemPositions: (list) => (list.length === 0 ? Promise.resolve(null) : run(() => api.setItemPositions(list), ['items'])),
    setItemStatus: async (tripId, id, status) => {
      const at = new Date().toISOString()
      const patch = schema.itemStatus ? { status, status_changed_at: at, done: status === 'done' } : { done: status === 'done' }
      if (!schema.itemStatus && status !== 'done' && status !== 'todo') return Promise.resolve(api.MIGRATION_0017)
      const prima = trips.find((t) => t.id === tripId)?.days.flatMap((d) => d.items).find((i) => i.id === id)
      const err = await queued(tt('Stato della tappa'), [{ k: 'update', table: 'day_items', id, patch }], { t: 'item.status', id, status, at })
      if (err) return err
      // tolta la «Fatta», il luogo non è più «Visitato» (se nessun'altra tappa fatta lo tiene tale)
      if (status !== 'done') return prima && fatta(prima) ? luogoNonPiuVisitato(tripId, prima) : null
      // la tappa fatta segna il luogo collegato come «Visitato»
      const trip = trips.find((t) => t.id === tripId)
      const item = trip?.days.flatMap((d) => d.items).find((i) => i.id === id)
      const place = item?.placeId ? trip?.places.find((p) => p.id === item.placeId) : undefined
      if (place && place.status !== 'done') return queued(tt('Stato del luogo'), [{ k: 'update', table: 'places', id: place.id, patch: { status: 'done' } }], { t: 'place.status', id: place.id, status: 'done' })
      return null
    },
    moveItemToDay: (tripId, id, toDayId, postpone) => {
      const trip = trips.find((t) => t.id === tripId)
      const from = trip?.days.find((d) => d.items.some((i) => i.id === id))
      const to = trip?.days.find((d) => d.id === toDayId)
      if (!trip || !from || !to) return Promise.resolve(tt('Giorno non trovato.'))
      const position = positionForNew(to.items.map((i, k) => ({ ...i, position: i.position ?? (k + 1) * 1000 })))
      return run(() => api.moveItemToDay(id, toDayId, position, postpone ? from.id : undefined), ['items'])
    },
    saveItemCost: (tripId, itemId, cost) => {
      // dallo stato più recente: con una tappa nuova il foglio chiama questa funzione subito dopo averla creata,
      // quando i dati del suo ultimo disegno non hanno ancora la tappa («Tappa non trovata» e la spesa persa)
      const trip = tripsRef.current.find((t) => t.id === tripId)
      if (!trip) return Promise.resolve(tt('Viaggio non trovato.'))
      const day = trip.days.find((d) => d.items.some((i) => i.id === itemId))
      const item = day?.items.find((i) => i.id === itemId)
      if (!day || !item) return Promise.resolve(tt('Tappa non trovata.'))
      const tutte = speseDellaTappa(trip, itemId)
      // senza costo se ne vanno tutte le spese collegate (con la tappa eliminata invece restano: scollegaSpeseTappa); con un costo la tappa ne ha al massimo una
      if (!cost) return tutte.reduce<Result>(async (prima, e) => (await prima) ?? queued(tt('Spesa'), [{ k: 'update', table: 'expenses', id: e.id, patch: deletedPatch(true) }], { t: 'expense.deleted', id: e.id, deleted: true }), Promise.resolve(null))
      if (tutte.length > 1) return Promise.resolve(tt('Questa tappa ha più spese collegate: modificale in Spese.'))
      const linked = tutte[0]
      if (!schema.itemStatus) return Promise.resolve(api.MIGRATION_0017)
      const input: ExpenseInput = {
        label: cost.label ?? item.title,
        category: cost.category,
        amount: cost.amount,
        currency: cost.currency,
        fxRate: null,
        paidBy: cost.payers?.length ? (cost.payers[0].travelerId ?? cost.paidBy) : cost.paidBy,
        ...(cost.payers?.length ? { payers: cost.payers } : {}),
        spentDate: cost.spentDate ?? day.date,
        notes: cost.notes ?? '',
        travelerIds: cost.travelerIds.length > 0 ? cost.travelerIds : perChiIniziale(trip.travelers, linked && beneficiari(linked, trip.travelers), !!linked),
        ...(cost.splitMode ? { splitMode: cost.splitMode } : {}),
        ...(cost.shares?.length ? { shares: cost.shares } : {}),
        source: { kind: 'day_item', id: itemId },
      }
      const e = expenseEntry(trip, input, linked)
      return queued(e.label, e.ops, e.local)
    },
    setDayPlan: (tripId, dayId, p) => run(() => api.setDayPlan(tripId, dayId, p), ['trips']),
    setItemLock: (id, lock, source) => run(() => api.setItemLock(id, lock, source, auth.session?.user.id), ['items']),
    setItemArrive: (id, mode, minutes) => run(() => api.setItemArrive(id, mode, minutes), ['items']),
    setItemParticipants: (id, participants) => run(() => api.setItemParticipants(id, participants), ['items']),
    setItemDone: (id, done) => queued(tt('Tappa fatta'), [{ k: 'update', table: 'day_items', id, patch: { done } }], { t: 'item.done', id, done }),
    scollegaSpeseTappa: (tripId, itemId) => {
      const trip = trips.find((x) => x.id === tripId)
      if (!trip) return Promise.resolve(tt('Viaggio non trovato.'))
      return speseDellaTappa(trip, itemId).reduce<Result>(
        async (prima, e) => (await prima) ?? queued(tt('Spesa'), [{ k: 'update', table: 'expenses', id: e.id, patch: { source_kind: null, source_id: null } }], { t: 'expense.save', tripId, expense: { ...e, source: undefined } }),
        Promise.resolve(null),
      )
    },
    setItemDeleted: async (id, deleted) => {
      const trip = trips.find((t) => t.days.some((d) => d.items.some((i) => i.id === id)))
      const item = trip?.days.flatMap((d) => d.items).find((i) => i.id === id)
      const err = await run(() => api.setItemDeleted(id, deleted), ['items'])
      // eliminata una tappa fatta, il suo luogo non resta «Visitato» per sbaglio
      return !err && deleted && trip && item && fatta(item) ? luogoNonPiuVisitato(trip.id, item) : err
    },
    createStay: (tripId, input) => run(() => logistics.createStay(tripId, input), ['logistics']),
    updateStay: (id, input, old) => run(() => logistics.updateStay(id, input, old), ['logistics']),
    setStayFlag: (id, flag, value) => run(() => logistics.setStayFlag(id, flag, value), ['logistics']),
    setStayDeleted: (id, deleted) => run(() => logistics.setStayDeleted(id, deleted), ['logistics']),
    createTransport: (tripId, input) => {
      const trip = trips.find((x) => x.id === tripId)
      return run(() => logistics.createTransport(tripId, input, trip?.timezone ?? 'UTC', trip?.days ?? []), ['logistics'])
    },
    updateTransport: (tripId, id, input) => {
      const trip = trips.find((x) => x.id === tripId)
      return run(() => logistics.updateTransport(id, input, trip?.timezone ?? 'UTC', trip?.days ?? [], trip?.transports.find((x) => x.id === id)), ['logistics'])
    },
    setTransportBought: (id, bought) => run(() => logistics.setTransportBought(id, bought), ['logistics']),
    saveTicketCode: (tripId, kind, refId, travelerId, file, old, leg) => run(() => planning.saveTicketCode(tripId, kind, refId, travelerId, file, old, leg), ['planning']),
    setTicketCodeLeg: (code, leg) => run(() => planning.setTicketCodeLeg(code, leg), ['planning']),
    removeTicketCode: (code) => run(() => planning.removeTicketCode(code), ['planning']),
    setTransportDeleted: (id, deleted) => run(() => logistics.setTransportDeleted(id, deleted), ['logistics']),
    createFlight: (tripId, input) => run(() => logistics.createFlight(tripId, input), ['logistics']),
    updateFlight: (tripId, flight, input) => run(() => logistics.updateFlight(flight, tripId, input), ['logistics']),
    setFlightPaid: (id, paid) => run(() => logistics.setFlightPaid(id, paid), ['logistics']),
    setFlightDeleted: (id, deleted) => run(() => logistics.setFlightDeleted(id, deleted), ['logistics']),
    createBudgetItem: (tripId, input) => run(() => money.createBudgetItem(tripId, input, trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['money', 'expenseCategories']),
    updateBudgetItem: (tripId, item, input) => run(() => money.updateBudgetItem(item, tripId, input, trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['money', 'expenseCategories']),
    createExpenseCategory: (tripId, label) => run(() => money.createExpenseCategory(tripId, label, trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['money', 'expenseCategories']),
    renameExpenseCategory: (tripId, id, label) => run(() => money.renameExpenseCategory(id, label, trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['money', 'expenseCategories']),
    setExpenseCategoryDeleted: (id, deleted) => run(() => money.setExpenseCategoryDeleted(id, deleted), ['money', 'expenseCategories']),
    deleteExpenseCategoryMovingBudget: (tripId, id) => run(() => money.deleteExpenseCategoryMovingBudget(tripId, id, trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['money', 'expenseCategories']),
    setExpenseCategoryArchived: (id, archived) => run(() => money.setExpenseCategoryArchived(id, archived), ['money', 'expenseCategories']),
    removeExpenseFile: (id, path) => run(() => money.deleteExpenseFile(id, path), ['money']),
    declareSettlements: (tripId, righe, currency, paidOn) => run(() => money.declareSettlements(tripId, righe, currency, paidOn), ['money']),
    disputeSettlement: (id) => run(() => money.disputeSettlement(id), ['money']),
    cancelSettlement: (id) => run(() => money.cancelSettlement(id), ['money']),
    createDocument: (tripId, input) => run(() => planning.createDocument(tripId, input, trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['planning', 'expenseCategories']),
    updateDocumentVisibility: (id, visibility, access) => run(() => planning.updateDocumentVisibility(id, visibility, access, auth.session?.user.id), ['planning']),
    replaceDocumentFile: (id, tripId, oldPath, file) => run(() => planning.replaceDocumentFile(id, tripId, oldPath, file), ['planning']),
    updateDocumentInfo: (id, tripId, dati) => run(() => planning.updateDocumentInfo(id, tripId, dati, trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['planning', 'expenseCategories']),
    deleteDocument: (id, path) => run(() => planning.deleteDocument(id, path), ['planning']),
    linkDocument: (id, kind, refId) => run(() => planning.linkDocument(id, kind, refId), ['planning']),
    unlinkDocument: (id, kind, refId) => run(() => planning.unlinkDocument(id, kind, refId), ['planning']),
    decideSettlement: (id, accept, version) => run(() => money.decideSettlement(id, accept, version), ['money']),
    balanceVersion: (tripId) => money.fetchBalanceVersion(tripId).catch(() => null),
    segnaPagamentiVisti: (tripId, refs) => (demo || !signedIn || !navigator.onLine ? Promise.resolve() : money.segnaPagamentiVisti(tripId, refs).catch(() => undefined)),
    setExpenseCategoryPlanned: (tripId, label, planned) => run(() => money.setExpenseCategoryPlanned(tripId, label, planned, trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['expenseCategories']),
    setTravelerCategoryPlanned: (tripId, label, travelerId, amount) => run(() => money.setTravelerCategoryPlanned(tripId, label, travelerId, amount, trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['money', 'expenseCategories']),
    setTripBudgetLimit: (tripId, limit) => run(() => api.setTripBudgetLimit(tripId, limit), ['trips']),
    setTravelerBudget: (tripId, travelerId, amount) => run(() => money.setTravelerBudget(tripId, travelerId, amount), ['money']),
    setBudgetSharePaid: (shareId, paid) => run(() => money.setBudgetSharePaid(shareId, paid), ['money']),
    setBudgetItemDeleted: (id, deleted) => run(() => money.setBudgetItemDeleted(id, deleted), ['money']),
    createExpense: (tripId, input) => {
      const trip = trips.find((x) => x.id === tripId)
      if (!trip) return Promise.resolve(tt('Viaggio non trovato.'))
      const e = expenseEntry(trip, input)
      return queued(e.label, e.ops, e.local)
    },
    updateExpense: (tripId, expense, input) => {
      const trip = trips.find((x) => x.id === tripId)
      if (!trip) return Promise.resolve(tt('Viaggio non trovato.'))
      const e = expenseEntry(trip, input, expense)
      return queued(e.label, e.ops, e.local)
    },
    setExpenseRefund: (ids, refund) => {
      if (ids.length === 0) return Promise.resolve(null)
      const e = rimborsoEntry(ids, refund)
      return queued(e.label, e.ops, e.local)
    },
    setExpenseDeleted: (id, deleted) =>
      queued(tt('Spesa'), [{ k: 'update', table: 'expenses', id, patch: deletedPatch(deleted) }], { t: 'expense.deleted', id, deleted }),
    setFxRate: (tripId, rate) => run(() => money.setTripFxRate(tripId, rate), ['trips']),
    setFxRates: (tripId, rate, extra) => run(() => money.setTripFxRates(tripId, rate, extra), ['trips']),
    createChecklistItem: (tripId, input) => {
      const items = trips.find((x) => x.id === tripId)?.checklist.filter((c: ChecklistItem) => c.kind === input.kind) ?? []
      const position = Math.max(0, ...items.map((c) => c.position)) + 1000
      const e = checklistEntry(tripId, input, position)
      return queued(e.label, e.ops, e.local)
    },
    updateChecklistItem: (id, input) => {
      const trip = trips.find((x) => x.checklist.some((c) => c.id === id))
      const existing = trip?.checklist.find((c) => c.id === id)
      if (!trip || !existing) return Promise.resolve(tt('Voce non trovata.'))
      const e = checklistEntry(trip.id, input, existing.position, existing)
      return queued(e.label, e.ops, e.local)
    },
    setChecklistDone: (id, done) => {
      const trip = trips.find((x) => x.checklist.some((c) => c.id === id))
      const item = trip?.checklist.find((c) => c.id === id)
      const ops: Op[] = trip && item ? checkOps(trip, item, { done, quantity_done: done ? ((item.quantity ?? 1) > 1 ? item.quantity : null) : null }, { done }) : [{ k: 'update', table: 'checklist_items', id, patch: { done } }]
      return queued(tt('Checklist'), ops, { t: 'checklist.done', id, done })
    },
    setChecklistCount: (id, count) => {
      const trip = trips.find((x) => x.checklist.some((c) => c.id === id))
      const item = trip?.checklist.find((c) => c.id === id)
      if (!trip || !item) return Promise.resolve(tt('Voce non trovata.'))
      const c = countChange(item, count)
      return queued(tt('Checklist'), checkOps(trip, item, { done: c.done, quantity_done: c.patch.quantity_done }, c.patch), { t: 'checklist.count', id, count: c.count, done: c.done })
    },
    duplicateChecklist: (tripId, fromTripId) => {
      const from = trips.find((x) => x.id === fromTripId)
      const to = trips.find((x) => x.id === tripId)
      if (!from || !to) return Promise.resolve(tt('Viaggio non trovato.'))
      return run(() => planning.duplicateChecklist(tripId, from.checklist, to.checklist, to.checklistV2 ? auth.session?.user.id : undefined, !!to.checklistV2), ['planning'])
    },
    setChecklistDeleted: (id, deleted) =>
      queued(tt('Checklist'), [{ k: 'update', table: 'checklist_items', id, patch: deletedPatch(deleted) }], { t: 'checklist.deleted', id, deleted }),
    setChecklistManyDeleted: (ids, deleted) =>
      ids.length === 0
        ? Promise.resolve(null)
        : queued(tt('Checklist'), [{ k: 'updateMany', table: 'checklist_items', ids, patch: deletedPatch(deleted) }], { t: 'checklist.deletedMany', ids, deleted }),
    setChecklistCategory: (ids, category) => {
      if (ids.length === 0) return Promise.resolve(null)
      const kind = kindOfCategory(category)
      return queued(tt('Checklist'), [{ k: 'updateMany', table: 'checklist_items', ids, patch: { category, kind } }], { t: 'checklist.category', ids, category, kind })
    },
    addChecklistTemplate: (tripId) => run(() => planning.addChecklistTemplate(tripId, trips.find((x) => x.id === tripId)?.checklist ?? []), ['planning']),
    setBookingItems: (tripId, bookingId, itemIds) => run(() => planning.setBookingItems(tripId, bookingId, itemIds), ['planning']),
    createBooking: (tripId, input) => run(() => planning.createBooking(tripId, input, trips.find((x) => x.id === tripId)?.timezone ?? 'UTC', trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['planning', 'expenseCategories']),
    updateBooking: (tripId, booking, input) =>
      run(() => planning.updateBooking(booking, tripId, input, trips.find((x) => x.id === tripId)?.timezone ?? 'UTC', trips.find((x) => x.id === tripId)?.expenseCategories ?? []), ['planning', 'expenseCategories']),
    setBookingDeleted: (id, deleted) => run(() => planning.setBookingDeleted(id, deleted), ['planning']),
  }
  if (demo) {
    value.createTrip = () => demoResult
    value.updateTrip = () => demoResult
  }

  return <TripsContext.Provider value={value}>{children}</TripsContext.Provider>
}

export function useTrips(): TripsValue {
  const ctx = useContext(TripsContext)
  if (!ctx) throw new Error('useTrips va usato dentro TripProvider')
  return ctx
}

/** Viaggio attivo. L'App garantisce che esista prima di mostrare le pagine. */
export function useTrip(): Trip {
  const { active } = useTrips()
  return active as Trip
}
