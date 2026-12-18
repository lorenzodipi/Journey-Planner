// Dopo l'iscrizione: l'account è inattivo finché non si apre il link nell'email. Si può rimandare l'email una volta al minuto.
import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { useAuth } from '../../lib/auth'
import { showToast } from '../../state/toast'
import { Pulsante } from '../../faraway/base'
import { Sv } from '../../faraway/icons'
import { BarraIndietro, Schermata } from '../../faraway/shell'
import { ModaleErrore } from '../../faraway/ModaleErrore'
import { useVerifica } from '../../faraway/Verifica'
import { useAttesaInvio } from './parti'
import { t } from '../../i18n'

export function ConfermaEmail({ email }: { email: string }) {
  const auth = useAuth()
  const [, navigate] = useLocation()
  const attesa = useAttesaInvio()
  const verifica = useVerifica()
  const [errore, setErrore] = useState<string | null>(null)
  async function rimanda() {
    setErrore(null)
    const m = await auth.rimandaConferma(email, verifica.token)
    verifica.consuma()
    if (m) return setErrore(m)
    attesa.riparti()
    showToast(t('Ti abbiamo rimandato l’email di conferma'))
  }
  return (
    <Schermata tabs={false} rete={false} bar={<BarraIndietro title="" back="/" />}>
      <div style={{ display: 'grid', gap: 24, maxWidth: 560 }}>
        <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 64, height: 64, borderRadius: '50%', background: 'var(--azzurro-soft)', color: 'var(--azzurro-ink)' }}>
          <Sv name="mail" size={32} />
        </span>
        <div style={{ display: 'grid', gap: 8 }}>
          <h1 className="fa-h2" style={{ margin: 0 }}>{t('Conferma la tua email')}</h1>
          <p className="fa-lead" style={{ margin: 0, color: 'var(--ink-muted)', overflowWrap: 'anywhere' }}>
            {email.trim() ? t('Ti abbiamo mandato un link a {email}. Aprilo per attivare l’account: finché non lo apri non puoi accedere.', { email: email.trim() }) : t('Ti abbiamo mandato un link. Aprilo per attivare l’account: finché non lo apri non puoi accedere.')}
          </p>
        </div>
        <p className="fa-m" style={{ margin: 0 }}>{t('Il link vale un’ora. Se scade, rifai l’iscrizione con la stessa email e ti mandiamo un link nuovo. Non trovi l’email? Guarda anche nella posta indesiderata.')}</p>
        <ModaleErrore errore={errore} onClose={() => setErrore(null)} />
        {verifica.nodo}
        <div style={{ display: 'grid', gap: 8 }}>
          <Pulsante onPress={() => navigate('/')}>{t('Ho confermato, accedi')}</Pulsante>
          {email.trim() ? (
            <Pulsante color="tertiary" isDisabled={attesa.mancano > 0 || !verifica.pronta} onPress={() => void rimanda()}>
              {attesa.mancano > 0 ? t('Rimanda l’email tra {n} s', { n: attesa.mancano }) : t('Rimanda l’email')}
            </Pulsante>
          ) : null}
          <Link href="/iscrizione" className="fa-lnk" style={{ justifySelf: 'center', display: 'inline-flex', alignItems: 'center' }}>
            {t('Email sbagliata? Ricomincia')}
          </Link>
        </div>
      </div>
    </Schermata>
  )
}
