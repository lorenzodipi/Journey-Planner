import { t } from '../i18n'
// Accesso (#48, mock Fa-01/Fa-02): controllo dell'email prima dell'invio.
/** Messaggio per l'email, o `null` se va bene. Vuota = nessun messaggio (lo dice il pulsante disattivato). */
export function erroreEmail(email: string): string | null {
  const v = email.trim()
  if (!v) return null
  const i = v.indexOf('@')
  if (i < 0) return t('Manca la chiocciola. Controlla l’indirizzo.')
  if (i === 0) return t('Manca la parte prima della chiocciola. Controlla l’indirizzo.')
  const dominio = v.slice(i + 1)
  if (!dominio || !dominio.includes('.') || dominio.startsWith('.') || dominio.endsWith('.')) return t('Manca la parte dopo la chiocciola. Controlla l’indirizzo.')
  if (/\s/.test(v) || v.indexOf('@', i + 1) >= 0) return t('L’indirizzo non è scritto bene. Controllalo.')
  return null
}

/**
 * Per iscriversi serve un codice d'invito (0070)? Finché l'app è in prova sì. Per aprire le iscrizioni a tutti: qui `false` (il
 * campo sparisce) e sul database si spengono i codici (`update public.codici_invito set attivo = false`), insieme e solo con
 * la verifica anti-robot accesa in Supabase. Passi in docs/accesso-impostazioni.md, «Aprire le iscrizioni a tutti».
 */
export const SERVE_CODICE_INVITO: boolean = true

/** Username: da 3 a 20 caratteri, solo lettere minuscole senza accenti, numeri, punto, trattino e trattino basso (unico dalla 0080: gli amici ti trovano con questo). */
export const USERNAME_MIN = 3
export const USERNAME_MAX = 20
export function normalizzaUsername(v: string): string {
  return v.trim().toLowerCase()
}
export function erroreUsername(v: string): string | null {
  const u = normalizzaUsername(v)
  if (!u) return null
  if (u.length < USERNAME_MIN) return t('Almeno {n} caratteri.', { n: USERNAME_MIN })
  if (u.length > USERNAME_MAX) return t('Al massimo {n} caratteri.', { n: USERNAME_MAX })
  if (!/^[a-z0-9._-]+$/.test(u)) return t('Solo lettere senza accenti, numeri, punto, trattino e trattino basso.')
  if (!/^[a-z0-9]/.test(u) || !/[a-z0-9]$/.test(u)) return t('Deve cominciare e finire con una lettera o un numero.')
  return null
}
