// Foglio «Nuovo trasporto» / «Modifica trasporto» (#37, #58), a gruppi: Tragitto (mezzo a riquadri, percorso partenza →
// arrivo con la durata, fermate), Costo (per chi, costo, il costo è, pagato da), Biglietto, Regole e note, Altri dettagli.
import { paesiDi, paeseDelGiorno } from '../../lib/paesi'
import { DocumentiCollegati } from '../documenti/DocumentiCollegati'
import { useState } from 'react'
import { amountToText, parseAmount } from '../../lib/money'
import { transportToForm, type TransportInput } from '../../lib/logistics'
import { MODE_NOME } from '../../lib/trasporti'
import { isCompleteZoned, instantToZoned, zonedToInstant } from '../../lib/zoned'
import { useMe } from '../../state/me'
import { compilati, costoTotale, durataTesto } from '../../lib/moduli'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import { perChiIniziale } from '../../lib/presenti'
import type { Transport, TransportMode, Trip } from '../../types'
import { Campo, Interruttore, Pulsante } from '../../faraway/base'
import { AltriDettagli, Gruppo, Micro, PerChi, Percorso, Riquadri, SegmentiFacoltativi } from '../../faraway/Moduli'
import { CampoCosto } from '../../faraway/CampoImporto'
import { totaleVoce, usePagamentoVoce } from '../spese/pagamentoVoce'
import { Foglio } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { t as tt } from '../../i18n'

const MODI: TransportMode[] = ['train', 'metro', 'bus', 'walk', 'car', 'ferry', 'plane', 'other']
const MODE_GLIFO: Record<TransportMode, string> = { train: 'g-tra-train', metro: 'g-tra-metro', bus: 'g-tra-bus', walk: 'g-tra-walk', car: 'g-tra-car', ferry: 'g-tra-ferry', plane: 'g-tra-plane', other: 'g-cat-pin' }

const Errore = ({ children }: { children: string }) => (
  <span className="fa-help bad" role="alert">
    <Sv name="err" size={16} />
    {children}
  </span>
)

interface Props {
  trip: Trip
  transport?: Transport
  /** Data di partenza proposta per un trasporto nuovo. */
  date?: string
  /** `prezzo`: apre il foglio con il cursore sul prezzo («Aggiungi prezzo»). */
  focus?: 'prezzo'
  open: boolean
  onClose: () => void
}

export function TrasportoSheet({ trip, transport: t, date, focus, open, onClose }: Props) {
  const tr = useTrips()
  const me = useMe(trip)
  const all = trip.travelers.map((p) => p.id)
  const times = t ? transportToForm(t, trip.timezone, trip.days) : { departDate: date ?? trip.startDate, departTime: '', arriveDate: '', arriveTime: '' }
  const [mode, setMode] = useState<TransportMode>(t?.mode ?? 'train')
  const [title, setTitle] = useState(t?.title ?? '')
  const [from, setFrom] = useState(t?.from ?? '')
  const [to, setTo] = useState(t?.to ?? '')
  const [dd, setDd] = useState(times.departDate)
  const [dt, setDt] = useState(times.departTime)
  const [ad, setAd] = useState(times.arriveDate)
  const [at, setAt] = useState(times.arriveTime)
  const [stops, setStops] = useState(t?.stops === undefined ? 'nd' : String(Math.min(t.stops, 3)))
  const [who, setWho] = useState<string[]>(() => perChiIniziale(trip.travelers, t?.forTravelers, !!t))
  // il costo è sempre totale: una voce salvata «a persona» si apre già moltiplicata per le persone
  const [cost, setCost] = useState(() => amountToText(costoTotale(t?.cost, t?.scope ?? 'per_person', t?.forTravelers?.length ? t.forTravelers.length : all.length)))
  const [currency, setCurrency] = useState(t?.currency ?? trip.localCurrency ?? trip.baseCurrency)
  const scope = 'total' as const
  const [paid, setPaid] = useState(t?.bought ?? false)
  const [refCode, setRefCode] = useState(t?.refCode ?? '')
  const [operator, setOperator] = useState(t?.operator ?? '')
  const [platform, setPlatform] = useState(t?.platform ?? '')
  const [terminal, setTerminal] = useState(t?.terminal ?? '')
  const [seats, setSeats] = useState(t?.seats ?? '')
  const [baggage, setBaggage] = useState(t?.baggage ?? '')
  const [policy, setPolicy] = useState(t?.policy ?? '')
  const [checkin, setCheckin] = useState(() => (t?.checkinAt ? instantToZoned(t.checkinAt, trip.timezone) : { date: '', time: '' }))
  const [notes, setNotes] = useState(t?.notes ?? '')
  const [errors, setErrors] = useState<{ from?: string; to?: string; when?: string; cost?: string; paidBy?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  const people = who.length === 0 ? all : who
  // senza un importo maggiore di zero non si mostra niente del costo (per chi, pagato, chi ha pagato): confonderebbe
  const haCosto = (parseAmount(cost) ?? 0) > 0
  const pag = usePagamentoVoce({ trip, voce: t, meId: me?.id, people, totale: totaleVoce(cost, scope, people.length), currency })

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault()
    const err: typeof errors = {}
    if (!from.trim()) err.from = tt('Scrivi da dove parte.')
    if (!to.trim()) err.to = tt('Scrivi dove arriva.')
    const amount = parseAmount(cost)
    if (cost.trim() && amount === null) err.cost = tt('Il costo non è chiaro: scrivi per esempio 15,50.')
    const pc = paid && amount ? pag.controlla() : null
    if (pc) Object.assign(err, pc)
    if ((dt && !dd) || (at && !ad)) err.when = tt('Con l’ora serve anche la data.')
    else if (isCompleteZoned(dd, dt) && isCompleteZoned(ad, at) && Date.parse(zonedToInstant(ad, at, trip.timezone)) <= Date.parse(zonedToInstant(dd, dt, trip.timezone))) err.when = tt('L’arrivo è prima della partenza.')
    setErrors(err)
    if (Object.keys(err).length > 0 || pc === false) return
    const v = pag.valori()
    // la posizione sulla mappa resta solo se il nome del posto non è cambiato
    const fromPos = t && t.from === from.trim() && t.fromLat != null && t.fromLng != null ? { lat: t.fromLat, lng: t.fromLng } : null
    const toPos = t && t.to === to.trim() && t.toLat != null && t.toLng != null ? { lat: t.toLat, lng: t.toLng } : null
    const input: TransportInput = {
      from, to, mode, departDate: dd, departTime: dt, arriveDate: ad, arriveTime: at, fromPos, toPos,
      cost: amount, currency, scope, bought: paid, refCode, notes,
      title, stops: stops === 'nd' ? null : Number(stops), operator, platform, terminal, seats, baggage, policy,
      ...(paid && amount
        ? { paidBy: v.paidBy, payerIds: v.payerIds.length > 1 ? v.payerIds : [], payerAmounts: v.payerAmounts, splitMode: v.splitMode, splitShares: v.splitShares }
        : { paidBy: t?.paidBy ?? undefined, payerIds: t?.payerIds ?? [], payerAmounts: t?.payerAmounts, splitMode: t?.splitMode, splitShares: t?.splitShares }),
      forTravelers: all.every((id) => people.includes(id)) ? [] : people,
      checkinAt: checkin.date && checkin.time ? zonedToInstant(checkin.date, checkin.time, trip.timezone) : '',
    }
    setBusy(true)
    const message = t ? await tr.updateTransport(trip.id, t.id, input) : await tr.createTransport(trip.id, input)
    setBusy(false)
    if (message) return setErrors({ form: message })
    showToast(t ? tt('Trasporto aggiornato') : tt('Trasporto salvato'))
    onClose()
  }

  const durata = isCompleteZoned(dd, dt) && isCompleteZoned(ad, at) ? durataTesto((Date.parse(zonedToInstant(ad, at, trip.timezone)) - Date.parse(zonedToInstant(dd, dt, trip.timezone))) / 60_000) : ''
  const altri = compilati([terminal, platform, checkin.date || checkin.time])

  return (
    <Foglio
      open={open}
      full
      title={t ? tt('Modifica trasporto') : tt('Nuovo trasporto')}
      onClose={onClose}
      footer={
        <Pulsante type="submit" form="trasporto-form" isLoading={busy}>
          {t ? tt('Salva le modifiche') : tt('Salva il trasporto')}
        </Pulsante>
      }
    >
      <form id="trasporto-form" className="frm grp" onSubmit={submit} noValidate>
        <Gruppo titolo={tt('Tragitto')}>
          <Riquadri<TransportMode> label={tt('Mezzo')} cols={3} value={mode} onChange={(m) => m && setMode(m)} options={MODI.map((m) => ({ value: m, label: m === 'other' ? tt('Altro') : MODE_NOME[m], glifo: MODE_GLIFO[m] }))} />
          <Campo label={tt('Nome o numero del mezzo')} value={title} onChange={setTitle} placeholder={tt('es. Treno 9512')} maxLength={60} />
          <Percorso
            durata={durata}
            da={{
              titolo: tt('Partenza'),
              children: (
                <>
                  <Campo label={tt('Luogo')} icon="pin" value={from} onChange={setFrom} placeholder={tt('Città o stazione')} error={errors.from} />
                  <div className="dt">
                    <Campo label={tt('Data')} type="date" icon="cal" value={dd} onChange={(v) => (setDd(v), !ad || ad < v ? setAd(v) : null)} />
                    <Campo label={tt('Ora')} type="time" icon="clock" value={dt} onChange={setDt} />
                  </div>
                </>
              ),
            }}
            a={{
              titolo: tt('Arrivo'),
              children: (
                <>
                  <Campo label={tt('Luogo')} icon="pin" value={to} onChange={setTo} placeholder={tt('Città o stazione')} error={errors.to} />
                  <div className="dt">
                    <Campo label={tt('Data')} type="date" icon="cal" value={ad} onChange={setAd} min={dd || undefined} />
                    <Campo label={tt('Ora')} type="time" icon="clock" value={at} onChange={setAt} />
                  </div>
                </>
              ),
            }}
          />
          {errors.when ? <Errore>{errors.when}</Errore> : null}
          {paesiDi(trip).length > 1 && dd ? (
            <span className="fa-help">
              {ad && paeseDelGiorno(trip, ad).name !== paeseDelGiorno(trip, dd).name ? tt('Parte in {name}, arriva in {name2}', { name: paeseDelGiorno(trip, dd).name, name2: paeseDelGiorno(trip, ad).name }) : tt('Giorno in {name}', { name: paeseDelGiorno(trip, dd).name })}
            </span>
          ) : null}
          <SegmentiFacoltativi
            label={tt('Fermate')}
            value={stops === 'nd' ? '' : stops}
            onChange={(v) => setStops(v || 'nd')}
            help={tt('Se non lo sai, lascia vuoto.')}
            options={[
              { value: '0', label: tt('Diretto') },
              { value: '1', label: '1', nome: tt('Una fermata') },
              { value: '2', label: '2', nome: tt('Due fermate') },
              { value: '3', label: '3+', nome: tt('Tre o più fermate') },
            ]}
          />
        </Gruppo>
        <Gruppo titolo={tt('Costo')}>
          <CampoCosto trip={trip} label={tt('Costo')} cost={cost} currency={currency} onChange={(c, v) => (setCost(c), setCurrency(v))} error={errors.cost} autoFocus={focus === 'prezzo'} />
          {haCosto ? (
            <>
              <PerChi trip={trip} meId={me?.id} value={people} onChange={setWho} />
              <Interruttore label={tt('Pagato')} hint={paid ? tt('Con un costo, il trasporto diventa una spesa.') : tt('Non pagato')} isSelected={paid} onChange={setPaid} />
              {paid ? pag.vista(errors.paidBy) : null}
            </>
          ) : null}
        </Gruppo>
        <Gruppo titolo={tt('Biglietto')}>
          <Campo label={tt('Operatore')} value={operator} onChange={setOperator} placeholder={tt('Nome della compagnia')} />
          <Campo label={tt('Codice di prenotazione')} value={refCode} onChange={(v) => setRefCode(v.toUpperCase())} placeholder={tt('es. 4K7QX2')} autoComplete="off" />
          <Campo label={tt('Posti a sedere')} value={seats} onChange={setSeats} maxLength={120} placeholder={tt('es. Carrozza 7, posti 12A e 12B')} autoComplete="off" />
        </Gruppo>
        <Gruppo titolo={tt('Regole e note')}>
          <Campo label={tt('Bagaglio')} value={baggage} onChange={setBaggage} placeholder={tt('es. 1 valigia grande')} />
          <Campo label={tt('Cambio e rimborso')} textarea value={policy} onChange={setPolicy} placeholder={tt('es. Cambio gratuito fino alla partenza')} />
          <Campo label={tt('Note')} textarea value={notes} onChange={setNotes} placeholder={tt('es. Biglietto da ritirare in stazione')} />
        </Gruppo>
        <AltriDettagli pieni={altri} contenuto={tt('Terminal, binario, check-in')}>
          <div className="fa-2c">
            <Campo label={tt('Terminal')} value={terminal} onChange={setTerminal} maxLength={10} placeholder={tt('es. T1')} />
            <Campo label={tt('Binario')} value={platform} onChange={setPlatform} maxLength={10} placeholder={tt('es. 14')} />
          </div>
          <Micro titolo={tt('Apertura del check-in')} />
          <div className="fa-2c dt">
            <Campo label={tt('Data')} type="date" icon="cal" value={checkin.date} onChange={(v) => setCheckin({ ...checkin, date: v })} />
            <Campo label={tt('Ora')} type="time" icon="clock" value={checkin.time} onChange={(v) => setCheckin({ ...checkin, time: v })} />
          </div>
        </AltriDettagli>
        {t ? <DocumentiCollegati trip={trip} kind={'transport'} refId={t.id} /> : null}
        {errors.form ? <Errore>{errors.form}</Errore> : null}
      </form>
    </Foglio>
  )
}
