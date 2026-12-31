// Foglio «Rimborso» (0063): dal pulsante «Rimborso» di una spesa aperta in Dettaglio spese, oppure su più spese scelte
// con la selezione (icona del rimborso nella barra). Percentuale o importo fisso (solo con una spesa), motivo facoltativo
// e il conto prima di salvare: lo incassa chi ha pagato e si divide come la spesa. Si salva in sottofondo, come le spese.
import { useState } from 'react'
import { leggiImporto } from '../../lib/calcolo'
import { expenseOwed, expensePaid, fxOf, settle } from '../../lib/budget'
import { formatMoney, rateFor, round2, testoNumero } from '../../lib/money'
import { conRimborso, importoRimborso, lordo } from '../../lib/rimborsoSpesa'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import type { DatiRimborso, Expense, ModoRimborso, Trip } from '../../types'
import { Banner, Campo, Pulsante, Segmenti } from '../../faraway/base'
import { Importo, importoDaScrivere } from '../../faraway/CampoImporto'
import { Foglio } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { elenco, t as tt } from '../../i18n'

const num = (n: number) => testoNumero(n)

interface Props {
  trip: Trip
  /** Le spese come stanno nei conti (al netto di un rimborso che hanno già). */
  spese: Expense[]
  onClose: () => void
  /** Dopo il salvataggio (es. per uscire dalla selezione). */
  onSalvato?: () => void
}

export function RimborsoSheet({ trip, spese, onClose, onSalvato }: Props) {
  const t = useTrips()
  const multi = spese.length > 1
  const singola = multi ? undefined : spese[0]
  const esiste = singola?.refund
  // con più spese, quelle che hanno già un rimborso restano come sono
  const daFare = multi ? spese.filter((e) => !e.refund) : spese
  const giaFatte = spese.length - daFare.length
  const lorde = daFare.map(lordo)
  const base = trip.baseCurrency
  const valuta = lorde.length > 0 && lorde.every((e) => e.currency === lorde[0].currency) ? lorde[0].currency : base
  const [modo, setModo] = useState<ModoRimborso>(esiste?.mode ?? 'percent')
  const [pct, setPct] = useState(esiste?.mode === 'percent' ? num(esiste.value) : '')
  const cur0 = singola?.currency ?? base
  const [lato, setLato] = useState(cur0)
  const [fisso, setFisso] = useState(esiste?.mode === 'fixed' ? importoDaScrivere(esiste.value, cur0) : '')
  const [nota, setNota] = useState(esiste?.note ?? '')
  const [errore, setErrore] = useState<string>()
  // il nome di battesimo, o il nome intero se due persone lo hanno uguale
  const nome = (id: string) => {
    const intero = trip.travelers.find((p) => p.id === id)?.name ?? '—'
    const primo = intero.split(/\s+/)[0]
    return trip.travelers.filter((p) => p.name.split(/\s+/)[0] === primo).length > 1 ? intero : primo
  }
  const rate = singola && singola.currency !== base ? (singola.fxRate ?? rateFor(trip, singola.currency)) : undefined

  // il rimborso scritto, nella valuta della spesa (`null` se non è ancora un numero valido)
  const valore = (): number | null => {
    if (modo === 'percent' || multi) {
      const n = leggiImporto(pct)
      return n !== null && n > 0 && n <= 100 ? n : null
    }
    const n = leggiImporto(fisso)
    if (n === null || !(n > 0)) return null
    return lato === cur0 ? n : rate ? round2(n / rate) : null
  }
  const v = valore()
  const dati: DatiRimborso | null = v === null ? null : { mode: multi ? 'percent' : modo, value: v, ...(nota.trim() ? { note: nota.trim() } : {}) }

  // il conto: quanto torna, chi lo incassa e la parte di ciascuno (nella valuta delle spese se è una sola)
  const fx = { ...fxOf(trip), base: valuta }
  const conto = dati
    ? (() => {
        const incassa = new Map<string, number>()
        const parte = new Map<string, number>()
        let totale = 0
        for (const g of lorde) {
          const n = conRimborso(g, dati)
          totale += g.amount - n.amount
          const piu = (m: Map<string, number>, a: { travelerId: string; amount: number }[] | null, b: { travelerId: string; amount: number }[] | null) => {
            for (const x of a ?? []) m.set(x.travelerId, (m.get(x.travelerId) ?? 0) + x.amount)
            for (const x of b ?? []) m.set(x.travelerId, (m.get(x.travelerId) ?? 0) - x.amount)
          }
          piu(incassa, expensePaid(g, fx), expensePaid(n, fx))
          piu(parte, expenseOwed(g, trip.travelers, fx), expenseOwed(n, trip.travelers, fx))
        }
        return { incassa, parte, totale: round2(totale) }
      })()
    : null
  const soldi = (n: number) => formatMoney(round2(n), valuta)

  const righe: string[] = []
  if (conto && singola) {
    const g = lorde[0]
    const chi = [...conto.incassa].filter(([, a]) => a > 0.004).map(([id]) => nome(id))
    righe.push(chi.length === 1 ? tt('Lo incassa {v0}, che ha pagato.', { v0: chi[0] }) : tt('Lo incassano {v0}, in proporzione a quanto hanno pagato.', { v0: elenco(chi) }))
    const parti = [...conto.parte].filter(([, a]) => a > 0.004)
    if (parti.length > 1) {
      const uguali = parti.every(([, a]) => Math.abs(a - parti[0][1]) < 0.01)
      righe.push(uguali ? tt('Si divide come la spesa: {v0} a testa.', { v0: soldi(parti[0][1]) }) : tt('Si divide come la spesa: {v0}.', { v0: elenco(parti.map(([id, a]) => `${nome(id)} ${soldi(a)}`)) }))
    }
    righe.push(tt('Netto della spesa: {v0}.', { v0: formatMoney(round2(g.amount - importoRimborso(g.amount, g.currency, dati as DatiRimborso)), g.currency) }))
  } else if (conto) {
    for (const p of trip.travelers) {
      const inc = conto.incassa.get(p.id) ?? 0
      const par = conto.parte.get(p.id) ?? 0
      if (inc > 0.004) righe.push(tt('{v0} incassa {v1}, la sua parte è {v2}.', { v0: nome(p.id), v1: soldi(inc), v2: soldi(par) }))
      else if (par > 0.004) righe.push(tt('{v0}: la sua parte è {v1}.', { v0: nome(p.id), v1: soldi(par) }))
    }
    const passaggi = settle(trip.travelers.map((p) => ({ travelerId: p.id, net: round2((conto.parte.get(p.id) ?? 0) - (conto.incassa.get(p.id) ?? 0)) })))
    for (const x of passaggi) righe.push(tt('{v0} deve dare {v1} a {v2}.', { v0: nome(x.from), v1: soldi(x.amount), v2: nome(x.to) }))
  }
  const titoloConto = conto ? tt('Rimborso di {v0}', { v0: soldi(conto.totale) }) + (singola && rate && valuta !== base ? ` (= ${formatMoney(round2(conto.totale * rate), base)})` : '') : null

  async function salva() {
    if (!dati) {
      setErrore(modo === 'percent' || multi ? tt('Scrivi una percentuale tra 0 e 100.') : tt('Scrivi un importo maggiore di zero.'))
      return
    }
    if (singola && dati.mode === 'fixed' && dati.value > lorde[0].amount) {
      setErrore(tt('Il rimborso non può superare lo scontrino ({v0}).', { v0: formatMoney(lorde[0].amount, lorde[0].currency) }))
      return
    }
    const ids = daFare.map((e) => e.id)
    const prima: DatiRimborso | null = esiste ? { mode: esiste.mode, value: esiste.value, ...(esiste.note ? { note: esiste.note } : {}) } : null
    const m = await t.setExpenseRefund(ids, dati)
    if (m) return setErrore(m)
    showToast(multi ? (ids.length === 1 ? tt('Rimborso aggiunto a una spesa') : tt('Rimborso aggiunto a {v0} spese', { v0: ids.length })) : esiste ? tt('Rimborso aggiornato') : tt('Rimborso aggiunto'), { label: tt('Annulla'), run: () => void t.setExpenseRefund(ids, prima) })
    onSalvato?.()
    onClose()
  }

  async function togli() {
    if (!singola || !esiste) return
    const prima: DatiRimborso = { mode: esiste.mode, value: esiste.value, ...(esiste.note ? { note: esiste.note } : {}) }
    const m = await t.setExpenseRefund([singola.id], null)
    if (m) return setErrore(m)
    showToast(tt('Rimborso tolto'), { label: tt('Annulla'), run: () => void t.setExpenseRefund([singola.id], prima) })
    onSalvato?.()
    onClose()
  }

  const totaleSpese = lorde.reduce((n, e) => n + e.amount, 0)
  return (
    <Foglio
      open
      title={multi ? tt('Rimborso su {v0} spese', { v0: spese.length }) : tt('Rimborso')}
      onClose={onClose}
      headStart={
        esiste ? (
          <button type="button" className="fa-hdtxt" onClick={() => void togli()}>
            {tt('Togli')}
          </button>
        ) : (
          <span />
        )
      }
      footer={
        <Pulsante isDisabled={daFare.length === 0} onPress={() => void salva()}>
          {multi ? (daFare.length === 1 ? tt('Aggiungi a una spesa') : tt('Aggiungi a {v0} spese', { v0: daFare.length })) : esiste ? tt('Salva il rimborso') : tt('Aggiungi il rimborso')}
        </Pulsante>
      }
    >
      <div className="frm">
        <p className="fa-m" style={{ margin: 0 }}>
          {singola ? `${singola.label} · ${formatMoney(lorde[0].amount, singola.currency)}` : valuta !== base || lorde.every((e) => e.currency === base) ? tt('{v0} in tutto.', { v0: formatMoney(round2(totaleSpese), valuta) }) : tt('Spese in più valute.')}
        </p>
        {multi ? null : (
          <Segmenti
            label={tt('Come si calcola il rimborso')}
            value={modo}
            options={[
              { value: 'percent', label: tt('Percentuale') },
              { value: 'fixed', label: tt('Importo fisso') },
            ]}
            onChange={(m) => (setModo(m), setErrore(undefined))}
          />
        )}
        {modo === 'percent' || multi ? (
          <Campo label={tt('Percentuale')} inputMode="decimal" value={pct} onChange={(x) => (setPct(x), setErrore(undefined))} placeholder={tt('es. 10')} trailing={<span className="fa-m">%</span>} error={errore} />
        ) : (
          <div className="fa-fld">
            <span>{tt('Importo del rimborso')}</span>
            <Importo base={base} other={cur0 !== base ? cur0 : null} rate={rate} side={lato} text={fisso} label={tt('Importo del rimborso')} onText={(x) => (setFisso(x), setErrore(undefined))} onSide={(c, x) => (setLato(c), setFisso(x))} />
            {errore ? (
              <span className="fa-help bad" role="alert">
                <Sv name="err" size={16} />
                {errore}
              </span>
            ) : null}
          </div>
        )}
        <Campo label={tt('Motivo')} value={nota} onChange={setNota} placeholder={tt('es. Rimborso delle tasse')} maxLength={120} />
        {conto && titoloConto ? (
          <Banner tone="ac" icon="info" title={titoloConto}>
            {righe.map((r) => (
              <span key={r} style={{ display: 'block' }}>
                {r}
              </span>
            ))}
          </Banner>
        ) : null}
        {giaFatte > 0 ? <span className="fa-help">{giaFatte === 1 ? tt('Una di queste spese ha già un rimborso: resta com’è.') : tt('{v0} di queste spese hanno già un rimborso: restano come sono.', { v0: giaFatte })}</span> : null}
      </div>
    </Foglio>
  )
}
