// Attesa del server (archiviare, eliminare, invitare, salvare un foglio, accedere…): finché dura, tutta la pagina è coperta
// da uno strato che non lascia fare niente (tocchi, tastiera, indietro di Android) e al centro gira la rotellina, dopo 150ms
// per non lampeggiare sulle risposte veloci. Lo strato è un <dialog> modale: sta nello strato più alto del browser, quindi
// copre anche i fogli e i modali aperti (uno z-index non basterebbe: i <dialog> nativi lo scavalcano) e rende inerte
// tutto il resto. I salvataggi in sottofondo (check, «fatto», stato, spese) non passano di qui: si vedono subito e non
// mostrano nessun caricamento.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useTrips } from '../state/trip'
import { impostaAttesaDaRun, iscrivitiAttesa, paginaBloccata } from '../lib/attesa'
import { Loader } from './Loader'
import { t } from '../i18n'

export function BarraAttesa() {
  const { inCorso } = useTrips()
  useEffect(() => {
    impostaAttesaDaRun(inCorso)
    return () => impostaAttesaDaRun(false)
  }, [inCorso])
  const attiva = useSyncExternalStore(iscrivitiAttesa, paginaBloccata, () => false)
  const ref = useRef<HTMLDialogElement>(null)
  const [visibile, setVisibile] = useState(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (attiva && !d.open) d.showModal()
    if (!attiva && d.open) d.close()
    if (!attiva) {
      setVisibile(false)
      return
    }
    const timer = setTimeout(() => setVisibile(true), 150)
    return () => clearTimeout(timer)
  }, [attiva])

  return (
    <>
      <dialog
        ref={ref}
        className={`fa-attesa${visibile ? ' on' : ''}`}
        aria-label={t('Salvataggio in corso')}
        aria-busy={attiva}
        tabIndex={-1}
        // Esc non chiude l'attesa: finisce da sola, a risposta arrivata o dopo il tempo massimo
        onCancel={(e) => e.preventDefault()}
      >
        <Loader size={40} label={t('Salvataggio in corso')} />
      </dialog>
      <span className="sr-only" role="status" aria-live="polite">
        {attiva ? t('Salvataggio in corso') : ''}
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
