// Fogli «Aggiungi tappa» e «Modifica tappa» (mock Fa-14, issue #32): luogo o attività (luoghi salvati o
// testo libero), ora, durata, categoria a pillole, note; in modifica anche costo, «Pagato da» e per chi:
// il costo diventa la spesa collegata in Spese.
import { cercaPerRilevanza, normalizza } from '../../lib/cerca'
import { useConflitto } from '../../faraway/useConflitto'
import { useMemo, useState } from 'react'
import { Autocomplete, Input as AriaInput, Label as AriaLabel, ListBox, ListBoxItem, Text, TextField as AriaTextField } from 'react-aria-components'
import { formatDuration, parseDuration } from '../../lib/duration'
import { formatMoney, parseAmount, round2 } from '../../lib/money'
import type { ItemInput } from '../../lib/tripApi'
import { categoriaDaTappa, iconaSpesaDi } from '../../lib/ricevuta'
import { checkPayers, checkSplit } from '../../lib/ripartizione'
import { DivisioneEditor, PagantiEditor, payersFromRows, sharesFrom, type PayRow } from '../spese/SpesaAvanzata'
import { durata } from '../../lib/tappa'
import { useTrips } from '../../state/trip'
import { useMe } from '../../state/me'
import { ciSonoTutti, perChiIniziale } from '../../lib/presenti'
import { beneficiari } from '../../lib/spese'
import type { Day, DayItem, ItemKind, SplitMode, Trip } from '../../types'
import { schema } from '../../lib/schema'
import { disallineamenti, prenotazioniFisse } from '../../lib/vincoli'
import { Banner, Campo, Chip, Interruttore, Pulsante } from '../../faraway/base'
import { CampoDurata } from '../../faraway/CampoDurata'
import { CampoScelta } from '../../faraway/CampoScelta'
import { formatShort } from '../../lib/dates'
import { CampoCosto } from '../../faraway/CampoImporto'
import { Foglio, useConferma } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { UltimaModifica } from '../../faraway/UltimaModifica'
import { LOCALE, nomeCategoria, t as tt } from '../../i18n'
import { dateInZone } from '../../lib/flights'
import { fxOf } from '../../lib/budget'
import { speseDellaTappa, totaleSpese } from '../../lib/speseTappa'
import { lordo } from '../../lib/rimborsoSpesa'
import { Ic } from '../../ui/Sprite'
import type { Expense } from '../../types'

const PARTS = ['', tt('da solo'), tt('in due'), tt('in tre'), tt('in quattro'), tt('in cinque'), tt('in sei'), tt('in sette'), tt('in otto')]
export const inQuanti = (n: number) => PARTS[n] ?? tt('in {n}', { n })

interface Props {
  trip: Trip
  day: Day
  /** Presente in modifica. */
  item?: DayItem
  open: boolean
  onClose: () => void
  /** Numero del giorno nel viaggio (per «Aggiungi al Giorno 6»). */
  dayNumber: number
  /** Da una prenotazione («＋ Nuova tappa…»): il giorno si sceglie qui (parte da `day`), l'ora è già quella della prenotazione. */
  sceltaGiorno?: boolean
  oraIniziale?: string
  /** Tappa nuova creata: il suo id (la prenotazione la sceglie). */
  onCreata?: (id: string) => void
}

export function TappaSheet({ trip, day: day0, item, open, onClose, dayNumber: dayNumber0, sceltaGiorno, oraIniziale, onCreata }: Props) {
  const [giornoId, setGiornoId] = useState(day0.id)
  const day = (sceltaGiorno && trip.days.find((d) => d.id === giornoId)) || day0
  const dayNumber = sceltaGiorno ? trip.days.findIndex((d) => d.id === day.id) + 1 : dayNumber0
  const [procediConflitto, nodoConflitto] = useConflitto(trip, 'day_items', item?.id)
  const t = useTrips()
  const editing = Boolean(item)
  // la tappa nuova ha già il suo id: vincolo dell'orario e costo si salvano subito dopo, come in modifica
  const [nuovoId] = useState(() => crypto.randomUUID())
  const id = item?.id ?? nuovoId
  const place0 = item?.placeId ? trip.places.find((p) => p.id === item.placeId) : undefined
  // con una spesa collegata «Costo» la modifica; con più spese (collegate dal foglio spesa) si vede l'elenco, che si modifica in Spese
  const spese = item ? speseDellaTappa(trip, item.id) : []
  // con un rimborso (0063) il costo si modifica sullo scontrino: il rimborso resta e si ricalcola
  const linked = spese.length === 1 ? lordo(spese[0]) : undefined
  const piuSpese = spese.length > 1
  const me = useMe(trip)

  const [title, setTitle] = useState(item?.title ?? '')
  const [placeId, setPlaceId] = useState(item?.placeId ?? '')
  const [time, setTime] = useState(item?.time ?? oraIniziale ?? '')
  const [duration, setDuration] = useState(item?.durationMinutes ? formatDuration(item.durationMinutes) : '')
  const [categoryId, setCategoryId] = useState<string>(item?.categoryId ?? place0?.categoryId ?? '')
  const [notes, setNotes] = useState(item?.note ?? '')
  const [cost, setCost] = useState(linked ? String(linked.amount).replace('.', ',') : '')
  const [currency, setCurrency] = useState(linked?.currency ?? trip.localCurrency ?? trip.baseCurrency)
  const [paidBy, setPaidBy] = useState(linked?.paidBy ?? me?.id ?? trip.travelers[0]?.id ?? '')
  // più paganti con la cifra di ciascuno, come in Spese; `null` = una persona sola (quella di «Chi ha pagato»)
  const [payRows, setPayRows] = useState<PayRow[] | null>(() =>
    linked?.payers && linked.payers.length > 1 ? linked.payers.map((p) => ({ id: p.travelerId, text: String(p.amount).replace('.', ','), manuale: true })) : null,
  )
  const [erroreChi, setErroreChi] = useState<string | undefined>()
  // per chi e come si divide il costo, come in Spese (uguali, in %, a importi): `who` è l'elenco esplicito, tutti = nessuna scelta
  const [who, setWho] = useState<string[]>(() => perChiIniziale(trip.travelers, item?.participants?.length ? item.participants : linked && beneficiari(linked, trip.travelers), false))
  const [mode, setMode] = useState<SplitMode>(linked?.splitMode ?? 'equal')
  const [vals, setVals] = useState<Record<string, string>>(() =>
    linked?.splitMode && linked.splitMode !== 'equal' ? Object.fromEntries(linked.shares.map((x) => [x.travelerId, String(linked.splitMode === 'percent' ? (x.percent ?? 0) : (x.amount ?? 0)).replace('.', ',')])) : {},
  )
  const partecipanti = ciSonoTutti(who, trip.travelers) ? [] : who
  const [error, setError] = useState<string | null>(null)
  const [kind, setKind] = useState<ItemKind>(item?.kind ?? 'visit')
  const [vincolata, setVincolata] = useState(item?.timeLock === 'locked')
  const [ask, confirmNode] = useConferma()
  const fisse = item ? prenotazioniFisse(trip, item.id) : []
  const diversi = item ? disallineamenti(trip, { id: item.id, time }) : []
  const [busy, setBusy] = useState(false)
  const [focusTitle, setFocusTitle] = useState(false)

  const cats = useMemo(() => {
    const used = new Map<string, number>()
    for (const p of trip.places) if (p.categoryId) used.set(p.categoryId, (used.get(p.categoryId) ?? 0) + 1)
    return [...trip.categories].sort((a, b) => (used.get(b.id) ?? 0) - (used.get(a.id) ?? 0)).slice(0, 8)
  }, [trip.places, trip.categories])

  const q = title.trim()
  const place = placeId ? trip.places.find((p) => p.id === placeId) : undefined
  // ogni parola, in qualsiasi punto, anche nella città, categoria e note («head» trova «Godzilla Head»); si nasconde solo il
  // luogo già scelto finché il campo ha ancora il suo nome
  const scelto = place && normalizza(place.name) === normalizza(title) ? place.id : ''
  // prima chi ha il testo nel nome (all'inizio meglio), poi chi lo ha solo in città, categoria o note
  const suggestions = focusTitle && q.length >= 1 ? cercaPerRilevanza(trip.places.filter((p) => p.id !== scelto), q, (p) => p.name, (p) => [p.nameLocal, p.city, p.category, p.note]).slice(0, 5) : []

  const amount = cost.trim() ? parseAmount(cost) : null
  // senza un importo maggiore di zero non si mostra niente del costo (chi ha pagato, come dividere): confonderebbe
  const haCosto = (amount ?? 0) > 0
  const people = who.length > 0 ? who.length : trip.travelers.length
  const divisa = mode !== 'equal' && who.length > 1
  const each = amount && people > 0 ? round2(amount / people) : null

  function pickPlace(id: string) {
    const p = trip.places.find((x) => x.id === id)
    if (!p) return
    setPlaceId(id)
    setTitle(p.name)
    if (!categoryId && p.categoryId) setCategoryId(p.categoryId)
    setFocusTitle(false)
  }

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault()
    if (!title.trim()) return setError(tt('Scrivi il luogo o cosa fate in questa tappa.'))
    const minutes = parseDuration(duration)
    if (Number.isNaN(minutes)) return setError(tt('La durata non è chiara: scrivi per esempio 45min o 1h 30min.'))
    if (cost.trim() && (amount === null || amount < 0)) return setError(tt('Il costo non è chiaro: scrivi un importo, per esempio 12,50.'))
    const paganti = payRows ? payersFromRows(payRows) : []
    if (amount && payRows) {
      // il motivo è scritto in rosso sotto «Chi ha pagato»
      if (payRows.some((r) => !r.id) || !checkPayers(amount, paganti, currency).ok) return setError(null)
    } else if (amount && !paidBy) return setErroreChi(tt('Manca chi ha pagato. Scegli una persona.'))
    setErroreChi(undefined)
    if (trip.travelers.length > 1 && who.length === 0) return setError(tt('Scegli almeno una persona.'))
    if (amount && divisa) {
      // il motivo è già scritto (in rosso) sotto le quote: non lo ripeto in fondo
      if (!checkSplit(mode, amount, sharesFrom(mode, who, vals), currency).ok) return setError(null)
    }
    if (!(await procediConflitto())) return
    setBusy(true)
    setError(null)
    // il luogo resta collegato solo se il titolo è ancora il suo
    const keepPlace = place && place.name.trim().toLowerCase() === title.trim().toLowerCase() ? place.id : null
    const input: ItemInput = {
      title,
      kind,
      startTime: time,
      endTime: item?.endTime ?? '',
      notes,
      placeId: keepPlace,
      durationMinutes: minutes === null && !item?.durationMinutes ? undefined : minutes,
      categoryId: categoryId || null,
      ...(editing || partecipanti.length > 0 ? { participants: partecipanti } : {}),
    }
    let message = item ? await t.updateItem(item.id, input) : await t.createItem(trip.id, day.id, input, id)
    const cambiaVincolo = item ? vincolata !== (item.timeLock === 'locked') : vincolata && !!time
    if (!message && schema.timeLock && cambiaVincolo) message = await t.setItemLock(id, vincolata && time ? 'locked' : 'flexible', 'manual')
    if (!message && (amount || linked)) {
      // una spesa collegata dal foglio spesa tiene nome e giorno suoi; quella nata dal «Costo» segue la tappa
      const giornoSpesa = linked ? dateInZone(linked.spentAt, trip.timezone) : undefined
      const tieniSpesa = {
        label: linked && item && linked.label.trim() !== item.title.trim() ? linked.label : title.trim(),
        ...(giornoSpesa && giornoSpesa !== day.date ? { spentDate: giornoSpesa } : {}),
      }
      const catLabel = linked?.category || categoriaDaTappa(trip.categories.find((c) => c.id === categoryId)?.label || place?.category || '')
      message = await t.saveItemCost(trip.id, id, amount ? { ...tieniSpesa, amount, currency, paidBy: payRows ? (paganti[0]?.travelerId ?? paidBy) : paidBy, ...(payRows ? { payers: paganti } : {}), travelerIds: who, category: catLabel, notes: linked?.notes, splitMode: divisa ? mode : 'equal', ...(divisa ? { shares: sharesFrom(mode, who, vals) } : {}) } : null)
    }
    setBusy(false)
    if (message) setError(message)
    else {
      if (!item) onCreata?.(id)
      onClose()
    }
  }

  return (
    <Foglio
      open={open}
      title={editing ? tt('Modifica tappa') : tt('Aggiungi tappa')}
      onClose={onClose}
      footer={
        <Pulsante type="submit" form="tappa-form" isLoading={busy}>
          {editing ? tt('Salva modifiche') : tt('Aggiungi al Giorno {dayNumber}', { dayNumber })}
        </Pulsante>
      }
    >
      <form id="tappa-form" className="frm" onSubmit={submit} noValidate style={{ overflow: 'visible' }}>
        {sceltaGiorno ? <CampoScelta label={tt('Giorno della tappa')} value={day.id} onChange={setGiornoId} options={trip.days.map((d, i) => ({ value: d.id, label: `${tt('Giorno {n}', { n: i + 1 })} · ${formatShort(d.date)}${d.city ? ` · ${d.city}` : ''}` }))} /> : null}
        <div style={{ position: 'relative', display: 'grid', gap: 8 }}>
          {/* Autocomplete della libreria: testo libero, e con le frecce si scorrono i luoghi salvati senza lasciare il campo.
              L'elenco resta sotto il campo (un pannello sopra la pagina finirebbe dietro il foglio). */}
          <Autocomplete
            inputValue={title}
            onInputChange={(v) => {
              setTitle(v)
              setFocusTitle(true)
              // campo svuotato: il luogo scelto prima (senza salvare) non vale più, si può riscegliere
              if (!v.trim()) setPlaceId('')
            }}
            disableAutoFocusFirst
          >
            <AriaTextField className="fa-fld" maxLength={120}>
              <AriaLabel>{tt('Luogo o attività')}</AriaLabel>
              <span className="fa-in">
                <Sv name="pin" size={20} />
                <AriaInput className="" placeholder={tt('Cerca tra i luoghi o scrivi')} autoComplete="off" />
              </span>
            </AriaTextField>
            {suggestions.length > 0 ? (
              <ListBox className="fa-list fa-sugg" aria-label={tt('Luoghi salvati')} onAction={(k) => pickPlace(String(k))}>
                {suggestions.map((p) => (
                  <ListBoxItem key={p.id} id={p.id} textValue={p.name} className="fa-row" style={{ minHeight: 52, gridTemplateColumns: '20px minmax(0,1fr) auto' }}>
                    <Sv name="pin" size={20} />
                    <span style={{ minWidth: 0 }}>
                      <Text slot="label" className="t" style={{ display: 'block' }}>
                        {p.name}
                      </Text>
                      <Text slot="description" className="s" style={{ display: 'block' }}>
                        {[p.city, p.category ? nomeCategoria(p.category) : ''].filter(Boolean).join(' · ')}
                      </Text>
                    </span>
                    <span />
                  </ListBoxItem>
                ))}
              </ListBox>
            ) : null}
          </Autocomplete>
        </div>
        {kind === 'visit' || kind === 'meal' || kind === 'free' || kind === 'note' ? (
          <div className="fa-fld" role="group" aria-label={tt('Tipo di tappa')}>
            {tt('Tipo')}
            <div className="fa-chips wrap">
              {([['visit', tt('Luogo')], ['meal', tt('Pasto')], ['free', tt('Attività libera')], ['note', tt('Nota')]] as [ItemKind, string][]).map(([k, l]) => (
                <Chip key={k} on={kind === k} onPress={() => setKind(k)}>{l}</Chip>
              ))}
            </div>
            {kind === 'free' || kind === 'note' ? <span className="fa-help">{tt('Senza posizione: pause, pasti e note stanno nella lista ma non sulla mappa.')}</span> : null}
          </div>
        ) : null}
        <div className="fa-2c">
          <Campo da00 cancellabile label={tt('Ora')} icon="clock" type="time" value={time} onChange={setTime} />
          <CampoDurata label={tt('Durata')} value={duration} onChange={setDuration} placeholder={place?.visitMinutes ? durata(place.visitMinutes) : '1h 30min'} />
        </div>
        {time && schema.timeLock ? (
          <Interruttore
            label={tt('Orario vincolato')}
            hint={vincolata ? tt('Riordino e «Ottimizza percorso» non spostano questa tappa.') : tt('Flessibile: può essere spostata dall’ottimizzazione.')}
            isSelected={vincolata}
            onChange={async (v) => {
              if (!v && fisse.length) {
                const ok = await ask({ title: tt('Sbloccare l’orario?'), message: tt('«{title}» è a ora fissa: sbloccando la tappa può andare in conflitto. La prenotazione non cambia.', { title: fisse[0].title }), confirm: tt('Sblocca'), cancel: tt('Lascia vincolato'), destructive: false })
                if (!ok) return
              }
              setVincolata(v)
            }}
          />
        ) : null}
        {diversi.map((d) => (
          <Banner key={d.booking.id} tone="ac" icon="warn" title={tt('Orari diversi')} action={<Pulsante size="sm" color="secondary" onPress={() => setTime(d.oraPrenotazione)}>{tt('Verifica')}</Pulsante>}>
            {tt('Tappa {oraTappa}, prenotazione «{title}» {oraPrenotazione}. «Verifica» porta qui l’ora della prenotazione: l’orario cambia solo se salvi.', { oraTappa: d.oraTappa, title: d.booking.title, oraPrenotazione: d.oraPrenotazione })}
          </Banner>
        ))}
        {cats.length > 0 ? (
          <div className="fa-fld" role="group" aria-label={tt('Categoria')}>
            {tt('Categoria')}
            <div className="fa-chips scroll" style={{ overflowX: 'auto' }}>
              {cats.map((c) => (
                <Chip key={c.id} on={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? '' : c.id)}>
                  {nomeCategoria(c.label)}
                </Chip>
              ))}
              <Chip on={!categoryId} onPress={() => setCategoryId('')}>
                {tt('Altro')}
              </Chip>
            </div>
          </div>
        ) : null}
        {/* costo, chi ha pagato e come dividere: uguali in «Aggiungi tappa» e in «Modifica tappa» */}
        {piuSpese ? (
          <SpeseCollegate trip={trip} spese={spese} />
        ) : (
        <>
          <CampoCosto trip={trip} label={tt('Costo')} cost={cost} currency={currency} onChange={(c, v) => (setCost(c), setCurrency(v))} />
          {haCosto ? (
            <PagantiEditor trip={trip} total={amount} currency={currency} rows={payRows} onRows={setPayRows} single={paidBy} onSingle={(pid) => (setPaidBy(pid), setErroreChi(undefined))} error={erroreChi} titolo={tt('Chi ha pagato')} />
          ) : null}
          {haCosto && trip.travelers.length > 1 ? (
            <DivisioneEditor trip={trip} meId={me?.id} mode={mode} onMode={setMode} who={who} onWho={setWho} vals={vals} onVals={setVals} total={amount} currency={currency} />
          ) : null}
          {haCosto && each !== null && amount ? (
            <span className="fa-m" style={{ color: 'var(--ink-muted)' }}>
              {editing ? tt('{v0}La spesa si aggiorna anche in Spese.', { v0: people > 1 && !divisa ? tt('Diviso {v0}: {v1} a testa. ', { v0: inQuanti(people), v1: formatMoney(each, currency) }) : '' }) : tt('{v0}La spesa compare anche in Spese.', { v0: people > 1 && !divisa ? tt('Diviso {v0}: {v1} a testa. ', { v0: inQuanti(people), v1: formatMoney(each, currency) }) : '' })}
            </span>
          ) : null}
        </>
        )}
        <Campo label={tt('Note')} value={notes} onChange={setNotes} placeholder={tt('es. Scarpe comode')} />
        {item ? <UltimaModifica trip={trip} table="day_items" rowId={item.id} /> : null}
        {error ? (
          <span className="fa-help bad" role="alert">
            <Sv name="err" size={16} />
            {error}
          </span>
        ) : null}
      </form>
      {confirmNode}
    {nodoConflitto}
    </Foglio>
  )
}

/** Le spese collegate alla tappa quando sono più d'una: totale ed elenco; si modificano (o si scollegano) in Spese. */
function SpeseCollegate({ trip, spese }: { trip: Trip; spese: Expense[] }) {
  const tot = totaleSpese(spese, fxOf(trip))
  return (
    <div className="fa-fld">
      <span id="spese-tappa">{tot ? tt('Spese collegate · {v0}', { v0: formatMoney(tot.amount, tot.currency) }) : tt('Spese collegate')}</span>
      <ul className="fa-list" aria-labelledby="spese-tappa">
        {spese.map((e) => (
          <li key={e.id} className="fa-row" style={{ cursor: 'default' }}>
            <Ic name={iconaSpesaDi(trip, e)} size={44} />
            <span>
              <span className="t" style={{ display: 'block' }}>
                {e.label}
              </span>
              <span className="s" style={{ display: 'block' }}>
                {new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', timeZone: trip.timezone }).format(new Date(e.spentAt)).replace(/\./g, '')}
              </span>
            </span>
            <span className="amt">{formatMoney(e.amount, e.currency)}</span>
          </li>
        ))}
      </ul>
      <span className="fa-help">{tt('Le spese si modificano in Spese. Per togliere il collegamento apri la spesa e scegli «Nessuna tappa».')}</span>
    </div>
  )
}
