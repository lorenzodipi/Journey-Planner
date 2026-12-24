import type { SupabaseClient } from '@supabase/supabase-js'
import type { Booking, Category, ChecklistItem, DocKind, TicketCode, TicketKind, Visibilita } from '../types'
import { cacheBookingFile, fileDellaPrenotazione, removeBookingFile, uploadBookingFile } from './bookingFiles'
import { client } from './db'
import { bookingColumns, checklistColumns, type BookingInput, type CategoriaScelta, type ChecklistInput } from './planningData'
import { categoriaDaCollegare } from './moneyApi'
import { templateToAdd } from './checklist'
import { t } from '../i18n'

// Scritture e letture per checklist e prenotazioni.

export function queryPlanning(db: SupabaseClient) {
  return Promise.all([
    db.from('checklist_items').select('*').is('deleted_at', null),
    db.from('bookings').select('*').is('deleted_at', null),
    // prima della migrazione 0023 la tabella non esiste: l'app funziona lo stesso, senza codici
    // prima della migrazione 0026 niente spunte personali: `data: null` dice all'app di usare le colonne di prima
    db.from('checklist_checks').select('*').then((r) => (r.error && /checklist_checks|schema cache|does not exist/i.test(r.error.message) ? { ...r, data: null, error: null } : r)),
    // prima della migrazione 0030 niente documenti con visibilità: `data: null` = l'app usa i file delle prenotazioni come prima
    db.from('documents').select('*').order('created_at').then((r) => (r.error && /documents|schema cache|does not exist/i.test(r.error.message) ? { ...r, data: null, error: null } : r)),
    db.from('document_access').select('*').then((r) => (r.error ? { ...r, data: [], error: null } : r)),
    db.from('document_links').select('*').then((r) => (r.error ? { ...r, data: [], error: null } : r)),
    db.from('ticket_codes').select('*').then((r) => (r.error && /ticket_codes|schema cache|does not exist/i.test(r.error.message) ? { ...r, data: [], error: null } : r)),
    // prima della migrazione 0031 niente collegamenti alle tappe: `data: null` = la tappa non è richiesta
    // prima della migrazione 0037 niente registro
    db.from('activity_log').select('*').order('at', { ascending: false }).then((r) => (r.error ? { ...r, data: null, error: null } : r)),
    db.from('booking_items').select('*').then((r) => (r.error && /booking_items|schema cache|does not exist/i.test(r.error.message) ? { ...r, data: null, error: null } : r)),
    // la mia preferenza sui luoghi (0038); la riga è privata
    db.from('place_prefs').select('*').then((r) => (r.error ? { ...r, data: null, error: null } : r)),
  ])
}

const now = () => new Date().toISOString()

// ---------- checklist ----------

export async function createChecklistItem(tripId: string, input: ChecklistInput, position: number): Promise<void> {
  const { error } = await client().from('checklist_items').insert({ trip_id: tripId, position, ...checklistColumns(input) })
  if (error) throw error
}

export async function updateChecklistItem(id: string, input: ChecklistInput): Promise<void> {
  const { error } = await client().from('checklist_items').update(checklistColumns(input)).eq('id', id)
  if (error) throw error
}

export async function setChecklistDone(id: string, done: boolean): Promise<void> {
  const { error } = await client().from('checklist_items').update({ done }).eq('id', id)
  if (error) throw error
}

export async function setChecklistDeleted(id: string, deleted: boolean): Promise<void> {
  const { error } = await client().from('checklist_items').update({ deleted_at: deleted ? now() : null }).eq('id', id)
  if (error) throw error
}

export async function addChecklistTemplate(tripId: string, existing: ChecklistItem[]): Promise<void> {
  const rows = templateToAdd(existing).map((r) => ({ trip_id: tripId, ...r }))
  if (rows.length === 0) return
  const { error } = await client().from('checklist_items').insert(rows)
  if (error) throw error
}

// ---------- prenotazioni ----------

const MIGRATION_0010 =
  t('Manca la migrazione 0010 sul database: eseguila nell\'SQL Editor di Supabase (file supabase/migrations/0010_booking_cost.sql). Senza, il costo di un documento non si può salvare.')
const missingCostColumns = (error: { message?: string } | null) => /payer_ids|'cost'|'scope'|'currency'|\bcost\b/.test(error?.message ?? '')

export async function createBooking(tripId: string, input: BookingInput, timeZone: string, categorie: Category[]): Promise<void> {
  const db = client()
  const cat = await colonnaCategoria(tripId, input, categorie)
  const caricati: string[] = []
  try {
    for (const f of input.newFiles) caricati.push(await uploadBookingFile(tripId, f))
  } catch (e) {
    await Promise.all(caricati.map((p) => removeBookingFile(p).catch(() => undefined)))
    throw e
  }
  const id = crypto.randomUUID()
  const { error } = await db.from('bookings').insert({ id, trip_id: tripId, file_path: caricati[0] ?? null, ...(caricati.length > 1 ? { extra_files: caricati.slice(1) } : {}), ...bookingColumns(input, timeZone), ...cat })
  if (error) {
    await Promise.all(caricati.map((p) => removeBookingFile(p).catch(() => undefined))) // niente file orfani
    throw errorePrenotazione(error, input.cost !== null && missingCostColumns(error))
  }
  if (input.itemIds) await setBookingItems(tripId, id, input.itemIds)
  if (input.keepOffline) await Promise.all(caricati.map((p) => cacheBookingFile(p).catch(() => undefined)))
}

/** La colonna si tocca solo se la categoria è stata scelta (o tolta) in questo foglio. */
const colonnaCategoria = async (tripId: string, input: BookingInput, categorie: Category[]) => (input.category === undefined ? {} : { category_id: await categoriaDaCollegare(tripId, input.category, categorie) })

/** Errore del server → messaggio dell'app: il limite dei file e la migrazione mancante. */
function errorePrenotazione(error: { message?: string }, costoMancante: boolean): Error | { message?: string } {
  if (/limite_file_prenotazione/.test(error.message ?? '')) return new Error(t('Hai raggiunto il limite di file per questa prenotazione. Con l’account premium se ne possono allegare fino a 5.'))
  return costoMancante ? new Error(MIGRATION_0010) : error
}

export async function updateBooking(booking: Booking, tripId: string, input: BookingInput, timeZone: string, categorie: Category[]): Promise<void> {
  const db = client()
  const cat = await colonnaCategoria(tripId, input, categorie)
  const rimasti = fileDellaPrenotazione(booking).filter((p) => !input.removedPaths.includes(p))
  const caricati: string[] = []
  try {
    for (const f of input.newFiles) caricati.push(await uploadBookingFile(tripId, f))
  } catch (e) {
    await Promise.all(caricati.map((p) => removeBookingFile(p).catch(() => undefined)))
    throw e
  }
  const tutti = [...rimasti, ...caricati]
  const { error } = await db.from('bookings').update({ file_path: tutti[0] ?? null, ...(tutti.length > 1 || booking.extraFiles?.length ? { extra_files: tutti.slice(1) } : {}), ...bookingColumns(input, timeZone, booking.cost != null, booking), ...cat }).eq('id', booking.id)
  if (error) {
    await Promise.all(caricati.map((p) => removeBookingFile(p).catch(() => undefined)))
    throw errorePrenotazione(error, (input.cost !== null || booking.cost != null) && missingCostColumns(error))
  }
  if (input.itemIds) await setBookingItems(tripId, booking.id, input.itemIds)
  // i vecchi file si tolgono solo dopo che la modifica è stata salvata
  await Promise.all(fileDellaPrenotazione(booking).filter((p) => !tutti.includes(p)).map((p) => removeBookingFile(p).catch(() => undefined)))
  if (input.keepOffline) await Promise.all(tutti.map((p) => cacheBookingFile(p).catch(() => undefined)))
}

/** Tappe collegate a una prenotazione (0031): sostituisce l'elenco. Scollegare non elimina nulla. */
export async function setBookingItems(tripId: string, bookingId: string, itemIds: string[]): Promise<void> {
  const db = client()
  const cur = await db.from('booking_items').select('day_item_id').eq('booking_id', bookingId)
  if (cur.error) throw new Error("Manca la migrazione 0031 sul database: eseguila nell'SQL Editor di Supabase (file supabase/migrations/0031_prenotazioni_tappe.sql).")
  const have = new Set((cur.data ?? []).map((r: { day_item_id: string }) => r.day_item_id))
  const add = itemIds.filter((x) => !have.has(x))
  const drop = [...have].filter((x) => !itemIds.includes(x))
  if (add.length) {
    const r = await db.from('booking_items').insert(add.map((day_item_id) => ({ booking_id: bookingId, day_item_id, trip_id: tripId })))
    if (r.error) throw r.error
  }
  if (drop.length) {
    const r = await db.from('booking_items').delete().eq('booking_id', bookingId).in('day_item_id', drop)
    if (r.error) throw r.error
  }
}

export async function setBookingDeleted(id: string, deleted: boolean): Promise<void> {
  // il file resta nello Storage: l'eliminazione si può annullare
  const { error } = await client().from('bookings').update({ deleted_at: deleted ? now() : null }).eq('id', id)
  if (error) throw error
}

// ---------- codici dei biglietti (#38) ----------

const MIGRATION_0023 = t('Manca la migrazione 0023 sul database: eseguila nell\'SQL Editor di Supabase (file supabase/migrations/0023_ticket_codes.sql). Senza, i codici dei biglietti non si possono salvare.')

/** Manca la colonna `leg` (migrazione 0051): il codice si salva lo stesso e vale per tutte le tratte. */
const senzaColonnaTratta = (e: { message: string }) => /\bleg\b/.test(e.message) && /schema cache|column|does not exist/i.test(e.message)

/** Salva (o sostituisce) l'immagine del codice di una voce per un passeggero; la copia resta sempre sul telefono.
 *  `leg`: tratta del volo a cui vale (0051); senza, vale per tutte. */
export async function saveTicketCode(tripId: string, kind: TicketKind, refId: string, travelerId: string | null, file: File, old?: TicketCode, leg?: number): Promise<void> {
  const db = client()
  const filePath = await uploadBookingFile(tripId, file)
  const row = { file_path: filePath }
  const nuovo: Record<string, unknown> = { trip_id: tripId, kind, ref_id: refId, traveler_id: travelerId, ...row }
  let res = old ? await db.from('ticket_codes').update(row).eq('id', old.id) : await db.from('ticket_codes').insert(leg ? { ...nuovo, leg } : nuovo)
  if (res.error && !old && leg && senzaColonnaTratta(res.error)) res = await db.from('ticket_codes').insert(nuovo)
  if (res.error) {
    await removeBookingFile(filePath).catch(() => undefined)
    throw /ticket_codes|schema cache|does not exist/i.test(res.error.message) ? new Error(MIGRATION_0023) : res.error
  }
  await cacheBookingFile(filePath).catch(() => undefined)
  if (old) await removeBookingFile(old.filePath).catch(() => undefined)
}

/** «Usa quella della prima tratta»: il codice di una tratta vale per tutte (`leg` null). */
export async function setTicketCodeLeg(code: TicketCode, leg: number | null): Promise<void> {
  const { error } = await client().from('ticket_codes').update({ leg }).eq('id', code.id)
  if (error) throw error
}

export async function removeTicketCode(code: TicketCode): Promise<void> {
  const { error } = await client().from('ticket_codes').delete().eq('id', code.id)
  if (error) throw error
  await removeBookingFile(code.filePath).catch(() => undefined)
}

/** Copia le voci comuni e la mia lista privata di un altro viaggio: testo, descrizione, quantità, unità e categoria, senza spunte (LIST-009). */
export async function duplicateChecklist(tripId: string, from: ChecklistItem[], existing: ChecklistItem[], ownerId: string | undefined, v2: boolean): Promise<void> {
  const key = (i: ChecklistItem) => `${i.private ? 'p' : 'c'}:${(i.category ?? '').toLowerCase()}:${i.text.trim().toLowerCase()}`
  const have = new Set(existing.map(key))
  let pos = Math.max(0, ...existing.map((i) => i.position))
  const rows = from
    .filter((i) => !have.has(key(i)) && (!i.private || !!ownerId))
    .map((i) => {
      pos += 1000
      return {
        trip_id: tripId,
        kind: i.kind,
        text: i.text,
        position: pos,
        ...(i.quantity ? { quantity: i.quantity } : {}),
        ...(v2 ? { description: i.description ?? null, unit: i.unit ?? null, category: i.category ?? null, owner_id: i.private ? ownerId : null } : {}),
      }
    })
  if (rows.length === 0) return
  const { error } = await client().from('checklist_items').insert(rows)
  if (error) throw error
}

// ---------- documenti (#52) ----------

const MIGRATION_0030 = t('Manca la migrazione 0030 sul database: eseguila nell\'SQL Editor di Supabase (file supabase/migrations/0030_documenti.sql).')
const needs0030 = (e: { message: string }) => (/documents|document_access|document_links|schema cache|does not exist/i.test(e.message) ? new Error(MIGRATION_0030) : e)

export interface DatiDocumento {
  name?: string
  category?: CategoriaScelta | null
}

export interface DocumentoInput {
  /** Id scelto da chi crea (serve per collegare subito una spesa). */
  id?: string
  file: File
  name: string
  visibility: Visibilita
  access: string[]
  /** Categoria di spesa del viaggio (0083), obbligatoria (0084). */
  category: CategoriaScelta
  /** riceve l'id della categoria, trovata o creata: la spesa del documento usa lo stesso */
  onCategoria?: (id: string) => void
  link?: { kind: DocKind; refId: string }
}

/** Carica il file una volta e crea il documento con visibilità e (se c'è) il primo collegamento. Serve la rete. */
export async function createDocument(tripId: string, input: DocumentoInput, categorie: Category[]): Promise<void> {
  const db = client()
  const categoria = await categoriaDaCollegare(tripId, input.category, categorie)
  if (categoria) input.onCategoria?.(categoria)
  const id = input.id ?? crypto.randomUUID()
  const path = await uploadBookingFile(tripId, input.file, `doc/${id}`)
  const fail = async (e: { message: string }) => {
    await removeBookingFile(path).catch(() => undefined) // niente file orfani
    throw needs0030(e)
  }
  const ins = await db.from('documents').insert({ id, trip_id: tripId, file_path: path, name: input.name.trim() || input.file.name, mime_type: input.file.type || null, size_bytes: input.file.size, visibility: input.visibility, ...(categoria ? { category_id: categoria } : {}) })
  if (ins.error) return fail(ins.error)
  if (input.visibility === 'selected' && input.access.length > 0) {
    const a = await db.from('document_access').insert(input.access.map((traveler_id) => ({ document_id: id, traveler_id })))
    if (a.error) return fail(a.error)
  }
  if (input.link) {
    const l = await db.from('document_links').insert({ document_id: id, kind: input.link.kind, ref_id: input.link.refId })
    if (l.error) return fail(l.error)
  }
}

/** Cambia la visibilità (solo chi ha caricato il file: lo garantisce il database); la modifica è registrata. */
export async function updateDocumentVisibility(id: string, visibility: Visibilita, access: string[], userId: string | undefined): Promise<void> {
  const db = client()
  const up = await db.from('documents').update({ visibility, visibility_changed_at: new Date().toISOString(), visibility_changed_by: userId ?? null }).eq('id', id)
  if (up.error) throw needs0030(up.error)
  const del = await db.from('document_access').delete().eq('document_id', id)
  if (del.error) throw del.error
  if (visibility === 'selected' && access.length > 0) {
    const ins = await db.from('document_access').insert(access.map((traveler_id) => ({ document_id: id, traveler_id })))
    if (ins.error) throw ins.error
  }
}

/** Sostituisce il file di un documento (solo chi l'ha caricato: lo garantisce il database, che rifiuta anche un file vuoto o non caricato). Il vecchio file si toglie solo dopo. */
export async function replaceDocumentFile(id: string, tripId: string, oldPath: string, file: File): Promise<void> {
  const db = client()
  const path = await uploadBookingFile(tripId, file, `doc/${id}`)
  const up = await db.from('documents').update({ file_path: path, mime_type: file.type || null, size_bytes: file.size }).eq('id', id).select('id')
  if (up.error || !up.data?.length) {
    await removeBookingFile(path).catch(() => undefined) // niente file orfani
    if (up.error) throw /documento_(senza_file|file_mancante|file_fuori_viaggio)/.test(up.error.message ?? '') ? new Error(t('Il documento ha bisogno di un file: scegline uno.')) : needs0030(up.error)
    throw new Error(t('Solo chi ha caricato il documento può cambiarne il file.'))
  }
  await removeBookingFile(oldPath).catch(() => undefined)
}

/** Nome e categoria (0083), in una sola chiamata: solo chi l'ha caricato, lo garantisce il database. */
export async function updateDocumentInfo(id: string, tripId: string, dati: DatiDocumento, categorie: Category[]): Promise<void> {
  const riga = { ...(dati.name !== undefined ? { name: dati.name.trim() } : {}), ...(dati.category !== undefined ? { category_id: await categoriaDaCollegare(tripId, dati.category, categorie) } : {}) }
  const { error } = await client().from('documents').update(riga).eq('id', id)
  if (error) throw needs0030(error)
}

export async function deleteDocument(id: string, path: string): Promise<void> {
  // prima il file, poi la riga: senza la riga il file non è più raggiungibile (0078) e resterebbe nello Storage
  await removeBookingFile(path)
  const { error } = await client().from('documents').delete().eq('id', id)
  if (error) throw needs0030(error)
}

/** Collega un documento già caricato a un'altra voce: nessuna copia del file. */
export async function linkDocument(id: string, kind: DocKind, refId: string): Promise<void> {
  const { error } = await client().from('document_links').upsert({ document_id: id, kind, ref_id: refId }, { onConflict: 'document_id,kind,ref_id' })
  if (error) throw needs0030(error)
}

export async function unlinkDocument(id: string, kind: DocKind, refId: string): Promise<void> {
  const { error } = await client().from('document_links').delete().eq('document_id', id).eq('kind', kind).eq('ref_id', refId)
  if (error) throw needs0030(error)
}
