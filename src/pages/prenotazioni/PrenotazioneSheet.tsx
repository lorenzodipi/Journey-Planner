// Foglio «Nuova prenotazione» / «Modifica prenotazione» (#40), a gruppi: Tappa (per prima: da lei arrivano tipo, luogo e giorno), Che cosa (titolo, dettaglio,
// persone, stato), Quando (ora, «Dura più giorni»), Costo, Fornitore e allegato, Altri dettagli (contatto, cancellazione).
import { tripToday } from '../../lib/today'
import { soloLettura } from '../../lib/ruolo'
import { TappaSheet } from '../giorno/TappaSheet'
import { useConflitto } from '../../faraway/useConflitto'
import { useRef, useState } from 'react'
import { checkFile, fileDellaPrenotazione, limiteFile, MAX_FILE_PREMIUM, nomeDalPercorso } from '../../lib/bookingFiles'
import { usePremium } from '../../lib/premium'
import { ModalePremium } from '../../faraway/ModalePremium'
import { dateInZone } from '../../lib/flights'
import { amountToText, parseAmount } from '../../lib/money'
import { oraPrenotazione, STATO_LABEL, tappeDi, giornoDellaTappa, tappePerScelta, tipoDallaTappa, cittaDellaTappa } from '../../lib/prenotazioni'
import { safeUrl, type BookingInput } from '../../lib/planningData'
import { useMe } from '../../state/me'
import { compilati, costoTotale } from '../../lib/moduli'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import { schema } from '../../lib/schema'
import { perChiIniziale } from '../../lib/presenti'
import type { Booking, Day, BookingStatus, BookingType, TimeKind, Trip } from '../../types'
import { formatShort } from '../../lib/dates'
import { Campo, Chip, Interruttore, Pulsante } from '../../faraway/base'
import { CampoCategoria, iconaDaSalvare, sceltaCategoria, type SceltaCategoria } from '../../faraway/CampoCategoria'
import { categoriaPrenotazione, catKey } from '../../lib/ricevuta'
import { CampoCerca } from '../../faraway/CampoCerca'
import { CampoCosto } from '../../faraway/CampoImporto'
import { AltriDettagli, Contatore, Gruppo, PerChi, Riquadri } from '../../faraway/Moduli'
import { totaleVoce, usePagamentoVoce } from '../spese/pagamentoVoce'
import { Foglio, useConferma } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { t as tt } from '../../i18n'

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
  const [title, setTitle] = useState(b?.title ?? '')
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
  const [who, setWho] = useState<string[]>(() => perChiIniziale(trip.travelers, b?.forTravelers, !!b))
  // file: quelli salvati che restano, quelli nuovi da caricare; il limite è 2 (5 con il premium)
  const [salvati, setSalvati] = useState<string[]>(() => (b ? fileDellaPrenotazione(b) : []))
  const [nuovi, setNuovi] = useState<File[]>([])
  const premium = usePremium()
  const limite = limiteFile(premium)
  const [limiteRaggiunto, setLimiteRaggiunto] = useState(false)
  const [soloPremium, setSoloPremium] = useState(false)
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
  // «＋ Nuova tappa…» (proposta A): il foglio «Aggiungi tappa» del giorno (stesso luogo, stesse regole), sopra questo;
  // la prenotazione resta aperta sotto, con tutto quello già scritto
  const [nuova, setNuova] = useState<string | null>(null)
  function apriNuovaTappa() {
    const d = trip.days.find((x) => x.date === giorno) ?? trip.days.find((x) => x.date >= tripToday(trip)) ?? trip.days[0]
    if (d) setNuova(d.id)
  }
  function tappaCreata(id: string) {
    setTappa(id)
    setErrors({ ...errors, tappa: undefined })
    showToast(tt('Tappa creata e collegata'))
  }
  const scelte = tappePerScelta(trip, date, '')
  const voci = scelte.map((x) => ({ id: x.itemId, label: x.title, detail: `${formatShort(x.date)}${x.time ? ` ${x.time}` : ''}${x.city ? ` · ${x.city}` : ''}`, altro: `${x.city} ${x.date}` }))
  // il tipo e il luogo arrivano dalla tappa; aprendo una prenotazione senza cambiare tappa restano quelli salvati
  const tappaIniziale = b ? (tappeDi(trip, b.id)[0] ?? '') : ''
  const type: BookingType = b && (!tappa || tappa === tappaIniziale) ? b.type : tappa ? tipoDallaTappa(trip, tappa) : 'other'
  const place = b && tappa === tappaIniziale && b.place ? b.place : tappa ? cittaDellaTappa(trip, tappa) : ''
  // categoria di spesa: finché non la si tocca segue la tappa, come prima; scelta a mano resta quella
  const [catMia, setCatMia] = useState<SceltaCategoria | null>(() => (b?.category ? sceltaCategoria(b.category) : null))
  const tappaDiProva = trip.bookingLinks && tappa ? { ...trip, bookingLinks: [{ bookingId: 'x', itemId: tappa }] } : { ...trip, bookingLinks: [] }
  const catAuto = categoriaPrenotazione(tappaDiProva, { id: 'x', type })
  const cat = catMia ?? sceltaCategoria(catAuto)
  const catDaSalvare = () => {
    if (!catMia) return {}
    const label = catMia.label.trim()
    if (b?.category && catKey(b.category) === catKey(label)) return {}
    // vuota, o la stessa che darebbe la tappa: resta (o torna) automatica
    if (!label || catKey(label) === catKey(catAuto)) return b?.category ? { category: null } : {}
    const icon = iconaDaSalvare(trip, catMia)
    return { category: { label, ...(icon ? { icon } : {}) } }
  }
  const [errors, setErrors] = useState<{ title?: string; when?: string; url?: string; cost?: string; paidBy?: string; party?: string; file?: string; tappa?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)
  // senza un importo maggiore di zero non si mostra niente del costo (per chi, chi ha pagato, come dividere): confonderebbe
  const haCosto = (parseAmount(cost) ?? 0) > 0
  const people = who.length === 0 ? all : who
  const pag = usePagamentoVoce({ trip, voce: b, meId: me?.id, people, totale: totaleVoce(cost, scope, people.length), currency })

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault()
    const err: typeof errors = {}
    if (!title.trim()) err.title = tt('Scrivi un titolo, per esempio «Cena al ristorante».')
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
      ...catDaSalvare(),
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
        {richiedeTappa ? (
          <Gruppo titolo={tt('A quale tappa appartiene')}>
            <CampoCerca
              label={tt('Tappa')}
              value={tappa}
              voci={voci}
              tutteAlTocco
              icon="search"
              placeholder={tt('Scrivi il nome della tappa')}
              error={errors.tappa}
              hint={voci.length === 0 ? tt('Non ci sono ancora tappe: creane una da qui.') : tt('Tocca per vedere tutte le tappe, o scrivi per cercare. Il tipo e il giorno arrivano da lei.')}
              onChange={(id) => {
                setTappa(id)
                const d = id ? giornoDellaTappa(trip, id)?.date : undefined
                if (d && until && until < d) setUntil(d)
                setErrors({ ...errors, tappa: undefined })
              }}
            />
            {soloLettura(trip) ? null : (
              <Pulsante size="sm" color="tertiary" iconLeading="plus" onPress={apriNuovaTappa}>
                {tt('Nuova tappa')}
              </Pulsante>
            )}
          </Gruppo>
        ) : null}
        <Gruppo titolo={tt('Che cosa')}>
          <Campo label={tt('Titolo')} value={title} onChange={setTitle} placeholder={tt('es. Cena al ristorante')} error={errors.title} />
          <Campo label={tt('Dettaglio')} value={detail} onChange={setDetail} placeholder={tt('es. Tavolo 6')} maxLength={40} />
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
          <CampoCategoria trip={trip} value={cat} onChange={setCatMia} aiuto={catMia || !tappa ? undefined : tt('Arriva dalla tappa: puoi cambiarla.')} />
        </Gruppo>
        <Gruppo titolo={tt('Quando')}>
          {/* il giorno è sempre quello della tappa: niente campo «Data» (senza la migrazione 0031 resta, non c'è la tappa) */}
          {richiedeTappa ? (
            <>
              <div className="fa-2c dt">
                <Campo label={tt('Ora')} type="time" icon="clock" value={time} onChange={setTime} />
                <span aria-hidden="true" />
              </div>
              <span className="fa-help" style={{ marginTop: -8 }}>{dataTappa ? tt('Il giorno è quello della tappa: {data}.', { data: formatShort(dataTappa) }) : tt('Il giorno arriva dalla tappa che scegli.')}</span>
            </>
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
          <CampoCosto trip={trip} label={tt('Costo')} cost={cost} currency={currency} onChange={(c, v) => (setCost(c), setCurrency(v))} error={errors.cost} />
          {haCosto ? <PerChi trip={trip} meId={me?.id} value={people} onChange={setWho} /> : null}
          {haCosto ? pag.vista(errors.paidBy) : null}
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
          <Interruttore label={tt('Disponibile offline')} hint={premium ? tt('Il file resta sul telefono e si apre anche senza rete.') : tt('Solo con il premium.')} isSelected={premium && offline} onChange={(v) => (premium ? setOffline(v) : setSoloPremium(true))} />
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
      <ModalePremium open={soloPremium} onClose={() => setSoloPremium(false)} titolo={tt('Serve il premium')}>
        {tt('I file sul telefono, da aprire anche senza rete, sono solo per chi ha il premium.')}
      </ModalePremium>
      <ModalePremium open={limiteRaggiunto} onClose={() => setLimiteRaggiunto(false)} titolo={tt('Hai raggiunto il limite di {n} file', { n: limite })}>
        {premium ? tt('Una prenotazione può avere al massimo {n} file. Toglierne uno per aggiungerne un altro.', { n: limite }) : tt('Senza premium una prenotazione può avere al massimo {n} file. Se ne vuoi di più serve l’account premium: ne puoi allegare fino a {max}.', { n: limite, max: MAX_FILE_PREMIUM })}
      </ModalePremium>
      {nuova && trip.days.some((d) => d.id === nuova) ? (
        <TappaSheet trip={trip} day={trip.days.find((d) => d.id === nuova) as Day} dayNumber={1} sceltaGiorno oraIniziale={time} open onClose={() => setNuova(null)} onCreata={tappaCreata} />
      ) : null}
    {nodoConflitto}
    </Foglio>
  )
}
