// Una voce di Impostazioni che si allunga sul posto: disco, titolo, valore scelto (o una riga sotto) e la freccia.
// Se ne apre una sola alla volta: quando si chiude quella sopra, la voce toccata resta ferma sotto il dito.
import { type IconDefinition } from '@fortawesome/free-solid-svg-icons'
import { type ReactNode, useCallback, useEffect, useId, useRef } from 'react'
import { cx } from '../../faraway/cx'
import { DiscoGlifo } from '../../faraway/DiscoSprite'
import { Sv } from '../../faraway/icons'
import { useUnaAperta } from '../../faraway/Righe'

/** Quanto dura l'apertura (.2s nel CSS), con un margine. */
const DURATA = 260

/** Una sola voce aperta; mentre una si chiude e l'altra si apre, la pagina scorre quanto serve a tenere ferma quella toccata. */
export function useVoci<T extends string>() {
  const { open, toggle } = useUnaAperta<T>()
  const giro = useRef(0)
  const ferma = useCallback(() => cancelAnimationFrame(giro.current), [])
  useEffect(() => ferma, [ferma])
  const tocca = useCallback(
    (id: T, riga: HTMLElement) => {
      const y = riga.getBoundingClientRect().top
      const inizio = performance.now()
      ferma()
      toggle(id)
      const segui = () => {
        const scarto = riga.isConnected ? riga.getBoundingClientRect().top - y : 0
        if (Math.abs(scarto) >= 1) window.scrollBy({ top: scarto, behavior: 'instant' })
        if (performance.now() - inizio < DURATA) giro.current = requestAnimationFrame(segui)
      }
      giro.current = requestAnimationFrame(segui)
      // se intanto si scorre con il dito o con la rotella, comanda chi scorre
      for (const e of ['touchmove', 'wheel'] as const) window.addEventListener(e, ferma, { once: true, passive: true })
    },
    [ferma, toggle],
  )
  return { aperta: open, tocca }
}

export function VoceApribile({ icona, colore, titolo, valore, sotto, aperta, onTocca, children }: { icona: IconDefinition; colore: string; titolo: string; valore?: ReactNode; sotto?: ReactNode; aperta: boolean; onTocca: (riga: HTMLElement) => void; children: ReactNode }) {
  const id = useId()
  return (
    <div className={cx('fa-xr fa-voce', aperta && 'open')}>
      <button type="button" className="fa-row" aria-expanded={aperta} aria-controls={id} onClick={(e) => onTocca(e.currentTarget)}>
        <DiscoGlifo icona={icona} colore={`var(--disco-${colore})`} />
        <span className="tv">
          <span className="t">{titolo}</span>
          {sotto ? <span className="s">{sotto}</span> : null}
          {valore ? <span className="v">{valore}</span> : null}
        </span>
        <span className="end">
          <Sv name="chev" size={20} className="chev" />
        </span>
      </button>
      <div className="fa-voce-a" id={id}>
        <div>
          <div className="fa-voce-c">{children}</div>
        </div>
      </div>
    </div>
  )
}
