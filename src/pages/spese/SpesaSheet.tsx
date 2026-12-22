// Fogli «Nuova spesa» e «Modifica spesa» (mock Fa-30, #34): nome, importo con il convertitore (si scrive in una
// valuta e si legge l'altra), «Pagata da» obbligatorio, «Diviso tra» a riquadri e «Come dividere», categoria a riquadri.
// Di base: pagata da me, divisa tra tutti, nella valuta del paese.
import { leggiImporto } from '../../lib/calcolo'
import { describeError } from '../../lib/db'
import { SceltaIcona } from '../../faraway/SceltaIcona'
import { glifoCategoria, iconaDalNome } from '../../lib/categoryIcon'
import { useEffect, useState } from 'react'
import { dateInZone } from '../../lib/flights'
import { removeBookingFile } from '../../lib/bookingFiles'
import { fetchFxQuote } from '../../lib/moneyApi'
import { checkPayers, checkSplit } from '../../lib/ripartizione'
import { formatMoney, rateFor, round2, tripCurrencies } from '../../lib/money'
import type { ExpenseInput } from '../../lib/moneyData'
import { CATEGORIE_BASE, catKey } from '../../lib/ricevuta'
import { valutaDelGiorno } from '../../lib/paesi'
import { tripToday } from '../../lib/today'
import { useMe } from '../../state/me'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import { perChiIniziale } from '../../lib/presenti'
import type { Expense, ExpenseFile, SplitMode, Trip } from '../../types'
import { Campo, Chip, Pulsante } from '../../faraway/base'
import { Foglio } from '../../faraway/Foglio'
import { giornoDellaTappa } from '../../lib/speseTappa'
import { CampoTappa } from '../../faraway/CampoTappa'
import { Riquadri } from '../../faraway/Moduli'
import { Sv } from '../../faraway/icons'
import { Importo, scriviImporto } from '../../faraway/CampoImporto'
import { inQuanti } from './testi'
import { lordo } from '../../lib/rimborsoSpesa'
import { CambioRiga, defaultVals, DivisioneEditor, PagantiEditor, payersFromRows, RicevuteEditor, sharesFrom, type PayRow } from './SpesaAvanzata'
import { nomeCategoria, t as tt } from '../../i18n'

const scrivi = scriviImporto
// un calcolo («120+35,50») vale il suo risultato
const leggi = (t: string) => leggiImporto(t)
const NUOVA = '__nuova__'
/** Glifo della categoria di spesa: quello delle categorie base, altrimenti dall'icona scelta o dedotta dal nome. */
function glifoSpesa(label: string): string {
  const base = CATEGORIE_BASE.find((c) => catKey(c.label) === catKey(label))
  return base ? base.icon.replace(/^i-/, 'g-') : glifoCategoria(label)
}

interface Props {
  trip: Trip
  /** Presente in modifica. */
  expense?: Expense
  open: boolean
  onClose: () => void
  /** Categoria proposta (es. dalla ricevuta). */
  category?: string
}

export function SpesaSheet({ trip, expense: netta, open, onClose, category: cat0 }: Props) {
  // con un rimborso (0063) si modifica lo scontrino: il rimborso resta e si ricalcola sul nuovo importo
  const expense = netta ? lordo(netta) : undefined
  const t = useTrips()
  const me = useMe(trip)
  const base = trip.baseCurrency
  // la valuta del paese di oggi sta davanti alle altre (più paesi, #35)
  // giorno della spesa: oggi se non lo cambi; si può scegliere qualsiasi giorno, anche passato (una spesa dimenticata ieri)
  const [data, setData] = useState(() => (expense ? dateInZone(expense.spentAt, trip.timezone) : tripToday(trip)))
  // tappa collegata (0061): solo le spese scritte a mano o già collegate a una tappa; quelle di alloggi, voli… restano della loro voce
  const [tappa, setTappa] = useState(expense?.source?.kind === 'day_item' ? expense.source.id : '')
  const conTappa = (!expense?.source || expense.source.kind === 'day_item') && trip.days.some((d) => d.items.length > 0)
  const sceglieTappa = (id: string) => {
    setTappa(id)
    // su una spesa nuova la data va al giorno della tappa (si può cambiare); una spesa già salvata tiene la sua
    const g = id && !expense ? giornoDellaTappa(trip, id) : undefined
    if (g) setData(g.date)
  }
  const delGiorno = valutaDelGiorno(trip, expense ? dateInZone(expense.spentAt, trip.timezone) : tripToday(trip))
  const others = tripCurrencies(trip, expense?.currency).filter((c) => c !== base).sort((a, b) => Number(b === delGiorno) - Number(a === delGiorno))
  const [other, setOther] = useState<string | null>(expense && expense.currency !== base ? expense.currency : (others[0] ?? null))
  const [side, setSide] = useState(expense?.currency ?? other ?? base)
  const [text, setText] = useState(expense ? scrivi(expense.amount, expense.currency) : '')
  const [label, setLabel] = useState(expense?.label ?? '')
  // note libere sulla spesa (le spese di prima non ne hanno: il campo parte vuoto)
  const [notes, setNotes] = useState(expense?.notes ?? '')
  const [paidBy, setPaidBy] = useState(expense ? (expense.paidBy ?? '') : (me?.id ?? (trip.travelers.length === 1 ? trip.travelers[0].id : '')))
  const shared = expense ? expense.shares.filter((s) => s.weight > 0).map((s) => s.travelerId) : []
  const num = (n: number) => String(n).replace('.', ',')
  const [mode, setMode] = useState<SplitMode>(expense?.splitMode ?? 'equal')
  const [who, setWho] = useState<string[]>(() => perChiIniziale(trip.travelers, shared, !!expense))
  const [vals, setVals] = useState<Record<string, string>>(() =>
    expense && expense.splitMode && expense.splitMode !== 'equal'
      ? Object.fromEntries(expense.shares.map((x) => [x.travelerId, num(expense.splitMode === 'percent' ? (x.percent ?? 0) : (x.amount ?? 0))]))
      : {},
  )
  // più paganti: `null` = una persona sola (quella di «Pagata da»)
  const [payRows, setPayRows] = useState<PayRow[] | null>(() =>
    expense?.payers && expense.payers.length > 1 ? expense.payers.map((p) => ({ id: p.travelerId, text: num(p.amount), manuale: true })) : null,
  )
  // cambio scritto sulla spesa: tasso, da dove viene, quando, se a mano
  const [fx, setFx] = useState<{ rate?: number; source?: string; at?: string; manual?: boolean; setBy?: string }>(() =>
    expense?.fxRate ? { rate: expense.fxRate, source: expense.fxSource, at: expense.fxAt, manual: expense.fxManual, setBy: expense.fxSetBy } : {},
  )
  const [fxBusy, setFxBusy] = useState(false)
  const [spesaId] = useState(() => expense?.id ?? crypto.randomUUID())
  const [added, setAdded] = useState<ExpenseFile[]>([])
  const [gone, setGone] = useState<string[]>([])
  const [category, setCategory] = useState(expense?.category?.trim() || cat0 || 'Cibo')
  const [newCat, setNewCat] = useState(false)
  /** Icona scelta a mano per la categoria nuova; finché non la si tocca segue il nome che si scrive. */
  const [icona, setIcona] = useState<string | null>(null)
  const [errors, setErrors] = useState<{ label?: string; amount?: string; paidBy?: string; who?: string; form?: string }>({})
  const [busy, setBusy] = useState(false)

  const tripRate = other ? rateFor(trip, other) : undefined
  const rate = fx.rate ?? tripRate
  const amount = leggi(text)
  const inBase = amount === null ? null : side === base ? amount : rate ? round2(amount * rate) : null
  const people = who
  const each = inBase !== null && people.length > 0 ? round2(inBase / people.length) : null

  // spesa nuova in valuta estera: leggo il cambio del giorno (BCE) e lo scrivo sulla spesa; senza rete vale quello del viaggio
  useEffect(() => {
    if (!open || !other || expense?.fxRate || !navigator.onLine) return
    let cancelled = false
    void fetchFxQuote(other, base)
      .then((q) => !cancelled && setFx((cur) => (cur.manual ? cur : { rate: Math.round(q.rate * 1e6) / 1e6, source: q.source, at: q.at })))
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [open, other, base, expense?.fxRate])

  async function refreshFx() {
    if (!other) return
    setFxBusy(true)
    try {
      const q = await fetchFxQuote(other, base)
      setFx({ rate: Math.round(q.rate * 1e6) / 1e6, source: q.source, at: q.at })
    } catch (e) {
      showToast(e ? describeError(e) : tt('Non riesco a leggere il cambio.'))
    } finally {
      setFxBusy(false)
    }
  }

  async function removeFile(f: ExpenseFile) {
    if (added.some((a) => a.id === f.id)) {
      setAdded((cur) => cur.filter((a) => a.id !== f.id))
      await removeBookingFile(f.path).catch(() => undefined)
      return
    }
    const m = await t.removeExpenseFile(f.id, f.path)
    if (m) showToast(m)
    else setGone((cur) => [...cur, f.id])
  }
  const personali = trip.expenseCategories.filter((c) => !c.archived || catKey(c.label) === catKey(category)).map((c) => c.label).filter((l) => !CATEGORIE_BASE.some((b) => catKey(b.label) === catKey(l)))
  const scelte = ['Cibo', 'Trasporti', 'Alloggi', 'Attività', 'Voli', ...personali, 'Altro']
  // la categoria scritta sulla spesa resta tra le scelte anche se non è più proposta
  const opzioniCat = !newCat && category && !scelte.some((c) => catKey(c) === catKey(category)) ? [...scelte, category] : scelte

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault()
    const err: typeof errors = {}
    if (!label.trim()) err.label = tt('Scrivi il nome della spesa.')
    if (amount === null || !(amount > 0)) err.amount = tt('L\'importo non è chiaro: scrivi per esempio 12,50.')
    const payers = payRows ? payersFromRows(payRows) : []
    if (payRows) {
      if (payRows.some((r) => !r.id)) err.paidBy = tt('Scegli chi è il pagante che hai aggiunto, oppure toglilo.')
      else if (amount !== null && !checkPayers(amount, payers, side).ok) err.paidBy = checkPayers(amount, payers, side).message
    } else if (!paidBy) err.paidBy = tt('Manca chi ha pagato. Scegli una persona.')
    if (who.length === 0) err.who = tt('Scegli almeno una persona.')
    else if (amount !== null && !checkSplit(mode, amount, sharesFrom(mode, who, vals), side).ok) err.who = checkSplit(mode, amount, sharesFrom(mode, who, vals), side).message
    setErrors(err)
    if (Object.keys(err).length > 0) return
    setBusy(true)
    const useRate = fx.rate ?? (expense && !expense.fxRate ? undefined : tripRate)
    const id = spesaId
    const input: ExpenseInput = {
      ...(expense ? {} : { id }),
      label: label.trim(),
      category: category.trim() || 'Altro',
      ...(newCat && category.trim() ? { categoryIcon: icona ?? (trip.expenseCategories.some((c) => c.label.toLowerCase() === category.trim().toLowerCase()) ? undefined : iconaDalNome(category)) } : {}),
      amount: amount as number,
      currency: side,
      // il cambio resta scritto sulla spesa: i totali di ieri non cambiano se domani il cambio si muove
      fxRate: side !== base && useRate ? useRate : null,
      ...(side !== base && useRate ? { fxSource: fx.rate ? fx.source : tt('Cambio del viaggio'), fxAt: fx.rate ? fx.at : undefined, fxManual: !!fx.manual, ...(fx.manual ? { fxSetBy: fx.setBy ?? me?.userId } : {}) } : {}),
      paidBy: payRows ? (payers[0]?.travelerId ?? paidBy) : paidBy,
      ...(payRows ? { payers } : {}),
      splitMode: mode,
      shares: sharesFrom(mode, who, vals),
      ...(added.length > 0 ? { newFiles: added } : {}),
      spentDate: data || tripToday(trip),
      notes: notes.trim(),
      travelerIds: people,
      ...(expense?.source && expense.source.kind !== 'day_item' ? { source: expense.source } : tappa ? { source: { kind: 'day_item' as const, id: tappa } } : expense?.source ? { source: null } : {}),
    }
    const message = expense ? await t.updateExpense(trip.id, expense, input) : await t.createExpense(trip.id, input)
    setBusy(false)
    if (message) return setErrors({ form: message })
    if (expense) showToast(tt('Spesa aggiornata'))
    else {
      const offline = !navigator.onLine || t.stale
      const quanti = people.length > 1 ? ` ${inQuanti(people.length)}` : ''
      showToast(offline ? tt('Spesa registrata. La invio quando c’è rete.') : tt('Spesa registrata: {v0}{quanti}.', { v0: formatMoney(amount as number, side), quanti }), { label: tt('Annulla'), run: () => void t.setExpenseDeleted(id, true) })
    }
    onClose()
  }

  return (
    <Foglio
      open={open}
      full
      title={expense ? tt('Modifica spesa') : tt('Nuova spesa')}
      onClose={onClose}
      footer={
        <Pulsante type="submit" form="spesa-form" isLoading={busy}>
          {expense ? tt('Salva le modifiche') : tt('Salva la spesa')}
        </Pulsante>
      }
    >
      <form id="spesa-form" className="frm" onSubmit={submit} noValidate>
        <Campo label={tt('Nome della spesa')} value={label} onChange={setLabel} placeholder={tt('es. Cena al ristorante')} maxLength={120} error={errors.label} />
        <Campo label={tt('Data')} type="date" value={data} onChange={setData} />
        {conTappa ? <CampoTappa trip={trip} value={tappa} onChange={sceglieTappa} /> : null}
        <div className="fa-fld">
          <span>{tt('Importo')}</span>
          {others.length > 1 ? (
            <div className="fa-chips wrap" role="group" aria-label={tt('Valuta')}>
              {others.map((c) => (
                <Chip key={c} on={other === c} onPress={() => (setOther(c), side !== base && setSide(c))}>
                  {c}
                </Chip>
              ))}
            </div>
          ) : null}
          <Importo base={base} other={other} rate={rate} side={side} text={text} label={tt('Importo')} cambioSotto={!!other && side !== base} onText={setText} onSide={(c, v) => (setSide(c), setText(v), mode === 'fixed' && setVals(defaultVals('fixed', who, leggi(v))))} />
          {errors.amount ? (
            <span className="fa-help bad" role="alert">
              <Sv name="err" size={16} />
              {errors.amount}
            </span>
          ) : null}
        </div>
        {other && side !== base && rate ? (
          <CambioRiga base={base} other={other} rate={rate} source={fx.rate ? fx.source : (expense?.fxRate ? expense.fxSource : tt('Cambio del viaggio'))} at={fx.at} manual={fx.manual} setBy={trip.travelers.find((p) => p.userId === fx.setBy)?.name} busy={fxBusy} onRefresh={() => void refreshFx()} onManual={(r) => setFx({ rate: r, source: 'A mano', at: new Date().toISOString(), manual: true, setBy: me?.userId })} />
        ) : null}
        <PagantiEditor trip={trip} total={amount} currency={side} rows={payRows} onRows={setPayRows} single={paidBy} onSingle={setPaidBy} error={errors.paidBy} />
        {trip.travelers.length > 1 ? (
          <DivisioneEditor
            trip={trip}
            meId={me?.id}
            mode={mode}
            onMode={setMode}
            who={who}
            onWho={setWho}
            vals={vals}
            onVals={setVals}
            total={amount}
            currency={side}
            hint={mode === 'equal' && each !== null && people.length > 0 ? (people.length === 1 ? tt('Solo {v0}: {v1}', { v0: people[0] === me?.id ? tt('tua') : tt('di {v0}', { v0: trip.travelers.find((p) => p.id === people[0])?.name.split(/\s+/)[0] }), v1: formatMoney(each, base) }) : tt('Diviso {v0}: {v1} a testa', { v0: inQuanti(people.length), v1: formatMoney(each, base) })) : undefined}
          />
        ) : null}
        {errors.who && trip.travelers.length > 1 ? (
          <span className="fa-help bad" role="alert">
            <Sv name="err" size={16} />
            {errors.who}
          </span>
        ) : null}
        <Riquadri<string>
          label={tt('Categoria')}
          cols={4}
          value={newCat ? NUOVA : (opzioniCat.find((c) => catKey(c) === catKey(category)) ?? '')}
          onChange={(c) => {
            if (!c) return
            if (c === NUOVA) return (setNewCat(true), setCategory(''))
            setNewCat(false)
            setCategory(c)
          }}
          options={[...opzioniCat.map((c) => ({ value: c, label: nomeCategoria(c), glifo: glifoSpesa(c) })), { value: NUOVA, label: tt('Nuova…'), glifo: 'g-plus' }]}
        >
          {newCat ? <Campo label={tt('Nuova categoria')} hideLabel value={category} onChange={setCategory} placeholder={tt('es. Souvenir')} maxLength={40} autoFocus /> : null}
          {newCat ? <SceltaIcona perSpese value={icona ?? iconaDalNome(category)} onChange={setIcona} /> : null}
        </Riquadri>
        <Campo label={tt('Note')} textarea value={notes} onChange={setNotes} placeholder={tt('es. Pagato in contanti, scontrino nella borsa')} maxLength={1000} />
        <RicevuteEditor trip={trip} expenseId={spesaId} files={(expense?.files ?? []).filter((f) => !gone.includes(f.id))} added={added} onAdded={setAdded} onRemove={(f) => void removeFile(f)} />
        {errors.form ? (
          <span className="fa-help bad" role="alert">
            <Sv name="err" size={16} />
            {errors.form}
          </span>
        ) : null}
      </form>
    </Foglio>
  )
}
