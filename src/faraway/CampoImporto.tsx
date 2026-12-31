// Importo con il convertitore (ValutaPiccola): due righe, la valuta di casa e quella del paese, e si scrive in quella che
// si vuole (il campo attivo è quello in cui si scrive, l'altro mostra il cambio). Lo usano il foglio spesa e i costi di
// alloggi, trasporti, voli, prenotazioni e tappe (`CampoCosto`).
import { useId, useState } from 'react'
import { dentroTastierino, risultato, Tastierino, useTastierino } from './Tastierino'
import { leggiImporto } from '../lib/calcolo'
import { decimalsOf } from '../lib/fx'
import { currencyName, rateFor, testoNumero, tripCurrencies } from '../lib/money'
import type { Trip } from '../types'
import { Chip } from './base'
import { cx } from './cx'
import { Sv } from './icons'
import { LOCALE, t } from '../i18n'

export const simbolo = (cur: string) => {
  try {
    return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? cur
  } catch {
    return cur
  }
}
const nome = (cur: string) => {
  const n = currencyName(cur)
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : cur
}
export const scriviImporto = (v: number, cur: string) => v.toLocaleString(LOCALE, { maximumFractionDigits: decimalsOf(cur), minimumFractionDigits: 0 })
/** L'importo da scrivere **dentro** un campo: senza migliaia, così aggiungere o togliere una cifra non cambia il senso del numero. */
export const importoDaScrivere = (v: number, cur: string) => testoNumero(Number(v.toFixed(decimalsOf(cur))))

/**
 * Tra i due campi del convertitore: l'uguale al centro e, a destra, le frecce che scambiano di posto i campi (ogni
 * cifra resta con la sua valuta). `onMouseDown` non toglie il fuoco al campo: il tastierino resta com'è.
 */
export function TraValute({ onInverti }: { onInverti: () => void }) {
  return (
    <div className="tra">
      <span aria-hidden="true" className="eq">
        <Sv name="uguale" size={18} />
      </span>
      <button type="button" className="inv" aria-label={t('Inverti le valute')} onMouseDown={(e) => e.preventDefault()} onClick={onInverti}>
        <Sv name="inverti" />
      </button>
    </div>
  )
}

/** Importo con il convertitore (ValutaPiccola): il campo attivo è quello in cui si scrive. */
export function Importo({ base, other, rate, side, text, onSide, onText, label, cambioSotto, autoFocus }: { base: string; other: string | null; rate: number | undefined; side: string; text: string; onSide: (cur: string, text: string) => void; onText: (t: string) => void; label: string; /** sotto c'è già la riga del cambio con la fonte: qui non si ripete */ cambioSotto?: boolean; autoFocus?: boolean }) {
  const n = leggiImporto(text)
  const uid = useId()
  // sui touch: tastierino con le operazioni al posto della tastiera del telefono
  const touch = useTastierino()
  const [tastiera, setTastiera] = useState(false)
  // di solito sopra c'è la valuta di casa; con le frecce passa sotto
  const [invertito, setInvertito] = useState(false)
  // lasciando il campo il calcolo diventa il suo risultato
  const chiudi = () => {
    const r = risultato(text)
    if (r !== null) onText(r)
    setTastiera(false)
  }
  // i due lati sono sempre campi veri: un tocco sul lato spento lo accende e apre subito la tastiera (prima era un
  // pulsante che diventava campo, e su iOS serviva un secondo tocco). Stessa struttura: React tiene lo stesso <input>.
  const field = (cur: string) => {
    const attivo = side === cur
    const conv = !attivo && n !== null && rate ? (cur === base ? n * rate : n / rate) : null
    const convTesto = conv !== null ? scriviImporto(conv, cur) : ''
    const id = `${uid}-${cur}`
    return (
      <div key={cur} className={cx('fd', attivo && 'act')} onClick={(e) => (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.focus()}>
        <label className="fl2" htmlFor={id}>
          {nome(cur)} · {cur}
        </label>
        <div className="fv2">
          <input
            id={id}
            className="n"
            inputMode={touch ? 'none' : 'decimal'}
            value={attivo ? text : convTesto}
            placeholder={attivo ? '0' : '—'}
            autoFocus={attivo && autoFocus ? true : undefined}
            onFocus={() => (attivo ? undefined : onSide(cur, conv !== null ? importoDaScrivere(conv, cur) : ''), touch && setTastiera(true))}
            onBlur={(e) => ((e.relatedTarget instanceof Node && e.currentTarget.closest('.k-ValutaPiccola')?.contains(e.relatedTarget)) || dentroTastierino(e.relatedTarget, e.currentTarget) ? undefined : chiudi())}
            onKeyDown={(e) => (e.key === 'Enter' && risultato(text) !== null ? (e.preventDefault(), onText(risultato(text) as string)) : undefined)}
            onChange={(e) => onText(e.currentTarget.value)}
            aria-label={attivo ? t('{label} in {v1}', { label, v1: nome(cur) }) : t('Scrivi in {v0}', { v0: nome(cur) })}
          />
          <span className="u">{simbolo(cur)}</span>
        </div>
      </div>
    )
  }
  const tasti = tastiera ? (
    <Tastierino value={text} onChange={onText} decimali={decimalsOf(side)} unita={simbolo(side)} onFatto={() => ((document.activeElement as HTMLElement | null)?.blur(), setTastiera(false))} />
  ) : null
  if (!other)
    return (
      <div className="k-ValutaPiccola">
        <div className="vc sm">
          <div className="io">{field(base)}</div>
        </div>
        {tasti}
      </div>
    )
  return (
    <div className="k-ValutaPiccola">
      <div className="vc sm">
        <div className="io" aria-live="polite">
          {[field(invertito ? other : base), <TraValute key="tra" onInverti={() => setInvertito((v) => !v)} />, field(invertito ? base : other)]}
        </div>
        {rate && cambioSotto ? null : <div className="rr">{rate ? `1 ${simbolo(base)} = ${scriviImporto(1 / rate, other)} ${simbolo(other)}` : t('Manca il cambio tra {base} e {other}: la spesa non conta nei totali finché non lo imposti.', { base, other })}</div>}
      </div>
      {tasti}
    </div>
  )
}

/**
 * Costo di una voce (alloggio, trasporto, volo, prenotazione, tappa) con il convertitore, come in «Nuova spesa»: si
 * scrive in euro o nella valuta del paese e si salva nella valuta in cui si è scritto. Con più valute estere nel
 * viaggio, sopra ci sono i chip per scegliere quella da affiancare. Il cambio è quello del viaggio.
 */
export function CampoCosto({ trip, label, cost, currency, onChange, error, autoFocus }: { trip: Pick<Trip, 'baseCurrency' | 'localCurrency' | 'fxRate' | 'fxRates' | 'countries'>; label: string; cost: string; currency: string; onChange: (cost: string, currency: string) => void; error?: string; autoFocus?: boolean }) {
  const base = trip.baseCurrency
  const others = tripCurrencies(trip, currency).filter((c) => c !== base)
  const [other, setOther] = useState<string | null>(currency !== base ? currency : (others.find((c) => c === trip.localCurrency) ?? others[0] ?? null))
  const rate = other ? rateFor(trip, other) : undefined
  return (
    <div className="fa-fld">
      <span>{label}</span>
      {others.length > 1 ? (
        <div className="fa-chips wrap" role="group" aria-label={t('Valuta')}>
          {others.map((c) => (
            <Chip key={c} on={other === c} onPress={() => (setOther(c), currency !== base && onChange(cost, c))}>
              {c}
            </Chip>
          ))}
        </div>
      ) : null}
      <Importo base={base} other={other} rate={rate} side={currency} text={cost} label={label} autoFocus={autoFocus} onText={(v) => onChange(v, currency)} onSide={(c, v) => onChange(v, c)} />
      {error ? (
        <span className="fa-help bad" role="alert">
          <Sv name="err" size={16} />
          {error}
        </span>
      ) : null}
    </div>
  )
}
