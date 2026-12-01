// Attesa del server (archiviare, eliminare, invitare, salvare un foglio…): finché dura la pagina è coperta da uno strato
// trasparente, così non si può far partire un'altra operazione sopra la prima, e in cima compare la barra azzurra, solo
// dopo 150ms per non lampeggiare sulle risposte veloci. I salvataggi in sottofondo (check, «fatto», stato, spese) non
// passano di qui: si vedono subito e non mostrano nessun caricamento.
import { useState } from 'react'
import { useTrips } from '../state/trip'
import { cx } from './cx'
import { t } from '../i18n'

export function BarraAttesa() {
  const { inCorso } = useTrips()
  return (
    <>
      {inCorso ? <div className="fa-blocca" aria-hidden="true" /> : null}
      <div className={cx('fa-attesa', inCorso && 'on')} aria-hidden="true">
        <i />
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {inCorso ? t('Salvataggio in corso') : ''}
      </span>
    </>
  )
}

/** Ricorda quale azione è in corso (es. l'id del viaggio che si sta archiviando) per mostrare il caricamento sul suo pulsante. */
export function useInCorso() {
  const [chiave, setChiave] = useState<string | null>(null)
  async function fai<T>(k: string, job: () => Promise<T>): Promise<T> {
    setChiave(k)
    try {
      return await job()
    } finally {
      setChiave(null)
    }
  }
  return [chiave, fai] as const
}
