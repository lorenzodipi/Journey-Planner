// Foglio «Nuovo volo» / «Modifica volo» (#36, #58), a gruppi: Volo, Tratte (ognuna con il percorso, la durata e i posti,
// lo scalo tra due tratte), Costo, Bagaglio e regole, Altri dettagli (terminal, gate, imbarco, fusi, apertura del check-in).
import { CampiBagagli } from './CampiBagagli'
import { bagagliDa, erroreRiga, righeDa, type RigaBagaglio } from '../../lib/bagagli'
import { paesiDi, paeseDelGiorno } from '../../lib/paesi'
import { DocumentiCollegati } from '../documenti/DocumentiCollegati'
import { Fragment, useState } from 'react'
import { isIata, timezoneForAirport } from '../../lib/airports'
import { layover, legDuration } from '../../lib/flights'
import { passeggeriVolo } from '../../lib/cartaImbarco'
import { compilati, costoTotale, durataTesto } from '../../lib/moduli'
import { legToForm, type FlightInput, type LegInput } from '../../lib/logistics'
import { amountToText, parseAmount } from '../../lib/money'
import { defaultDepartureTz } from '../../lib/origin'
import { isValidTimezone } from '../../lib/tripForm'
import { instantToZoned, isCompleteZoned, zonedToInstant } from '../../lib/zoned'
import { useMe } from '../../state/me'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import { perChiIniziale } from '../../lib/presenti'
import type { Flight, Trip } from '../../types'
import { Campo, Interruttore, Pulsante } from '../../faraway/base'
import { AltriDettagli, Gruppo, Micro, PerChi, Percorso } from '../../faraway/Moduli'
import { CampoCosto } from '../../faraway/CampoImporto'
import { CampoAeroporto } from '../../faraway/CampoAeroporto'
import { CampoFuso } from '../../faraway/CampoFuso'
import { totaleVoce, usePagamentoVoce } from '../spese/pagamentoVoce'
import { Foglio } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { t as tt } from '../../i18n'

interface LegDraft extends LegInput {
  key: number
  fromTzAuto: boolean
  toTzAuto: boolean
}
let keyCounter = 0
const emptyLeg = (date: string, fromTz = ''): LegDraft => ({
  key: ++keyCounter, flightNumber: '', from: '', to: '', departDate: date, departTime: '', arriveDate: date, arriveTime: '',
  fromTz, toTz: '', cabin: '', seats: '', notes: '', terminal: '', gate: '', boardingTime: '', gateClose: '', seatsBy: {}, fromTzAuto: true, toTzAuto: true,
})

const Errore = ({ children }: { children: string }) => (
  <span className="fa-help bad" role="alert">
    <Sv name="err" size={16} />
    {children}
  </span>
)

interface Props {
  trip: Trip
  flight?: Flight
  open: boolean
  onClose: () => void
}

export function VoloSheet({ trip, flight, open, onClose }: Props) {
  const t = useTrips()
  const me = useMe(trip)
  const all = trip.travelers.map((p) => p.id)
  const [title, setTitle] = useState(flight?.title ?? '')
  const [airline, setAirline] = useState(flight?.airline ?? '')
  const [bookingRef, setBookingRef] = useState(flight?.bookingRef ?? '')
  // il costo è sempre totale: una voce salvata «a persona» si apre già moltiplicata per le persone
  const [cost, setCost] = useState(() => amountToText(costoTotale(flight?.cost, flight?.scope ?? 'per_person', flight?.forTravelers?.length ? flight.forTravelers.length : all.length)))
  const [currency, setCurrency] = useState(flight?.currency ?? trip.baseCurrency)
  const scope = 'total' as const
  const [paid, setPaid] = useState(flight?.paid ?? false)
  const [who, setWho] = useState<string[]>(() => perChiIniziale(trip.travelers, flight?.forTravelers, !!flight))
  // chi viaggia: a parte dalla divisione del costo (si può pagare il volo di un'altra persona)
  const [pass, setPass] = useState<string[]>(() => (flight ? passeggeriVolo(flight, trip.travelers) : perChiIniziale(trip.travelers, undefined, false)))
  const [baggage, setBaggage] = useState(flight?.baggage ?? '')
  const [bagagli, setBagagli] = useState<RigaBagaglio[]>(() => righeDa(flight?.bagagli))
  const [policy, setPolicy] = useState(flight?.policy ?? '')
  const firstTz = flight?.legs[0]?.fromTz
  const [checkin, setCheckin] = useState(() => {
    if (!flight?.checkinAt || !firstTz) return { date: '', time: '' }
    return instantToZoned(flight.checkinAt, firstTz)
  })
  const [notes, setNotes] = useState(flight?.notes ?? '')
  const [legs, setLegs] = useState<LegDraft[]>(
    flight && flight.legs.length > 0
      ? flight.legs.map((l) => ({ ...legToForm(l), key: ++keyCounter, fromTzAuto: false, toTzAuto: false }))
      : [emptyLeg(trip.startDate, defaultDepartureTz(trip))],
  )
  const [errors, setErrors] = useState<{ title?: string; cost?: string; paidBy?: string; who?: string; legs: Record<number, string>; form?: string }>({ legs: {} })
  const [busy, setBusy] = useState(false)
  const people = who.length === 0 ? all : who
  const pag = usePagamentoVoce({ trip, voce: flight, meId: me?.id, people, totale: totaleVoce(cost, scope, people.length), currency })
  const passeggeri = pass.length === 0 ? all : pass
  const multi = passeggeri.length > 1

  const patchLeg = (key: number, patch: Partial<LegDraft>) => setLegs((a) => a.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  function setAirport(leg: LegDraft, side: 'from' | 'to', raw: string, fuso?: string) {
    const code = raw.toUpperCase().slice(0, 3)
    const tz = fuso || (isIata(code) ? timezoneForAirport(code) : undefined)
    if (side === 'from') patchLeg(leg.key, { from: code, ...(tz && leg.fromTzAuto ? { fromTz: tz } : {}) })
    else patchLeg(leg.key, { to: code, ...(tz && leg.toTzAuto ? { toTz: tz } : {}) })
  }
  function addLeg() {
    const last = legs[legs.length - 1]
    const next = emptyLeg(last?.arriveDate || trip.startDate)
    if (last) Object.assign(next, { from: last.to, fromTz: last.toTz, departDate: last.arriveDate })
    setLegs([...legs, next])
  }

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault()
    const err: typeof errors = { legs: {} }
    if (!title.trim()) err.title = tt('Dai un titolo al volo: sceglilo tu, per riconoscerlo.')
    const amount = parseAmount(cost)
    if (cost.trim() && amount === null) err.cost = tt('Il costo non è chiaro: scrivi per esempio 623.')
    const pc = amount && paid ? pag.controlla() : null
    if (pc) Object.assign(err, pc)
    legs.forEach((l, i) => {
      const n = tt('Tratta {v0}: ', { v0: i + 1 })
      if (!isIata(l.from) || !isIata(l.to)) return void (err.legs[l.key] = tt('{n}scrivi i codici aeroporto di 3 lettere (es. MXP).', { n }))
      if (!isValidTimezone(l.fromTz) || !isValidTimezone(l.toTz)) return void (err.legs[l.key] = tt('{n}il fuso orario non è valido (es. Europe/Rome).', { n }))
      if (!isCompleteZoned(l.departDate, l.departTime) || !isCompleteZoned(l.arriveDate, l.arriveTime)) return void (err.legs[l.key] = tt('{n}inserisci data e ora di partenza e di arrivo.', { n }))
      const dep = zonedToInstant(l.departDate, l.departTime, l.fromTz)
      const arr = zonedToInstant(l.arriveDate, l.arriveTime, l.toTz)
      if (legDuration({ depart: dep, arrive: arr }) <= 0) err.legs[l.key] = tt('{n}l\'arrivo è prima della partenza (controlla date e fusi).', { n })
    })
    const errBagagli = bagagli.some((x) => erroreRiga(x))
    setErrors(err)
    if (errBagagli || err.title || err.cost || err.paidBy || Object.keys(err.legs).length > 0 || pc === false) return
    const v = pag.valori()

    const checkinAt = checkin.date && checkin.time && firstTz !== '' ? zonedToInstant(checkin.date, checkin.time, legs[0].fromTz) : ''
    const forCosto = who.length === 0 || all.every((id) => who.includes(id)) ? [] : who
    const input: FlightInput = {
      title, airline, bookingRef, cost: amount, currency, scope, paid, notes,
      baggage, bagagli: bagagliDa(bagagli), policy, checkinAt,
      ...(paid && amount
        ? { paidBy: v.paidBy, payerIds: v.payerIds.length > 1 ? v.payerIds : [], payerAmounts: v.payerAmounts, splitMode: v.splitMode, splitShares: v.splitShares }
        : { paidBy: flight?.paidBy, payerIds: flight?.payerIds ?? [], payerAmounts: flight?.payerAmounts, splitMode: flight?.splitMode, splitShares: flight?.splitShares }),
      forTravelers: forCosto,
      passengerIds: all.every((id) => passeggeri.includes(id)) ? (forCosto.length > 0 ? all : []) : passeggeri.filter((id) => all.includes(id)),
      legs: legs.map(({ key: _k, fromTzAuto: _a, toTzAuto: _b, ...l }) => l),
    }
    setBusy(true)
    const message = flight ? await t.updateFlight(trip.id, flight, input) : await t.createFlight(trip.id, input)
    setBusy(false)
    if (message) return setErrors({ ...err, form: message })
    showToast(flight ? tt('Volo aggiornato') : tt('Volo salvato'))
    onClose()
  }

  const nome = (id: string) => trip.travelers.find((p) => p.id === id)?.name.split(/\s+/)[0] ?? '—'
  // «Salva» si tocca solo con i campi obbligatori compilati (titolo, aeroporti, date e ore di ogni tratta) e senza errori nei campi
  const tratteOk = legs.every((l) => isIata(l.from) && isIata(l.to) && isCompleteZoned(l.departDate, l.departTime) && isCompleteZoned(l.arriveDate, l.arriveTime))
  // senza un importo maggiore di zero non si mostra niente del costo (per chi, pagato, chi ha pagato): confonderebbe
  const haCosto = (parseAmount(cost) ?? 0) > 0
  const pronto = !!title.trim() && tratteOk && !bagagli.some((x) => erroreRiga(x)) && (!cost.trim() || parseAmount(cost) !== null)
  /** Istanti di partenza e arrivo di una tratta, se date, ore e fusi bastano a calcolarli. */
  const istanti = (l: LegDraft) =>
    isCompleteZoned(l.departDate, l.departTime) && isCompleteZoned(l.arriveDate, l.arriveTime) && isValidTimezone(l.fromTz) && isValidTimezone(l.toTz)
      ? { depart: zonedToInstant(l.departDate, l.departTime, l.fromTz), arrive: zonedToInstant(l.arriveDate, l.arriveTime, l.toTz) }
      : null
  /** I fusi stanno in «Altri dettagli»; restano nella tratta solo se non si ricavano dal codice dell'aeroporto. */
  const fusoInTratta = (l: LegDraft) => (isIata(l.from) && !isValidTimezone(l.fromTz)) || (isIata(l.to) && !isValidTimezone(l.toTz))
  const campiFuso = (l: LegDraft) => (
    <div className="fa-2c">
      <CampoFuso label={tt('Fuso di partenza')} value={l.fromTz} onChange={(v) => patchLeg(l.key, { fromTz: v, fromTzAuto: false })} usati={[trip.timezone]} />
      <CampoFuso label={tt('Fuso di arrivo')} value={l.toTz} onChange={(v) => patchLeg(l.key, { toTz: v, toTzAuto: false })} usati={[trip.timezone]} />
    </div>
  )
  const rotta = (l: LegDraft) => (l.from && l.to ? `${l.from} → ${l.to}` : undefined)
  const altri = compilati([...legs.flatMap((l) => [l.terminal ?? '', l.gate ?? '', l.boardingTime ?? '', l.gateClose ?? '']), checkin.date || checkin.time])

  return (
    <Foglio
      open={open}
      full
      title={flight ? tt('Modifica volo') : tt('Nuovo volo')}
      onClose={onClose}
      footer={
        <Pulsante type="submit" form="volo-form" isLoading={busy} isDisabled={!pronto}>
          {flight ? tt('Salva le modifiche') : tt('Salva il volo')}
        </Pulsante>
      }
    >
      <form id="volo-form" className="frm grp" onSubmit={submit} noValidate>
        <Gruppo titolo={tt('Volo')}>
          <Campo
            label={tt('Titolo')}
            value={title}
            onChange={setTitle}
            placeholder={tt('Il titolo che scegli tu')}
            maxLength={60}
            error={errors.title}
            info={{
              label: tt('Che cos’è il titolo del volo'),
              children: (
                <>
                  <p>{tt('È il titolo che dai tu a questo volo, per riconoscerlo subito nell’elenco.')}</p>
                  <p>{tt('Non è il nome della compagnia e non è quello che trovi su altri siti: scegli un titolo tuo.')}{' '}<b>{tt('Per esempio: «Volo di andata» o «Volo per le vacanze».')}</b></p>
                </>
              ),
            }}
          />
          <Campo label={tt('Compagnia')} value={airline} onChange={setAirline} placeholder={tt('Nome della compagnia')} />
          <Campo label={tt('Codice di prenotazione')} value={bookingRef} onChange={(v) => setBookingRef(v.toUpperCase())} autoComplete="off" placeholder={tt('es. 4K7QX2')} />
          <PerChi
            trip={trip}
            meId={me?.id}
            value={passeggeri}
            onChange={setPass}
            label={tt('Passeggeri')}
            help={tt('Chi ha questo biglietto. I posti si scrivono per ognuno. Il costo si divide più sotto, a parte.')}
          />
        </Gruppo>

        <Gruppo titolo={tt('Tratte')}>
          {legs.map((l, i) => {
            const ist = istanti(l)
            const next = legs[i + 1]
            const istNext = next ? istanti(next) : null
            const scalo = ist && istNext ? durataTesto(layover(ist, istNext)) : ''
            return (
              <Fragment key={l.key}>
                <div className="fa-tratta" role="group" aria-label={tt('Tratta {v0}', { v0: i + 1 })}>
                  <Micro titolo={tt('Tratta {v0}', { v0: i + 1 })} nota={rotta(l)} />
                  <div className="fa-2c">
                    <Campo label={tt('Numero del volo')} value={l.flightNumber} onChange={(v) => patchLeg(l.key, { flightNumber: v.toUpperCase() })} autoComplete="off" placeholder={tt('es. EK 92')} />
                    <Campo label={tt('Classe')} value={l.cabin} onChange={(v) => patchLeg(l.key, { cabin: v })} placeholder={tt('es. Economy')} />
                  </div>
                  <Percorso
                    livello={5}
                    durata={ist ? durataTesto(legDuration(ist)) : ''}
                    da={{
                      titolo: tt('Partenza'),
                      children: (
                        <>
                          <CampoAeroporto label={tt('Aeroporto')} value={l.from} onChange={(v, fuso) => setAirport(l, 'from', v, fuso)} />
                          <div className="dt">
                            <Campo label={tt('Data')} type="date" icon="cal" value={l.departDate} onChange={(v) => patchLeg(l.key, { departDate: v, ...(v && l.arriveDate && l.arriveDate < v ? { arriveDate: v } : {}) })} />
                            <Campo label={tt('Ora')} type="time" icon="clock" value={l.departTime} onChange={(v) => patchLeg(l.key, { departTime: v })} />
                          </div>
                        </>
                      ),
                    }}
                    a={{
                      titolo: tt('Arrivo'),
                      children: (
                        <>
                          <CampoAeroporto label={tt('Aeroporto')} value={l.to} onChange={(v, fuso) => setAirport(l, 'to', v, fuso)} />
                          <div className="dt">
                            <Campo label={tt('Data')} type="date" icon="cal" value={l.arriveDate} onChange={(v) => patchLeg(l.key, { arriveDate: v })} min={l.departDate || undefined} />
                            <Campo label={tt('Ora')} type="time" icon="clock" value={l.arriveTime} onChange={(v) => patchLeg(l.key, { arriveTime: v })} />
                          </div>
                        </>
                      ),
                    }}
                  />
                  <span className="fa-help" style={{ marginTop: -8 }}>{tt('Orari locali di ogni aeroporto.')}</span>
                  {fusoInTratta(l) ? (
                    <>
                      <span className="fa-help">{tt('Non riconosco il fuso di questo aeroporto: sceglilo qui.')}</span>
                      {campiFuso(l)}
                    </>
                  ) : null}
                  {multi ? (
                    <div className="fa-2c riempi">
                      {passeggeri.map((id) => (
                        <Campo key={id} label={tt('Posto di {v0}', { v0: nome(id) })} value={l.seatsBy?.[id] ?? ''} onChange={(v) => patchLeg(l.key, { seatsBy: { ...l.seatsBy, [id]: v.toUpperCase() } })} maxLength={6} placeholder={tt('es. 32A')} />
                      ))}
                    </div>
                  ) : (
                    <Campo label={tt('Posto')} value={l.seats} onChange={(v) => patchLeg(l.key, { seats: v.toUpperCase() })} maxLength={20} placeholder={tt('es. 32A')} />
                  )}
                  {errors.legs[l.key] ? <Errore>{errors.legs[l.key]}</Errore> : null}
                  {paesiDi(trip).length > 1 && l.departDate ? (
                    <span className="fa-help">
                      {l.arriveDate && paeseDelGiorno(trip, l.arriveDate).name !== paeseDelGiorno(trip, l.departDate).name ? tt('Parte in {name}, arriva in {name2}', { name: paeseDelGiorno(trip, l.departDate).name, name2: paeseDelGiorno(trip, l.arriveDate).name }) : tt('Giorno in {name}', { name: paeseDelGiorno(trip, l.departDate).name })}
                    </span>
                  ) : null}
                  {legs.length > 1 ? (
                    <Pulsante color="tertiary-destructive" size="sm" iconLeading="trash" onPress={() => setLegs(legs.filter((x) => x.key !== l.key))}>
                      {tt('Rimuovi la tratta {v0}', { v0: i + 1 })}
                    </Pulsante>
                  ) : null}
                </div>
                {next ? (
                  <div className="fa-scalo">
                    <Sv name="clock" size={16} />
                    {tt('Scalo{v0}{v1}', { v0: l.to && l.to === next.from ? ` a ${l.to}` : '', v1: scalo ? ` · ${scalo}` : '' })}
                  </div>
                ) : null}
              </Fragment>
            )
          })}
          <Pulsante color="secondary" iconLeading="plus" onPress={addLeg}>
            {tt('Aggiungi una tratta')}
          </Pulsante>
        </Gruppo>

        <Gruppo titolo={tt('Costo')}>
          <CampoCosto trip={trip} label={tt('Costo')} cost={cost} currency={currency} onChange={(c, v) => (setCost(c), setCurrency(v))} error={errors.cost} />
          {haCosto ? (
            <>
              <PerChi trip={trip} meId={me?.id} value={people} onChange={setWho} />
              <Interruttore label={tt('Pagato')} hint={paid ? tt('Con un costo, il volo diventa una spesa.') : tt('Non pagato')} isSelected={paid} onChange={setPaid} />
              {paid ? pag.vista(errors.paidBy) : null}
            </>
          ) : null}
        </Gruppo>

        <Gruppo titolo={tt('Bagaglio e regole')}>
          <CampiBagagli righe={bagagli} onChange={setBagagli} />
          <Campo label={tt('Altro sul bagaglio')} value={baggage} onChange={setBaggage} placeholder={tt('es. Bagaglio speciale incluso')} />
          <Campo label={tt('Cambio e rimborso')} textarea value={policy} onChange={setPolicy} placeholder={tt('es. Cambio gratuito fino a 24 ore prima')} />
          <Campo label={tt('Note')} textarea value={notes} onChange={setNotes} placeholder={tt('es. Check-in online 24 ore prima')} />
        </Gruppo>

        <AltriDettagli pieni={altri} contenuto={tt('Terminal, gate, imbarco e chiusura, fusi orari, check-in')}>
          {legs.map((l, i) => (
            <div key={l.key} className="fa-tratta" role="group" aria-label={tt('Tratta {v0}', { v0: i + 1 })}>
              <Micro titolo={tt('Tratta {v0}', { v0: i + 1 })} nota={rotta(l)} />
              <div className="fa-2c">
                <Campo label={tt('Terminal')} value={l.terminal ?? ''} onChange={(v) => patchLeg(l.key, { terminal: v })} maxLength={10} placeholder={tt('es. T1')} />
                <Campo label={tt('Gate')} value={l.gate ?? ''} onChange={(v) => patchLeg(l.key, { gate: v.toUpperCase() })} maxLength={10} placeholder={tt('es. B12')} />
              </div>
              <div className="fa-2c">
                <Campo label={tt('Imbarco')} type="time" icon="clock" value={l.boardingTime ?? ''} onChange={(v) => patchLeg(l.key, { boardingTime: v })} />
                <Campo label={tt('Chiusura del gate')} type="time" icon="clock" value={l.gateClose ?? ''} onChange={(v) => patchLeg(l.key, { gateClose: v })} />
              </div>
              {fusoInTratta(l) ? null : campiFuso(l)}
            </div>
          ))}
          <Micro titolo={tt('Apertura del check-in')} />
          <div className="fa-2c dt">
            <Campo label={tt('Data')} type="date" icon="cal" value={checkin.date} onChange={(v) => setCheckin({ ...checkin, date: v })} />
            <Campo label={tt('Ora')} type="time" icon="clock" value={checkin.time} onChange={(v) => setCheckin({ ...checkin, time: v })} />
          </div>
        </AltriDettagli>
        {flight ? <DocumentiCollegati trip={trip} kind={'flight'} refId={flight.id} /> : null}
        {errors.form ? <Errore>{errors.form}</Errore> : null}
      </form>
    </Foglio>
  )
}
