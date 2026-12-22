// Verifica anti-robot (Cloudflare Turnstile) per accesso, iscrizione e recupero della password.
// La chiave del widget è pubblica (finisce comunque nel sito) e vale solo per faraway-travel.it e le app (localhost): sta qui,
// così sito, Android e iOS la ricevono insieme. In sviluppo e in demo è spenta; VITE_TURNSTILE_SITE_KEY la sostituisce
// («no» la spegne). La chiave segreta sta solo in Supabase.
// Quasi sempre è invisibile («interaction-only»): compare un riquadro solo se Cloudflare ha un dubbio.
// Il gettone vale una volta: dopo ogni invio si chiede di nuovo (`consuma`).
// Ogni chiamata che controlla una password o manda un'email deve passare il gettone (anche Cambia password ed Elimina account).
// Supabase va acceso (Auth → Attack Protection) solo dopo aver provato sito, Android e iOS.
import { useCallback, useEffect, useRef, useState } from 'react'
import { LINGUA, t } from '../i18n'
import { supabase } from '../lib/supabase'

const DEL_SITO = '0x4AAAAAAG8dB33QqhSKS28H'
const scelta = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim()
const CHIAVE = scelta === 'no' ? '' : scelta || (import.meta.env.PROD && supabase ? DEL_SITO : '')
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

/** Dopo quanto si lascia inviare anche senza gettone, se la verifica non risponde (decide il server se accettare). */
const ATTESA_MS = 10_000

function Riquadro({ id, onToken, onErrore, onAttesa, onVista }: { id: { current: string | null }; onToken: (v: string | undefined) => void; onErrore: (v: boolean) => void; onAttesa: (v: boolean) => void; onVista: (v: boolean) => void }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let vivo = true
    // il posto si libera solo quando il riquadro sparisce davvero
    const misura = new ResizeObserver(([r]) => r.contentRect.height === 0 && onVista(false))
    if (el.current) misura.observe(el.current)
    const timer = setTimeout(() => vivo && onAttesa(true), ATTESA_MS)
    carica()
      .then((ts) => {
        if (!vivo || !el.current) return
        id.current = ts.render(el.current, {
          sitekey: CHIAVE,
          appearance: 'interaction-only',
          // il tema dell'app (che può essere diverso da quello del telefono), non 'auto' che segue il sistema
          theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
          // il riquadro normale vuole almeno 300 px: sui telefoni stretti e nei modali quello compatto
          size: (el.current.closest('.fa-verifica')?.parentElement?.clientWidth ?? 0) < 300 ? 'compact' : 'flexible',
          language: LINGUA,
          callback: (v: string) => (onToken(v), onErrore(false)),
          // una volta comparso tiene il suo posto anche a verifica riuscita: Cloudflare lascia in vista «Operazione completata!»
          'before-interactive-callback': () => onVista(true),
          'expired-callback': () => onToken(undefined),
          // `true`: l'errore lo mostriamo noi
          'error-callback': () => (onToken(undefined), onErrore(true), true),
        })
      })
      .catch(() => vivo && onErrore(true))
    return () => {
      vivo = false
      clearTimeout(timer)
      misura.disconnect()
      onVista(false)
      if (id.current) window.turnstile?.remove(id.current)
      id.current = null
      onToken(undefined)
    }
  }, [id, onToken, onErrore, onAttesa, onVista])
  return <div ref={el} />
}

/**
 * Il riquadro della verifica (`nodo`, parte quando compare nella pagina), il gettone da mandare a Supabase e `consuma` da
 * chiamare dopo ogni invio. Se la verifica non parte o non risponde il pulsante si riaccende lo stesso (`pronta`): l'app non
 * chiude fuori nessuno da sola, a rifiutare un invio senza gettone ci pensa il server.
 */
export function useVerifica() {
  const id = useRef<string | null>(null)
  const [token, setToken] = useState<string>()
  const [errore, setErrore] = useState(false)
  const [lenta, setLenta] = useState(false)
  const [vista, setVista] = useState(false)
  const consuma = useCallback(() => {
    setToken(undefined)
    if (id.current) window.turnstile?.reset(id.current)
  }, [])
  const riprova = useCallback(() => {
    setErrore(false)
    if (id.current) window.turnstile?.reset(id.current)
  }, [])
  const nodo = verificaAttiva ? (
    <div className={vista || errore ? 'fa-verifica' : 'fa-verifica nascosta'}>
      <Riquadro id={id} onToken={setToken} onErrore={setErrore} onAttesa={setLenta} onVista={setVista} />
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
  return { nodo, token, pronta: !verificaAttiva || !!token || errore || lenta, consuma }
}
