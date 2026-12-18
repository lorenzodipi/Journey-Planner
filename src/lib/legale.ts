// Dati delle pagine legali (Termini d'uso e Informativa sulla privacy) e della loro accettazione all'iscrizione.
// Le pagine sono pubbliche: sul sito https://faraway-travel.it/privacy e /termini anche senza accesso, nell'app #/privacy e #/termini.

/** Versione dei Termini e dell'Informativa: si salva nell'utente all'iscrizione. Cambiando i testi si cambia anche questa. */
export const VERSIONE_TESTI_LEGALI = '2026-12-19'

/** Titolare del trattamento: persona fisica finché non c'è una partita IVA. */
export const TITOLARE = 'Lorenzo Di Palma'

// TODO(legale): l'indirizzo non esiste ancora. Va creato sul dominio (inoltro alla casella di Lorenzo) prima di aprire
// le iscrizioni a tutti o di pubblicare sugli store.
export const CONTATTO_PRIVACY = 'privacy@faraway-travel.it'

/** Indirizzo pubblico del sito: le email di conferma rimandano qui, anche dall'app. */
export const SITO = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim().replace(/\/+$/, '') || 'https://faraway-travel.it'

/** Età minima per iscriversi in Italia (art. 2-quinquies del Codice privacy). */
export const ETA_MINIMA = 14

export type PaginaPubblica = 'privacy' | 'termini' | 'email-confermata'

/**
 * La pagina pubblica chiesta dall'indirizzo del sito (https://faraway-travel.it/privacy), che si apre anche senza accesso.
 * `base` è il percorso del sito (BASE_URL di Vite). Nell'app le stesse pagine sono rotte normali (#/privacy).
 */
export function paginaPubblicaDa(pathname: string, base = '/'): PaginaPubblica | null {
  const b = base.endsWith('/') ? base : `${base}/`
  const resto = (pathname.startsWith(b) ? pathname.slice(b.length) : pathname.replace(/^\/+/, '')).replace(/\/+$/, '').replace(/\.html$/, '')
  return resto === 'privacy' || resto === 'termini' || resto === 'email-confermata' ? resto : null
}

/** L'esito del link di conferma letto dall'indirizzo (Supabase aggiunge #error=… se il link è scaduto o già usato). */
export function esitoConferma(hash: string, search: string): 'ok' | 'scaduto' {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const q = new URLSearchParams(search)
  return p.get('error') || p.get('error_code') || q.get('error') || q.get('error_code') ? 'scaduto' : 'ok'
}
