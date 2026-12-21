// Fogli «Nuovo luogo» e «Modifica luogo» (#33), a gruppi: Trova il luogo (ricerca o link di Google Maps), Il luogo
// (nome, nome locale, città, categoria a riquadri, stato, sito), La visita (preferenza, durata a scelte rapide, orari, note),
// Posizione (indirizzo), Nel viaggio (visite e prenotazioni), Altri dettagli (latitudine e longitudine).
// Da Google si prendono solo place_id e coordinate; nome, indirizzo e città di Google si mostrano nel riquadro
// «Su Google Maps» da copiare a mano (condizioni di Google, src/lib/google.ts).
import { attendi } from '../../lib/attesa'
import { describeError } from '../../lib/db'
import { SceltaIcona } from '../../faraway/SceltaIcona'
import { glifoCategoria, iconaDalNome } from '../../lib/categoryIcon'
import { compilati } from '../../lib/moduli'
import { Loader } from '../../faraway/Loader'
import { useConflitto } from '../../faraway/useConflitto'
import { ora } from '../../lib/formati'
import { useEffect, useRef, useState } from 'react'
import { formatDuration, parseDuration } from '../../lib/duration'
import { linkMapsDaPlaceId } from '../../lib/mapsUrl'
import { dettagliLuogo, estraiLinkMaps, luogoDaLink, nuovaSessione, sembraLinkMaps, suggerisci, type LuogoGoogle, type Suggerimento } from '../../lib/google'
import { RiquadroGoogle } from '../../faraway/RiquadroGoogle'
import { cleanSpec, type OpeningSpec } from '../../lib/opening'
import { accountCategories, type PlaceInput } from '../../lib/tripApi'
import { categorieUnite, possibiliDoppioni, prenotazioniDelLuogo, testoDoppione, visiteDelLuogo } from '../../lib/luoghiExtra'
import { formatShort } from '../../lib/dates'
import { showToast } from '../../state/toast'
import type { PlacePref } from '../../types'
import { useTrips } from '../../state/trip'
import type { Place, PlaceStatus, Trip } from '../../types'
import { SUGGESTED_CATEGORIES } from '../../ui/placeMeta'
import { Campo, Chip, Pulsante, PulsanteIcona } from '../../faraway/base'
import { AltriDettagli, Gruppo, Riquadri } from '../../faraway/Moduli'
import { CampoDurata } from '../../faraway/CampoDurata'
import { Foglio } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { OrariEditor } from './OrariEditor'
import { useInCorso } from '../../faraway/Attesa'
import { nomeCategoria, t as tt } from '../../i18n'

const toNumber = (text: string): number | null => {
  const t = text.trim().replace(',', '.')
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

const ALTRA = '__altra__'
/** Scelte rapide di «Quanto ci si ferma», in minuti. */
const DURATE: [number, string][] = [[30, '30 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h'], [180, '3 h'], [240, tt('Mezza giornata')]]

// «In programma» non si sceglie: si mette da solo quando il luogo è in una tappa
const SCELTE: { value: PlaceStatus; label: string; icona: 'pin' | 'check' | 'close' }[] = [
  { value: 'idea', label: tt('Da visitare'), icona: 'pin' },
  { value: 'done', label: tt('Visitato'), icona: 'check' },
  { value: 'skipped', label: tt('Scartato'), icona: 'close' },
]

interface Props {
  trip: Trip
  /** Presente in modifica. */
  place?: Place
  open: boolean
  onClose: () => void
  /** Apre il foglio già sulla posizione («Aggiungi la posizione» dalla Mappa). */
  focusPosition?: boolean
}

export function LuogoSheet({ trip, place, open, onClose, focusPosition }: Props) {
  const [procediConflitto, nodoConflitto] = useConflitto(trip, 'places', place?.id)
  const t = useTrips()
  const editing = Boolean(place)
  const [name, setName] = useState(place?.name ?? '')
  const [nameLocal, setNameLocal] = useState(place?.nameLocal ?? '')
  const [city, setCity] = useState(place?.city ?? '')
  const [category, setCategory] = useState(place?.category ?? '')
  const [otherCat, setOtherCat] = useState(false)
  /** Icona scelta a mano per la categoria nuova; finché non la si tocca segue il nome che si scrive. */
  const [icona, setIcona] = useState<string | null>(null)
  const [status, setStatus] = useState<PlaceStatus>(place?.status === 'done' || place?.status === 'skipped' ? place.status : 'idea')
  const [notes, setNotes] = useState(place?.note ?? '')
  const [visit, setVisit] = useState(place?.visitMinutes ? formatDuration(place.visitMinutes) : '')
  const [spec, setSpec] = useState<OpeningSpec | null>(place?.openingSpec ?? null)
  const [address, setAddress] = useState(place?.address ?? '')
  const [website, setWebsite] = useState(place?.website ?? '')
  const [mie, setMie] = useState<string[]>([])
  const [mapsUrl, setMapsUrl] = useState(place?.mapsUrl ?? '')
  const [lat, setLat] = useState(place?.lat != null ? String(place.lat) : '')
  const [lng, setLng] = useState(place?.lng != null ? String(place.lng) : '')
  const [altraDurata, setAltraDurata] = useState(false)
  /** cresce a ogni «Salva»: riapre «Altri dettagli» se l'errore è lì, anche se è lo stesso di prima */
  const [tentativi, setTentativi] = useState(0)

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Suggerimento[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [linkHint, setLinkHint] = useState<{ ok: boolean; text: string } | null>(null)
  const [leggoLink, setLeggoLink] = useState(false)
  /** Il luogo come lo dà Google: si mostra soltanto (nome e indirizzo non si salvano). */
  const [daGoogle, setDaGoogle] = useState<LuogoGoogle | null>(null)
  /** place_id e momento delle coordinate di Google scelte in questo foglio: `undefined` = non toccare. */
  const [google, setGoogle] = useState<{ placeId: string; coordsAt: string; lat: number; lng: number } | undefined>(undefined)
  const sessione = useRef(nuovaSessione())
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const posRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open && focusPosition) window.setTimeout(() => posRef.current?.scrollIntoView({ block: 'start' }), 200)
  }, [open, focusPosition])

  useEffect(() => {
    let active = true
    void accountCategories().then((c) => active && setMie(c)).catch(() => {})
    return () => {
      active = false
    }
  }, [])
  const cats = categorieUnite(trip.categories.map((c) => c.label), mie, SUGGESTED_CATEGORIES.slice(0, 6))
  const pref = place ? trip.placePrefs?.[place.id] : undefined
  const doppioni = name.trim().length > 2 ? possibiliDoppioni(trip.places, { id: place?.id, name, lat: toNumber(lat) ?? null, lng: toNumber(lng) ?? null }).filter((d) => !Number.isNaN(d.place.lat ?? 0)) : []
  const visite = place ? visiteDelLuogo(trip, place.id) : []
  const prenotazioni = place ? prenotazioniDelLuogo(trip, place) : []

  async function scegliPref(v: PlacePref) {
    if (!place) return
    const m = await t.setPlacePref(place.id, pref === v ? null : v)
    if (m) showToast(m)
  }
  const [occ, faiOcc] = useInCorso()
  async function archivia() {
    if (!place) return
    const m = await faiOcc('archivia', () => t.archivePlace(place.id, true))
    if (m) return showToast(m)
    showToast(tt('«{name}» archiviato', { name: place.name }), { label: tt('Annulla'), run: () => void t.archivePlace(place.id, false) })
    onClose()
  }

  async function search() {
    if (!query.trim()) return
    setSearching(true)
    setSearchError(null)
    try {
      setResults(await suggerisci(query, sessione.current, trip.center))
    } catch (e) {
      setResults(null)
      setSearchError(e ? describeError(e) : tt('Ricerca non riuscita. Controlla la connessione.'))
    } finally {
      setSearching(false)
    }
  }

  /** Posizione e place_id dal luogo di Google; il resto resta nel riquadro, da copiare. */
  function usa(l: LuogoGoogle) {
    setDaGoogle(l)
    if (l.lat != null && l.lng != null) {
      setLat(String(l.lat))
      setLng(String(l.lng))
    }
    if (l.placeId && l.lat != null && l.lng != null) {
      setGoogle({ placeId: l.placeId, coordsAt: new Date().toISOString(), lat: l.lat, lng: l.lng })
      if (!mapsUrl.trim()) setMapsUrl(linkMapsDaPlaceId(l.placeId, l.lat, l.lng))
    }
  }

  async function pick(r: Suggerimento) {
    setSearching(true)
    setSearchError(null)
    try {
      // il nome è quello del suggerimento scelto: i dettagli non lo chiedono (costerebbero di più)
      usa({ ...(await dettagliLuogo(r.placeId, sessione.current)), nome: r.testo })
      setResults(null)
      setQuery('')
    } catch (e) {
      setSearchError(describeError(e))
    } finally {
      // la ricerca si chiude con i dettagli: la prossima è una sessione nuova
      sessione.current = nuovaSessione()
      setSearching(false)
    }
  }

  /** Scrivendo o incollando il link non parte niente: lo legge `leggiLink`, quando lo chiede chi usa l'app. */
  function onLink(value: string) {
    setMapsUrl(value)
    setLinkHint(null)
  }

  /** Legge il link (pulsante con la lente o Invio): è l'unico momento in cui il foglio chiama Google per il link, anche in modifica. */
  async function leggiLink() {
    const scritto = mapsUrl.trim()
    if (!scritto || leggoLink) return
    // in modifica il campo ha già un link: incollandone un altro si attaccano; conta l'ultimo, e il campo si ripulisce
    const testo = estraiLinkMaps(scritto)
    if (!sembraLinkMaps(testo)) return setLinkHint({ ok: false, text: tt('Questo non sembra un link di Google Maps.') })
    if (testo !== scritto) setMapsUrl(testo)
    setLeggoLink(true)
    setLinkHint(null)
    try {
      // la pagina resta coperta dalla rotellina finché Google risponde (regola dei caricamenti)
      const l = await attendi(() => luogoDaLink(testo))
      if (place?.googlePlaceId && l.placeId === place.googlePlaceId) {
        // è il luogo già salvato: si mostra il riquadro, senza toccare posizione e dati
        setDaGoogle(l)
        return
      }
      usa(l)
      setLinkHint(l.lat != null ? { ok: true, text: tt('Posizione letta dal link') } : { ok: false, text: tt('Non trovo la posizione in questo link: cerca il luogo qui sopra.') })
    } catch (e) {
      setLinkHint({ ok: false, text: describeError(e) })
    } finally {
      setLeggoLink(false)
    }
  }

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault()
    setTentativi((n) => n + 1)
    if (!name.trim()) return setError(tt('Scrivi il nome del luogo.'))
    const latN = toNumber(lat)
    const lngN = toNumber(lng)
    if (Number.isNaN(latN) || Number.isNaN(lngN)) return setError(tt('Latitudine e longitudine devono essere numeri, per esempio 35,0116.'))
    if ((latN === null) !== (lngN === null)) return setError(tt('Scrivi sia la latitudine sia la longitudine, oppure nessuna delle due.'))
    if (latN !== null && (Math.abs(latN) > 90 || Math.abs(lngN as number) > 180)) return setError(tt('Le coordinate sono fuori dalla mappa: controlla i numeri.'))
    const visitN = parseDuration(visit)
    if (Number.isNaN(visitN)) return setError(tt('La durata non è chiara: scrivi per esempio 45min o 1h 30min.'))
    const bad = spec && Object.values(spec.w).some((f) => f?.some((x) => !x.from || !x.to))
    if (bad) return setError(tt('In un giorno manca l’ora di apertura o di chiusura.'))
    const cleaned = spec ? (cleanSpec(spec) ?? null) : null

    if (!(await procediConflitto())) return
    setBusy(true)
    setError(null)
    const input: PlaceInput = {
      ...(otherCat && category.trim() ? { categoryIcon: icona ?? (trip.categories.some((c) => c.label.toLowerCase() === category.trim().toLowerCase()) ? undefined : iconaDalNome(category)) } : {}),
      name,
      nameLocal,
      city,
      category,
      status,
      notes,
      address,
      mapsUrl,
      website: website.trim() === '' && !place?.website ? undefined : website,
      openingHours: place?.openingHours ?? '',
      // le colonne nuove si toccano solo se servono (l'app funziona anche prima delle migrazioni)
      visitMinutes: visitN === null && !place?.visitMinutes ? undefined : visitN,
      openingSpec: cleaned === null && !place?.openingSpec ? undefined : cleaned,
      lat: latN,
      lng: lngN,
      // coordinate cambiate a mano dopo la scelta: non sono più quelle di Google (il server non le rinnova)
      ...(google && latN === google.lat && lngN === google.lng ? { google: { placeId: google.placeId, coordsAt: google.coordsAt } } : {}),
    }
    const message = place ? await t.updatePlace(place.id, trip.id, input) : await t.createPlace(trip.id, input)
    setBusy(false)
    if (message) setError(message)
    else onClose()
  }

  const visitN = parseDuration(visit)
  const rapida = !altraDurata && visitN !== null && !Number.isNaN(visitN) && DURATE.some(([m]) => m === visitN) ? visitN : null
  const catScelta = otherCat ? ALTRA : category
  const catOpzioni = [...cats, ...(category && !cats.includes(category) && !otherCat ? [category] : [])]
  const erroreCoord = !!error && /latitudine|longitudine|coordinate/i.test(error)

  return (
    <Foglio
      open={open}
      full
      title={editing ? tt('Modifica luogo') : tt('Nuovo luogo')}
      onClose={onClose}
      footer={
        <Pulsante type="submit" form="luogo-form" isLoading={busy}>
          {editing ? tt('Salva le modifiche') : tt('Aggiungi il luogo')}
        </Pulsante>
      }
    >
      <form id="luogo-form" className="frm grp" onSubmit={submit} noValidate style={{ overflow: 'visible' }}>
        <Gruppo titolo={tt('Trova il luogo')}>
          <div style={{ display: 'grid', gap: 8 }}>
            <Campo
              label={tt('Cerca su Google Maps')}
              icon="search"
              type="search"
              value={query}
              onChange={setQuery}
              placeholder={tt('Nome o indirizzo')}
              enterKeyHint="search"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void search()
                }
              }}
              trailing={
                <button type="button" className="fa-btn soft sm" style={{ minHeight: 36, padding: '0 16px' }} disabled={searching || !query.trim()} onClick={() => void search()}>
                  {searching ? <Loader size={16} label={tt('Ricerca in corso')} /> : tt('Cerca')}
                </button>
              }
            />
            {searchError ? (
              <span className="fa-help bad" role="alert">
                <Sv name="err" size={16} />
                {searchError}
              </span>
            ) : null}
            {results && results.length === 0 ? <span className="fa-help">{tt('Nessun risultato: prova con un altro nome o aggiungi la città.')}</span> : null}
            {results && results.length > 0 ? (
              <ul className="fa-list" aria-label={tt('Risultati')}>
                {results.map((r) => (
                  <li key={r.placeId}>
                    <button type="button" className="fa-row" style={{ minHeight: 52, gridTemplateColumns: '20px minmax(0,1fr) auto', width: '100%' }} onClick={() => void pick(r)}>
                      <Sv name="pin" size={20} />
                      <span style={{ minWidth: 0 }}>
                        <span className="t" style={{ display: 'block' }}>
                          {r.testo}
                        </span>
                        <span className="s" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {r.dettaglio}
                        </span>
                      </span>
                      <span />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {results ? <span className="fa-help">{tt('Risultati da Google Maps')}</span> : null}
          </div>
          <Campo
            label={tt('Oppure incolla un link di Google Maps')}
            icon="link"
            value={mapsUrl}
            onChange={onLink}
            placeholder={tt('es. maps.app.goo.gl/…')}
            autoComplete="off"
            enterKeyHint="search"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void leggiLink()
              }
            }}
            trailing={<PulsanteIcona icon="search" label={tt('Cerca il link')} isDisabled={leggoLink || !mapsUrl.trim()} onPress={() => void leggiLink()} />}
            positive={linkHint?.ok ? linkHint.text : undefined}
            hint={leggoLink ? tt('Leggo il link…') : linkHint ? (linkHint.ok ? undefined : linkHint.text) : undefined}
          />
          {daGoogle ? <RiquadroGoogle luogo={daGoogle} /> : null}
        </Gruppo>

        <Gruppo titolo={tt('Il luogo')}>
          <Campo label={tt('Nome')} value={name} onChange={setName} maxLength={120} placeholder={tt('es. Mercato centrale')} />
          {doppioni.length > 0 ? (
            <span className="fa-help" role="status">
              <Sv name="warn" size={16} />
              {tt('{v0}. Puoi salvare lo stesso.', { v0: testoDoppione(name.trim(), doppioni[0]) })}
            </span>
          ) : null}
          <Campo label={tt('Nome nella lingua del posto')} value={nameLocal} onChange={setNameLocal} maxLength={120} hint={tt('Da mostrare a un tassista')} placeholder={tt('Copialo da Google Maps')} />
          <Campo label={tt('Città')} icon="pin" value={city} onChange={setCity} autoComplete="off" placeholder={tt('Città')} />
          <Riquadri<string>
            label={tt('Categoria')}
            cols={4}
            value={catScelta}
            deselezionabile
            onChange={(v) => {
              if (v === ALTRA) return (setOtherCat(true), setCategory(''))
              setOtherCat(false)
              setCategory(v)
            }}
            options={[...catOpzioni.map((c) => ({ value: c, label: nomeCategoria(c), glifo: glifoCategoria(c) })), { value: ALTRA, label: tt('Altra…'), glifo: 'g-plus' }]}
          >
            {otherCat ? <Campo label={tt('Nuova categoria')} hideLabel value={category} onChange={setCategory} placeholder={tt('es. Terme')} maxLength={40} autoFocus /> : null}
            {otherCat ? <SceltaIcona value={icona ?? iconaDalNome(category)} onChange={setIcona} /> : null}
          </Riquadri>
          <Riquadri<PlaceStatus> label={tt('Stato')} cols={3} value={status} onChange={(v) => v && setStatus(v)} options={SCELTE}>
            <span className="fa-help">{tt('«In programma» si mette da solo quando il luogo è in una tappa.')}</span>
          </Riquadri>
          <Campo label={tt('Sito web')} icon="link" type="url" inputMode="url" value={website} onChange={setWebsite} placeholder="https://…" autoComplete="off" />
        </Gruppo>

        <Gruppo titolo={tt('La visita')}>
          {place ? (
            <div className="fa-fld" role="group" aria-label={tt('La mia preferenza')}>
              {tt('La mia preferenza')}
              <div className="fa-chips wrap">
                <Chip on={pref === 'must'} onPress={() => void scegliPref('must')}>{tt('Da non perdere')}</Chip>
                <Chip on={pref === 'if_time'} onPress={() => void scegliPref('if_time')}>{tt('Se c’è tempo')}</Chip>
              </div>
              <span className="fa-help">{tt('La vedi solo tu, gli altri non la vedono.')}</span>
            </div>
          ) : null}
          <div className="fa-fld" role="group" aria-label={tt('Quanto ci si ferma')}>
            {tt('Quanto ci si ferma')}
            <div className="fa-chips wrap">
              {DURATE.map(([m, l]) => (
                <Chip key={m} on={rapida === m} onPress={() => (setAltraDurata(false), setVisit(rapida === m ? '' : formatDuration(m)))}>
                  {l}
                </Chip>
              ))}
              <Chip on={altraDurata || (rapida === null && !!visit.trim())} onPress={() => setAltraDurata(true)}>
                {tt('Altro…')}
              </Chip>
            </div>
          </div>
          {altraDurata || (rapida === null && !!visit.trim()) ? <CampoDurata label={tt('Durata')} value={visit} onChange={setVisit} placeholder={tt('es. 1h 15min')} /> : null}
          <OrariEditor value={spec} onChange={setSpec} legacyText={place?.openingHours} />
          <Campo label={tt('Note')} textarea value={notes} onChange={setNotes} placeholder={tt('es. Meglio andarci al mattino presto')} />
        </Gruppo>

        <div ref={posRef} style={{ scrollMarginTop: 16, display: 'grid' }}>
          <Gruppo titolo={tt('Posizione')}>
            <Campo
              label={tt('Indirizzo')}
              icon="pin"
              value={address}
              onChange={setAddress}
              placeholder={tt('Via e numero')}
              hint={lat.trim() && lng.trim() ? tt('La posizione sulla mappa c’è già.') : tt('Per la posizione sulla mappa cerca il luogo o incolla un link di Google Maps.')}
            />
          </Gruppo>
        </div>

        {visite.length > 0 || prenotazioni.length > 0 ? (
          <Gruppo titolo={tt('Nel viaggio')}>
            {visite.length > 0 ? (
              <div className="fa-fld" role="group" aria-label={tt('Visite')}>
                {tt('Visite')}
                <ul className="fa-list">
                  {visite.map((v) => (
                    <li key={v.itemId} className="fa-row" style={{ minHeight: 44, gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                      <span className="t">{formatShort(v.date)}{v.time ? ` · ${ora(v.time)}` : ''}</span>
                      <span className="s">{v.city}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {prenotazioni.length > 0 ? (
              <div className="fa-fld" role="group" aria-label={tt('Prenotazioni')}>
                {tt('Prenotazioni')}
                <ul className="fa-list">
                  {prenotazioni.map((b) => (
                    <li key={b.id} className="fa-row" style={{ minHeight: 44, gridTemplateColumns: 'minmax(0,1fr)' }}>
                      <span className="t">{b.title}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Gruppo>
        ) : null}

        <AltriDettagli pieni={compilati([lat, lng])} contenuto={tt('Latitudine e longitudine')} errore={erroreCoord ? tentativi : undefined} apriSeCompilati={false}>
          <div className="fa-2c">
            <Campo label={tt('Latitudine')} inputMode="decimal" value={lat} onChange={setLat} autoComplete="off" placeholder={tt('es. 34,9671')} />
            <Campo label={tt('Longitudine')} inputMode="decimal" value={lng} onChange={setLng} autoComplete="off" placeholder={tt('es. 135,7727')} />
          </div>
        </AltriDettagli>
        {place ? (
          <Pulsante color="tertiary" iconLeading="archive" isLoading={occ === 'archivia'} onPress={() => void archivia()}>
            {tt('Archivia il luogo')}
          </Pulsante>
        ) : null}
        {error ? (
          <span className="fa-help bad" role="alert">
            <Sv name="err" size={16} />
            {error}
          </span>
        ) : null}
      </form>
    {nodoConflitto}
    </Foglio>
  )
}
