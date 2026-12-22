// Percorso dei viaggi nel Profilo: tutti i viaggi collegati da una linea, dal più recente, con le spille prese in ognuno.
// Il riquadro ha un'altezza massima e scorre da solo: con venti viaggi la pagina resta corta.
import { useEffect, useRef, useState } from 'react'
import { dateBrevi, numeriProfilo, perAnno, spilleInFila } from '../lib/profilo'
import { daysBetween } from '../lib/dates'
import type { Spilla } from '../lib/spille'
import { tripToday } from '../lib/today'
import { statoViaggio, STATO_TESTO } from '../lib/viaggi'
import type { Trip } from '../types'
import { elenco, t as tt } from '../i18n'
import { Pillola } from './base'
import { Copertina } from './Copertina'
import { cx } from './cx'
import { ImmagineSpilla } from './Spilla'

const COLORI = 5
/** Fino a quattro spille stanno affiancate; oltre si sovrappongono, come i pallini delle persone. */
const AFFIANCATE = 4

/** Le spille di un viaggio: si toccano e aprono il foglio con tutte, perché sovrapposte (o nel «+N») non si riconoscono. */
function FilaSpille({ trip, spille, onApri }: { trip: Trip; spille: Spilla[]; onApri: () => void }) {
  const { viste, altre } = spilleInFila(spille)
  const nomi = elenco(spille.map((s) => s.titolo))
  return (
    <button
      type="button"
      className={cx('fa-pv-sp', spille.length > AFFIANCATE && 'pila')}
      aria-haspopup="dialog"
      aria-label={spille.length === 1 ? tt('{titolo}, 1 spilla: {nomi}', { titolo: trip.title, nomi }) : tt('{titolo}, {n} spille: {nomi}', { titolo: trip.title, n: spille.length, nomi })}
      onClick={onApri}
    >
      {viste.map((s) => (
        <ImmagineSpilla key={s.id} s={s} size={30} />
      ))}
      {altre > 0 ? <span className="piu">+{altre}</span> : null}
    </button>
  )
}

function Tappa({ trip, colore, spille, onApri, onSpille }: { trip: Trip; colore: number; spille: Spilla[]; onApri: () => void; onSpille: () => void }) {
  const stato = statoViaggio(trip)
  const luoghi = numeriProfilo([trip]).luoghi
  const mancano = stato === 'prossimo' ? daysBetween(tripToday(trip), trip.startDate) : 0
  return (
    <li className={cx('fa-pv-t', stato === 'prossimo' && 'fut')}>
      <span className="filo" aria-hidden="true">
        <i className={`r${colore + 1}`} />
      </span>
      <div className="fa-card carta">
        <span className="cop">
          <Copertina trip={trip} />
        </span>
        <div className="tx">
          <button type="button" className="nome" onClick={onApri}>
            {trip.title}
          </button>
          <span className="fa-c">
            {dateBrevi(trip)}
            {luoghi > 0 ? ` · ${luoghi === 1 ? tt('1 luogo') : tt('{n} luoghi', { n: luoghi })}` : ''}
          </span>
          {stato === 'prossimo' ? (
            <Pillola tone="soft">{mancano === 1 ? tt('Domani') : tt('Tra {n} giorni', { n: mancano })}</Pillola>
          ) : stato === 'incorso' ? (
            <Pillola tone="acq">{STATO_TESTO.incorso}</Pillola>
          ) : null}
          {spille.length ? <FilaSpille trip={trip} spille={spille} onApri={onSpille} /> : null}
        </div>
      </div>
    </li>
  )
}

interface Props {
  /** già in ordine, dal più recente (`viaggiDelPercorso`) */
  viaggi: Trip[]
  spille: Map<string, Spilla[]>
  onApri: (trip: Trip) => void
  onSpille: (trip: Trip) => void
  /** punto in cui era lo scorrimento, tornando indietro da un'altra pagina */
  parteDa?: number
  onScorri?: (y: number) => void
}

export function PercorsoViaggi({ viaggi, spille, onApri, onSpille, parteDa = 0, onScorri }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [altro, setAltro] = useState(false)
  const inizio = useRef(parteDa)
  useEffect(() => {
    const el = box.current
    if (!el) return
    if (inizio.current) el.scrollTop = inizio.current
    // la sfumatura in fondo c'è solo se sotto c'è altro da vedere
    const guarda = () => setAltro(el.scrollHeight - el.clientHeight - el.scrollTop > 2)
    guarda()
    const ro = new ResizeObserver(guarda)
    ro.observe(el)
    for (const f of el.children) ro.observe(f)
    el.addEventListener('scroll', guarda, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', guarda)
    }
  }, [viaggi.length])
  // il colore del pallino parte dal primo viaggio: aggiungendone uno, quelli vecchi non cambiano
  const posto = new Map(viaggi.map((v, i) => [v.id, viaggi.length - 1 - i]))
  return (
    <div ref={box} className={cx('fa-pv', altro && 'altro')} role="region" aria-label={tt('I tuoi viaggi, dal più recente')} onScroll={(e) => onScorri?.(e.currentTarget.scrollTop)}>
      {perAnno(viaggi).map((g) => (
        <section key={g.anno} aria-label={g.anno}>
          <h3>
            <span className="filo" aria-hidden="true" />
            {g.anno}
          </h3>
          <ol>
            {g.viaggi.map((v) => (
              <Tappa key={v.id} trip={v} colore={(posto.get(v.id) ?? 0) % COLORI} spille={spille.get(v.id) ?? []} onApri={() => onApri(v)} onSpille={() => onSpille(v)} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
