// Elimina l'account: due modali di fila. Nel primo si spiega cosa succede, si può scaricare una copia dei dati e si scrive
// la password; nel secondo, con due pulsanti sulla stessa riga («Torna indietro» e «Elimina l'account»), l'ultima conferma.
// Logica sul server: migrazione 0072 (account anonimizzato e disattivato, viaggi condivisi passati al primo entrato).
import { useState } from 'react'
import { useAuth } from '../../lib/auth'
import { buildExport, downloadJson, exportFileName, serializeExport } from '../../lib/exportData'
import { describeError } from '../../lib/db'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import { useOnline } from '../../state/online'
import { Pulsante } from '../../faraway/base'
import { Modale } from '../../faraway/Modale'
import { useVerifica } from '../../faraway/Verifica'
import { ModaleErrore } from '../../faraway/ModaleErrore'
import { CampoPassword } from '../accesso/parti'
import { t } from '../../i18n'

/** Scarica un file con tutti i viaggi che vedi (stessa copia di Impostazioni → Dati). */
export async function scaricaTuttiIDati(trips: ReturnType<typeof useTrips>['trips']): Promise<void> {
  try {
    await downloadJson(exportFileName(trips), serializeExport(buildExport(trips)))
    showToast(__NATIVE__ ? t('File pronto: scegli dove salvarlo') : t('File scaricato'))
  } catch (e) {
    showToast(e ? describeError(e) : t('Esportazione non riuscita'))
  }
}

export function EliminaAccount({ aperto, onClose }: { aperto: boolean; onClose: () => void }) {
  const auth = useAuth()
  const trips = useTrips()
  const online = useOnline()
  const [passo, setPasso] = useState<1 | 2>(1)
  const [password, setPassword] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const [erroreCampo, setErroreCampo] = useState<string | null>(null)
  const verifica = useVerifica()

  /** I due modali si chiudono da soli quando si passa dall'uno all'altro: per questo ognuno chiude tutto solo se è quello in vista. */
  function chiudi() {
    setPasso(1)
    setPassword('')
    setErroreCampo(null)
    onClose()
  }

  async function continua() {
    if (!online) return setErrore(t('Serve la connessione per eliminare l’account.'))
    setErroreCampo(null)
    const m = await auth.verificaPassword(password, verifica.token)
    verifica.consuma()
    if (m) return setErroreCampo(m)
    setPasso(2)
  }

  async function elimina() {
    const m = await auth.eliminaAccount()
    if (m) {
      setErrore(m)
      return
    }
    showToast(t('Account eliminato'))
  }

  return (
    <>
      <Modale
        open={aperto && passo === 1}
        alert
        icon={{ name: 'err', tone: 'danger' }}
        title={t('Eliminare l’account?')}
        onClose={() => passo === 1 && chiudi()}
        actions={
          <>
            <Pulsante className="err" isDisabled={!password || !online || !verifica.pronta} onPress={() => void continua()}>
              {t('Continua')}
            </Pulsante>
            <Pulsante color="secondary" onPress={chiudi}>
              {t('Annulla')}
            </Pulsante>
          </>
        }
      >
        <p style={{ margin: 0 }}>{t('Spariscono il tuo profilo, la tua email e i viaggi che hai solo tu.')}</p>
        <p style={{ margin: '8px 0 0' }}>
          {t('Nei viaggi condivisi con altri restano le parti che servono a loro, con il tuo nome ma senza account, e chi è entrato per primo ne diventa il creatore. Non si può annullare.')}
        </p>
        <div style={{ display: 'grid', justifyItems: 'start', marginTop: 8 }}>
          <button type="button" className="fa-lnk" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 44, padding: 0 }} onClick={() => void scaricaTuttiIDati(trips.trips)}>
            {t('Scarica prima i tuoi dati')}
          </button>
        </div>
        <div className="campo">
          <CampoPassword label={t('Scrivi la password per confermare')} autoComplete="current-password" value={password} onChange={(v) => (setPassword(v), setErroreCampo(null))} error={erroreCampo} />
        </div>
        {verifica.nodo}
      </Modale>
      <Modale
        open={aperto && passo === 2}
        alert
        azioniInRiga
        icon={{ name: 'err', tone: 'danger' }}
        title={t('Ultima conferma')}
        onClose={() => passo === 2 && chiudi()}
        actions={
          <>
            <Pulsante color="secondary" onPress={() => setPasso(1)}>
              {t('Torna indietro')}
            </Pulsante>
            <Pulsante className="err" onPress={() => void elimina()}>
              {t('Elimina l’account')}
            </Pulsante>
          </>
        }
      >
        {t('Dopo questo passaggio non potrai più entrare con questo account e non si può tornare indietro.')}
      </Modale>
      <ModaleErrore errore={errore} onClose={() => (setErrore(null), setPasso(1))} />
    </>
  )
}
