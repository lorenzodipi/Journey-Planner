import type { Bagaglio, CameraAlloggio, Day, Flight, FlightLeg, Scope, Stay, Transport, TransportMode } from '../types'
import { senzaTaxi } from './mezzi'
import { formatDateInZone } from './flights'
import { instantToZoned, isCompleteZoned, zonedToInstant } from './zoned'
import { LINGUA } from '../i18n'
import { colonneDivisione, leggiDivisione, type DivisioneRow, type DivisioneVoce } from './divisioneVoce'

// Alloggi, trasporti e voli: righe del database <-> tipi dell'app, e costruzione delle colonne
// da salvare a partire dai moduli. Funzioni pure, provate nei test.

export interface StayRow extends DivisioneRow {
  id: string
  created_at?: string | null
  trip_id: string
  city: string | null
  name: string
  check_in: string
  check_out: string
  check_in_info: string | null
  check_out_info: string | null
  address: string | null
  maps_url: string | null
  total_cost: number | string | null
  currency: string
  breakfast: boolean
  dinner?: boolean // assente finché non è applicata la migrazione 0004
  kitchen: boolean
  booked: boolean
  paid: boolean
  notes: string | null
  // dalla migrazione 0019
  paid_by?: string | null
  for_travelers?: string[] | null
  // dalla migrazione 0024
  room?: string | null
  room_type?: string | null
  booking_code?: string | null
  guests?: number | null
  phone?: string | null
  email?: string | null
  participants?: string[] | null
  // dalla migrazione 0052 (privati: arrivano da trip_costs)
  wifi_name?: string | null
  wifi_password?: string | null
  access_code?: string | null
  // dalla migrazione 0062: le camere (pubbliche) e i loro codici (privati: arrivano da trip_costs)
  rooms?: { k: string; number?: string | null; type?: string | null; people?: string[] | null }[] | null
  room_codes?: Record<string, string> | null
}

export interface TransportRow extends DivisioneRow {
  id: string
  created_at?: string | null
  trip_id: string
  day_id: string | null
  from_label: string
  to_label: string
  /** taxi = salvato prima che taxi e auto diventassero un mezzo solo */
  mode: TransportMode | 'taxi'
  depart_at: string | null
  arrive_at: string | null
  depart_date?: string | null // assenti finché non è applicata la migrazione 0009
  arrive_date?: string | null
  from_lat?: number | null // assenti finché non è applicata la migrazione 0005
  from_lng?: number | null
  to_lat?: number | null
  to_lng?: number | null
  cost: number | string | null
  currency: string
  scope: Scope
  bought: boolean
  ref_code: string | null
  notes: string | null
  // dalla migrazione 0019
  paid_by?: string | null
  for_travelers?: string[] | null
  // dalla migrazione 0039: più paganti
  payer_ids?: string[] | null
  // dalla migrazione 0022
  title?: string | null
  stops?: number | null
  operator?: string | null
  platform?: string | null
  seats?: string | null
  terminal?: string | null
  baggage?: string | null
  policy?: string | null
  checkin_at?: string | null
}

export interface FlightRow extends DivisioneRow {
  id: string
  created_at?: string | null
  trip_id: string
  title: string
  airline: string | null
  booking_ref: string | null
  cost: number | string | null
  currency: string
  scope: Scope
  paid: boolean
  notes: string | null
  // dalla migrazione 0019
  paid_by?: string | null
  for_travelers?: string[] | null
  // dalla migrazione 0039: più paganti
  payer_ids?: string[] | null
  // dalla migrazione 0054: passeggeri (null = non scelto, {} = tutti)
  passenger_ids?: string[] | null
  // dalla migrazione 0021
  baggage?: string | null
  // dalla migrazione 0074
  bagagli?: Bagaglio[] | null
  policy?: string | null
  checkin_at?: string | null
}

export interface FlightLegRow {
  id: string
  trip_id: string
  flight_id: string
  seq: number
  flight_number: string | null
  from_airport: string
  to_airport: string
  depart_at: string
  arrive_at: string
  from_tz: string
  to_tz: string
  cabin: string | null
  seats: string | null
  notes: string | null
  // dalla migrazione 0021
  terminal?: string | null
  gate?: string | null
  boarding_time?: string | null
  seats_by?: Record<string, string> | null
  // dalla migrazione 0051
  gate_close?: string | null
}

const num = (v: number | string | null): number | undefined => (v == null ? undefined : Number(v))

function leggiCamere(r: StayRow): CameraAlloggio[] | undefined {
  if (!Array.isArray(r.rooms) || r.rooms.length === 0) return undefined
  return r.rooms.map((c, i) => {
    const k = String(c?.k ?? i)
    return {
      k,
      number: c?.number?.trim() || undefined,
      type: c?.type?.trim() || undefined,
      people: Array.isArray(c?.people) ? c.people : [],
      code: r.room_codes?.[k]?.trim() || undefined,
    }
  })
}

export function mapStays(rows: StayRow[], tripId: string): Stay[] {
  return rows
    .filter((r) => r.trip_id === tripId)
    .map((r) => ({
      id: r.id,
      ...leggiDivisione(r),
      createdAt: r.created_at ?? undefined,
      name: r.name,
      city: r.city ?? '',
      checkIn: r.check_in,
      checkOut: r.check_out,
      checkInInfo: r.check_in_info ?? undefined,
      checkOutInfo: r.check_out_info ?? undefined,
      address: r.address ?? undefined,
      mapsUrl: r.maps_url ?? undefined,
      totalCost: num(r.total_cost),
      currency: r.currency.trim(),
      breakfast: r.breakfast,
      dinner: r.dinner ?? false,
      kitchen: r.kitchen,
      booked: r.booked,
      paid: r.paid,
      notes: r.notes ?? undefined,
      paidBy: r.paid_by ?? undefined,
      forTravelers: r.for_travelers?.length ? r.for_travelers : undefined,
      room: r.room ?? undefined,
      roomType: r.room_type ?? undefined,
      bookingCode: r.booking_code ?? undefined,
      guests: r.guests && r.guests > 0 ? r.guests : undefined,
      phone: r.phone?.trim() || undefined,
      email: r.email?.trim() || undefined,
      participants: r.participants?.length ? r.participants : undefined,
      wifiName: r.wifi_name?.trim() || undefined,
      wifiPassword: r.wifi_password?.trim() || undefined,
      accessCode: r.access_code?.trim() || undefined,
      rooms: leggiCamere(r),
    }))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn) || a.name.localeCompare(b.name, LINGUA))
}

export function mapTransports(rows: TransportRow[], tripId: string): Transport[] {
  return rows
    .filter((r) => r.trip_id === tripId)
    .map((r) => ({
      id: r.id,
      ...leggiDivisione(r),
      createdAt: r.created_at ?? undefined,
      from: r.from_label,
      to: r.to_label,
      mode: senzaTaxi(r.mode),
      departAt: r.depart_at ?? undefined,
      arriveAt: r.arrive_at ?? undefined,
      departDate: r.depart_at ? undefined : (r.depart_date ?? undefined),
      arriveDate: r.arrive_at ? undefined : (r.arrive_date ?? undefined),
      dayId: r.day_id ?? undefined,
      fromLat: r.from_lat ?? undefined,
      fromLng: r.from_lng ?? undefined,
      toLat: r.to_lat ?? undefined,
      toLng: r.to_lng ?? undefined,
      cost: num(r.cost),
      currency: r.currency.trim(),
      scope: r.scope,
      bought: r.bought,
      refCode: r.ref_code ?? undefined,
      notes: r.notes ?? undefined,
      paidBy: r.paid_by ?? undefined,
      forTravelers: r.for_travelers?.length ? r.for_travelers : undefined,
      payerIds: r.payer_ids?.length ? r.payer_ids : undefined,
      title: r.title ?? undefined,
      stops: r.stops ?? undefined,
      operator: r.operator ?? undefined,
      platform: r.platform ?? undefined,
      seats: r.seats ?? undefined,
      terminal: r.terminal ?? undefined,
      baggage: r.baggage ?? undefined,
      policy: r.policy ?? undefined,
      checkinAt: r.checkin_at ?? undefined,
    }))
    .sort((a, b) => (a.departAt ?? '9999').localeCompare(b.departAt ?? '9999') || a.from.localeCompare(b.from, LINGUA))
}

export function mapFlights(rows: FlightRow[], legs: FlightLegRow[], tripId: string): Flight[] {
  return rows
    .filter((r) => r.trip_id === tripId)
    .map((r) => ({
      id: r.id,
      ...leggiDivisione(r),
      createdAt: r.created_at ?? undefined,
      title: r.title,
      airline: r.airline ?? undefined,
      bookingRef: r.booking_ref ?? undefined,
      cost: num(r.cost),
      currency: r.currency.trim(),
      scope: r.scope,
      paid: r.paid,
      notes: r.notes ?? undefined,
      paidBy: r.paid_by ?? undefined,
      forTravelers: r.for_travelers?.length ? r.for_travelers : undefined,
      payerIds: r.payer_ids?.length ? r.payer_ids : undefined,
      passengerIds: r.passenger_ids ?? undefined,
      baggage: r.baggage ?? undefined,
      ...(r.bagagli?.length ? { bagagli: r.bagagli } : {}),
      policy: r.policy ?? undefined,
      checkinAt: r.checkin_at ?? undefined,
      legs: legs
        .filter((l) => l.flight_id === r.id)
        .sort((a, b) => a.seq - b.seq)
        .map<FlightLeg>((l) => ({
          id: l.id,
          seq: l.seq,
          flightNumber: l.flight_number ?? undefined,
          from: l.from_airport.trim(),
          to: l.to_airport.trim(),
          departAt: l.depart_at,
          arriveAt: l.arrive_at,
          fromTz: l.from_tz,
          toTz: l.to_tz,
          cabin: l.cabin ?? undefined,
          seats: l.seats ?? undefined,
          notes: l.notes ?? undefined,
          terminal: l.terminal ?? undefined,
          gate: l.gate ?? undefined,
          boardingTime: l.boarding_time ?? undefined,
          gateClose: l.gate_close ?? undefined,
          seatsBy: l.seats_by && Object.keys(l.seats_by).length > 0 ? l.seats_by : undefined,
        })),
    }))
    .sort((a, b) => (a.legs[0]?.departAt ?? '9999').localeCompare(b.legs[0]?.departAt ?? '9999'))
}

// ---------- moduli -> colonne ----------

export interface StayInput extends DivisioneVoce {
  name: string
  city: string
  checkIn: string
  checkOut: string
  checkInInfo: string
  checkOutInfo: string
  address: string
  mapsUrl: string
  totalCost: number | null
  currency: string
  breakfast: boolean
  dinner: boolean
  kitchen: boolean
  booked: boolean
  paid: boolean
  notes: string
  paidBy?: string
  forTravelers?: string[]
  room?: string
  roomType?: string
  bookingCode?: string
  guests?: number | null
  phone?: string
  email?: string
  participants?: string[]
  wifiName?: string
  wifiPassword?: string
  accessCode?: string
  /** le camere del foglio (0062); se mancano valgono `room`, `roomType` e `participants` */
  rooms?: CameraAlloggio[]
}

const orNull = (s: string) => s.trim() || null

/** Colonne aggiunte dalle migrazioni 0019/0024: solo se servono (o se c'erano), così senza migrazione il salvataggio funziona come prima. */
export function stayExtras(i: StayInput, old?: Stay) {
  const out: Record<string, unknown> = {}
  const put = (key: string, value: unknown, had: unknown) => {
    const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)
    if (!empty) out[key] = value
    else if (had !== undefined && had !== null && !(Array.isArray(had) && had.length === 0)) out[key] = Array.isArray(value) ? [] : null
  }
  put('paid_by', i.paidBy, old?.paidBy)
  put('for_travelers', i.forTravelers, old?.forTravelers)
  const c = colonneCamere(i)
  put('room', c.room, old?.room)
  put('room_type', c.roomType, old?.roomType)
  put('booking_code', i.bookingCode?.trim(), old?.bookingCode)
  put('guests', i.guests ?? undefined, old?.guests)
  put('phone', i.phone?.trim(), old?.phone)
  put('email', i.email?.trim(), old?.email)
  put('participants', c.participants, old?.participants)
  put('rooms', c.rooms, old?.rooms)
  put('room_codes', c.codes, old?.rooms?.some((x) => x.code) ? {} : undefined)
  put('wifi_name', i.wifiName?.trim(), old?.wifiName)
  put('wifi_password', i.wifiPassword?.trim(), old?.wifiPassword)
  put('access_code', i.accessCode?.trim(), old?.accessCode)
  Object.assign(out, colonneDivisione(i, old))
  return out
}

/**
 * Le camere nelle colonne (0062). Una camera sola senza codice resta in `room`, `room_type` e `participants`, come prima
 * della migrazione; con più camere (o il codice di una camera) vanno in `rooms` e `room_codes`, e `participants` tiene
 * tutte le persone delle camere. Le camere vuote non si salvano.
 */
export function colonneCamere(i: Pick<StayInput, 'room' | 'roomType' | 'participants' | 'rooms'>) {
  if (!i.rooms) return { room: i.room?.trim(), roomType: i.roomType?.trim(), participants: i.participants }
  const camere = i.rooms
    .map((c) => ({ ...c, number: c.number?.trim() || undefined, type: c.type?.trim() || undefined, code: c.code?.trim() || undefined }))
    .filter((c) => c.number || c.type || c.code || c.people.length > 0)
  const persone = [...new Set(camere.flatMap((c) => c.people))]
  if (camere.length <= 1 && !camere[0]?.code) return { room: camere[0]?.number, roomType: camere[0]?.type, participants: persone }
  const codes = Object.fromEntries(camere.filter((c) => c.code).map((c) => [c.k, c.code as string]))
  return {
    room: undefined,
    roomType: undefined,
    participants: persone,
    rooms: camere.map((c) => ({ k: c.k, number: c.number ?? null, type: c.type ?? null, people: c.people })),
    codes: Object.keys(codes).length > 0 ? codes : undefined,
  }
}

export function stayColumns(i: StayInput, old?: Stay) {
  return {
    ...stayExtras(i, old),
    name: i.name.trim(),
    city: orNull(i.city),
    check_in: i.checkIn,
    check_out: i.checkOut,
    check_in_info: orNull(i.checkInInfo),
    check_out_info: orNull(i.checkOutInfo),
    address: orNull(i.address),
    maps_url: orNull(i.mapsUrl),
    total_cost: i.totalCost,
    currency: i.currency.trim().toUpperCase() || 'EUR',
    breakfast: i.breakfast,
    dinner: i.dinner,
    kitchen: i.kitchen,
    booked: i.booked,
    paid: i.paid,
    notes: orNull(i.notes),
  }
}

export interface TransportInput extends DivisioneVoce {
  from: string
  to: string
  mode: TransportMode
  departDate: string
  departTime: string
  arriveDate: string
  arriveTime: string
  fromPos: { lat: number; lng: number } | null // posizione sulla mappa (facoltativa)
  toPos: { lat: number; lng: number } | null
  cost: number | null
  currency: string
  scope: Scope
  bought: boolean
  refCode: string
  notes: string
  paidBy?: string
  forTravelers?: string[]
  /** Più paganti (migrazione 0039): il totale si divide in parti uguali. Con uno solo vale `paidBy`. */
  payerIds?: string[]
  title?: string
  stops?: number | null
  operator?: string
  platform?: string
  terminal?: string
  seats?: string
  baggage?: string
  policy?: string
  checkinAt?: string
}

/** Colonne aggiunte dalle migrazioni 0019/0022/0058: solo se servono (o se c'erano), così senza migrazione il salvataggio funziona come prima. */
export function transportExtras(i: TransportInput, old?: Transport) {
  const out: Record<string, unknown> = {}
  const put = (key: string, value: unknown, had: unknown) => {
    const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)
    if (!empty) out[key] = value
    else if (had !== undefined && had !== null && !(Array.isArray(had) && had.length === 0)) out[key] = Array.isArray(value) ? [] : null
  }
  put('paid_by', i.paidBy, old?.paidBy)
  put('for_travelers', i.forTravelers, old?.forTravelers)
  put('payer_ids', i.payerIds, old?.payerIds)
  put('title', i.title?.trim(), old?.title)
  put('stops', i.stops, old?.stops)
  put('operator', i.operator?.trim(), old?.operator)
  put('platform', i.platform?.trim(), old?.platform)
  put('terminal', i.terminal?.trim(), old?.terminal)
  put('seats', i.seats?.trim(), old?.seats)
  put('baggage', i.baggage?.trim(), old?.baggage)
  put('policy', i.policy?.trim(), old?.policy)
  put('checkin_at', i.checkinAt, old?.checkinAt)
  Object.assign(out, colonneDivisione(i, old))
  return out
}

/** Colonne di un trasporto. Gli orari sono locali nel fuso del viaggio; il giorno si ricava dalla data di partenza. */
export function transportColumns(i: TransportInput, timeZone: string, days: Pick<Day, 'id' | 'date'>[], old?: Transport) {
  const depart = isCompleteZoned(i.departDate, i.departTime) ? zonedToInstant(i.departDate, i.departTime, timeZone) : null
  const arrive = isCompleteZoned(i.arriveDate, i.arriveTime) ? zonedToInstant(i.arriveDate, i.arriveTime, timeZone) : null
  const day = i.departDate ? days.find((d) => d.date === i.departDate) : undefined
  return {
    from_label: i.from.trim(),
    to_label: i.to.trim(),
    mode: i.mode,
    depart_at: depart,
    arrive_at: arrive,
    // senza l'ora la data si conserva da sola
    depart_date: depart || !i.departDate ? null : i.departDate,
    arrive_date: arrive || !i.arriveDate ? null : i.arriveDate,
    day_id: day?.id ?? null,
    from_lat: i.fromPos?.lat ?? null,
    from_lng: i.fromPos?.lng ?? null,
    to_lat: i.toPos?.lat ?? null,
    to_lng: i.toPos?.lng ?? null,
    cost: i.cost,
    currency: i.currency.trim().toUpperCase() || 'EUR',
    scope: i.scope,
    bought: i.bought,
    ref_code: orNull(i.refCode),
    notes: orNull(i.notes),
    ...transportExtras(i, old),
  }
}

/** Valori iniziali del modulo trasporto, dall'istante salvato (nel fuso del viaggio). */
export function transportToForm(t: Transport, timeZone: string, days: Pick<Day, 'id' | 'date'>[] = []) {
  const { depart, arrive } = transportWhen(t, timeZone, days)
  return { departDate: depart?.date ?? '', departTime: depart?.time ?? '', arriveDate: arrive?.date ?? '', arriveTime: arrive?.time ?? '' }
}

/** Data (e ora, se c'è) di un istante o di una data sola, nel fuso del viaggio. `time` è '' quando l'ora non è stata scritta. */
export interface When {
  date: string
  time: string
}

/**
 * Quando parte e quando arriva un trasporto. Con l'ora vale l'istante; senza, la data salvata a parte
 * (per la partenza, nei trasporti più vecchi, anche il giorno a cui sono legati).
 */
export function transportWhen(
  t: Pick<Transport, 'departAt' | 'arriveAt' | 'departDate' | 'arriveDate' | 'dayId'>,
  timeZone: string,
  days: Pick<Day, 'id' | 'date'>[] = [],
): { depart: When | null; arrive: When | null } {
  const depart: When | null = t.departAt
    ? instantToZoned(t.departAt, timeZone)
    : (t.departDate ?? days.find((d) => d.id === t.dayId)?.date)
      ? { date: (t.departDate ?? days.find((d) => d.id === t.dayId)?.date) as string, time: '' }
      : null
  const arrive: When | null = t.arriveAt ? instantToZoned(t.arriveAt, timeZone) : t.arriveDate ? { date: t.arriveDate, time: '' } : null
  return { depart, arrive }
}

/** «gio 26 nov» oppure «gio 26 nov · 09:00» se l'ora c'è. */
export function formatWhen(w: When, timeZone: string, separator = ' · '): string {
  const day = formatDateInZone(zonedToInstant(w.date, '12:00', timeZone), timeZone)
  return w.time ? `${day}${separator}${w.time}` : day
}

/** Dal primo all'ultimo in ordine di data e ora (chiave testuale); chi non ha la chiave in fondo. */
export function earliestFirst<T>(list: T[], key: (item: T) => string): T[] {
  return list
    .map((item) => ({ item, k: key(item) }))
    .sort((a, b) => (a.k && b.k ? a.k.localeCompare(b.k) : a.k ? -1 : b.k ? 1 : 0))
    .map(({ item }) => item)
}

/** Chiave per ordinare per data e ora (la data sola vale mezzanotte). Vuota se il trasporto non ha date. */
export function whenKey(w: When | null): string {
  return w ? `${w.date}T${w.time || '00:00'}` : ''
}

export interface LegInput {
  flightNumber: string
  from: string
  to: string
  departDate: string
  departTime: string // ora locale dell'aeroporto di partenza
  arriveDate: string
  arriveTime: string // ora locale dell'aeroporto di arrivo
  fromTz: string
  toTz: string
  cabin: string
  seats: string
  notes: string
  terminal?: string
  gate?: string
  boardingTime?: string
  /** chiusura del gate, «HH:MM» (0051) */
  gateClose?: string
  seatsBy?: Record<string, string>
}

export interface FlightInput extends DivisioneVoce {
  title: string
  airline: string
  bookingRef: string
  cost: number | null
  currency: string
  scope: Scope
  paid: boolean
  notes: string
  legs: LegInput[]
  paidBy?: string
  forTravelers?: string[]
  /** Più paganti (migrazione 0039): il totale si divide in parti uguali. Con uno solo vale `paidBy`. */
  payerIds?: string[]
  /** Passeggeri (migrazione 0054): `[]` = tutti, assente = non toccare. */
  passengerIds?: string[]
  baggage?: string
  bagagli?: Bagaglio[]
  policy?: string
  /** apertura del check-in online (istante ISO), vuoto = nessun promemoria */
  checkinAt?: string
}

/** Colonne aggiunte dalle migrazioni 0019/0021: si scrivono solo se servono, così senza migrazione il salvataggio funziona come prima. */
export function flightExtras(i: FlightInput, old?: Flight) {
  const out: Record<string, unknown> = {}
  const put = (key: string, value: unknown, had: unknown) => {
    const empty = value === undefined || value === '' || (Array.isArray(value) && value.length === 0)
    if (!empty) out[key] = value
    else if (had !== undefined && had !== null && !(Array.isArray(had) && had.length === 0)) out[key] = Array.isArray(value) ? [] : null
  }
  put('paid_by', i.paidBy, old?.paidBy)
  put('for_travelers', i.forTravelers, old?.forTravelers)
  put('payer_ids', i.payerIds, old?.payerIds)
  // «tutti» (`[]`) va scritto anche se non c'era niente: un volo vecchio senza passeggeri userebbe «Diviso tra»
  if (i.passengerIds !== undefined && (i.passengerIds.length > 0 || old?.passengerIds !== undefined || old?.forTravelers?.length)) out.passenger_ids = i.passengerIds
  put('baggage', i.baggage?.trim(), old?.baggage)
  put('bagagli', i.bagagli, old?.bagagli)
  put('policy', i.policy?.trim(), old?.policy)
  put('checkin_at', i.checkinAt, old?.checkinAt)
  Object.assign(out, colonneDivisione(i, old))
  return out
}

export function flightColumns(i: FlightInput, old?: Flight) {
  return {
    ...flightExtras(i, old),
    title: i.title.trim(),
    airline: orNull(i.airline),
    booking_ref: orNull(i.bookingRef),
    cost: i.cost,
    currency: i.currency.trim().toUpperCase() || 'EUR',
    scope: i.scope,
    paid: i.paid,
    notes: orNull(i.notes),
  }
}

/** Tratte ordinate per partenza, con `seq` progressivo e orari convertiti in istanti.
 *  Le colonne delle migrazioni 0021 e 0051 si scrivono solo se servono (o se il volo le aveva già). */
export function legColumns(legs: LegInput[], hadExtras = false, hadClose = false) {
  const close = hadClose || legs.some((l) => l.gateClose)
  const extras = hadExtras || legs.some((l) => l.terminal || l.gate || l.boardingTime || (l.seatsBy && Object.values(l.seatsBy).some(Boolean)))
  const rows = legs.map((l) => ({
    flight_number: orNull(l.flightNumber),
    from_airport: l.from.trim().toUpperCase(),
    to_airport: l.to.trim().toUpperCase(),
    depart_at: zonedToInstant(l.departDate, l.departTime, l.fromTz.trim()),
    arrive_at: zonedToInstant(l.arriveDate, l.arriveTime, l.toTz.trim()),
    from_tz: l.fromTz.trim(),
    to_tz: l.toTz.trim(),
    cabin: orNull(l.cabin),
    seats: orNull(l.seats),
    notes: orNull(l.notes),
    ...(extras
      ? {
          terminal: orNull(l.terminal ?? ''),
          gate: orNull(l.gate ?? ''),
          boarding_time: orNull(l.boardingTime ?? ''),
          seats_by: l.seatsBy && Object.values(l.seatsBy).some(Boolean) ? Object.fromEntries(Object.entries(l.seatsBy).filter(([, v]) => v)) : null,
        }
      : {}),
    ...(close ? { gate_close: orNull(l.gateClose ?? '') } : {}),
  }))
  rows.sort((a, b) => a.depart_at.localeCompare(b.depart_at))
  return rows.map((r, idx) => ({ ...r, seq: idx + 1 }))
}

/** Tratta salvata -> valori del modulo (orari nel fuso di ciascun aeroporto). */
export function legToForm(l: FlightLeg): LegInput {
  const dep = instantToZoned(l.departAt, l.fromTz)
  const arr = instantToZoned(l.arriveAt, l.toTz)
  return {
    flightNumber: l.flightNumber ?? '',
    from: l.from,
    to: l.to,
    departDate: dep.date,
    departTime: dep.time,
    arriveDate: arr.date,
    arriveTime: arr.time,
    fromTz: l.fromTz,
    toTz: l.toTz,
    cabin: l.cabin ?? '',
    seats: l.seats ?? '',
    notes: l.notes ?? '',
    terminal: l.terminal ?? '',
    gate: l.gate ?? '',
    boardingTime: l.boardingTime ?? '',
    gateClose: l.gateClose ?? '',
    seatsBy: l.seatsBy ?? {},
  }
}
