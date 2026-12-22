// Cambia password (dal Profilo): quella attuale, la nuova scritta due volte. Gli altri dispositivi escono dall'account.
// Chi non ricorda quella attuale esce e usa «Password dimenticata?» (codice via email).
import { useState } from 'react'
import { useAuth } from '../../lib/auth'
import { navigateClean } from '../../lib/indietro'
import { controlliPassword, volteRubata } from '../../lib/password'
import { useOnline } from '../../state/online'
import { useTrips } from '../../state/trip'
import { showToast } from '../../state/toast'
import { Banner, Pulsante } from '../../faraway/base'
import { useVerifica } from '../../faraway/Verifica'
import { ModaleErrore } from '../../faraway/ModaleErrore'
import { useConferma } from '../../faraway/Foglio'
import { BarraIndietro, Schermata } from '../../faraway/shell'
import { CampoPassword, Regole, RegolaUguale } from '../accesso/parti'
import { t } from '../../i18n'

export function CambiaPasswordPage() {
  const auth = useAuth()
  const trips = useTrips()
  const online = useOnline()
  const [attuale, setAttuale] = useState('')
  const [nuova, setNuova] = useState('')
  const [ripeti, setRipeti] = useState('')
  const [provato, setProvato] = useState(false)
  const [rubata, setRubata] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [ask, confirmNode] = useConferma()
  const verifica = useVerifica()
  const c = controlliPassword(nuova, ripeti)
  const demo = auth.status !== 'signed-in'

  async function invia(e: { preventDefault(): void }) {
    e.preventDefault()
    if (busy || !online || demo) return
    setProvato(true)
    setErrore(null)
    if (!attuale || !c.valida || !c.uguali) return
    setBusy(true)
    const volte = await volteRubata(nuova)
    if (volte && volte > 0) {
      setRubata(true)
      setBusy(false)
      return
    }
    const m = await auth.cambiaPassword(attuale, nuova, verifica.token)
    verifica.consuma()
    setBusy(false)
    if (m) return setErrore(m)
    showToast(t('Password cambiata. Gli altri dispositivi sono usciti dall’account.'))
    navigateClean('/altro/account', { replace: true })
  }

  async function dimenticata() {
    const perse = trips.pending > 0 ? ' ' + t('Le modifiche non ancora inviate ({n}) andranno perse: se puoi, torna online e aspetta che partano.', { n: trips.pending }) : ''
    const ok = await ask({
      title: t('Usare un codice via email?'),
      message: t('Esci dall’account e ti mandiamo un codice per scegliere una password nuova.') + perse,
      confirm: t('Esci e ricevi il codice'),
      cancel: t('Annulla'),
      destructive: trips.pending > 0,
    })
    if (!ok) return
    await auth.signOut('/recupero')
  }

  return (
    <Schermata tabs={false} bar={<BarraIndietro title={t('Cambia password')} back="/altro/account" />} overlay={confirmNode}>
      <form onSubmit={invia} noValidate data-invio style={{ display: 'grid', gap: 16, maxWidth: 560 }}>
        <ModaleErrore errore={errore} onClose={() => setErrore(null)} />
        {demo ? (
          <Banner tone="az" icon="info">
            {t('Nell’anteprima non c’è un account: la password non si può cambiare.')}
          </Banner>
        ) : null}
        <CampoPassword label={t('Password attuale')} autoComplete="current-password" value={attuale} onChange={(v) => (setAttuale(v), setErrore(null))} error={provato && !attuale ? t('Scrivi la password che usi ora.') : null} />
        <CampoPassword label={t('Nuova password')} autoComplete="new-password" value={nuova} onChange={(v) => (setNuova(v), setRubata(false))} error={rubata ? t('Questa password è comparsa in una fuga di dati: scegline un’altra.') : provato && !c.valida ? t('La password non rispetta ancora le regole qui sotto.') : null} />
        <Regole c={c} iniziata={nuova.length > 0} />
        <CampoPassword label={t('Ripeti la nuova password')} autoComplete="new-password" placeholder={t('Scrivila di nuovo')} value={ripeti} onChange={setRipeti} error={provato && c.valida && !c.uguali ? t('Le due password non coincidono.') : null} />
        <RegolaUguale c={c} iniziata={ripeti.length > 0} />
        <p className="fa-c" style={{ margin: 0 }}>{t('Meglio una che non usi altrove. Salvandola, gli altri dispositivi escono dall’account.')}</p>
        {demo ? null : verifica.nodo}
        <Pulsante type="submit" isLoading={busy} isDisabled={!online || demo || !verifica.pronta}>
          {t('Salva la nuova password')}
        </Pulsante>
        <p className="fa-m fa-fraselnk">
          <span>{t('Non ricordi quella attuale?')}</span>
          <button type="button" className="fa-lnk" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }} onClick={() => void dimenticata()} disabled={demo}>
            {t('Ricevi un codice via email')}
          </button>
        </p>
      </form>
    </Schermata>
  )
}
