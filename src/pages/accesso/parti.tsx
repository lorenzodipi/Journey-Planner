// Pezzi comuni delle pagine di accesso: logo e titolo, campo della password con «Mostra», controlli della password,
// passi del recupero, casella di spunta e conto alla rovescia per rimandare un'email.
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Campo, PulsanteIcona } from '../../faraway/base'
import { Sv } from '../../faraway/icons'
import { ART } from '../../ui/art'
import type { ControlliPassword } from '../../lib/password'
import { t } from '../../i18n'

export function Testata({ titolo, testo, logo = true }: { titolo: string; testo: ReactNode; logo?: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {logo ? (
        <>
          <img className="logo lt" src={ART.lockup} alt={t('Faraway')} width="232" height="58" />
          <img className="logo dk" src={ART.lockupReverse} alt={t('Faraway')} width="232" height="58" />
        </>
      ) : null}
      <h1 className="fa-h2" style={{ margin: logo ? '32px 0 0' : 0 }}>{titolo}</h1>
      <p className="fa-lead" style={{ margin: 0, color: 'var(--ink-muted)' }}>{testo}</p>
    </div>
  )
}

export function CampoPassword({ label, value, onChange, autoComplete, error, hint, placeholder }: { label: string; value: string; onChange: (v: string) => void; autoComplete: 'current-password' | 'new-password'; error?: string | null; hint?: string; placeholder?: string }) {
  const [vedi, setVedi] = useState(false)
  return (
    <Campo
      label={label}
      type={vedi ? 'text' : 'password'}
      autoComplete={autoComplete}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      value={value}
      onChange={onChange}
      error={error}
      hint={hint}
      placeholder={placeholder ?? (autoComplete === 'new-password' ? t('Scegline una') : t('La tua password'))}
      trailing={<PulsanteIcona icon={vedi ? 'eye' : 'eyeoff'} label={vedi ? t('Nascondi la password') : t('Mostra la password')} pressed={vedi} onPress={() => setVedi(!vedi)} />}
    />
  )
}

/** Finché nel campo non c'è almeno un carattere le regole sono grigie con il trattino; poi rosse con la X o verdi con la spunta. */
function Regola({ ok, testo, iniziata }: { ok: boolean; testo: string; iniziata: boolean }) {
  const colore = !iniziata ? 'var(--ink-muted)' : ok ? 'var(--success)' : 'var(--danger)'
  return (
    <span className="fa-help" style={{ color: colore, fontWeight: iniziata ? 500 : 400 }}>
      <Sv name={!iniziata ? 'minus' : ok ? 'check' : 'close'} size={16} />
      <span className="sr-only">{!iniziata || !ok ? t('Manca:') : t('Rispettata:')}</span>
      {testo}
    </span>
  )
}

/** Le regole della password nuova, sotto il campo (`iniziata`: nel campo c'è già qualcosa). */
export function Regole({ c, iniziata }: { c: ControlliPassword; iniziata: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 4, marginTop: -8 }} aria-live="polite">
      <Regola iniziata={iniziata} ok={c.lunga} testo={t('Almeno 8 caratteri')} />
      <Regola iniziata={iniziata} ok={c.maiuscola} testo={t('Una lettera maiuscola')} />
      <Regola iniziata={iniziata} ok={c.minuscola} testo={t('Una lettera minuscola')} />
      <Regola iniziata={iniziata} ok={c.numero} testo={t('Un numero')} />
      <Regola iniziata={iniziata} ok={c.speciale} testo={t('Un carattere speciale, come ! ? # @')} />
      {c.nonTroppo ? null : <Regola iniziata ok={false} testo={t('Non più di 72 caratteri')} />}
    </div>
  )
}

/** Sotto «Ripeti la password»: solo se è uguale a quella sopra. */
export function RegolaUguale({ c, iniziata }: { c: ControlliPassword; iniziata: boolean }) {
  return (
    <div style={{ marginTop: -8 }} aria-live="polite">
      <Regola iniziata={iniziata} ok={c.uguali} testo={t('Uguale alla password')} />
    </div>
  )
}

export function Passi({ n }: { n: 1 | 2 | 3 }) {
  const nomi = [t('La tua email'), t('Il codice'), t('La nuova password')]
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <span className="fa-m">{t('Passo {n} di 3', { n })}</span>
      <div className="fa-passi" role="progressbar" aria-label={t('Recupero della password')} aria-valuemin={1} aria-valuemax={3} aria-valuenow={n} aria-valuetext={t('Passo {n} di 3: {nome}', { n, nome: nomi[n - 1] })}>
        {[1, 2, 3].map((i) => (
          <i key={i} className={i <= n ? 'on' : undefined} />
        ))}
      </div>
    </div>
  )
}

export function Casella({ checked, onChange, children, error }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; error?: string | null }) {
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <label className="fa-casella">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} aria-invalid={error ? true : undefined} />
        <span>{children}</span>
      </label>
      {error ? (
        <span className="fa-help bad" role="alert">
          <Sv name="err" size={16} />
          {error}
        </span>
      ) : null}
    </div>
  )
}

/** Secondi che mancano prima di poter rimandare un'email (Supabase ne accetta una al minuto). `riparti` ricomincia da 60. */
export function useAttesaInvio(iniziale = 60) {
  const [fino, setFino] = useState(() => Date.now() + iniziale * 1000)
  const [ora, setOra] = useState(Date.now())
  const mancano = Math.max(0, Math.ceil((fino - ora) / 1000))
  useEffect(() => {
    if (mancano <= 0) return
    const id = window.setInterval(() => setOra(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [mancano])
  return { mancano, riparti: () => (setFino(Date.now() + 60_000), setOra(Date.now())) }
}
