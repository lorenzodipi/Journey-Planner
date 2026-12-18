// Regole delle password (iscrizione, nuova password, cambio password).
// Supabase controlla lunghezza e caratteri richiesti anche sul server; il controllo delle password già rubate di Supabase c'è solo nel piano Pro,
// quindi qui si chiede a Have I Been Pwned con il metodo «k-anonymity»: parte solo l'inizio (5 caratteri) dell'impronta
// SHA-1 della password, mai la password, e il confronto si fa sul telefono.

export const LUNGHEZZA_MINIMA = 8
/** Supabase (bcrypt) non accetta password più lunghe di 72 caratteri. */
export const LUNGHEZZA_MASSIMA = 72
/** I simboli che Supabase conta come «carattere speciale» (Password requirements: «digits and symbols»). */
export const SIMBOLI = "!@#$%^&*()_+-=[]{};':\"|<>?,./`~"

export interface ControlliPassword {
  lunga: boolean
  /** Non oltre LUNGHEZZA_MASSIMA. */
  nonTroppo: boolean
  maiuscola: boolean
  minuscola: boolean
  numero: boolean
  speciale: boolean
  uguali: boolean
  /** Tutte le regole della password, senza contare la ripetizione. */
  valida: boolean
}

// Lettere e cifre come le conta Supabase (solo A–Z, a–z, 0–9): le regole sono le stesse sul server, impostate nel pannello
// (Authentication → Sign In / Providers → Email → Password requirements), così l'app non accetta ciò che il server rifiuta.
export function controlliPassword(password: string, ripeti: string): ControlliPassword {
  const lunga = password.length >= LUNGHEZZA_MINIMA
  const nonTroppo = password.length <= LUNGHEZZA_MASSIMA
  const maiuscola = /[A-Z]/.test(password)
  const minuscola = /[a-z]/.test(password)
  const numero = /[0-9]/.test(password)
  const speciale = [...password].some((ch) => SIMBOLI.includes(ch))
  return {
    lunga,
    nonTroppo,
    maiuscola,
    minuscola,
    numero,
    speciale,
    uguali: password.length > 0 && password === ripeti,
    valida: lunga && nonTroppo && maiuscola && minuscola && numero && speciale,
  }
}

async function sha1Maiuscolo(testo: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(testo))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** Quante volte la password compare nelle fughe di dati (0 = mai). `null` se non si è potuto controllare (offline, servizio giù). */
export async function volteRubata(password: string, fetcher: typeof fetch = fetch): Promise<number | null> {
  try {
    const h = await sha1Maiuscolo(password)
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 5000)
    const r = await fetcher(`https://api.pwnedpasswords.com/range/${h.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' }, signal: ctrl.signal }).finally(() => clearTimeout(timer))
    if (!r.ok) return null
    const coda = h.slice(5)
    for (const riga of (await r.text()).split('\n')) {
      const [suffisso, n] = riga.trim().split(':')
      if (suffisso === coda) return Number(n) || 0
    }
    return 0
  } catch {
    return null
  }
}
