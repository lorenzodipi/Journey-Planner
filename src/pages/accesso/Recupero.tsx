// Password dimenticata, in tre passi: 1) l'email; 2) il codice di 8 cifre arrivato per email (vale un'ora) (non un link);
// 3) la nuova password, scritta due volte. La risposta del passo 1 è sempre la stessa, che l'email abbia un account o no.
// Dopo il codice si è già dentro (Supabase), ma l'app resta qui (`auth.recupero`) finché la password nuova non è salvata;
// tornando indietro dal passo 3 si esce di nuovo dall'account.
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { erroreEmail } from '../../lib/accesso'
import { useAuth } from '../../lib/auth'
import { navigateClean } from '../../lib/indietro'
import { controlliPassword, volteRubata } from '../../lib/password'
import { useOnline } from '../../state/online'
import { showToast } from '../../state/toast'
import { Campo, Pulsante } from '../../faraway/base'
import { BarraIndietro, Schermata } from '../../faraway/shell'
import { ModaleErrore } from '../../faraway/ModaleErrore'
import { useVerifica } from '../../faraway/Verifica'
import { CampoPassword, Passi, Regole, RegolaUguale, useAttesaInvio } from './parti'
import { t } from '../../i18n'

function Pagina({ passo, back, titolo, testo, children }: { passo: 1 | 2 | 3; back: string; titolo: string; testo: string; children: React.ReactNode }) {
  return (
    <Schermata tabs={false} rete={false} bar={<BarraIndietro title="" back={back} />}>
      <div style={{ display: 'grid', gap: 24, maxWidth: 560 }}>
        <Passi n={passo} />
        <div style={{ display: 'grid', gap: 8 }}>
          <h1 className="fa-h2" style={{ margin: 0 }}>{titolo}</h1>
          <p className="fa-lead" style={{ margin: 0, color: 'var(--ink-muted)', overflowWrap: 'anywhere' }}>{testo}</p>
        </div>
        {children}
      </div>
    </Schermata>
  )
}

export function RecuperoEmail({ email, setEmail }: { email: string; setEmail: (v: string) => void }) {
  const auth = useAuth()
  const online = useOnline()
  const [, navigate] = useLocation()
  const [provato, setProvato] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const verifica = useVerifica()
  const errEmail = provato ? (email.trim() ? erroreEmail(email) : t('Scrivi la tua email.')) : null
  async function invia(e: { preventDefault(): void }) {
    e.preventDefault()
    if (busy || !online) return
    setProvato(true)
    setErrore(null)
    if (!email.trim() || erroreEmail(email)) return
    setBusy(true)
    const m = await auth.inviaCodice(email, verifica.token)
    verifica.consuma()
    setBusy(false)
    if (m) return setErrore(m)
    navigate('/recupero/codice')
  }
  return (
    <Pagina passo={1} back="/" titolo={t('Password dimenticata?')} testo={t('Scrivi l’email con cui ti sei iscritto: ti mandiamo un codice per sceglierne una nuova.')}>
      <form onSubmit={invia} noValidate data-invio style={{ display: 'grid', gap: 24 }}>
        <ModaleErrore errore={errore} onClose={() => setErrore(null)} />
        <Campo label={t('Email')} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" placeholder={t('nome@esempio.it')} value={email} onChange={setEmail} error={errEmail} />
        {verifica.nodo}
        <Pulsante type="submit" isLoading={busy} isDisabled={!online || !verifica.pronta}>
          {t('Manda il codice')}
        </Pulsante>
        <p className="fa-m" style={{ margin: 0, textAlign: 'center' }}>
          {t('Ti è tornata in mente?')} <Link href="/" className="fa-lnk">{t('Accedi')}</Link>
        </p>
      </form>
    </Pagina>
  )
}

export function RecuperoCodice({ email }: { email: string }) {
  const auth = useAuth()
  const online = useOnline()
  const [, navigate] = useLocation()
  const [codice, setCodice] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const attesa = useAttesaInvio()
  const verifica = useVerifica()
  // senza email (pagina riaperta da sola) si riparte dal passo 1
  useEffect(() => {
    if (!email.trim()) navigateClean('/recupero', { replace: true })
  }, [email])
  const pulito = codice.replace(/\D/g, '')
  async function invia(e: { preventDefault(): void }) {
    e.preventDefault()
    if (busy || !online) return
    if (pulito.length < 6) return setErrore(t('Il codice ha 8 cifre.'))
    setBusy(true)
    setErrore(null)
    const m = await auth.verificaCodice(email, pulito)
    setBusy(false)
    if (m) return setErrore(m)
    navigate('/recupero/nuova', { replace: true })
  }
  async function rimanda() {
    setErrore(null)
    const m = await auth.inviaCodice(email, verifica.token)
    verifica.consuma()
    if (m) return setErrore(m)
    attesa.riparti()
    showToast(t('Ti abbiamo mandato un codice nuovo'))
  }
  return (
    <Pagina passo={2} back="/recupero" titolo={t('Controlla la posta')} testo={t('Se esiste un account per {email}, ti abbiamo mandato un codice di 8 cifre. Vale un’ora.', { email: email.trim() })}>
      <form onSubmit={invia} noValidate data-invio style={{ display: 'grid', gap: 24 }}>
        <div className="fa-codice">
          <Campo label={t('Codice')} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={10} placeholder={t('Inserisci il tuo codice')} value={codice} onChange={(v) => (setCodice(v.replace(/[^\d\s]/g, '')), setErrore(null))} error={errore} hint={t('Non lo trovi? Guarda anche nella posta indesiderata.')} enterKeyHint="go" />
        </div>
        {verifica.nodo}
        <Pulsante type="submit" isLoading={busy} isDisabled={!online || pulito.length < 6}>
          {t('Continua')}
        </Pulsante>
        {/* sotto «Continua»: una scritta con il conto alla rovescia, che a zero diventa un link per rimandare */}
        <p className="fa-m" style={{ margin: 0, textAlign: 'center' }}>
          {attesa.mancano > 0 || !verifica.pronta ? (
            attesa.mancano > 0 ? t('Rimanda il codice tra {n} s', { n: attesa.mancano }) : t('Rimanda il codice')
          ) : (
            <button type="button" className="fa-lnk" style={{ display: 'inline-flex', alignItems: 'center', padding: 0 }} onClick={() => void rimanda()}>
              {t('Rimanda il codice')}
            </button>
          )}
        </p>
      </form>
    </Pagina>
  )
}

export function RecuperoNuova() {
  const auth = useAuth()
  const online = useOnline()
  const [password, setPassword] = useState('')
  const [ripeti, setRipeti] = useState('')
  const [provato, setProvato] = useState(false)
  const [rubata, setRubata] = useState(false)
  const [errore, setErrore] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const salvata = useRef(false)
  const c = controlliPassword(password, ripeti)
  // uscendo dal passo 3 senza salvare (indietro), si esce di nuovo dall'account
  useEffect(
    () => () => {
      if (!salvata.current) void auth.annullaRecupero()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  // pagina aperta senza essere passati dal codice: si riparte dal passo 1
  useEffect(() => {
    if (!auth.recupero && !salvata.current) navigateClean('/recupero', { replace: true })
  }, [auth.recupero])
  async function invia(e: { preventDefault(): void }) {
    e.preventDefault()
    if (busy || !online) return
    setProvato(true)
    setErrore(null)
    if (!c.valida || !c.uguali) return
    setBusy(true)
    const volte = await volteRubata(password)
    if (volte && volte > 0) {
      setRubata(true)
      setBusy(false)
      return
    }
    salvata.current = true
    const m = await auth.salvaNuovaPassword(password)
    setBusy(false)
    if (m) {
      salvata.current = false
      return setErrore(m)
    }
    navigateClean('/', { replace: true })
    showToast(t('Password cambiata. Ora accedi con quella nuova.'))
  }
  return (
    <Pagina passo={3} back="/" titolo={t('Scegli una nuova password')} testo={t('Dopo averla salvata torni ad Accedi con quella nuova. Tutti i dispositivi escono dall’account.')}>
      <form onSubmit={invia} noValidate data-invio style={{ display: 'grid', gap: 16 }}>
        <ModaleErrore errore={errore} onClose={() => setErrore(null)} />
        <CampoPassword label={t('Nuova password')} autoComplete="new-password" value={password} onChange={(v) => (setPassword(v), setRubata(false))} error={rubata ? t('Questa password è comparsa in una fuga di dati: scegline un’altra.') : provato && !c.valida ? t('La password non rispetta ancora le regole qui sotto.') : null} />
        <Regole c={c} iniziata={password.length > 0} />
        <CampoPassword label={t('Ripeti la password')} autoComplete="new-password" placeholder={t('Scrivila di nuovo')} value={ripeti} onChange={setRipeti} error={provato && c.valida && !c.uguali ? t('Le due password non coincidono.') : null} />
        <RegolaUguale c={c} iniziata={ripeti.length > 0} />
        <div style={{ paddingTop: 8 }}>
          <Pulsante type="submit" isLoading={busy} isDisabled={!online}>
            {t('Salva la password')}
          </Pulsante>
        </div>
      </form>
    </Pagina>
  )
}
