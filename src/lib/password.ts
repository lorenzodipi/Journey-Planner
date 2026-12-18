// Regole delle password (iscrizione, nuova password, cambio password).
// Supabase controlla la lunghezza sul server; il controllo delle password già rubate di Supabase c'è solo nel piano Pro,
// quindi qui si chiede a Have I Been Pwned con il metodo «k-anonymity»: parte solo l'inizio (5 caratteri) dell'impronta
// SHA-1 della password, mai la password, e il confronto si fa sul telefono.

export const LUNGHEZZA_MINIMA = 8

export interface ControlliPassword {
  lunga: boolean
  uguali: boolean
}

export function controlliPassword(password: string, ripeti: string): ControlliPassword {
  return { lunga: password.length >= LUNGHEZZA_MINIMA, uguali: password.length > 0 && password === ripeti }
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
