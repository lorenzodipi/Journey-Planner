// Scheda Luoghi (mock Fa-16…Fa-21, Fa-56, issue #33): Elenco | Mappa con filtri separati, pillole di stato,
// card aperta in linea con «Aggiungi a una tappa», selezione multipla, FAB «+ Luogo».
import { useApriDaLink } from '../lib/apriDaLink'
import { cercaPerRilevanza } from '../lib/cerca'
import { InfoMappa } from '../faraway/InfoMappa'
import { Loader } from '../faraway/Loader'
import { PulsanteSatellite } from '../faraway/PulsanteSatellite'
import { conDipendenze, dipendenze } from '../lib/registro'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useSearch } from 'wouter'
import { countActive, EMPTY_FILTERS, filterPlaces, type PlaceFilters } from '../lib/placeFilter'
import { LUOGHI_VIEW, viewPlaces } from '../lib/placeView'
import { conStato, STATI_LUOGO, STATO_LUOGO, tappaDelLuogo } from '../lib/luoghi'
import { usePlaceFilters } from '../state/placeFilters'
import { usePlaceView } from '../state/placeView'
import { showToast } from '../state/toast'
import { useTrip, useTrips } from '../state/trip'
import type { Place, PlaceStatus, Trip } from '../types'
import type { MapApi, MapPin } from '../ui/MapView'
import { caricaMapView } from '../lib/mappaNativa'
import { usePlacePhoto } from '../ui/usePlacePhoto'
import { Ic } from '../ui/Sprite'
import { Campo, Chip, Pulsante, PulsanteIcona, Segmenti } from '../faraway/base'
import { cx } from '../faraway/cx'
import { Foglio, useConferma } from '../faraway/Foglio'
import { Sv } from '../faraway/icons'
import { discOfPlace, LuogoCard } from '../faraway/Luogo'
import { useUnaAperta } from '../faraway/Righe'
import { BarraGrande, Schermata } from '../faraway/shell'
import { useMappaAccanto, useSottoIlBanner } from '../faraway/mappaAccanto'
import { Vuoto, VuotoFiltro } from '../faraway/Stati'
import { SpostaSheet } from './giorno/SpostaSheet'
import { FiltriSheet } from './luoghi/FiltriSheet'
import { LuogoSheet } from './luoghi/LuogoSheet'
import { TrovaPosizioni } from './luoghi/TrovaPosizioni'
import { elenco, t as tt } from '../i18n'

type Vista = 'elenco' | 'mappa'
type MapViewComponent = typeof import('../ui/MapView').MapView

const VUOTO_STATO: Record<PlaceStatus, { title: string; text: string }> = {
  idea: { title: tt('Nessun luogo da visitare'), text: tt('Qui trovi i luoghi salvati che non sono ancora in un giorno.') },
  planned: { title: tt('Nessun luogo in programma'), text: tt('Quando aggiungi un luogo a un giorno lo trovi qui.') },
  done: { title: tt('Nessun luogo visitato'), text: tt('Quando segni come fatta una tappa, il suo luogo arriva qui.') },
  skipped: { title: tt('Nessun luogo scartato'), text: tt('Quando scarti un luogo lo trovi qui, senza che finisca nel programma.') },
}

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`

/** Barra «Filtri» + pillole di stato (Tutti · Da visitare · In programma · Visitato · Scartato). */
function RigaFiltri({ filters, onChange, onOpen }: { filters: PlaceFilters; onChange: (f: PlaceFilters) => void; onOpen: () => void }) {
  const active = countActive(filters)
  const only = filters.statuses.length === 1 ? filters.statuses[0] : null
  return (
    <div className="fa-frow">
      <button type="button" className={cx('fa-fbtn', active > 0 && 'on')} aria-label={active > 0 ? tt('Apri i filtri, {active} attivi', { active }) : tt('Apri i filtri')} onClick={onOpen}>
        <Sv name="filter" size={18} />
        {tt('Filtri')}
        {active > 0 ? <b>{active}</b> : null}
      </button>
      <div className="fa-chips scroll" role="group" aria-label={tt('Stato')}>
        <Chip on={filters.statuses.length === 0} onPress={() => onChange({ ...filters, statuses: [] })}>
          {tt('Tutti')}
        </Chip>
        {STATI_LUOGO.map((s) => (
          <Chip key={s} on={only === s} onPress={() => onChange({ ...filters, statuses: only === s ? [] : [s] })}>
            {STATO_LUOGO[s].label}
          </Chip>
        ))}
      </div>
    </div>
  )
}

/** Azioni comuni sulle card: aggiungere a un giorno, spostare la tappa, modificare, eliminare. */
function useAzioniLuogo(trip: Trip) {
  const t = useTrips()
  const [ask, confirmNode] = useConferma()
  const [sheet, setSheet] = useState<{ place?: Place; focusPosition?: boolean } | null>(null)
  const [move, setMove] = useState<{ place: Place } | null>(null)

  async function addToDay(place: Place, dayId: string) {
    const index = trip.days.findIndex((d) => d.id === dayId)
    const message = await t.createItem(trip.id, dayId, { title: place.name, kind: 'visit', startTime: '', endTime: '', notes: '', placeId: place.id })
    if (message) showToast(message)
    else showToast(tt('Aggiunto al Giorno {v0}', { v0: index + 1 }))
  }

  async function remove(list: Place[]): Promise<boolean> {
    if (list.length === 0) return false
    // le tappe dei giorni che usano questi luoghi spariscono con loro (una tappa senza il suo luogo resterebbe a metà)
    const ids0 = new Set(list.map((p) => p.id))
    const tappe = trip.days.flatMap((d, i) => d.items.filter((it) => it.placeId && ids0.has(it.placeId)).map((it) => ({ id: it.id, giorno: i + 1, costo: trip.expenses.some((e) => e.source?.kind === 'day_item' && e.source.id === it.id) })))
    const giorni = [...new Set(tappe.map((x) => x.giorno))].sort((a, b) => a - b).map((g) => tt('Giorno {v0}', { v0: g }))
    const one = list.length === 1
    const ok = await ask({
      title: one ? tt('Eliminare «{name}»?', { name: list[0].name }) : tt('Eliminare {length} luoghi?', { length: list.length }),
      message: conDipendenze(
        tappe.length > 0
          ? tt('Si elimina anche dal programma: {v0}.{v1} Puoi annullare subito dopo.', {
              v0: tappe.length === 1 ? tt('la tappa nel {v0}', { v0: giorni[0] }) : tt('{n} tappe ({v0})', { n: tappe.length, v0: elenco(giorni) }),
              v1: tappe.some((x) => x.costo) ? tt(' Le spese collegate restano in Spese.') : '',
            })
          : tt('Puoi annullare subito dopo.'),
        // le tappe le dice già il messaggio: dalle dipendenze (la prima voce sono le tappe) restano i documenti
        one ? dipendenze(trip, 'luogo', list[0].id).slice(tappe.length > 0 ? 1 : 0) : [],
      ),
      confirm: one ? tt('Elimina il luogo') : tt('Elimina {length} luoghi', { length: list.length }),
      cancel: one ? tt('Tieni il luogo') : tt('Tieni i luoghi'),
      destructive: true,
    })
    if (!ok) return false
    const ids = list.map((p) => p.id)
    const idTappe = tappe.map((x) => x.id)
    const message = await t.setPlacesDeleted(ids, true, idTappe) // una richiesta per i luoghi, una per le loro tappe
    if (message) {
      showToast(message)
      return false
    }
    showToast(one ? tt('Luogo eliminato') : tt('{length} luoghi eliminati', { length: list.length }), { label: tt('Annulla'), run: () => void t.setPlacesDeleted(ids, false, idTappe) })
    return true
  }

  const tappa = move ? tappaDelLuogo(trip, move.place.id) : null
  const nodes = (
    <>
      {confirmNode}
      {sheet ? <LuogoSheet key={sheet.place?.id ?? 'new'} trip={trip} place={sheet.place} focusPosition={sheet.focusPosition} open onClose={() => setSheet(null)} /> : null}
      {move && tappa ? (
        <SpostaSheet
          trip={trip}
          current={trip.days[tappa.dayIndex]}
          open
          title={tt('Sposta in un altro giorno')}
          preferCity={move.place.city}
          onClose={() => setMove(null)}
          onMove={async (dayId) => {
            const m = await t.moveItemToDay(trip.id, tappa.item.id, dayId)
            if (!m) showToast(tt('Spostato al Giorno {v0}', { v0: trip.days.findIndex((d) => d.id === dayId) + 1 }))
            return m
          }}
        />
      ) : null}
    </>
  )
  return {
    nodes,
    addToDay,
    remove,
    edit: (place: Place, focusPosition = false) => setSheet({ place, focusPosition }),
    create: () => setSheet({}),
    changeDay: (place: Place) => setMove({ place }),
  }
}

export function Luoghi() {
  const search = useSearch()
  const [, navigate] = useLocation()
  const vista: Vista = new URLSearchParams(search).get('vista') === 'mappa' ? 'mappa' : 'elenco'
  const setVista = (v: Vista) => navigate(v === 'mappa' ? '/luoghi?vista=mappa' : '/luoghi', { replace: true })
  // finestra espansa (pieghevole in orizzontale, computer): elenco a sinistra largo come un telefono e mappa a destra
  const accanto = useMappaAccanto()
  // con la mappa accanto, «Ingrandisci» apre la mappa a tutta pagina (la vista Mappa del telefono, senza «Elenco | Mappa»)
  if (accanto) return vista === 'mappa' ? <Mappa setVista={setVista} grande /> : <Elenco setVista={setVista} conMappa />
  return vista === 'mappa' ? <Mappa setVista={setVista} /> : <Elenco setVista={setVista} />
}

function sottotitolo(places: Place[]): string {
  if (places.length === 0) return tt('Nessun luogo')
  const cities = new Set(places.map((p) => p.city.trim().toLowerCase()).filter(Boolean)).size
  return [n(places.length, tt('luogo'), tt('luoghi')), cities > 0 ? n(cities, tt('città'), tt('città')) : ''].filter(Boolean).join(' · ')
}

/** Ricerca nei luoghi, sotto la barra: si apre con «Cerca». */
function CampoCerca({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <Campo label={tt('Cerca nei tuoi luoghi')} hideLabel icon="search" type="search" value={value} onChange={onChange} placeholder={tt('Nome, città o categoria')} autoFocus enterKeyHint="search" />
}

/* ------------------------------------------------------------------ Elenco */

function Elenco({ setVista, conMappa }: { setVista: (v: Vista) => void; conMappa?: boolean }) {
  const trip = useTrip()
  const places = useMemo(() => conStato(trip), [trip])
  const [filters, setFilters] = usePlaceFilters('luoghi', trip.id)
  const [view, setView] = usePlaceView(trip.id, LUOGHI_VIEW)
  const [filtriOpen, setFiltriOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [text, setText] = useState('')
  const [selecting, setSelecting] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const card = useUnaAperta()
  const az = useAzioniLuogo(trip)
  const [archOpen, setArchOpen] = useState(false)
  // con la mappa accanto: il luogo scelto (pin acceso sulla mappa, card evidenziata nell'elenco)
  const [evidenza, setEvidenza] = useState<string | null>(null)
  const archiviati = trip.archivedPlaces ?? []
  const t = useTrips()

  const visible = filterPlaces(places, filters, searchOpen ? text : '')
  const dayIndex = (id: string) => tappaDelLuogo(trip, id)?.dayIndex
  const groups = viewPlaces(visible, view, { dayIndex, categoryOrder: trip.categories.map((c) => c.label) })
  const chosen = visible.filter((p) => sel.has(p.id))
  const allSelected = visible.length > 0 && chosen.length === visible.length
  const original = (p: Place) => trip.places.find((x) => x.id === p.id) ?? p

  /** Pin toccato sulla mappa: l'elenco scorre fino alla card del luogo e la evidenzia (la mappa resta dov'è). */
  function daMappa(id: string | null) {
    setEvidenza(id)
    if (!id) return
    const el = document.querySelector<HTMLElement>(`[data-luogo="${CSS.escape(id)}"]`)
    if (!el) return
    const piano = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'center', behavior: piano ? 'auto' : 'smooth' })
    // il focus va sulla card (per chi usa la tastiera) senza l'anello: la card è già evidenziata
    el.querySelector<HTMLElement>('.tg')?.focus({ preventScroll: true, focusVisible: false } as FocusOptions)
  }

  // da un link (la ricerca in Altro): si apre anche se i filtri lo nascondevano
  useApriDaLink(
    (id) => trip.places.some((p) => p.id === id),
    (id) => {
      setFilters(EMPTY_FILTERS)
      card.setOpen(id)
      if (conMappa) setEvidenza(id)
    },
  )

  const stopSelecting = () => (setSelecting(false), setSel(new Set()))
  const startSelecting = (id?: string) => {
    card.setOpen(null)
    setSelecting(true)
    setSel(new Set(id ? [id] : []))
    // dal cestino la pagina cambia aspetto (niente filtri, «Seleziona tutti»): si riparte dall'inizio. Da una card si resta lì.
    if (!id) window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }
  const toggleSel = (id: string) =>
    setSel((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // il tasto «indietro» esce dalla selezione
  useEffect(() => {
    if (!selecting) return
    const root = document.documentElement
    root.setAttribute('data-card-open', '')
    const close = () => stopSelecting()
    window.addEventListener('fa:close-card', close)
    return () => {
      root.removeAttribute('data-card-open')
      window.removeEventListener('fa:close-card', close)
    }
  }, [selecting])

  const only = filters.statuses.length === 1 && countActive(filters) === 1 && !text ? filters.statuses[0] : null
  const empty = trip.places.length === 0

  const bar = selecting ? (
    <BarraGrande
      title={chosen.length === 0 ? tt('Tocca i luoghi') : n(chosen.length, tt('selezionato'), tt('selezionati'))}
      sub={tt('Scegli i luoghi da eliminare')}
      actions={
        <button type="button" className="fa-btn soft sm" onClick={stopSelecting}>
          {tt('Annulla')}
        </button>
      }
    />
  ) : (
    <BarraGrande
      title={tt('Luoghi')}
      sub={sottotitolo(trip.places)}
      actions={
        empty ? (
          <PulsanteIcona icon={searchOpen ? 'close' : 'search'} label={searchOpen ? tt('Chiudi la ricerca') : tt('Cerca un luogo')} expanded={searchOpen} onPress={() => (setSearchOpen(!searchOpen), setText(''))} />
        ) : (
          <>
            <PulsanteIcona icon={searchOpen ? 'close' : 'search'} label={searchOpen ? tt('Chiudi la ricerca') : tt('Cerca un luogo')} expanded={searchOpen} onPress={() => (setSearchOpen(!searchOpen), setText(''))} />
            <PulsanteIcona className="dng" icon="trash" label={tt('Elimina dei luoghi')} onPress={() => startSelecting()} />
          </>
        )
      }
    />
  )

  return (
    <Schermata
      bar={bar}
      tabs={!selecting}
      fab={empty || selecting ? null : { label: tt('Luogo'), aria: tt('Aggiungi un luogo'), onPress: az.create }}
      className={cx(selecting && 'fa-selmode', conMappa && 'fa-lmappa')}
      fisso
      fissa={
        selecting ? null : (
          <>
            {searchOpen ? <CampoCerca value={text} onChange={setText} /> : null}
            {conMappa ? null : (
            <Segmenti
              label={tt('Vista')}
              value="elenco"
              options={[
                { value: 'elenco', label: tt('Elenco') },
                { value: 'mappa', label: tt('Mappa') },
              ]}
              onChange={(v) => setVista(v as Vista)}
            />
            )}
            {empty ? null : <RigaFiltri filters={filters} onChange={setFilters} onOpen={() => setFiltriOpen(true)} />}
          </>
        )
      }
      overlay={
        <>
          {selecting ? (
            <div className="fa-selbar">
              <Pulsante color="tertiary-destructive" iconLeading="trash" isDisabled={chosen.length === 0} onPress={() => void az.remove(chosen.map(original)).then((ok) => ok && stopSelecting())}>
                {chosen.length === 0 ? tt('Elimina') : chosen.length === 1 ? tt('Elimina 1 luogo') : tt('Elimina {length} luoghi', { length: chosen.length })}
              </Pulsante>
            </div>
          ) : null}
          {filtriOpen ? (
            <FiltriSheet
              trip={trip}
              places={places}
              open
              filters={filters}
              view={view}
              onApply={(f, v) => {
                setFilters(f)
                if (v) setView(v)
              }}
              onClose={() => setFiltriOpen(false)}
            />
          ) : null}
          {az.nodes}
          {conMappa ? <MappaAccanto places={visible} selectedId={selecting ? null : evidenza} onSelect={daMappa} onIngrandisci={() => setVista('mappa')} /> : null}
        </>
      }
    >
      {empty ? (
        <Vuoto art="vuotoLuoghi" title={tt('Nessun luogo salvato')} text={tt('Salva qui ristoranti, templi e viste da non perdere. Poi li metti nei giorni che vuoi.')} action={tt('Aggiungi un luogo')} onAction={az.create} />
      ) : (
        <>
          {selecting ? null : <TrovaPosizioni />}
          {visible.length === 0 ? (
            only ? (
              <VuotoFiltro title={VUOTO_STATO[only].title} text={VUOTO_STATO[only].text} action={tt('Mostra tutti i luoghi')} onAction={() => setFilters(EMPTY_FILTERS)} />
            ) : (
              <VuotoFiltro title={tt('Nessun luogo con questi filtri')} text={text ? tt('Nessun luogo ha questo nome: prova a scriverlo in un altro modo.') : tt('Prova a togliere qualche filtro.')} action={tt('Mostra tutti i luoghi')} onAction={() => (setFilters(EMPTY_FILTERS), setText(''))} />
            )
          ) : null}
          {selecting && visible.length > 0 ? (
            <button
              type="button"
              className="fa-card fa-selall"
              role="checkbox"
              aria-checked={allSelected ? true : chosen.length > 0 ? 'mixed' : false}
              onClick={() => setSel(allSelected ? new Set() : new Set(visible.map((p) => p.id)))}
            >
              <span className={cx('fa-cbx', chosen.length > 0 && 'on')} aria-hidden="true">
                {allSelected ? <Sv name="check" size={16} /> : chosen.length > 0 ? <Sv name="minus" size={16} /> : null}
              </span>
              <span className="t">{allSelected ? tt('Deseleziona tutti') : tt('Seleziona tutti')}</span>
              <span className="fa-c">
                {tt('{length} su {length2}', { length: chosen.length, length2: visible.length })}
              </span>
            </button>
          ) : null}
          {groups.map((g) => (
            <section key={g.key} aria-label={g.title || tt('Luoghi')} style={{ display: 'grid', gap: 8 }}>
              {g.title ? (
                <div className="fa-sech">
                  <h2 className="fa-h3">{g.title}</h2>
                  <span className="fa-c">{n(g.places.length, tt('luogo'), tt('luoghi'))}</span>
                </div>
              ) : null}
              <div className="k-Luoghi">
                <div className="list">
                  {g.places.map((p) => (
                    <LuogoCard
                      key={p.id}
                      trip={trip}
                      place={original(p)}
                      open={card.isOpen(p.id)}
                      // con la mappa accanto la card accende il suo pin, ma la mappa non si sposta
                      onToggle={() => (card.toggle(p.id), conMappa && setEvidenza(p.id))}
                      onAddToDay={(dayId) => az.addToDay(original(p), dayId)}
                      onChangeDay={() => az.changeDay(original(p))}
                      onEdit={() => az.edit(original(p))}
                      onDelete={() => void az.remove([original(p)])}
                      selecting={selecting}
                      selected={selecting ? sel.has(p.id) : conMappa && evidenza === p.id}
                      ancora={conMappa ? p.id : undefined}
                      onSelect={() => toggleSel(p.id)}
                      onLongPress={() => startSelecting(p.id)}
                    />
                  ))}
                </div>
              </div>
            </section>
          ))}
        </>
      )}
      {archiviati.length > 0 ? (
        <button type="button" className="fa-lnk" style={{ justifySelf: 'start' }} onClick={() => setArchOpen(true)}>
          {tt('Archiviati ({length})', { length: archiviati.length })}
        </button>
      ) : null}
      <Foglio open={archOpen} title={tt('Luoghi archiviati')} onClose={() => setArchOpen(false)}>
        <ul className="fa-list">
          {archiviati.map((p) => (
            <li key={p.id} className="fa-row" style={{ minHeight: 52, gridTemplateColumns: 'minmax(0,1fr) auto' }}>
              <span style={{ minWidth: 0 }}>
                <span className="t" style={{ display: 'block' }}>{p.name}</span>
                {p.city ? <span className="s" style={{ display: 'block' }}>{p.city}</span> : null}
              </span>
              <Pulsante
                size="sm"
                color="secondary"
                onPress={async () => {
                  const m = await t.archivePlace(p.id, false)
                  showToast(m ?? tt('«{name}» ripristinato', { name: p.name }))
                  if (!m && archiviati.length === 1) setArchOpen(false)
                }}
              >
                {tt('Ripristina')}
              </Pulsante>
            </li>
          ))}
        </ul>
      </Foglio>
    </Schermata>
  )
}

/* ------------------------------------------------------------------ Mappa */

/** La foto di Google Maps del luogo (#20) nel disco della card della Mappa, se c'è; sotto resta il disco. */
function FotoLuogo({ place }: { trip: Trip; place: Place }) {
  const photo = usePlacePhoto(place)
  const url = photo.status === 'ready' ? photo.photo.url : null
  const [bad, setBad] = useState<string | null>(null)
  return (
    <span className="fa-foto">
      <Ic name={discOfPlace(place)} size={44} />
      {url && bad !== url ? <img src={url} alt={tt('Foto di {name}', { name: place.name })} decoding="async" referrerPolicy="no-referrer" onError={() => setBad(url)} /> : null}
    </span>
  )
}

/** Chi ha scattato la foto, con il link al suo profilo: lo chiedono le condizioni di Google. */
function CreditoFoto({ place }: { trip: Trip; place: Place }) {
  const photo = usePlacePhoto(place)
  if (photo.status !== 'ready') return null
  const { autore, autoreUrl } = photo.photo
  return (
    <p className="fa-c" style={{ marginTop: 16 }}>
      {tt('Foto:{v0}', { v0: ' ' })}
      {autore ? (
        autoreUrl ? (
          <a href={autoreUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>
            {autore}
          </a>
        ) : (
          autore
        )
      ) : null}
      {autore ? ' · ' : ''}
      {tt('Google Maps')}
    </p>
  )
}

/** La mappa a destra dell'elenco (finestra espansa): gli stessi luoghi dell'elenco, con gli stessi filtri e la ricerca.
 *  Toccare un pin non apre una card sulla mappa: lo dice all'elenco, che scorre fino al luogo. */
function MappaAccanto({ places, selectedId, onSelect, onIngrandisci }: { places: Place[]; selectedId: string | null; onSelect: (id: string | null) => void; onIngrandisci: () => void }) {
  const trip = useTrip()
  const [View, setView] = useState<MapViewComponent | null>(null)
  const [loadError, setLoadError] = useState(false)
  const api = useRef<MapApi | null>(null)
  const box = useRef<HTMLElement>(null)

  useEffect(() => {
    let active = true
    caricaMapView().then(
      (V) => active && setView(() => V),
      () => active && setLoadError(true),
    )
    return () => {
      active = false
    }
  }, [])

  // la mappa parte sotto quello che sta sopra l'app (il banner della demo) e sale con lo scorrimento fino al bordo in alto
  useSottoIlBanner(box)

  const withPos = places.filter((p) => p.lat != null && p.lng != null)
  const pins: MapPin[] = useMemo(
    () => withPos.map((p) => ({ id: p.id, lat: p.lat as number, lng: p.lng as number, name: p.name, color: '', symbol: `${discOfPlace(p)}-w` })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [withPos.map((p) => `${p.id}:${p.lat}:${p.lng}:${p.category}`).join('|')],
  )

  return (
    <aside ref={box} className="fa-lmap" aria-label={tt('Mappa')}>
      <InfoMappa tipo="luoghi" />
      <div className="fa-map">
        {View ? (
          <View pins={pins} center={trip.center} selectedId={selectedId} onSelect={onSelect} cluster onCluster={(ids) => api.current?.zoomTo(ids)} apiRef={api} />
        ) : (
          <p className="fa-m fa-mapmsg" role="status">
            {loadError ? tt('Per vedere la mappa serve la connessione.') : <Loader size={32} label={tt('Caricamento della mappa')} />}
          </p>
        )}
        <div className="fa-mapctl">
          <button type="button" className="fa-ib" aria-label={tt('Ingrandisci la mappa')} onClick={onIngrandisci}>
            <Sv name="espandi" size={22} />
          </button>
          <PulsanteSatellite />
          <button type="button" className="fa-ib" aria-label={tt('La mia posizione')} onClick={() => api.current?.locate()}>
            <Sv name="pin" size={22} />
          </button>
        </div>
      </div>
    </aside>
  )
}

/** Vista Mappa. `grande`: la mappa a tutta pagina aperta da «Ingrandisci» con la mappa accanto (finestra espansa): niente
 *  «Elenco | Mappa», gli stessi filtri dell'elenco e «Riduci» per tornare a elenco e mappa affiancati. */
function Mappa({ setVista, grande }: { setVista: (v: Vista) => void; grande?: boolean }) {
  const trip = useTrip()
  const places = useMemo(() => conStato(trip), [trip])
  const [filters, setFilters] = usePlaceFilters(grande ? 'luoghi' : 'mappa', trip.id)
  const [filtriOpen, setFiltriOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [text, setText] = useState('')
  const [View, setView] = useState<MapViewComponent | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [cardOpen, setCardOpen] = useState(false)
  const [clusterIds, setClusterIds] = useState<string[] | null>(null)
  const [noPos, setNoPos] = useState<{ ids: string[]; i: number } | null>(null)
  const [noPosDismissed, setNoPosDismissed] = useState('')
  const api = useRef<MapApi | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(0)
  const az = useAzioniLuogo(trip)

  // il codice della mappa si scarica solo quando si apre la Mappa
  useEffect(() => {
    let active = true
    caricaMapView().then(
      (V) => active && setView(() => V),
      () => active && setLoadError(true),
    )
    return () => {
      active = false
    }
  }, [])

  // la mappa riempie lo spazio tra la barra in alto e le schede (anche con il banner della demo sopra)
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('.fa-mapmode')
    if (!el) return
    const top = el.getBoundingClientRect().top + window.scrollY
    el.style.height = top > 0 ? `calc(100dvh - ${Math.round(top)}px)` : ''
  }, [])

  const visible = filterPlaces(places, filters)
  const withPos = visible.filter((p) => p.lat != null && p.lng != null)
  const withoutPos = visible.filter((p) => p.lat == null || p.lng == null)
  const filterKey = JSON.stringify(filters)
  const original = (id: string) => trip.places.find((x) => x.id === id)

  const pins: MapPin[] = useMemo(
    () => withPos.map((p) => ({ id: p.id, lat: p.lat as number, lng: p.lng as number, name: p.name, color: '', symbol: `${discOfPlace(p)}-w` })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [withPos.map((p) => `${p.id}:${p.lat}:${p.lng}:${p.category}`).join('|')],
  )

  // card «senza posizione» con i filtri attivi: compare da sola se i filtri ne trovano
  const autoNoPos = countActive(filters) > 0 && withoutPos.length > 0 && noPosDismissed !== filterKey && !selectedId && !clusterIds ? { ids: withoutPos.map((p) => p.id), i: 0 } : null
  const nopos = noPos ?? autoNoPos
  const selected = selectedId ? original(selectedId) : undefined

  const showCard = Boolean(selected || clusterIds || nopos)
  useEffect(() => {
    const el = cardRef.current
    if (!el) return setCardH(0)
    const ro = new ResizeObserver(() => setCardH(el.getBoundingClientRect().height))
    ro.observe(el)
    return () => ro.disconnect()
  }, [showCard, selectedId, clusterIds, nopos?.ids.join(',')])

  function select(id: string | null) {
    setSelectedId(id)
    setCardOpen(false)
    setClusterIds(null)
    setNoPos(null)
    if (id === null && autoNoPos) setNoPosDismissed(filterKey)
  }
  function pickFromSearch(p: Place) {
    setSearchOpen(false)
    setText('')
    if (p.lat != null && p.lng != null) {
      select(p.id)
      api.current?.flyTo(p.id)
    } else {
      setSelectedId(null)
      setClusterIds(null)
      setNoPos({ ids: [p.id], i: 0 })
    }
  }

  const q = text.trim().toLowerCase()
  const results = searchOpen && q ? cercaPerRilevanza(visible, q, (p) => p.name, (p) => [p.nameLocal, p.city, p.category, p.address, p.note]).slice(0, 6) : []
  const np = nopos ? original(nopos.ids[Math.min(nopos.i, nopos.ids.length - 1)]) : undefined
  const fabHidden = (cardOpen && Boolean(selected)) || trip.places.length === 0

  return (
    <Schermata
      bare
      className={cx('fa-mapmode', grande && 'fa-mapgrande')}
      bar={<BarraGrande title={tt('Luoghi')} sub={sottotitolo(trip.places)} actions={<PulsanteIcona icon={searchOpen ? 'close' : 'search'} label={searchOpen ? tt('Chiudi la ricerca') : tt('Cerca un luogo')} expanded={searchOpen} onPress={() => (setSearchOpen(!searchOpen), setText(''))} />} />}
      overlay={
        <>
          {fabHidden ? null : (
            <button type="button" className="fa-fab" aria-label={tt('Aggiungi un luogo')} onClick={az.create} style={showCard ? { bottom: `calc(64px + env(safe-area-inset-bottom, 0px) + ${Math.round(cardH) + 24}px)` } : undefined}>
              <Sv name="plus" size={24} />
              {tt('Luogo')}
            </button>
          )}
          {filtriOpen ? <FiltriSheet trip={trip} places={places} open filters={filters} onApply={(f) => (setFilters(f), select(null), setNoPosDismissed(''))} onClose={() => setFiltriOpen(false)} /> : null}
          {az.nodes}
        </>
      }
    >
      <div className="fa-maptop">
        {searchOpen ? (
          <div style={{ position: 'relative', display: 'grid', gap: 8 }}>
            <CampoCerca value={text} onChange={setText} />
            {results.length > 0 ? (
              <ul className="fa-list fa-mapres" aria-label={tt('Luoghi trovati')}>
                {results.map((p) => (
                  <li key={p.id}>
                    <button type="button" className="fa-row" onClick={() => pickFromSearch(p)}>
                      <Ic name={discOfPlace(p)} size={44} />
                      <span style={{ minWidth: 0 }}>
                        <span className="t" style={{ display: 'block' }}>
                          {p.name}
                        </span>
                        <span className="s" style={{ display: 'block' }}>
                          {[p.city, p.lat == null ? tt('Senza posizione') : STATO_LUOGO[p.status].label].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="end" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : q ? (
              <span className="fa-help">{tt('Nessun luogo con questo nome.')}</span>
            ) : null}
          </div>
        ) : null}
        {grande ? null : (
          <Segmenti
            label={tt('Vista')}
            value="mappa"
            options={[
              { value: 'elenco', label: tt('Elenco') },
              { value: 'mappa', label: tt('Mappa') },
            ]}
            onChange={(v) => setVista(v as Vista)}
          />
        )}
        {trip.places.length > 0 ? <RigaFiltri filters={filters} onChange={(f) => (setFilters(f), select(null), setNoPosDismissed(''))} onOpen={() => setFiltriOpen(true)} /> : null}
      </div>
      <InfoMappa tipo="luoghi" />
      <div className="fa-map">
        {View ? (
          <View pins={pins} center={trip.center} selectedId={selectedId} onSelect={select} cluster onCluster={(ids) => (setSelectedId(null), setNoPos(null), setClusterIds(ids))} apiRef={api} />
        ) : (
          <p className="fa-m fa-mapmsg" role="status">
            {loadError ? tt('Per vedere la mappa serve la connessione.') : <Loader size={32} label={tt('Caricamento della mappa')} />}
          </p>
        )}
        <div className="fa-mapctl">
          {grande ? (
            <button type="button" className="fa-ib" aria-label={tt('Riduci la mappa')} onClick={() => setVista('elenco')}>
              <Sv name="riduci" size={22} />
            </button>
          ) : null}
          <PulsanteSatellite />
          <button type="button" className="fa-ib" aria-label={tt('La mia posizione')} onClick={() => api.current?.locate()}>
            <Sv name="pin" size={22} />
          </button>
        </div>
        {showCard ? (
          <div className="fa-mapcard" ref={cardRef}>
            {selected ? (
              <div className="k-Luoghi">
                <div className="list">
                  <LuogoCard
                    trip={trip}
                    place={selected}
                    open={cardOpen}
                    onToggle={() => setCardOpen(!cardOpen)}
                    onAddToDay={(dayId) => az.addToDay(selected, dayId)}
                    onChangeDay={() => az.changeDay(selected)}
                    onEdit={() => az.edit(selected)}
                    onDelete={() => void az.remove([selected]).then((ok) => ok && select(null))}
                    lead={<FotoLuogo key={selected.id} trip={trip} place={selected} />}
                    foot={<CreditoFoto trip={trip} place={selected} />}
                  />
                </div>
              </div>
            ) : clusterIds ? (
              <div className="fa-card xl" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="fa-sech" style={{ padding: '16px 16px 8px' }}>
                  <h2 className="fa-h3">{n(clusterIds.length, tt('luogo qui'), tt('luoghi qui'))}</h2>
                  <button type="button" className="fa-lnk" onClick={() => (api.current?.zoomTo(clusterIds), setClusterIds(null))}>
                    {tt('Ingrandisci')}
                  </button>
                </div>
                {clusterIds.map((id) => {
                  const p = places.find((x) => x.id === id)
                  if (!p) return null
                  return (
                    <div key={id} className="fa-xr">
                      <button type="button" className="fa-row" aria-expanded={false} onClick={() => (setClusterIds(null), setSelectedId(id), setCardOpen(true))}>
                        <Ic name={discOfPlace(p)} size={44} />
                        <span style={{ minWidth: 0 }}>
                          <span className="t" style={{ display: 'block' }}>
                            {p.name}
                          </span>
                          <span className="s" style={{ display: 'block' }}>
                            {[p.city, STATO_LUOGO[p.status].label].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <span className="end">
                          <Sv name="chev" size={20} />
                        </span>
                      </button>
                    </div>
                  )
                })}
              </div>
            ) : np && nopos ? (
              <div className="fa-card xl pad" style={{ display: 'grid', gap: 16, justifyItems: 'start' }}>
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', width: '100%' }}>
                  <Ic name="i-nav-no-pin" size={44} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="fa-b">{np.name}</div>
                    <div className="fa-m">{tt('Non ha una posizione sulla mappa')}</div>
                  </div>
                  {nopos.ids.length > 1 ? (
                    <span className="fa-npnav">
                      <button type="button" className="fa-ib" aria-label={tt('Luogo precedente')} disabled={nopos.i === 0} onClick={() => setNoPos({ ...nopos, i: nopos.i - 1 })}>
                        <Sv name="back" size={20} />
                      </button>
                      <span className="fa-c">
                        {tt('{v0} di {length}', { v0: nopos.i + 1, length: nopos.ids.length })}
                      </span>
                      <button type="button" className="fa-ib" aria-label={tt('Luogo seguente')} disabled={nopos.i >= nopos.ids.length - 1} onClick={() => setNoPos({ ...nopos, i: nopos.i + 1 })}>
                        <Sv name="chevr" size={20} />
                      </button>
                    </span>
                  ) : null}
                </div>
                <p className="fa-m">{tt('Aggiungi l’indirizzo e lo vedi qui, con la strada per arrivarci.')}</p>
                <button type="button" className="fa-btn out" style={{ minHeight: 44, fontSize: 14 }} onClick={() => az.edit(np, true)}>
                  {tt('Aggiungi la posizione')}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        {trip.places.length === 0 ? (
          <div className="fa-mapcard">
            <div className="fa-card xl pad" style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
              <h2 className="fa-h3">{tt('Nessun luogo salvato')}</h2>
              <p className="fa-m">{tt('Salva qui ristoranti, templi e viste da non perdere. Poi li metti nei giorni che vuoi.')}</p>
            </div>
          </div>
        ) : visible.length === 0 ? (
          <div className="fa-mapcard">
            {filters.statuses.length === 1 && countActive(filters) === 1 ? (
              <VuotoFiltro title={VUOTO_STATO[filters.statuses[0]].title} text={VUOTO_STATO[filters.statuses[0]].text} action={tt('Mostra tutti i luoghi')} onAction={() => setFilters(EMPTY_FILTERS)} />
            ) : (
              <VuotoFiltro title={tt('Nessun luogo con questi filtri')} text={tt('Prova a togliere qualche filtro.')} action={tt('Mostra tutti i luoghi')} onAction={() => setFilters(EMPTY_FILTERS)} />
            )}
          </div>
        ) : null}
      </div>
    </Schermata>
  )
}
