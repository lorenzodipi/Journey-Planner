// Foglio «Nuova prenotazione» / «Modifica prenotazione» (#40), a gruppi: Che cosa (tipo e stato a riquadri, persone con il
// contatore), Quando (data, ora, «Dura più giorni», tappa), Costo, Fornitore e allegato, Altri dettagli (contatto, cancellazione).
import { tripToday } from '../../lib/today'
import { soloLettura } from '../../lib/ruolo'
import { CampoScelta } from '../../faraway/CampoScelta'
import { useConflitto } from '../../faraway/useConflitto'
import { useRef, useState } from 'react'
import { BOOKING_LABEL, BOOKING_NEW_TYPES } from '../../lib/bookingMeta'
import { checkFile, fileDellaPrenotazione, limiteFile, MAX_FILE_PREMIUM, nomeDalPercorso } from '../../lib/bookingFiles'
import { usePremium } from '../../lib/premium'
import { ModalePremium } from '../../faraway/ModalePremium'
import { dateInZone } from '../../lib/flights'
import { amountToText, parseAmount } from '../../lib/money'
import { oraPrenotazione, STATO_LABEL, tappeDi, giornoDellaTappa, tappePerScelta } from '../../lib/prenotazioni'
import { safeUrl, type BookingInput } from '../../lib/planningData'
import { useMe } from '../../state/me'
import { compilati, costoTotale } from '../../lib/moduli'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import { schema } from '../../lib/schema'
import type { Booking, BookingStatus, BookingType, TimeKind, Trip } from '../../types'
import { formatShort } from '../../lib/dates'
import { Campo, Chip, Interruttore, Pulsante } from '../../faraway/base'
import { CampoCosto } from '../../faraway/CampoImporto'
import { AltriDettagli, Contatore, Gruppo, PerChi, Riquadri } from '../../faraway/Moduli'
import { totaleVoce, usePagamentoVoce } from '../spese/pagamentoVoce'
import { Foglio, useConferma } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { t as tt } from '../../i18n'

/** Voce dell'elenco delle tappe che apre «Nuova tappa». */
const NUOVA = '__nuova__'
const TIPO_GLIFO: Record<BookingType, string> = {
  restaurant: 'g-cat-restaurant', activity: 'g-cat-attraction', train: 'g-tra-train', rental: 'g-tra-car', other: 'g-cat-pin',
  ticket: 'g-sez-ticket', insurance: 'g-sez-shield', esim: 'g-sez-sim', flight: 'g-tra-plane', hotel: 'g-sez-bed',
}
/** Nomi corti per i riquadri (tre per riga a 320 px). */
const TIPO_BREVE: Partial<Record<BookingType, string>> = { insurance: tt('Polizza'), esim: 'eSIM' }
/** «L’ora è»: come leggere l'orario della prenotazione. */
const ORA_TIPI: [TimeKind, string][] = [['fixed', tt('Esatta')], ['window', tt('Una finestra')], ['indicative', tt('Indicativa')], ['unspecified', tt('Non lo so')]]

const Errore = ({ children }: { children: string }) => (
  <span className="fa-help bad" role="alert">
    <Sv name="err" size={16} />
    {children}
  </span>
)

interface Props {
  trip: Trip
  booking?: Booking
  open: boolean
  onClose: () => void
}

export function PrenotazioneSheet({ trip, booking: b, open, onClose }: Props) {
  const [procediConflitto, nodoConflitto] = useConflitto(trip, 'bookings', b?.id)
  const tr = useTrips()
  const me = useMe(trip)
  const tz = trip.timezone
  const all = trip.travelers.map((p) => p.id)
  const tipi: BookingType[] = b && !BOOKING_NEW_TYPES.includes(b.type) ? [b.type, ...BOOKING_NEW_TYPES] : BOOKING_NEW_TYPES
  const [type, setType] = useState<BookingType>(b?.type ?? 'restaurant')
  const [title, setTitle] = useState(b?.title ?? '')
  const [place, setPlace] = useState(b?.place ?? '')
  const [detail, setDetail] = useState(b?.detail ?? '')
  const [party, setParty] = useState(b?.partySize ? String(b.partySize) : '')
  const [date, setDate] = useState(b?.validFrom ? dateInZone(b.validFrom, tz) : '')
  const [time, setTime] = useState(b ? oraPrenotazione(b, tz) : '')
  const [until, setUntil] = useState(b?.validTo ? dateInZone(b.validTo, tz) : '')
  const [code, setCode] = useState(b?.code ?? '')
  const [url, setUrl] = useState(b?.url ?? '')
  // il costo è sempre totale: una voce salvata «a persona» si apre già moltiplicata per le persone
  const [cost, setCost] = useState(() => amountToText(costoTotale(b?.cost, b?.scope ?? 'total', b?.forTravelers?.length ? b.forTravelers.length : all.length)))
  const [currency, setCurrency] = useState(b?.currency ?? trip.localCurrency ?? trip.baseCurrency)
  const scope = 'total' as const
  const [who, setWho] = useState<string[]>(b?.forTravelers?.length ? b.forTravelers : all)
  // file: quelli salvati che restano, quelli nuovi da caricare; il limite è 2 (5 con il premium)
  const [salvati, setSalvati] = useState<string[]>(() => (b ? fileDellaPrenotazione(b) : []))
  const [nuovi, setNuovi] = useState<File[]>([])
  const premium = usePremium()
  const limite = limiteFile(premium)
  const [limiteRaggiunto, setLimiteRaggiunto] = useState(false)
  const [offline, setOffline] = useState(b?.keepOffline ?? true)
  const [notes, setNotes] = useState(b?.notes ?? '')
  const [status, setStatus] = useState<BookingStatus>(b?.status ?? 'confirmed')
  const [timeKind, setTimeKind] = useState<TimeKind>(b?.timeKind ?? (b?.validFrom && oraPrenotazione(b, tz) ? 'fixed' : 'unspecified'))
  const [ask, confirmNode] = useConferma()
  const [provider, setProvider] = useState(b?.provider ?? '')
  const [contact, setContact] = useState(b?.contact ?? '')
  const [policy, setPolicy] = useState(b?.cancellationPolicy ?? '')
  const richiedeTappa = !!trip.bookingLinks // senza la migrazione 0031 la tappa non c'è
  const [tappa, setTappa] = useState<string>(b ? (tappeDi(trip, b.id)[0] ?? '') : '')
  // con una tappa il giorno è quello della tappa: il campo «Data» non c'è
  const dataTappa = tappa ? (giornoDellaTappa(trip, tappa)?.date ?? '') : ''
  const giorno = dataTappa || date
  // «＋ Nuova tappa…» (proposta A): un foglio sopra questo; la prenotazione resta aperta sotto, con tutto quello già scritto
  const [nuova, setNuova] = useState<{ dayId: string; title: string; time: string; error?: string } | null>(null)
  const [creando, setCreando] = useState(false)
  function apriNuovaTappa() {
    const d = trip.days.find((x) => x.date === giorno) ?? trip.days.find((x) => x.date >= tripToday(trip)) ?? trip.days[0]
    setNuova({ dayId: d?.id ?? '', title, time })
  }
  async function creaTappa() {
    if (!nuova) return
    if (!nuova.title.trim()) return setNuova({ ...nuova, error: tt('Scrivi il titolo della tappa.') })
    if (!nuova.dayId) return setNuova({ ...nuova, error: tt('Scegli il giorno della tappa.') })
    setCreando(true)
    const id = crypto.randomUUID()
    const m = await tr.createItem(trip.id, nuova.dayId, { title: nuova.title.trim(), kind: type === 'restaurant' ? 'meal' : 'visit', startTime: nuova.time, endTime: '', notes: '', placeId: null }, id)
    setCreando(false)
    if (m) return setNuova({ ...nuova, error: m })
    const d = trip.days.find((x) => x.id === nuova.dayId)?.date
    setTappa(id)
    if (d && until && until < d) setUntil(d)
    setErrors({ ...errors, tappa: undefined })
    setNuova(null)
    showToast(tt('Tappa creata e collegata'))
  }
  const scelte = tappePerScelta(trip, date, place)
  const [errors, setErrors] = useState<{ title?: string; when?: string; url?: string; cost?: string; paidBy?: string; party?: string; file?: string; tappa?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  const people = who.length === 0 ? all : who
  const pag = usePagamentoVoce({ trip, voce: b, meId: me?.id, people, totale: totaleVoce(cost, scope, people.length), currency })

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault()
    const err: typeof errors = {}
    if (!title.trim()) err.title = tt('Scrivi un titolo, per esempio «Cena a Gion Karyo».')
    if (time && !giorno) err.when = tt('Con l’ora serve anche la data.')
    else if (until && giorno && until < giorno) err.when = tt('La fine non può essere prima dell’inizio.')
    if (url.trim() && !safeUrl(url)) err.url = tt('Il link non è valido: scrivi un indirizzo che inizia con https://')
    const amount = parseAmount(cost)
    if (cost.trim() && amount === null) err.cost = tt('Il costo non è chiaro: scrivi per esempio 45,00.')
    const pc = amount ? pag.controlla() : null
    if (pc) Object.assign(err, pc)
    const n = party.trim() ? Number(party) : null
    if (n !== null && (!Number.isInteger(n) || n < 1)) err.party = tt('Scrivi un numero di persone, per esempio 4.')
    const fileErr = nuovi.map(checkFile).find(Boolean)
    if (fileErr) err.file = fileErr
    if (richiedeTappa && !tappa) err.tappa = tt('Scegli la tappa a cui appartiene: la prenotazione sta sempre in una tappa.')
    setErrors(err)
    if (Object.values(err).some(Boolean) || pc === false) return
    const v = pag.valori()
    const input: BookingInput = {
      type, title, code, url, validFrom: giorno, validTo: until, keepOffline: offline, notes,
      cost: amount, currency, scope, payerIds: amount !== null ? v.payerIds : [], newFiles: nuovi, removedPaths: b ? fileDellaPrenotazione(b).filter((p) => !salvati.includes(p)) : [],
      time: giorno ? time : '', place, detail, partySize: n,
      ...(amount
        ? { paidBy: v.paidBy, payerAmounts: v.payerAmounts, splitMode: v.splitMode, splitShares: v.splitShares }
        : { paidBy: b?.paidBy ?? undefined }),
      forTravelers: all.every((id) => people.includes(id)) ? [] : people,
      status, provider, contact, timeKind: time ? timeKind : 'unspecified', cancellationPolicy: policy, participants: all.every((id) => people.includes(id)) ? [] : people,
      ...(richiedeTappa ? { itemIds: [tappa] } : {}),
    }
    // DAY-020, BR-39: solo con ora prestabilita e solo su conferma si propone di vincolare l'orario della tappa
    let vincola = false
    const tp = tappa ? trip.days.flatMap((d) => d.items).find((i) => i.id === tappa) : undefined
    if (schema.timeLock && tp && time && timeKind === 'fixed' && tp.timeLock !== 'locked') {
      vincola = await ask({ title: tt('Vincolare l’orario della tappa?'), message: tt('«{title}» {v1}. Vincolandola resta alle {time}, la prenotazione è a ora fissa. L’orario cambia solo se confermi.', { title: tp.title, v1: tp.time ? tt('è alle {time}', { time: tp.time }) : tt('non ha un orario'), time }), confirm: tt('Vincola alle {time}', { time }), cancel: tt('No, lascia flessibile'), destructive: false })
    }
    if (!(await procediConflitto())) return
    setBusy(true)
    const message = b ? await tr.updateBooking(trip.id, b, input) : await tr.createBooking(trip.id, input)
    if (!message && vincola && tp) {
      const m2 = tp.time === time ? null : await tr.updateItem(tp.id, { title: tp.title, kind: tp.kind, startTime: time, endTime: tp.endTime ?? '', notes: tp.note ?? '', placeId: tp.placeId ?? null })
      if (!m2) await tr.setItemLock(tp.id, 'locked', 'booking')
    }
    setBusy(false)
    if (message) return setErrors({ form: message })
    showToast(b ? tt('Prenotazione aggiornata') : tt('Prenotazione salvata'))
    onClose()
  }

  const altri = compilati([contact, policy])
  const [piuGiorni, setPiuGiorni] = useState(!!until)
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <Foglio
      open={open}
      full
      title={b ? tt('Modifica prenotazione') : tt('Nuova prenotazione')}
      onClose={onClose}
      footer={
        <Pulsante type="submit" form="prenotazione-form" isLoading={busy}>
          {b ? tt('Salva le modifiche') : tt('Salva la prenotazione')}
        </Pulsante>
      }
    >
      <form id="prenotazione-form" className="frm grp" onSubmit={submit} noValidate>
        <Gruppo titolo={tt('Che cosa')}>
          <Riquadri<BookingType> label={tt('Tipo')} cols={3} value={type} onChange={(x) => x && setType(x)} options={tipi.map((x) => ({ value: x, label: TIPO_BREVE[x] ?? BOOKING_LABEL[x], glifo: TIPO_GLIFO[x] }))} />
          <Campo label={tt('Titolo')} value={title} onChange={setTitle} placeholder={tt('es. Cena al ristorante')} error={errors.title} />
          <div className="fa-2c">
            <Campo label={tt('Luogo')} icon="pin" value={place} onChange={setPlace} placeholder={tt('Città')} />
            <Campo label={tt('Dettaglio')} value={detail} onChange={setDetail} placeholder={tt('es. Tavolo 6')} maxLength={40} />
          </div>
          <Contatore label={tt('Persone')} hint={tt('Quante persone sono nella prenotazione')} value={party.trim() && Number.isFinite(Number(party)) ? Number(party) : null} onChange={(n) => (setParty(n === null ? '' : String(n)), setErrors({ ...errors, party: undefined }))} vuoto />
          {errors.party ? <Errore>{errors.party}</Errore> : null}
          <Riquadri<BookingStatus>
            label={tt('Stato')}
            cols={3}
            value={status}
            onChange={(x) => x && setStatus(x)}
            options={[
              { value: 'to_confirm', label: STATO_LABEL.to_confirm, icona: 'clock' },
              { value: 'confirmed', label: STATO_LABEL.confirmed, icona: 'check' },
              { value: 'cancelled', label: STATO_LABEL.cancelled, icona: 'close' },
            ]}
          />
        </Gruppo>
        <Gruppo titolo={tt('Quando')}>
          {richiedeTappa ? (
            <div className="fa-fld">
              <label htmlFor="pr-tappa">{tt('Tappa')}</label>
              <span className="fa-in">
                <select id="pr-tappa" value={tappa} onChange={(e) => { const id = e.currentTarget.value; if (id === NUOVA) return apriNuovaTappa(); const d = id ? giornoDellaTappa(trip, id)?.date : undefined; setTappa(id); if (d && until && until < d) setUntil(d); setErrors({ ...errors, tappa: undefined }) }} aria-invalid={!!errors.tappa}>
                  <option value="">{tt('Scegli una tappa…')}</option>
                  {scelte.map((t) => (
                    <option key={t.itemId} value={t.itemId}>{`${formatShort(t.date)}${t.time ? ` ${t.time}` : ''} · ${t.title}${t.stessoGiorno ? tt(' (stesso giorno)') : ''}`}</option>
                  ))}
                  {soloLettura(trip) ? null : <option value={NUOVA}>{tt('＋ Nuova tappa…')}</option>}
                </select>
              </span>
              {errors.tappa ? <Errore>{errors.tappa}</Errore> : <span className="fa-help">{scelte.length === 0 ? tt('Non ci sono ancora tappe: scegli «Nuova tappa» per crearla da qui.') : tt('Le prime sono le tappe dello stesso giorno o luogo. Non c’è? Scegli «Nuova tappa».')}</span>}
            </div>
          ) : null}
          {dataTappa ? (
            <Campo label={tt('Ora')} type="time" icon="clock" value={time} onChange={setTime} hint={tt('Il giorno è quello della tappa: {data}.', { data: formatShort(dataTappa) })} />
          ) : (
            <div className="fa-2c dt">
              <Campo label={tt('Data')} type="date" icon="cal" value={date} onChange={(v) => (setDate(v), until && until < v ? setUntil(v) : null)} />
              <Campo label={tt('Ora')} type="time" icon="clock" value={time} onChange={setTime} />
            </div>
          )}
          {time ? (
            <div className="fa-fld" role="group" aria-label={tt('L’ora è')}>
              {tt('L’ora è')}
              <div className="fa-chips wrap">
                {ORA_TIPI.map(([x, l]) => (
                  <Chip key={x} on={timeKind === x} onPress={() => setTimeKind(x)}>{l}</Chip>
                ))}
              </div>
            </div>
          ) : null}
          <Interruttore label={tt('Dura più giorni')} hint={piuGiorni ? tt('Scegli il giorno in cui finisce.') : tt('Per un pass o un noleggio di più giorni.')} isSelected={piuGiorni} onChange={(v) => (setPiuGiorni(v), v ? null : setUntil(''))} />
          {piuGiorni ? <Campo label={tt('Fino al')} type="date" icon="cal" value={until} onChange={setUntil} min={giorno || undefined} /> : null}
          {errors.when ? <Errore>{errors.when}</Errore> : null}
        </Gruppo>
        <Gruppo titolo={tt('Costo')}>
          <PerChi trip={trip} meId={me?.id} value={people} onChange={setWho} />
          <CampoCosto trip={trip} label={tt('Costo')} cost={cost} currency={currency} onChange={(c, v) => (setCost(c), setCurrency(v))} error={errors.cost} />
          {cost.trim() ? (
            pag.vista(errors.paidBy)
          ) : (
            <span className="fa-help">{tt('Con un costo compare «Pagato da».')}</span>
          )}
        </Gruppo>
        <Gruppo titolo={tt('Riferimenti')}>
          <Campo label={tt('Fornitore')} value={provider} onChange={setProvider} placeholder={tt('Ristorante, sito o agenzia')} />
          <Campo label={tt('Codice di prenotazione')} value={code} onChange={(v) => setCode(v.toUpperCase())} autoComplete="off" placeholder={tt('es. 4K7QX2')} />
          <Campo label={tt('Link')} type="url" icon="link" value={url} onChange={setUrl} placeholder="https://…" error={errors.url} />
        </Gruppo>
        <Gruppo titolo={tt('Allegato')}>
          <div className="fa-fld">
            {tt('File')}
            {salvati.length + nuovi.length > 0 ? (
              <ul className="fa-filelista">
                {salvati.map((p) => (
                  <li key={p}>
                    <span className="n">{nomeDalPercorso(p)}</span>
                    <button type="button" className="fa-lnk" aria-label={tt('Rimuovi {nome}', { nome: nomeDalPercorso(p) })} onClick={() => setSalvati(salvati.filter((x) => x !== p))}>{tt('Rimuovi')}</button>
                  </li>
                ))}
                {nuovi.map((f, i) => (
                  <li key={`${f.name}-${i}`}>
                    <span className="n">{f.name}</span>
                    <button type="button" className="fa-lnk" aria-label={tt('Rimuovi {nome}', { nome: f.name })} onClick={() => setNuovi(nuovi.filter((_, j) => j !== i))}>{tt('Rimuovi')}</button>
                  </li>
                ))}
              </ul>
            ) : null}
            <input ref={fileRef} id="pr-file" type="file" accept="application/pdf,image/*" hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) { setNuovi([...nuovi, f]); setErrors({ ...errors, file: undefined }) } }} />
            <Pulsante color="secondary" iconLeading="file" onPress={() => (salvati.length + nuovi.length >= limite ? setLimiteRaggiunto(true) : fileRef.current?.click())}>
              {salvati.length + nuovi.length > 0 ? tt('Aggiungi un altro file') : tt('Allega PDF o immagine')}
            </Pulsante>
            {errors.file ? <Errore>{errors.file}</Errore> : <span className="fa-help">{tt('PDF o immagine, fino a 10 MB ciascuno. Fino a {n} file.', { n: limite })}</span>}
          </div>
          <Interruttore label={tt('Disponibile offline')} hint={tt('Il file resta sul telefono e si apre anche senza rete.')} isSelected={offline} onChange={setOffline} />
        </Gruppo>
        <Gruppo titolo={tt('Note')}>
          <Campo label={tt('Note sulla prenotazione')} hideLabel textarea value={notes} onChange={setNotes} placeholder={tt('es. Arrivare 15 minuti prima')} />
        </Gruppo>
        <AltriDettagli pieni={altri} contenuto={tt('Contatto, politica di cancellazione')}>
          <Campo label={tt('Contatto')} value={contact} onChange={setContact} placeholder={tt('Telefono o email')} />
          <Campo label={tt('Politica di cancellazione')} textarea value={policy} onChange={setPolicy} placeholder={tt('es. Gratis fino a 24 ore prima')} />
        </AltriDettagli>
        {errors.form ? <Errore>{errors.form}</Errore> : null}
      </form>
      {confirmNode}
      <ModalePremium open={limiteRaggiunto} onClose={() => setLimiteRaggiunto(false)} titolo={tt('Hai raggiunto il limite di {n} file', { n: limite })}>
        {premium ? tt('Una prenotazione può avere al massimo {n} file. Toglierne uno per aggiungerne un altro.', { n: limite }) : tt('Senza premium una prenotazione può avere al massimo {n} file. Se ne vuoi di più serve l’account premium: ne puoi allegare fino a {max}.', { n: limite, max: MAX_FILE_PREMIUM })}
      </ModalePremium>
      {nuova ? (
        <Foglio
          open
          title={tt('Nuova tappa')}
          onClose={() => setNuova(null)}
          footer={
            <Pulsante isLoading={creando} onPress={() => void creaTappa()}>
              {tt('Crea la tappa e collegala')}
            </Pulsante>
          }
        >
          <div className="frm" style={{ display: 'grid', gap: 16 }}>
            <CampoScelta label={tt('Giorno della tappa')} value={nuova.dayId} onChange={(v) => setNuova({ ...nuova, dayId: v, error: undefined })} options={trip.days.map((d) => ({ value: d.id, label: `${formatShort(d.date)}${d.city ? ` · ${d.city}` : ''}` }))} />
            <Campo label={tt('Titolo della tappa')} value={nuova.title} onChange={(v) => setNuova({ ...nuova, title: v, error: undefined })} placeholder={tt('es. Cena al ristorante')} maxLength={80} />
            <Campo label={tt('Ora della tappa')} type="time" icon="clock" da00 value={nuova.time} onChange={(v) => setNuova({ ...nuova, time: v })} />
            {nuova.error ? <Errore>{nuova.error}</Errore> : <span className="fa-help">{tt('Giorno, titolo e ora vengono dalla prenotazione: cambiali se serve. Tornando indietro ritrovi la prenotazione come l’hai lasciata.')}</span>}
          </div>
        </Foglio>
      ) : null}
    {nodoConflitto}
    </Foglio>
  )
}
