// Accedi: email e password, «Password dimenticata?», sotto «Accedi» il link «Registrati ora», link a Privacy e Termini.
// Con l'account ancora da confermare compare solo l'avviso: niente «Rimanda» qui. Dopo 24 ore l'iscrizione non confermata
// si cancella (migrazione 0069) e si rifà da «Registrati ora».
import { useEffect, useRef, useState } from 'react'
import { Link } from 'wouter'
import { erroreEmail } from '../../lib/accesso'
import { useAuth } from '../../lib/auth'
import { chiediPasswordSalvata, proponiSalvaPassword, puoSalvarePassword } from '../../lib/salvaPassword'
import { useOnline } from '../../state/online'
import { Banner, Campo, Pulsante } from '../../faraway/base'
import { Affianca, Colonna, Schermata } from '../../faraway/shell'
import { ModaleErrore } from '../../faraway/ModaleErrore'
import { useVerifica } from '../../faraway/Verifica'
import { CampoPassword, Testata } from './parti'
import { t } from '../../i18n'

export function Accedi({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  const auth = useAuth()
  const online = useOnline()
  const [password, setPassword] = useState('')
  const [toccata, setToccata] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [daConfermare, setDaConfermare] = useState(false)
  const [busy, setBusy] = useState(false)
  const verifica = useVerifica()
  const erroreMail = toccata ? erroreEmail(email) : null

  async function accedi(mail: string, pw: string, salva: boolean) {
    setBusy(true)
    setError(null)
    setDaConfermare(false)
    const e = await auth.signIn(mail, pw, verifica.token)
    verifica.consuma()
    if (e) {
      setError(e.messaggio)
      setDaConfermare(!!e.daConfermare)
    }
    // app Android: il riquadro «Salvare la password?» non compare da solo nella WebView
    else if (salva) void proponiSalvaPassword(mail.trim(), pw)
    setBusy(false)
  }

  async function onSubmit(e: { preventDefault(): void }) {
    e.preventDefault()
    if (busy || !online) return
    setToccata(true)
    if (erroreEmail(email)) return
    await accedi(email, password, true)
  }

  // app Android: il suggerimento della tastiera non propone le password salvate (nella WebView i campi sono di
  // «localhost»), quindi si apre il riquadro di sistema con quelle dell'app; scelta una, si entra subito
  async function usaSalvata() {
    const c = await chiediPasswordSalvata()
    if (!c) return
    setEmail(c.email)
    setPassword(c.password)
    if (online) await accedi(c.email, c.password, false)
  }
  const chiesta = useRef(false)
  useEffect(() => {
    if (chiesta.current || !puoSalvarePassword()) return
    chiesta.current = true
    void usaSalvata()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Schermata tabs={false} rete={false} mainStyle={{ paddingTop: 56 }}>
      <form onSubmit={onSubmit} noValidate data-invio style={{ display: 'grid', gap: 24 }}>
        {/* pieghevole aperto: a sinistra marchio e benvenuto, a destra il modulo; sul telefono tutto in colonna */}
        <Affianca>
          <Colonna lato="sinistra">
            <Testata titolo={t('Bentornato')} testo={t('Accedi per ritrovare i tuoi viaggi.')} />
          </Colonna>
          <Colonna lato="destra">
            <div style={{ display: 'grid', gap: 24 }}>
              <ModaleErrore
                errore={daConfermare ? t('Apri il link che ti abbiamo mandato. Se è scaduto (vale un’ora), rifai l’iscrizione da «Registrati ora» con la stessa email.') : error}
                titolo={daConfermare ? t('Conferma prima la tua email') : undefined}
                onClose={() => (setError(null), setDaConfermare(false))}
              />
              {!online ? (
                <Banner tone="az" icon="wifi">
                  {t('Sei offline: per entrare serve la rete.')}
                </Banner>
              ) : null}

              <div style={{ display: 'grid', gap: 16 }}>
                <Campo
                  label={t('Email')}
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  placeholder={t('nome@esempio.it')}
                  value={email}
                  onChange={(v) => (setEmail(v), setError(null), setDaConfermare(false))}
                  error={erroreMail}
                  onBlur={() => email && setToccata(true)}
                />
                <CampoPassword label={t('Password')} autoComplete="current-password" value={password} onChange={(v) => (setPassword(v), setError(null))} />
                <Link href="/recupero" className="fa-lnk dimenticata" style={{ justifySelf: 'end', marginTop: -8, display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>
                  {t('Password dimenticata?')}
                </Link>
              </div>

              {verifica.nodo}
              <div style={{ display: 'grid', gap: 16 }}>
                <Pulsante type="submit" isLoading={busy} isDisabled={!online || !email || !password || !verifica.pronta}>
                  {t('Accedi')}
                </Pulsante>
                <p className="fa-m fa-fraselnk">
                  <span>{t('Non hai ancora un account?')}</span>
                  <Link href="/iscrizione" className="fa-lnk" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>
                    {t('Registrati ora')}
                  </Link>
                </p>
                {puoSalvarePassword() ? (
                  <Pulsante color="secondary" iconLeading="lock" onPress={() => void usaSalvata()} isDisabled={busy}>
                    {t('Usa una password salvata')}
                  </Pulsante>
                ) : null}
              </div>

              <div style={{ display: 'grid', gap: 16, paddingTop: 8 }}>
                <p className="fa-legalepiccolo" style={{ textAlign: 'center', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
                  <Link href="/privacy" className="fa-lnk piccolo" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>{t('Privacy')}</Link>
                  <span aria-hidden="true">·</span>
                  <Link href="/termini" className="fa-lnk piccolo" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>{t('Termini d’uso')}</Link>
                </p>
              </div>
            </div>
          </Colonna>
        </Affianca>
      </form>
    </Schermata>
  )
}
