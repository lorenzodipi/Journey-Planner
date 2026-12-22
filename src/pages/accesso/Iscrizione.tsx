// Crea account («Crea l’account» attivo solo con tutti i campi a posto): codice d'invito (per ora, 0070), nome, cognome, username, email, password scritta due volte, «Ho almeno 14 anni», Termini e Privacy.
// L'account resta inattivo finché non si apre il link dell'email (Supabase, «Confirm email»): dopo l'invio si va
// a «Conferma la tua email». Un'email già iscritta porta alla stessa schermata: non si dice se un indirizzo ha un account.
import { useState } from 'react'
import { Link, useLocation } from 'wouter'
import { SERVE_CODICE_INVITO, USERNAME_MAX, USERNAME_MIN, erroreEmail, erroreUsername } from '../../lib/accesso'
import { useAuth } from '../../lib/auth'
import { ETA_MINIMA } from '../../lib/legale'
import { controlliPassword, volteRubata } from '../../lib/password'
import { useOnline } from '../../state/online'
import { Banner, Campo, Pulsante } from '../../faraway/base'
import { Affianca, BarraIndietro, Colonna, Schermata } from '../../faraway/shell'
import { ModaleErrore } from '../../faraway/ModaleErrore'
import { useVerifica } from '../../faraway/Verifica'
import { Casella, CampoPassword, Regole, RegolaUguale, Testata } from './parti'
import { t } from '../../i18n'

export function Iscrizione({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  const auth = useAuth()
  const online = useOnline()
  const [, navigate] = useLocation()
  const [nome, setNome] = useState('')
  const [cognome, setCognome] = useState('')
  const [username, setUsername] = useState('')
  const [invito, setInvito] = useState('')
  const [password, setPassword] = useState('')
  const [ripeti, setRipeti] = useState('')
  const [eta, setEta] = useState(false)
  const [emailToccata, setEmailToccata] = useState(false)
  const [provato, setProvato] = useState(false)
  const [rubata, setRubata] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const verifica = useVerifica()
  const c = controlliPassword(password, ripeti)

  const mancaInvito = SERVE_CODICE_INVITO && !invito.trim()
  const errInvito = provato && mancaInvito ? t('Scrivi il codice d’invito che hai ricevuto.') : null
  const errNome = provato && !nome.trim() ? t('Scrivi il tuo nome.') : null
  const errCognome = provato && !cognome.trim() ? t('Scrivi il tuo cognome.') : null
  const errUsername = username.trim() ? erroreUsername(username) : provato ? t('Scegli uno username.') : null
  const errEmail = provato || (emailToccata && email.trim()) ? (email.trim() ? erroreEmail(email) : t('Scrivi la tua email.')) : null
  const errPassword = rubata ? t('Questa password è comparsa in una fuga di dati: scegline un’altra.') : provato && !c.valida ? t('La password non rispetta ancora le regole qui sotto.') : null
  const errRipeti = provato && c.valida && !c.uguali ? t('Le due password non coincidono.') : null
  // «Crea l’account» si preme solo con tutto a posto: codice, nome, cognome, username, email valida, password lunga e ripetuta uguale, età
  const pronto = !mancaInvito && !!nome.trim() && !!cognome.trim() && !!username.trim() && !erroreUsername(username) && !!email.trim() && !erroreEmail(email) && c.valida && c.uguali && eta && !rubata
  const errEta = provato && !eta ? t('Per usare Faraway devi avere almeno {n} anni.', { n: ETA_MINIMA }) : null

  async function invia(e: { preventDefault(): void }) {
    e.preventDefault()
    if (busy || !online) return
    setProvato(true)
    setErrore(null)
    if (mancaInvito || !nome.trim() || !cognome.trim() || !username.trim() || erroreUsername(username) || !email.trim() || erroreEmail(email) || !c.valida || !c.uguali || !eta) return
    setBusy(true)
    const volte = await volteRubata(password)
    if (volte && volte > 0) {
      setRubata(true)
      setBusy(false)
      return
    }
    const m = await auth.signUp({ nome, cognome, username, email, password, invito, captcha: verifica.token })
    verifica.consuma()
    setBusy(false)
    if (m) return setErrore(m)
    navigate('/iscrizione/conferma')
  }

  return (
    <Schermata tabs={false} rete={false} bar={<BarraIndietro title="" back="/" />}>
      <form onSubmit={invia} noValidate data-invio style={{ display: 'grid', gap: 24 }}>
        <Affianca>
          <Colonna lato="sinistra">
            <Testata logo={false} titolo={t('Crea il tuo account')} testo={t('Ti bastano nome, cognome, uno username, l’email e una password.')} />
          </Colonna>
          <Colonna lato="destra">
            <div style={{ display: 'grid', gap: 16 }}>
              <ModaleErrore errore={errore} onClose={() => setErrore(null)} />
              {!online ? (
                <Banner tone="az" icon="wifi">
                  {t('Sei offline: per iscriversi serve la rete.')}
                </Banner>
              ) : null}
              {SERVE_CODICE_INVITO ? <Campo label={t('Codice d’invito')} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder={t('es. ABCD-1234')} maxLength={40} value={invito} onChange={(v) => (setInvito(v), setErrore(null))} error={errInvito} hint={t('Per ora ci si iscrive solo con un invito.')} /> : null}
              <Campo label={t('Nome')} autoComplete="given-name" autoCapitalize="words" placeholder={t('Il tuo nome')} maxLength={40} value={nome} onChange={setNome} error={errNome} />
              <Campo label={t('Cognome')} autoComplete="family-name" autoCapitalize="words" placeholder={t('Il tuo cognome')} maxLength={40} value={cognome} onChange={setCognome} error={errCognome} />
              <Campo label={t('Username')} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder={t('Scegli uno username')} maxLength={USERNAME_MAX} value={username} onChange={setUsername} error={errUsername} hint={t('Da {min} a {max} caratteri: lettere, numeri, punto, trattino.', { min: USERNAME_MIN, max: USERNAME_MAX })} />
              <Campo label={t('Email')} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder={t('nome@esempio.it')} value={email} onChange={setEmail} error={errEmail} onBlur={() => setEmailToccata(true)} />
              <CampoPassword label={t('Password')} autoComplete="new-password" value={password} onChange={(v) => (setPassword(v), setRubata(false))} error={errPassword} />
              <Regole c={c} iniziata={password.length > 0} />
              <CampoPassword label={t('Ripeti la password')} autoComplete="new-password" placeholder={t('Scrivila di nuovo')} value={ripeti} onChange={setRipeti} error={errRipeti} />
              <RegolaUguale c={c} iniziata={ripeti.length > 0} />
              <Casella checked={eta} onChange={setEta} error={errEta}>
                {t('Ho almeno {n} anni', { n: ETA_MINIMA })}
              </Casella>
              <p className="fa-legalepiccolo">
                {/* la frase intera si traduce una volta sola; i due link prendono il posto dei segnaposto */}
                {t('Creando l’account accetti i {termini} e confermi di aver letto l’{privacy}.', { termini: '\u0001', privacy: '\u0002' })
                  .split(/(\u0001|\u0002)/)
                  .map((x, i) =>
                    x === '\u0001' ? (
                      <Link key={i} href="/termini" className="fa-lnk">{t('Termini d’uso')}</Link>
                    ) : x === '\u0002' ? (
                      <Link key={i} href="/privacy" className="fa-lnk">{t('Informativa sulla privacy')}</Link>
                    ) : (
                      x
                    ),
                  )}
              </p>
              {verifica.nodo}
              <Pulsante type="submit" isLoading={busy} isDisabled={!online || !verifica.pronta || !pronto}>
                {t('Crea l’account')}
              </Pulsante>
              <p className="fa-m fa-fraselnk">
                <span>{t('Hai già un account?')}</span>
                <Link href="/" className="fa-lnk" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>{t('Accedi')}</Link>
              </p>
            </div>
          </Colonna>
        </Affianca>
      </form>
    </Schermata>
  )
}
