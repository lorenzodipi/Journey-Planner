// Foglio «Nuovo viaggio» e «Modifica viaggio» (mock Fa-13, #35): da dove parti, dove vai (più paesi con date e cambio),
// quando, budget, chi viene. «Elimina viaggio» solo in modifica e solo per chi organizza.
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { useAuth } from '../../lib/auth'
import { budgetDi } from '../../lib/budgetPersona'
import { countryByCode, countryByName, themeForCountry } from '../../lib/countries'
import { currencyName, parseAmount, parseRate } from '../../lib/money'
import { fetchFxRate } from '../../lib/moneyApi'
import { formatShort } from '../../lib/dates'
import { fieldText } from '../../lib/fx'
import { paesePrincipale, validaPaesi } from '../../lib/paesi'
import { TRAVELER_COLORS, nameFromEmail, validateTrip } from '../../lib/tripForm'
import type { TripInput, TripPeople } from '../../lib/tripApi'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import { impattoDate } from '../../lib/gestioneViaggio'
import type { MezzoViaggio, Trip, TripCountry } from '../../types'

/** Soglie per andare a piedi, in minuti (0 = mai). */
const SOGLIE: [number, string][] = [[5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min'], [0, tt('Mai')]]
import { Avatar, Avatars, Banner, Campo, Chip, Info, Pulsante, PulsanteIcona } from '../../faraway/base'
import { CampoPaese } from '../../faraway/CampoPaese'
import { CampoValuta } from '../../faraway/CampoValuta'
import { Riquadri } from '../../faraway/Moduli'
import { mezzoSuggerito, SOGLIA_PIEDI_MIN } from '../../lib/spostamenti'
import { Foglio, useConferma } from '../../faraway/Foglio'
import { useConfermaCentrata } from '../../faraway/Modale'
import { showAvviso } from '../../state/avviso'
import { Sv } from '../../faraway/icons'
import { initials } from '../../state/me'
import { discoDi, giaNelViaggio, type Amico } from '../../lib/amici'
import { Persona, SceltaAmici } from '../../faraway/SceltaAmici'
import { useInCorso } from '../../faraway/Attesa'
import { LOCALE, t as tt } from '../../i18n'

type Fonte = 'salvato' | 'oggi' | 'mano' | 'errore' | 'attesa'
interface Bozza {
  id: string
  country: string
  name: string
  currency: string
  timezone: string
  startDate: string
  endDate: string
  /** «1 € = N valuta locale» come testo del campo */
  rate: string
  fonte: Fonte
  quando: boolean
  cambio: boolean
  error?: string
}

const nomeValuta = (c: string) => {
  const n = currencyName(c)
  return n ? `${n.charAt(0).toUpperCase()}${n.slice(1)} · ${c}` : c
}
const symbolOf = (cur: string) => {
  try {
    return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? cur
  } catch {
    return cur
  }
}
/** Intervallo breve: «22 nov – 9 dic», o «21 – 22 nov» nello stesso mese. */
function intervallo(a: string, b: string): string {
  if (!a || !b) return tt('Scegli le date')
  if (a === b) return formatShort(a)
  const [da, ma] = formatShort(a).split(' ')
  const [db, mb] = formatShort(b).split(' ')
  return ma === mb ? `${da} – ${db} ${mb}` : `${da} ${ma} – ${db} ${mb}`
}
/** Dal cambio salvato (unità di valuta di casa per 1 di valuta locale) al testo «1 € = N locale». */
const rateText = (fx: number | undefined) => (fx && fx > 0 ? fieldText(1 / fx) : '')

function daPaese(c: TripCountry, fonte: Fonte): Bozza {
  return { id: c.id, country: c.country, name: c.name, currency: c.currency, timezone: c.timezone, startDate: c.startDate, endDate: c.endDate, rate: rateText(c.fxRate), fonte, quando: false, cambio: false }
}

interface Props {
  /** Presente in modifica. */
  trip?: Trip
  open: boolean
  onClose: () => void
  onDone?: (id?: string) => void
}

export function ViaggioSheet({ trip, open, onClose, onDone }: Props) {
  const t = useTrips()
  const auth = useAuth()
  const [, navigate] = useLocation()
  const [ask, confirmNode] = useConferma()
  const [askCentro, confermaCentro] = useConfermaCentrata()
  const editing = Boolean(trip)
  const ownEmail = auth.session?.user.email ?? undefined
  const meta = auth.session?.user.user_metadata as { full_name?: string; name?: string } | undefined

  const [title, setTitle] = useState(trip?.title ?? '')
  const [origin, setOrigin] = useState(trip?.originCountry ?? '')
  const [home, setHome] = useState(trip?.baseCurrency ?? 'EUR')
  const [startDate, setStartDate] = useState(trip?.startDate ?? '')
  const [endDate, setEndDate] = useState(trip?.endDate ?? '')
  const mioPrima = trip ? budgetDi(trip, trip.myTravelerId) : undefined
  const [budget, setBudget] = useState(mioPrima ? String(mioPrima).replace('.', ',') : '')
  const [paesi, setPaesi] = useState<Bozza[]>(() => {
    // nuovo viaggio: c'è già la card della prima nazione (un viaggio va sempre da qualche parte)
    if (!trip) return [{ id: 'nuovo-primo', country: '', name: '', currency: '', timezone: '', startDate: '', endDate: '', rate: '', fonte: 'attesa', quando: true, cambio: false }]
    const base = trip.countries && trip.countries.length > 0 ? trip.countries : [{ id: 'unico', country: countryByName(trip.destination)?.code ?? '', name: trip.destination, currency: trip.localCurrency ?? '', timezone: trip.timezone, startDate: trip.startDate, endDate: trip.endDate, fxRate: trip.fxRate, position: 0 }]
    return base.map((c) => daPaese(c, 'salvato'))
  })
  const [selfName, setSelfName] = useState(auth.profileName || meta?.full_name || meta?.name || (ownEmail ? nameFromEmail(ownEmail) : auth.status === 'demo' ? tt('Tu') : ''))
  // amici da invitare: con un viaggio nuovo partono quando si crea, in modifica subito
  const [others, setOthers] = useState<Amico[]>([])
  const [scelta, setScelta] = useState<Amico[] | null>(null)
  const [erroreScelta, setErroreScelta] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dateError, setDateError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // spostamenti tra le tappe (0045): senza scelta si propone il mezzo suggerito (auto in Islanda, con un noleggio…)
  const [mezzo, setMezzo] = useState<MezzoViaggio | ''>(trip?.moveMode ?? '')
  const [soglia, setSoglia] = useState<number>(trip?.walkMaxMin ?? SOGLIA_PIEDI_MIN)
  const suggerito = mezzoSuggerito({
    destination: paesi[0]?.name ?? trip?.destination ?? '',
    countries: paesi.map((p, i) => ({ id: p.id, country: p.country, name: p.name, currency: p.currency, timezone: p.timezone, startDate: p.startDate, endDate: p.endDate, position: i })),
    bookings: trip?.bookings ?? [],
    transports: trip?.transports ?? [],
  })
  /** Il mezzo mostrato: quello scelto, altrimenti il suggerito, altrimenti «Con i mezzi» (come prima della 0045). */
  const mezzoScelto: MezzoViaggio = mezzo || suggerito?.mezzo || 'transit'
  const nextId = useRef(0)

  const dateOk = !startDate || !endDate || endDate >= startDate
  const persone = trip ? trip.travelers.map((p, i) => ({ initials: initials(p.name), n: i + 1 })) : [{ initials: initials(selfName || '?'), n: 1 }, ...others.map((o, i) => ({ initials: initials(o.nome), n: i + 2 }))]

  // il tasso si legge da solo (BCE, poi ripiego), ma solo se non è già salvato o scritto a mano
  useEffect(() => {
    let alive = true
    for (const p of paesi) {
      if (p.fonte !== 'attesa' || !p.currency || p.currency === home) continue
      fetchFxRate(p.currency, home)
        .then((r) => alive && setPaesi((cur) => cur.map((x) => (x.id === p.id && x.fonte === 'attesa' ? { ...x, rate: fieldText(1 / r), fonte: 'oggi' } : x))))
        .catch(() => alive && setPaesi((cur) => cur.map((x) => (x.id === p.id && x.fonte === 'attesa' ? { ...x, fonte: 'errore' } : x))))
    }
    return () => {
      alive = false
    }
  }, [paesi.map((p) => `${p.id}:${p.currency}:${p.fonte}`).join('|'), home]) // eslint-disable-line react-hooks/exhaustive-deps

  function setPaese(id: string, patch: Partial<Bozza>) {
    setPaesi((cur) => cur.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }
  function scegliPaese(id: string, name: string) {
    const c = countryByName(name)
    if (!c) return setPaese(id, { name, country: '' })
    // la valuta e il fuso si propongono dal paese; il cambio si rilegge se la valuta è diversa da quella di casa
    setPaese(id, { name: c.name, country: c.code, currency: c.currency, timezone: c.timezone, rate: '', fonte: c.currency === home ? 'salvato' : 'attesa' })
  }
  function aggiungiPaese() {
    const last = paesi[paesi.length - 1]
    const start = last?.endDate || startDate
    setPaesi([...paesi, { id: `nuovo-${nextId.current++}`, country: '', name: '', currency: '', timezone: '', startDate: start && endDate && start > endDate ? endDate : start, endDate: endDate, rate: '', fonte: 'attesa', quando: true, cambio: false }])
  }
  function cambiaCasa(code: string) {
    setOrigin(code)
    const c = countryByCode(code)
    if (c) {
      setHome(c.currency)
      setPaesi((cur) => cur.map((p) => (p.fonte === 'mano' ? p : { ...p, rate: '', fonte: p.currency === c.currency ? 'salvato' : 'attesa' })))
    }
  }
  // cambiando le date del viaggio, i paesi appena aggiunti (con le stesse date) le seguono
  function cambiaDate(s: string, e: string) {
    setStartDate(s)
    setEndDate(e)
    setDateError(null)
    setPaesi((cur) => (cur.length === 1 && (!cur[0].startDate || cur[0].startDate === startDate) && (!cur[0].endDate || cur[0].endDate === endDate) ? [{ ...cur[0], startDate: s, endDate: e }] : cur))
  }

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault()
    setError(null)
    if (!dateOk) return setDateError(tt('La fine è prima dell\'inizio. Scegli una data dopo il {v0}.', { v0: formatShort(startDate) }))
    let mioBudget: number | null | undefined
    if (budget.trim()) {
      const n = parseAmount(budget)
      if (n === null || n <= 0 || n >= 1e11) return setError(tt('Il budget è un importo maggiore di zero (esempio: 3000).'))
      if (n !== mioPrima) mioBudget = n
    } else if (mioPrima) mioBudget = null

    const list: TripCountry[] = paesi.map((p, i) => {
      const r = p.currency && p.currency !== home ? parseRate(p.rate) : null
      return { id: p.id, country: p.country, name: p.name.trim(), currency: p.currency, timezone: p.timezone, startDate: p.startDate, endDate: p.endDate, ...(r ? { fxRate: 1 / r } : {}), position: i }
    })
    const problem = validaPaesi(list, startDate, endDate)
    if (problem) {
      if (problem.index !== null) setPaesi((cur) => cur.map((p, i) => ({ ...p, error: i === problem.index ? problem.message : undefined })))
      else setError(problem.message)
      return
    }
    const mancano = list.find((c) => c.currency && c.currency !== home && !c.fxRate)
    if (mancano) {
      setPaesi((cur) => cur.map((p) => (p.id === mancano.id ? { ...p, cambio: true, error: tt('Manca il cambio di {currency}: scrivi quante {currency} valgono 1 {v1}.', { currency: mancano.currency, v1: symbolOf(home) }) } : p)))
      return
    }
    setPaesi((cur) => cur.map((p) => ({ ...p, error: undefined })))

    const principale = paesePrincipale({ destination: '', timezone: '', center: { lat: 0, lng: 0 }, startDate, endDate, countries: list })
    const paeseInfo = countryByCode(principale.country)
    const altri: Record<string, number> = { ...(trip?.fxRates ?? {}) }
    for (const c of list) if (c.id !== principale.id && c.currency && c.currency !== home && c.fxRate) altri[c.currency] = c.fxRate
    const origine = countryByCode(origin)
    const input: TripInput = {
      title: title.trim() || principale.name,
      destination: principale.name,
      startDate,
      endDate,
      timezone: principale.timezone,
      theme: paeseInfo ? themeForCountry(paeseInfo.code) : (trip?.theme ?? 'default'),
      baseCurrency: home,
      localCurrency: principale.currency && principale.currency !== home ? principale.currency : '',
      center: paeseInfo?.center ?? trip?.center ?? { lat: 41.9028, lng: 12.4964 },
      ...(mioBudget !== undefined ? { mioBudget } : {}),
      ...(origine ? { originCountry: origine.code, originTimezone: origine.timezone } : trip?.originCountry ? { originCountry: null, originTimezone: null } : {}),
      countries: list,
      fxRate: principale.currency && principale.currency !== home ? (principale.fxRate ?? null) : null,
      fxRates: altri,
      // scritti solo se cambiano, così senza la migrazione 0045 il resto si salva lo stesso
      ...(mezzoScelto !== (trip?.moveMode ?? 'transit') || (trip?.moveMode === undefined && mezzo) ? { moveMode: mezzoScelto } : {}),
      ...(soglia !== (trip?.walkMaxMin ?? SOGLIA_PIEDI_MIN) ? { walkMaxMin: soglia } : {}),
    }
    const invalid = validateTrip(input)
    if (invalid) return setError(invalid)

    let people: TripPeople = { self: { name: '', color: TRAVELER_COLORS[0] }, others: [] }
    if (!editing) {
      if (!selfName.trim()) return setError(tt('Scrivi il tuo nome.'))
      people = { self: { name: selfName.trim(), color: TRAVELER_COLORS[0] }, others: others.map((o) => o.id) }
    }

    // TRIP-007: prima di cambiare le date, cosa cambia
    if (editing && trip && (trip.startDate !== startDate || trip.endDate !== endDate)) {
      const impatto = impattoDate(trip, startDate, endDate)
      if (impatto.length) {
        const ok = await ask({ title: tt('Cambiare le date?'), message: tt('{v0}. Niente viene eliminato: i giorni tolti tornano se rimetti le date.', { v0: impatto.join('. ') }), confirm: tt('Cambia le date'), cancel: tt('Non cambiare'), destructive: false })
        if (!ok) return
      }
    }
    setBusy(true)
    const message = editing && trip ? await t.updateTrip(trip.id, input) : await t.createTrip(input, people)
    setBusy(false)
    if (message) return setError(message)
    showToast(editing ? tt('Viaggio aggiornato') : tt('Viaggio creato'))
    onDone?.()
    onClose()
  }

  const [occ, faiOcc] = useInCorso()
  async function conferma() {
    if (!scelta) return
    if (editing && trip) {
      if (!scelta.length) return setErroreScelta(tt('Scegli almeno una persona.'))
      const message = await faiOcc('invita', () => t.invitaAmici(trip.id, scelta.map((a) => a.id)))
      if (message) return setErroreScelta(message)
      showToast(scelta.length === 1 ? tt('Invito inviato: la persona lo trova in Viaggi, in «Inviti ricevuti»') : tt('Inviti inviati: ognuno lo trova in Viaggi, in «Inviti ricevuti»'))
    } else setOthers(scelta)
    setScelta(null)
  }

  async function elimina() {
    if (!trip) return
    // azione definitiva: conferma al centro dello schermo, non dal basso
    const ok = await askCentro({
      title: tt('Eliminare «{title}»?', { title: trip.title }),
      message: tt('Tappe, luoghi, spese e documenti spariscono per tutti i viaggiatori. Non si può annullare.'),
      confirm: tt('Elimina il viaggio'),
      cancel: tt('Tieni il viaggio'),
    })
    if (!ok) return
    const titolo = trip.title
    const message = await faiOcc('elimina', () => t.deleteTrip(trip.id))
    if (message) return setError(message)
    onClose()
    // si torna a «Tutti i viaggi», mai dentro un altro viaggio scelto da noi
    navigate('/viaggi', { replace: true })
    showAvviso({ title: tt('Viaggio eliminato'), message: tt('«{titolo}» non c\'è più, per te e per chi viaggiava con te. Scegli un altro viaggio o creane uno nuovo.', { titolo }) })
  }

  const organizza = !trip || trip.myRole === undefined || trip.myRole === 'owner'
  const casaSym = symbolOf(home)

  return (
    <Foglio open={open} full title={editing ? tt('Modifica viaggio') : tt('Nuovo viaggio')} onClose={onClose}>
      <form id="viaggio-form" onSubmit={submit} noValidate className="fa-stack" style={{ gap: 'var(--gap-sezioni)' }}>
        {!dateOk ? (
          <Banner tone="cor" icon="err" title={tt('Controlla le date.')}>
            {tt('Il viaggio non può finire prima di cominciare.')}
          </Banner>
        ) : null}
        {error ? (
          <Banner tone="cor" icon="err">
            {error}
          </Banner>
        ) : null}

        <Campo label={tt('Nome del viaggio (facoltativo)')} value={title} onChange={setTitle} placeholder={tt('Se vuoto, la nazione principale')} maxLength={80} />

        <section className="fa-sez">
          <h2 className="fa-h3">{tt('Date del viaggio')}</h2>
          <div className="fa-2c">
            <Campo label={tt('Dal')} type="date" icon="cal" value={startDate} onChange={(v) => cambiaDate(v, endDate)} />
            <Campo label={tt('Al')} type="date" icon="cal" value={endDate} onChange={(v) => cambiaDate(startDate, v)} error={!dateOk ? (dateError ?? tt('La fine è prima dell\'inizio. Scegli una data dopo il {v0}.', { v0: formatShort(startDate) })) : undefined} />
          </div>
        </section>

        <section className="fa-sez">
          <h2 className="fa-h3">{tt('Da dove parti')}</h2>
          <CampoPaese label={tt('Nazione di partenza')} value={origin} onChange={cambiaCasa} />
          <CampoValuta label={tt('Valuta di casa')} value={home} onChange={setHome} hint={tt('Gli importi del viaggio si convertono in questa valuta.')} />
        </section>

        <section className="fa-sez">
          <h2 className="fa-h3">{tt('Dove vai')}</h2>
          {paesi.map((p, i) => {
            const stessa = !p.currency || p.currency === home
            const n = parseRate(p.rate)
            return (
              <div key={p.id} className="fa-card xl" style={{ display: 'grid', gap: 16, padding: 16 }}>
                {p.name && countryByName(p.name) ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    <span style={{ display: 'grid', placeItems: 'center', width: 44, height: 44, borderRadius: '50%', background: 'var(--azzurro-soft)', color: 'var(--azzurro-ink)' }}>
                      <Sv name="globe" size={22} />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="fa-b">{p.name}</div>
                      <div className="fa-m" style={{ color: 'var(--ink-muted)' }}>{p.currency ? nomeValuta(p.currency) : tt('Senza valuta')}</div>
                    </div>
                    {paesi.length > 1 ? (
                      <button type="button" className="fa-lnk" style={{ color: 'var(--danger)' }} onClick={() => setPaesi(paesi.filter((x) => x.id !== p.id))}>
                        {tt('Rimuovi')}
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {/* una select vera, con tutti i paesi: prima era un campo di testo con suggerimenti che sembrava una select */}
                    <CampoPaese label={tt('Nazione')} value={p.country} onChange={(code) => scegliPaese(p.id, countryByCode(code)?.name ?? '')}/>
                    {paesi.length > 1 ? (
                      <button type="button" className="fa-lnk" style={{ color: 'var(--danger)', justifySelf: 'start' }} onClick={() => setPaesi(paesi.filter((x) => x.id !== p.id))}>
                        {tt('Rimuovi')}
                      </button>
                    ) : null}
                  </div>
                )}
                {p.name && countryByName(p.name) ? (
                  <div style={{ display: 'grid', gap: 0, borderTop: '1px solid var(--hairline)', paddingTop: 8 }}>
                    <button type="button" aria-expanded={p.quando} onClick={() => setPaese(p.id, { quando: !p.quando })} className="fa-apri">
                      <span className="fa-m">{tt('Quando')}</span>
                      <span className="v">
                        <span className="fa-b">{intervallo(p.startDate, p.endDate)}{paesi.some((x, j) => j !== i && x.startDate <= p.endDate && x.endDate >= p.startDate && p.startDate === x.endDate) ? ' · scalo' : ''}</span>
                        <Sv name="chev" size={20} />
                      </span>
                    </button>
                    {p.quando ? (
                      <div className="fa-2c" style={{ margin: '8px 0 16px' }}>
                        <Campo label={tt('Dal')} type="date" icon="cal" value={p.startDate} onChange={(v) => setPaese(p.id, { startDate: v, endDate: p.endDate < v ? v : p.endDate })} min={startDate || undefined} max={endDate || undefined} />
                        <Campo label={tt('Al')} type="date" icon="cal" value={p.endDate} onChange={(v) => setPaese(p.id, { endDate: v })} min={p.startDate || undefined} max={endDate || undefined} />
                      </div>
                    ) : null}
                    {!stessa ? (
                      <>
                        <button type="button" aria-expanded={p.cambio} onClick={() => setPaese(p.id, { cambio: !p.cambio })} className="fa-apri">
                          <span className="fa-m">{tt('Cambio')}</span>
                          <span className="v">
                            <span className="fa-b" style={{ fontVariantNumeric: 'tabular-nums' }}>{n ? `1 ${casaSym} = ${p.rate} ${symbolOf(p.currency)}` : p.fonte === 'attesa' ? tt('Lo leggo…') : tt('Da scrivere')}</span>
                            <Sv name="chev" size={20} />
                          </span>
                        </button>
                        {p.cambio ? (
                          <div style={{ display: 'grid', gap: 8, margin: '8px 0' }}>
                            <Campo label={`1 ${casaSym} = ? ${p.currency}`} inputMode="decimal" value={p.rate} onChange={(v) => setPaese(p.id, { rate: v, fonte: 'mano' })} placeholder={tt('es. 4,02')} />
                            <Pulsante size="sm" color="secondary" iconLeading="refresh" onPress={() => setPaese(p.id, { fonte: 'attesa', rate: '' })}>
                              {tt('Aggiorna dal servizio')}
                            </Pulsante>
                          </div>
                        ) : null}
                        <div className="fa-c" style={{ color: 'var(--ink-muted)' }}>
                          {p.fonte === 'oggi' ? tt('Tasso aggiornato oggi · puoi cambiarlo a mano') : p.fonte === 'mano' ? tt('Tasso scritto a mano') : p.fonte === 'errore' ? tt('Non riesco a leggere il tasso: scrivilo a mano') : p.fonte === 'attesa' ? tt('Sto leggendo il tasso del giorno') : tt('Tasso salvato · puoi cambiarlo a mano')}
                        </div>
                      </>
                    ) : null}
                  </div>
                ) : null}
                {p.error ? (
                  <span className="fa-help bad" role="alert">
                    <Sv name="err" size={16} />
                    {p.error}
                  </span>
                ) : null}
              </div>
            )
          })}
          <Pulsante color="secondary" iconLeading="plus" onPress={aggiungiPaese}>
            {paesi.length === 0 ? tt('Aggiungi una nazione') : tt('Aggiungi un’altra nazione')}
          </Pulsante>
        </section>

        <section className="fa-sez">
          <div className="fa-tinfo">
            <h2 className="fa-h3">{tt('Budget')}</h2>
            <Info label={tt('Che cosa conta nel budget')}>
              <p>{tt('È quanto pensi di spendere')}{' '}<b>{tt('tu')}</b>{tt(' per tutto il viaggio. Ognuno mette il suo: il budget del viaggio è la somma di quelli messi.')}</p>
              <p>{tt('Ci rientra')}{' '}<b>{tt('ogni acquisto')}</b>{tt(': voli, alloggi, trasporti, prenotazioni e tutte le altre spese, non solo quelle fatte sul posto.')}</p>
            </Info>
          </div>
          <Campo
            label={tt('Il mio budget (facoltativo)')}
            icon="bag"
            importo
            value={budget}
            onChange={setBudget}
            placeholder={tt('es. 3.000')}
            maxLength={12}
            trailing={<span className="fa-suf" aria-hidden="true">{home}</span>}
            hint={tt('In {v0}, la tua valuta di casa.', { v0: currencyName(home) ? `${currencyName(home)} (${home})` : home })}
          />
        </section>

        <section className="fa-sez">
          <h2 className="fa-h3">{tt('Spostamenti tra le tappe')}</h2>
          <Riquadri<MezzoViaggio>
            label={tt('Di solito vi spostate')}
            cols={2}
            value={mezzoScelto}
            onChange={(m) => m && setMezzo(m)}
            options={[
              { value: 'car', label: tt('In auto'), glifo: 'g-tra-car', sub: tt('Tempi su strada') },
              { value: 'transit', label: tt('Con i mezzi'), glifo: 'g-tra-metro', sub: tt('Metro, bus, treni') },
              { value: 'bike', label: tt('In bici'), glifo: 'g-tra-bike', sub: tt('Tempi in bici') },
              { value: 'walk', label: tt('A piedi'), glifo: 'g-tra-walk', sub: tt('Sempre a piedi') },
            ]}
          >
            <span className="fa-help">
              {tt('{v0}Ogni spostamento si può cambiare nella tappa di un giorno.', { v0: !mezzo && suggerito ? tt('Suggerito: {v0}{v1} ', { v0: suggerito.perche.charAt(0).toLowerCase(), v1: suggerito.perche.slice(1) }) : '' })}
            </span>
          </Riquadri>
          {mezzoScelto !== 'walk' ? (
            <div className="fa-fld" role="group" aria-label={tt('Tragitti brevi a piedi fino a')}>
              {tt('Tragitti brevi a piedi fino a')}
              <div className="fa-chips wrap">
                {SOGLIE.map(([v, l]) => (
                  <Chip key={v} on={soglia === v} onPress={() => setSoglia(v)}>
                    {l}
                  </Chip>
                ))}
              </div>
              <span className="fa-help">
                {soglia === 0
                  ? tt('Tra una tappa e l\'altra si va sempre {v0}, anche se è vicina.', { v0: mezzoScelto === 'car' ? tt('in auto') : mezzoScelto === 'bike' ? tt('in bici') : tt('con i mezzi') })
                  : tt('Se la tappa successiva è a {soglia} minuti di cammino o meno ci si va a piedi; se è più lontana, {v1}.', { soglia, v1: mezzoScelto === 'car' ? tt('in auto') : mezzoScelto === 'bike' ? tt('in bici') : tt('con i mezzi') })}
              </span>
            </div>
          ) : null}
        </section>

        <section className="fa-sez">
          <h2 className="fa-h3">{tt('Chi viene')}</h2>
          {!editing ? <Campo label={tt('Il tuo nome')} value={selfName} onChange={setSelfName} maxLength={40} autoComplete="off" /> : null}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Avatars people={persone} />
            <span className="fa-m" style={{ color: 'var(--ink-muted)' }}>{persone.length === 1 ? tt('Solo tu') : persone.length === 2 ? tt('Tu e un’altra persona') : tt('Tu e altre {n} persone', { n: persone.length - 1 })}</span>
          </div>
          {others.length ? (
            <div className="fa-list">
              {others.map((a) => (
                <div key={a.id} className="fa-row" style={{ cursor: 'default' }}>
                  <Avatar initials={initials(a.nome)} n={discoDi(a)} large />
                  <Persona a={a} />
                  <span className="end">
                    <PulsanteIcona icon="close" label={tt('Togli {nome}', { nome: a.nome })} onPress={() => setOthers(others.filter((x) => x.id !== a.id))} />
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {organizza ? (
            <>
              <Pulsante color="secondary" iconLeading="plus" onPress={() => (setErroreScelta(null), setScelta(others))}>
                {editing ? tt('Invita dagli amici') : tt('Aggiungi dagli amici')}
              </Pulsante>
              <span className="fa-help">{editing ? tt('Trovano l’invito in Viaggi. Entrano solo se accettano.') : tt('Ricevono l’invito quando crei il viaggio. Entrano solo se accettano.')}</span>
            </>
          ) : null}
        </section>

        {/* i pulsanti di fine foglio stanno insieme: non prendono lo spazio tra le sezioni */}
        <div style={{ display: 'grid', gap: 8 }}>
          <Pulsante type="submit" isLoading={busy}>
            {editing ? tt('Salva modifiche') : tt('Crea il viaggio')}
          </Pulsante>
          {editing && organizza ? (
            <Pulsante color="tertiary-destructive" iconLeading="trash" isLoading={occ === 'elimina'} onPress={() => void elimina()}>
              {tt('Elimina viaggio')}
            </Pulsante>
          ) : null}
        </div>
      </form>
      <Foglio
        open={scelta !== null}
        title={tt('Scegli dagli amici')}
        onClose={() => setScelta(null)}
        footer={
          <Pulsante isLoading={occ === 'invita'} onPress={() => void conferma()}>
            {editing ? (scelta && scelta.length > 1 ? tt('Invia {n} inviti', { n: scelta.length }) : tt('Invia l’invito')) : tt('Fatto')}
          </Pulsante>
        }
      >
        <div style={{ display: 'grid', gap: 16 }}>
          {erroreScelta ? <Banner tone="cor" icon="err">{erroreScelta}</Banner> : null}
          {scelta ? <SceltaAmici label={tt('Chi viene')} scelti={scelta.map((a) => a.id)} onScelti={(a) => (setErroreScelta(null), setScelta(a))} fermo={trip ? (id) => giaNelViaggio(trip, id) : undefined} /> : null}
        </div>
      </Foglio>
      {confirmNode}
      {confermaCentro}
    </Foglio>
  )
}
