// «Nuovo viaggio» a passi: dove e quando, soldi, chi viene, ultime cose, riepilogo. Tutto sta in un solo foglio: le nazioni
// sono blocchi della pagina e gli amici si scelgono nella pagina, senza aprire altri fogli sopra.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../lib/auth'
import { countryByCode } from '../../lib/countries'
import type { Amico } from '../../lib/amici'
import { daysBetween } from '../../lib/dates'
import { fieldText } from '../../lib/fx'
import { formatMoney, parseAmount, parseRate } from '../../lib/money'
import { fetchFxRate } from '../../lib/moneyApi'
import { cambiaFine, controllaTappe, dateDelViaggio, datiDelViaggio, erroreFine, incongruenza, nazioneDelTelefono, nomeProposto, nomeTappa, senzaCambio, valuteDaCambiare, type ErroreTappa, type Tappa } from '../../lib/nuovoViaggio'
import { mezzoSuggerito, SOGLIA_PIEDI_MIN } from '../../lib/spostamenti'
import { TRAVELER_COLORS, nameFromEmail, validateTrip } from '../../lib/tripForm'
import { Avatar, Banner, Campo, Chip, Info, Pulsante } from '../../faraway/base'
import { CampoPaese } from '../../faraway/CampoPaese'
import { CampoValuta } from '../../faraway/CampoValuta'
import { cx } from '../../faraway/cx'
import { Foglio } from '../../faraway/Foglio'
import { Sv, type SvName } from '../../faraway/icons'
import { Riquadri } from '../../faraway/Moduli'
import { SceltaAmici } from '../../faraway/SceltaAmici'
import { useAmici } from '../../state/amici'
import { initials } from '../../state/me'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import type { MezzoViaggio } from '../../types'
import { elenco, t as tt } from '../../i18n'
import { InfoBudget, TITOLO_INFO_BUDGET } from './InfoBudget'
import { MEZZI, SOGLIE } from './mezzi'
import { intervallo, nomeValuta, symbolOf } from './valute'

type Passo = 1 | 2 | 3 | 4 | 5
const TITOLI: Record<Passo, string> = { 1: tt('Dove e quando'), 2: tt('Soldi'), 3: tt('Chi viene'), 4: tt('Ultime cose'), 5: tt('Tutto giusto?') }
interface Cambio {
  rate: string
  fonte: 'attesa' | 'oggi' | 'mano' | 'errore'
}

/** Riga con un valore già proposto e «Cambia»: il campo si apre sotto, nella stessa riga. */
function RigaCambia({ sopra, valore, sotto, nome, aperta, onAperta, children, avatar }: { sopra?: string; valore: ReactNode; sotto?: string; /** che cosa si cambia, per chi non vede */ nome: string; aperta: boolean; onAperta: () => void; children: ReactNode; avatar?: ReactNode }) {
  return (
    <div className="fa-rcam">
      <div className="tes">
        {avatar}
        <span className="tx">
          {sopra ? <span className="fa-m">{sopra}</span> : null}
          <span className="fa-b">{valore}</span>
          {sotto ? <span className="fa-m">{sotto}</span> : null}
        </span>
        <button type="button" className="fa-lnk" aria-expanded={aperta} aria-label={aperta ? tt('Chiudi: {nome}', { nome }) : tt('Cambia: {nome}', { nome })} onClick={onAperta}>
          {aperta ? tt('Chiudi') : tt('Cambia')}
        </button>
      </div>
      {aperta ? <div className="dentro">{children}</div> : null}
    </div>
  )
}

export function NuovoViaggio({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: () => void }) {
  const t = useTrips()
  const auth = useAuth()
  const email = auth.session?.user.email ?? undefined
  const meta = auth.session?.user.user_metadata as { full_name?: string; name?: string } | undefined

  const [passo, setPasso] = useState<Passo>(1)
  /** arrivati a un passo toccando una riga del riepilogo: da lì si torna al riepilogo */
  const [daRiepilogo, setDaRiepilogo] = useState(false)
  const [esci, setEsci] = useState(false)
  const [toccato, setToccato] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** la riga «Cambia» aperta: una alla volta */
  const [riga, setRiga] = useState<string | null>(null)

  const [tappe, setTappe] = useState<Tappa[]>([{ id: 'n0', country: '', startDate: '', endDate: '' }])
  const [aperta, setAperta] = useState('n0')
  const [erroreTappa, setErroreTappa] = useState<ErroreTappa | null>(null)
  const [fermaDate, setFermaDate] = useState(false)
  const prossimo = useRef(1)

  // da dove si parte: come nell'ultimo viaggio, o dalla lingua del telefono
  const [partenza] = useState(() => {
    const ultimo = t.trips.filter((x) => x.originCountry).sort((a, b) => b.startDate.localeCompare(a.startDate))[0]
    const codice = ultimo?.originCountry ?? nazioneDelTelefono(typeof navigator === 'undefined' ? [] : navigator.languages)
    return { codice, valuta: ultimo?.baseCurrency ?? countryByCode(codice)?.currency ?? 'EUR' }
  })
  const [origin, setOrigin] = useState(partenza.codice)
  const [home, setHome] = useState(partenza.valuta)
  const [cambi, setCambi] = useState<Record<string, Cambio>>({})
  const [erroreCambio, setErroreCambio] = useState<string | null>(null)
  const [budget, setBudget] = useState('')
  const [erroreBudget, setErroreBudget] = useState<string | null>(null)

  const [nome, setNome] = useState(auth.profileName || meta?.full_name || meta?.name || (email ? nameFromEmail(email) : auth.status === 'demo' ? tt('Tu') : ''))
  const [erroreNome, setErroreNome] = useState<string | null>(null)
  const [amici, setAmici] = useState<Amico[]>([])
  const haAmici = useAmici().amici.length > 0

  const [titolo, setTitolo] = useState('')
  const [mezzo, setMezzo] = useState<MezzoViaggio | ''>('')
  const [soglia, setSoglia] = useState(SOGLIA_PIEDI_MIN)

  const suggerito = mezzoSuggerito({
    destination: '',
    countries: tappe.flatMap((x, position) => {
      const c = countryByCode(x.country)
      return c ? [{ id: x.id, country: c.code, name: c.name, currency: c.currency, timezone: c.timezone, startDate: x.startDate, endDate: x.endDate, position }] : []
    }),
    bookings: [],
    transports: [],
  })
  const mezzoScelto: MezzoViaggio = mezzo || suggerito?.mezzo || 'transit'
  const date = dateDelViaggio(tappe)
  const strano = incongruenza(tappe)
  const estere = valuteDaCambiare(tappe, home)
  const uguali = senzaCambio(tappe, home)
  const proposto = nomeProposto(tappe)
  const importo = budget.trim() ? parseAmount(budget) : null

  /* ---------------------------------------------------------------- cambi: uno per valuta, riletti se cambia la valuta di casa */
  const chiave = (valuta: string) => `${home}:${valuta}`
  function leggi(valuta: string) {
    const k = chiave(valuta)
    const metti = (c: Cambio) => setCambi((x) => (x[k]?.fonte === 'attesa' ? { ...x, [k]: c } : x))
    setCambi((x) => ({ ...x, [k]: { rate: '', fonte: 'attesa' } }))
    fetchFxRate(valuta, home)
      .then((r) => metti({ rate: fieldText(1 / r), fonte: 'oggi' }))
      .catch(() => metti({ rate: '', fonte: 'errore' }))
  }
  useEffect(() => {
    for (const e of estere) if (!cambi[chiave(e.valuta)]) leggi(e.valuta)
  }, [estere.map((e) => e.valuta).join(), home]) // eslint-disable-line react-hooks/exhaustive-deps
  const mancante = () => estere.find((e) => {
    const c = cambi[chiave(e.valuta)]
    return c?.fonte !== 'attesa' && !parseRate(c?.rate ?? '')
  })

  /* ---------------------------------------------------------------- nazioni */
  function cambiaTappe(next: Tappa[]) {
    setTappe(next)
    setToccato(true)
    setErroreTappa(null)
    setFermaDate(false)
  }
  const patch = (id: string, p: Partial<Tappa>) => cambiaTappe(tappe.map((x) => (x.id === id ? { ...x, ...p } : x)))
  function aggiungi() {
    const id = `n${prossimo.current++}`
    // si parte dall'ultimo giorno della nazione prima
    cambiaTappe([...tappe, { id, country: '', startDate: tappe[tappe.length - 1].endDate, endDate: '' }])
    setAperta(id)
    fuoco.current = id
  }
  function togli(id: string) {
    const i = tappe.findIndex((x) => x.id === id)
    const next = tappe.filter((x) => x.id !== id)
    cambiaTappe(next)
    setAperta(next[Math.max(0, i - 1)].id)
  }
  // il blocco appena aggiunto riceve il focus e si vede intero
  const fuoco = useRef<string | null>(null)
  useEffect(() => {
    if (!fuoco.current) return
    const el = document.getElementById(`tappa-${fuoco.current}`)
    fuoco.current = null
    el?.focus({ preventScroll: true })
    el?.closest('.fa-tappa')?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [tappe.length])

  /* ---------------------------------------------------------------- passi */
  const testa = useRef<HTMLHeadingElement>(null)
  const primo = useRef(true)
  useEffect(() => {
    if (primo.current) {
      primo.current = false
      return
    }
    // passo nuovo: dall'alto, e il lettore di schermo ne legge il titolo
    const corpo = testa.current?.closest('.fb')
    if (corpo) corpo.scrollTop = 0
    testa.current?.focus({ preventScroll: true })
  }, [passo, esci])

  function vai(p: Passo, dal = false) {
    setErrore(null)
    setRiga(null)
    setDaRiepilogo(dal)
    setPasso(p)
  }
  /** Controlla un passo; se qualcosa non va lo mostra lì e risponde `false`. */
  function controlla(p: Passo): boolean {
    if (p === 1) {
      const e = controllaTappe(tappe)
      setErroreTappa(e)
      if (e) setAperta(e.id)
      const s = !e && strano?.tipo === 'sovrapposte'
      setFermaDate(s)
      return !e && !s
    }
    if (p === 2) {
      const n = budget.trim() ? parseAmount(budget) : 1
      const noBudget = n === null || n <= 0 || n >= 1e11
      setErroreBudget(noBudget ? tt('Il budget è un importo maggiore di zero (esempio: 3000).') : null)
      const m = mancante()
      setErroreCambio(m?.valuta ?? null)
      if (m) setRiga(m.valuta)
      return !noBudget && !m
    }
    if (p === 3 && !nome.trim()) {
      setErroreNome(tt('Scrivi il tuo nome.'))
      setRiga('nome')
      return false
    }
    return true
  }
  function avanti() {
    if (!controlla(passo)) return
    vai(daRiepilogo ? 5 : ((passo + 1) as Passo))
  }
  function indietro() {
    if (daRiepilogo) return avanti()
    vai((passo - 1) as Passo)
  }
  /** Chiudere a metà: «indietro» torna al passo prima, il resto chiede conferma se si è già scritto qualcosa. */
  function trattieni(da: 'indietro' | 'chiudi'): boolean {
    if (busy) return true
    if (esci) {
      if (da === 'chiudi') return false
      setEsci(false)
      return true
    }
    if (da === 'indietro' && passo > 1) {
      indietro()
      return true
    }
    if (!toccato) return false
    setEsci(true)
    return true
  }

  async function crea() {
    setErrore(null)
    for (const p of [1, 2, 3] as const) {
      if (controlla(p)) continue
      setDaRiepilogo(true)
      setPasso(p)
      return
    }
    const attesa = estere.find((e) => !parseRate(cambi[chiave(e.valuta)]?.rate ?? ''))
    if (attesa) return setErrore(tt('Sto ancora leggendo il cambio di {v}: riprova tra un momento.', { v: attesa.valuta }))
    const input = datiDelViaggio({
      title: titolo,
      tappe,
      origin,
      home,
      cambi: Object.fromEntries(estere.map((e) => [e.valuta, cambi[chiave(e.valuta)]?.rate ?? ''])),
      budget: importo,
      mezzo: mezzoScelto,
      mezzoDaSalvare: Boolean(mezzo) || mezzoScelto !== 'transit',
      soglia,
    })
    const no = validateTrip(input)
    if (no) return setErrore(no)
    setBusy(true)
    const message = await t.createTrip(input, { self: { name: nome.trim(), color: TRAVELER_COLORS[0] }, others: amici.map((a) => a.id) })
    setBusy(false)
    if (message) return setErrore(message)
    showToast(tt('Viaggio creato'))
    onDone?.()
    onClose()
  }

  /* ---------------------------------------------------------------- pezzi */
  const casa = symbolOf(home)
  const testoCambio = (valuta: string) => {
    const c = cambi[chiave(valuta)]
    return parseRate(c?.rate ?? '') ? `1 ${casa} = ${c?.rate} ${valuta}` : c?.fonte === 'errore' ? tt('Da scrivere') : tt('Lo leggo…')
  }
  const giorni = (n: number) => tt('{n, plural, one {# giorno} other {# giorni}}', { n })

  const campiTappa = (x: Tappa) => {
    const e = erroreTappa?.id === x.id ? erroreTappa : null
    const fine = x.startDate && x.endDate && x.endDate < x.startDate ? erroreFine(x.startDate) : e?.campo === 'al' ? e.message : undefined
    return (
      <>
        <CampoPaese label={tt('Nazione')} value={x.country} onChange={(country) => patch(x.id, { country })} error={e?.campo === 'nazione' ? e.message : undefined} />
        <div className="fa-2c">
          <Campo label={tt('Dal')} type="date" icon="cal" value={x.startDate} onChange={(startDate) => patch(x.id, { startDate })} error={e?.campo === 'dal' ? e.message : undefined} />
          <Campo label={tt('Al')} type="date" icon="cal" value={x.endDate} min={x.startDate || undefined} onChange={(v) => cambiaTappe(cambiaFine(tappe, x.id, v))} error={fine} />
        </div>
      </>
    )
  }

  const dove = (
    <>
      {tappe.length === 1 ? (
        campiTappa(tappe[0])
      ) : (
        <div className="fa-tappe">
          {tappe.map((x, i) => {
            const su = aperta === x.id
            const male = erroreTappa?.id === x.id
            return (
              <div key={x.id} className={cx('fa-tappa', su && 'su', male && 'male')}>
                <button type="button" id={`tappa-${x.id}`} className="te" aria-expanded={su} onClick={() => setAperta(su ? '' : x.id)}>
                  <span className="cod" aria-hidden="true">{x.country || i + 1}</span>
                  <span className="tx">
                    <span className="fa-b">{nomeTappa(tappe, i) || tt('{n}ª nazione', { n: i + 1 })}</span>
                    <span className="fa-m">{intervallo(x.startDate, x.endDate)}</span>
                  </span>
                  <Sv name="chev" size={20} />
                </button>
                {su ? (
                  <div className="dentro">
                    {campiTappa(x)}
                    <button type="button" className="fa-lnk ic dng" onClick={() => togli(x.id)}>
                      <Sv name="trash" size={20} />
                      <span>{tt('Togli dal viaggio')}</span>
                    </button>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
      {strano ? (
        <div className={cx('fa-avvdate', fermaDate && 'male')} role={fermaDate ? 'alert' : 'status'} data-errore={fermaDate ? '' : undefined}>
          <Sv name={fermaDate ? 'err' : 'info'} size={20} />
          <span className="tx">
            <b>{strano.tipo === 'sovrapposte' ? tt('Due nazioni negli stessi giorni') : tt('{n, plural, one {# giorno} other {# giorni}} senza nazione', { n: daysBetween(strano.da, strano.a) + 1 })}</b>
            <span>
              {strano.tipo === 'sovrapposte'
                ? tt('{date}: sia {a} sia {b}. In comune può esserci un giorno solo, quello in cui ti sposti.', { date: intervallo(strano.da, strano.a), a: countryByCode(strano.prima.country)?.name ?? '…', b: countryByCode(strano.dopo.country)?.name ?? '…' })
                : tt('{date}. Puoi continuare: vale la nazione più vicina.', { date: intervallo(strano.da, strano.a) })}
            </span>
            {strano.inizio ? (
              <button type="button" className="fa-lnk" onClick={() => patch(strano.dopo.id, { startDate: strano.inizio as string })}>
                {tt('{nome}: inizia il {data}', { nome: countryByCode(strano.dopo.country)?.name ?? tt('Nazione'), data: intervallo(strano.inizio, strano.inizio) })}
              </button>
            ) : null}
          </span>
        </div>
      ) : null}
      {tappe.length > 1 && date ? (
        <div className="fa-totv">
          <span className="fa-m">{tt('Tutto il viaggio')}</span>
          <span className="fa-b">{`${intervallo(date.startDate, date.endDate)} · ${giorni(date.giorni)}`}</span>
        </div>
      ) : null}
      <Pulsante color="secondary" iconLeading="plus" onPress={aggiungi}>
        {tt('Aggiungi un’altra nazione')}
      </Pulsante>
      {origin && riga !== 'partenza' ? (
        <RigaCambia sopra={tt('Parti da')} valore={countryByCode(origin)?.name ?? origin} nome={tt('Nazione di partenza')} aperta={false} onAperta={() => setRiga('partenza')}>{null}</RigaCambia>
      ) : (
        <CampoPaese
          label={tt('Nazione di partenza')}
          value={origin}
          onChange={(codice) => {
            setOrigin(codice)
            setToccato(true)
            const c = countryByCode(codice)
            if (c) setHome(c.currency)
            setRiga(codice ? null : 'partenza')
          }}
        />
      )}
    </>
  )

  const soldi = (
    <>
      <Campo
        label={tt('Il mio budget (facoltativo)')}
        icon="bag"
        importo
        value={budget}
        onChange={(v) => (setBudget(v), setErroreBudget(null), setToccato(true))}
        placeholder={tt('es. 3.000')}
        maxLength={12}
        trailing={<span className="fa-suf" aria-hidden="true">{home}</span>}
        error={erroreBudget}
        info={{ label: TITOLO_INFO_BUDGET, children: <InfoBudget /> }}
      />
      <RigaCambia sopra={tt('Valuta di casa')} valore={nomeValuta(home)} nome={tt('Valuta di casa')} aperta={riga === 'casa'} onAperta={() => setRiga(riga === 'casa' ? null : 'casa')}>
        <CampoValuta label={tt('Scegli la valuta')} value={home} onChange={(v) => (setHome(v), setErroreCambio(null), setToccato(true), setRiga(null))} hint={tt('Gli importi del viaggio si convertono in questa valuta.')} />
      </RigaCambia>
      {estere.length ? (
        <div className="fa-fld" role="group" aria-label={tt('Cambio')}>
          {tt('Cambio')}
          <div className="fa-list">
            {estere.map(({ valuta, nazioni }) => {
              const c = cambi[chiave(valuta)]
              const stato = c?.fonte === 'mano' ? tt('scritto a mano') : c?.fonte === 'errore' ? tt('non riesco a leggerlo') : c?.fonte === 'oggi' ? tt('tasso di oggi') : tt('un momento')
              return (
                <RigaCambia key={valuta} valore={testoCambio(valuta)} sotto={`${elenco(nazioni)} · ${stato}`} nome={tt('Cambio di {v}', { v: valuta })} aperta={riga === valuta} onAperta={() => setRiga(riga === valuta ? null : valuta)}>
                  <Campo
                    label={`1 ${casa} = ? ${valuta}`}
                    inputMode="decimal"
                    value={c?.rate ?? ''}
                    onChange={(rate) => (setCambi({ ...cambi, [chiave(valuta)]: { rate, fonte: 'mano' } }), setErroreCambio(null), setToccato(true))}
                    placeholder={tt('es. 4,02')}
                    trailing={<span className="fa-suf" aria-hidden="true">{valuta}</span>}
                    error={erroreCambio === valuta ? tt('Manca il cambio di {currency}: scrivi quante {currency} valgono 1 {v1}.', { currency: valuta, v1: casa }) : undefined}
                  />
                  <button type="button" className="fa-lnk ic" onClick={() => (leggi(valuta), setErroreCambio(null))}>
                    <Sv name="refresh" size={20} />
                    <span>{tt('Usa il tasso di oggi')}</span>
                  </button>
                </RigaCambia>
              )
            })}
          </div>
        </div>
      ) : null}
      {uguali.length ? <p className="fa-help">{tt('{nazioni}: si paga nella tua valuta di casa, niente cambio.', { nazioni: elenco(uguali) })}</p> : null}
    </>
  )

  const chi = (
    <>
      <RigaCambia avatar={<Avatar initials={initials(nome || '?')} n={1} large />} valore={nome.trim() || tt('Il tuo nome')} sotto={tt('Organizzi il viaggio')} nome={tt('Il tuo nome')} aperta={riga === 'nome'} onAperta={() => setRiga(riga === 'nome' ? null : 'nome')}>
        <Campo label={tt('Il tuo nome')} value={nome} onChange={(v) => (setNome(v), setErroreNome(null), setToccato(true))} maxLength={40} autoComplete="off" error={erroreNome} />
      </RigaCambia>
      <div className="fa-fld" role="group" aria-label={tt('Aggiungi dagli amici')}>
        {tt('Aggiungi dagli amici')}
        <SceltaAmici label={tt('Chi viene')} scelti={amici.map((a) => a.id)} onScelti={(a) => (setAmici(a), setToccato(true))} />
        {haAmici ? <span className="fa-help">{tt('Ricevono l’invito quando crei il viaggio. Entrano solo se accettano.')}</span> : null}
      </div>
    </>
  )

  const ultime = (
    <>
      <Campo label={tt('Nome del viaggio (facoltativo)')} value={titolo} onChange={(v) => (setTitolo(v), setToccato(true))} placeholder={proposto} maxLength={80} />
      <Riquadri<MezzoViaggio>
        label={tt('Di solito vi spostate')}
        info={
          <Info label={tt('Che cosa vuol dire «Di solito vi spostate»')}>
            <p>{tt('Serve a calcolare quanto ci metti tra una tappa e l’altra, giorno per giorno.')}</p>
            <ul>
              {MEZZI.map((m) => (
                <li key={m.value}><b>{m.label}</b>: {m.sub.charAt(0).toLowerCase() + m.sub.slice(1)}</li>
              ))}
            </ul>
            <p>{tt('Ogni spostamento si può cambiare nella tappa di un giorno.')}</p>
          </Info>
        }
        cols={2}
        value={mezzoScelto}
        onChange={(m) => m && (setMezzo(m), setToccato(true))}
        options={MEZZI.map(({ value, label, glifo }) => ({ value, label, glifo }))}
      >
        {!mezzo && suggerito ? <span className="fa-help">{tt('Suggerito: {v0}{v1} ', { v0: suggerito.perche.charAt(0).toLowerCase(), v1: suggerito.perche.slice(1) })}</span> : null}
      </Riquadri>
      {mezzoScelto !== 'walk' ? (
        <div className="fa-fld" role="group" aria-label={tt('A piedi se ci vogliono al massimo')}>
          <div className="fa-tinfo">
            <span>{tt('A piedi se ci vogliono al massimo')}</span>
            <Info label={tt('Che cosa vuol dire «A piedi se ci vogliono al massimo»')}>
              <p>{tt('Se la tappa dopo è entro i minuti che scegli, ci vai a piedi. Se è più lontana, con il mezzo scelto sopra.')}</p>
              <p>{tt('Con «Mai» usi sempre quel mezzo, anche se la tappa è vicina.')}</p>
            </Info>
          </div>
          <div className="fa-chips wrap">
            {SOGLIE.map(([v, l]) => (
              <Chip key={v} on={soglia === v} onPress={() => (setSoglia(v), setToccato(true))}>
                {l}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
    </>
  )

  const voce = (k: string, icon: SvName, a: string, b: string, p: Passo, prima?: () => void) => (
    <button key={k} type="button" className="fa-row" aria-label={tt('{a}, {b}. Cambia', { a, b })} onClick={() => (prima?.(), vai(p, true))}>
      <span className="fa-disc"><Sv name={icon} size={20} /></span>
      <span>
        <span className="t" style={{ display: 'block' }}>{a}</span>
        <span className="s" style={{ display: 'block' }}>{b}</span>
      </span>
      <span className="end"><Sv name="pencil" size={20} /></span>
    </button>
  )
  const gente = [nome.trim(), ...amici.map((a) => a.nome)].filter(Boolean)
  const riepilogo = (
    <>
      <div className="fa-list">
        {tappe.map((x, i) => voce(x.id, 'globe', nomeTappa(tappe, i), intervallo(x.startDate, x.endDate), 1, () => setAperta(x.id)))}
        {origin ? voce('partenza', 'plane', countryByCode(origin)?.name ?? origin, tt('Nazione di partenza'), 1) : null}
        {voce('budget', 'bag', importo ? formatMoney(importo, home) : tt('Nessun budget'), tt('Il mio budget'), 2)}
        {voce('casa', 'rimborso', nomeValuta(home), tt('Valuta di casa'), 2)}
        {estere.map((e) => voce(e.valuta, 'inverti', testoCambio(e.valuta), `${tt('Cambio')} · ${elenco(e.nazioni)}`, 2))}
        {voce('chi', 'users', elenco(gente), amici.length ? tt('{n, plural, one {# invito da mandare} other {# inviti da mandare}}', { n: amici.length }) : tt('Solo tu'), 3)}
        {voce('mezzo', 'move', MEZZI.find((m) => m.value === mezzoScelto)?.label ?? '', mezzoScelto === 'walk' ? tt('Sempre a piedi') : soglia ? tt('A piedi fino a {n} minuti', { n: soglia }) : tt('Mai a piedi'), 4)}
        {voce('nome', 'pencil', titolo.trim() || proposto, tt('Nome del viaggio'), 4)}
      </div>
    </>
  )

  const corpo: Record<Passo, ReactNode> = { 1: dove, 2: soldi, 3: chi, 4: ultime, 5: riepilogo }

  if (esci)
    return (
      <Foglio
        open={open}
        full
        title={tt('Nuovo viaggio')}
        onClose={onClose}
        trattieni={trattieni}
        footer={
          <>
            <Pulsante onPress={() => setEsci(false)}>{tt('Continua a scrivere')}</Pulsante>
            <Pulsante color="tertiary-destructive" onPress={onClose}>{tt('Esci senza creare')}</Pulsante>
          </>
        }
      >
        <h3 ref={testa} tabIndex={-1} className="fa-h3 fa-passot">{tt('Uscire senza creare il viaggio?')}</h3>
        <p className="fa-m" style={{ margin: '8px 0 0' }}>{tt('Quello che hai scritto va perso.')}</p>
      </Foglio>
    )

  return (
    <Foglio
      open={open}
      full
      title={tt('Nuovo viaggio')}
      onClose={onClose}
      trattieni={trattieni}
      footer={
        <div className="fa-passob">
          {passo > 1 && !daRiepilogo ? (
            <Pulsante color="secondary" onPress={indietro}>{tt('Indietro')}</Pulsante>
          ) : null}
          {passo === 5 ? (
            <Pulsante isLoading={busy} onPress={() => void crea()}>{tt('Crea il viaggio')}</Pulsante>
          ) : (
            <Pulsante onPress={avanti}>{daRiepilogo ? tt('Torna al riepilogo') : tt('Continua')}</Pulsante>
          )}
        </div>
      }
    >
      <div className="fa-npasso">
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="fa-passi" role="progressbar" aria-label={tt('Nuovo viaggio')} aria-valuemin={1} aria-valuemax={5} aria-valuenow={passo} aria-valuetext={tt('Passo {n} di {tot}: {nome}', { n: passo, tot: 5, nome: TITOLI[passo] })}>
            {[1, 2, 3, 4, 5].map((i) => (
              <i key={i} className={i <= passo ? 'on' : undefined} />
            ))}
          </div>
          <div>
            <span className="fa-m" style={{ color: 'var(--ink-muted)' }}>{tt('Passo {n} di {tot}', { n: passo, tot: 5 })}</span>
            <h3 ref={testa} tabIndex={-1} className="fa-h3 fa-passot">{TITOLI[passo]}</h3>
            {passo === 5 && date ? <p className="fa-m" style={{ margin: '4px 0 0', color: 'var(--ink-muted)' }}>{tt('{date}. Tocca una riga per cambiarla.', { date: `${intervallo(date.startDate, date.endDate)} · ${giorni(date.giorni)}` })}</p> : null}
          </div>
        </div>
        {errore ? <Banner tone="cor" icon="err" title={tt('Il viaggio non è stato creato.')}>{errore}</Banner> : null}
        {corpo[passo]}
      </div>
    </Foglio>
  )
}
