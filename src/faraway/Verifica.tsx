// Verifica anti-robot (Cloudflare Turnstile) per accesso, iscrizione e recupero della password.
// Si accende solo con la variabile VITE_TURNSTILE_SITE_KEY: senza, non c'è niente e i moduli funzionano come prima.
// Quasi sempre è invisibile («interaction-only»): compare un riquadro solo se Cloudflare ha un dubbio.
// Il gettone vale una volta: dopo ogni invio si chiede di nuovo (`consuma`).
// Supabase va acceso (Auth → Attack Protection) solo dopo aver messo la chiave e provato sito, Android e iOS.
import { useCallback, useEffect, useRef, useState } from 'react'
import { LINGUA, t } from '../i18n'

const CHIAVE = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || ''
export const verificaAttiva = CHIAVE !== ''

interface Turnstile {
  render: (el: HTMLElement, o: Record<string, unknown>) => string
  reset: (id: string) => void
  remove: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: Turnstile
  }
}

let caricamento: Promise<Turnstile> | null = null
function carica(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  caricamento ??= new Promise<Turnstile>((ok, ko) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.onload = () => (window.turnstile ? ok(window.turnstile) : ko(new Error('turnstile')))
    s.onerror = () => {
      caricamento = null
      ko(new Error('turnstile'))
    }
    document.head.appendChild(s)
  })
  return caricamento
}

/** Il riquadro della verifica, il gettone da mandare a Supabase e `consuma` da chiamare dopo ogni invio. */
export function useVerifica() {
  const el = useRef<HTMLDivElement>(null)
  const id = useRef<string | null>(null)
  const [token, setToken] = useState<string>()
  const [errore, setErrore] = useState(false)
  useEffect(() => {
    if (!verificaAttiva) return
    let vivo = true
    carica()
      .then((ts) => {
        if (!vivo || !el.current) return
        id.current = ts.render(el.current, {
          sitekey: CHIAVE,
          appearance: 'interaction-only',
          theme: 'auto',
          language: LINGUA,
          callback: (v: string) => (setToken(v), setErrore(false)),
          'expired-callback': () => setToken(undefined),
          'error-callback': () => (setToken(undefined), setErrore(true)),
        })
      })
      .catch(() => vivo && setErrore(true))
    return () => {
      vivo = false
      if (id.current) window.turnstile?.remove(id.current)
      id.current = null
    }
  }, [])
  const consuma = useCallback(() => {
    setToken(undefined)
    if (id.current) window.turnstile?.reset(id.current)
  }, [])
  const riprova = useCallback(() => {
    setErrore(false)
    if (id.current) window.turnstile?.reset(id.current)
  }, [])
  const nodo = verificaAttiva ? (
    <div style={{ display: 'grid', gap: 8 }}>
      <div ref={el} />
      {errore ? (
        <p className="fa-help bad" role="alert" style={{ margin: 0 }}>
          {t('Non siamo riusciti a verificare che non sei un robot.')}{' '}
          <button type="button" className="fa-lnk" onClick={riprova}>
            {t('Riprova')}
          </button>
        </p>
      ) : null}
    </div>
  ) : null
  return { nodo, token, pronta: !verificaAttiva || !!token, consuma }
}
