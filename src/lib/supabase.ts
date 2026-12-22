import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// URL e chiave "anon/publishable" sono pubbliche per progettazione:
// la sicurezza è garantita dalla Row Level Security sul database.
// La service_role / secret key non deve MAI comparire in questo progetto.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

const API_TIMEOUT_MS = 20_000

// Una richiesta che non risponde non deve lasciare l'interfaccia "in caricamento" all'infinito:
// dopo 20 secondi viene interrotta e l'app mostra un errore. Lo Storage (file grandi) è escluso.
const fetchWithTimeout: typeof fetch = (input, init) => {
  const target = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (target.includes('/storage/v1/')) return fetch(input, init)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS)
  init?.signal?.addEventListener('abort', () => controller.abort())
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer))
}

export const isSupabaseConfigured = Boolean(url && key)

/** Chiave con cui supabase-js salva la sessione sul telefono (predefinita: `sb-<progetto>-auth-token`). */
export const CHIAVE_SESSIONE = url ? `sb-${new URL(url).hostname.split('.')[0]}-auth-token` : ''

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        global: { fetch: fetchWithTimeout },
        auth: {
          persistSession: true, // la sessione resta salvata: l'app si apre anche offline
          autoRefreshToken: true,
          detectSessionInUrl: false, // login con password, nessun redirect
        },
      })
    : null

/**
 * Controlla email e password SENZA toccare la sessione dell'app: un client a parte, che non salva niente e non manda eventi
 * di accesso (con quello dell'app la pagina si ricaricherebbe a metà di una conferma; la chiave a parte evita che gli eventi arrivino all'app dagli altri client del browser). Dopo la prova chiude la sessione che ha aperto.
 * `captcha`: il gettone della verifica anti-robot, senza il quale il server (con la protezione accesa) rifiuta la prova.
 */
export async function provaPassword(email: string, password: string, captcha?: string): Promise<{ error: { code?: string; message: string } | null }> {
  if (!url || !key) return { error: { message: 'Supabase non configurato' } }
  const prova = createClient(url, key, { global: { fetch: fetchWithTimeout }, auth: { storageKey: 'jp-prova-password', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  const { error } = await prova.auth.signInWithPassword({ email, password, ...(captcha ? { options: { captchaToken: captcha } } : {}) })
  if (!error) await prova.auth.signOut({ scope: 'local' }).catch(() => undefined)
  return { error }
}

/**
 * Piccola lettura a ogni apertura dell'app: tiene attivo il progetto (piano Free:
 * pausa dopo 7 giorni di inattività). È un aiuto in più rispetto al keep-alive
 * schedulato su GitHub Actions. Errori e offline vengono ignorati.
 */
export function pingSupabase(): void {
  if (!supabase || !navigator.onLine) return
  void supabase
    .from('health')
    .select('ok')
    .limit(1)
    .then(
      () => undefined,
      () => undefined,
    )
}
