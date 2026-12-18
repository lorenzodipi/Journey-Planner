// L'app parla con Google Maps Platform solo attraverso la funzione «google» di Supabase (supabase/functions/google):
// la chiave di Google resta sul server. Regole delle condizioni di Google, da rispettare anche qui:
//  - del luogo si salvano solo il place_id e le coordinate (rinnovate dal server prima dei 30 giorni);
//  - nome, indirizzo e città di Google si mostrano soltanto (riquadro «Su Google Maps»): li scrive chi usa l'app;
//  - le foto non si salvano sul telefono.
import { supabase } from './supabase'
import { LINGUA, t } from '../i18n'

/** Un luogo come lo restituisce Google: da mostrare, non da salvare (tranne placeId e coordinate). */
export interface LuogoGoogle {
  placeId: string
  nome: string
  indirizzo: string
  citta: string
  lat: number | null
  lng: number | null
  mapsUri: string
}

export interface Suggerimento {
  placeId: string
  testo: string
  dettaglio: string
}

export interface FotoGoogle {
  url: string
  autore: string
  autoreUrl: string
}

export class ErroreGoogle extends Error {
  constructor(
    message: string,
    readonly codice: string,
  ) {
    super(message)
  }
}

const MESSAGGI: Record<string, () => string> = {
  demo: () => t('In anteprima demo la ricerca su Google Maps non c’è: collega Supabase.'),
  rete: () => t('Google Maps non risponde. Controlla la connessione e riprova.'),
  limite: () => t('Hai fatto troppe ricerche oggi: riprova domani.'),
  link: () => t('Questo non sembra un link di Google Maps.'),
  accesso: () => t('Per cercare su Google Maps devi aver fatto l’accesso.'),
}
const errore = (codice: string) => new ErroreGoogle((MESSAGGI[codice] ?? MESSAGGI.rete)(), codice)

async function chiama<T>(azione: string, dati: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw errore('demo')
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw errore('rete')
  const { data, error } = await supabase.functions.invoke('google', { body: { azione, lingua: LINGUA, ...dati } })
  if (error) {
    // il corpo della risposta d'errore dice il motivo ({ codice })
    let codice = 'rete'
    try {
      const ctx = (error as { context?: Response }).context
      const j = ctx ? ((await ctx.json()) as { codice?: string }) : null
      if (j?.codice) codice = j.codice
    } catch {
      // ignorato
    }
    throw errore(codice)
  }
  return data as T
}

/** Una «sessione» di ricerca: Google conta suggerimenti e dettagli come una ricerca sola. */
export function nuovaSessione(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

type Vicino = { lat: number; lng: number } | undefined

export async function suggerisci(testo: string, sessione: string, vicino?: Vicino): Promise<Suggerimento[]> {
  const r = await chiama<{ suggerimenti?: Suggerimento[] }>('suggerisci', { testo, sessione, vicino })
  return r.suggerimenti ?? []
}

/** `conNome`: chiede anche il nome di Google (fascia più cara): il server lo dà solo ai premium, per tutti gli altri `nome` resta vuoto. */
export function dettagliLuogo(placeId: string, sessione?: string, conNome = false): Promise<LuogoGoogle> {
  return chiama<LuogoGoogle>('dettagli', { placeId, sessione, ...(conNome ? { conNome: true } : {}) })
}

/** Un link di Google Maps (anche corto, maps.app.goo.gl) → il luogo. */
export function luogoDalLink(url: string): Promise<LuogoGoogle> {
  return chiama<LuogoGoogle>('link', { url })
}

/** Solo place_id e coordinate, per «Trova le posizioni». */
export async function trovaPosizione(testo: string, vicino?: Vicino): Promise<{ placeId: string; lat: number; lng: number } | null> {
  const r = await chiama<{ placeId: string | null; lat?: number | null; lng?: number | null }>('trova', { testo, vicino })
  return r.placeId && typeof r.lat === 'number' && typeof r.lng === 'number' ? { placeId: r.placeId, lat: r.lat, lng: r.lng } : null
}

export async function fotoLuogo(placeId: string): Promise<FotoGoogle | null> {
  const r = await chiama<{ foto: FotoGoogle | null }>('foto', { placeId })
  return r.foto ?? null
}

/** Previsioni nel formato di Open-Meteo (lo legge parseForecast). */
export function meteoGoogle(lat: number, lng: number): Promise<unknown> {
  return chiama<unknown>('meteo', { lat, lng })
}

/**
 * Il link di Google Maps dentro il testo del campo: l'ultimo «https://» che sembra di Maps. Serve quando il link si incolla
 * sopra quello già scritto (in modifica il campo non è vuoto) o dopo il nome del luogo (come lo manda «Condividi»).
 */
export function estraiLinkMaps(testo: string): string {
  const t = testo.trim()
  const buoni = t
    .split(/(?=https:\/\/)/i)
    .map((p) => p.trim().split(/\s/)[0])
    .filter(sembraLinkMaps)
  return buoni.length > 0 ? buoni[buoni.length - 1] : t
}

/**
 * L'id del luogo, se il link è quello che fa l'app (`…/maps/search/?api=1&query=<coordinate>&query_place_id=<id>`, o la forma
 * vecchia `…/maps/place/?q=place_id:<id>`, che non funziona in Maps ma si legge ancora: niente nome, solo place_id).
 */
export function placeIdDalLink(testo: string): string | null {
  const m = /[?&]q=place_id:([^&\s#]+)/i.exec(testo)
  if (m) return m[1]
  // solo il link dell'app: la ricerca è fatta di sole coordinate (un link scritto da altri, con il nome, si legge dal link)
  if (!/\/maps\/search\/\?api=1&query=-?\d+(\.\d+)?(,|%2C)-?\d+(\.\d+)?&/i.test(testo)) return null
  const q = /[?&]query_place_id=([^&\s#]+)/i.exec(testo)
  return q ? decodeURIComponent(q[1]) : null
}

/**
 * Legge un link di Google Maps. Il link dell'app (solo place_id) si rilegge dai dettagli del luogo (il nome solo ai premium);
 * ogni altro lo legge la funzione, e il nome sta già nel link.
 */
export function luogoDaLink(testo: string): Promise<LuogoGoogle> {
  const id = placeIdDalLink(testo)
  return id ? dettagliLuogo(id, undefined, true) : luogoDalLink(testo)
}

/** Sembra un link di Google Maps (lungo o corto)? */
export function sembraLinkMaps(testo: string): boolean {
  return /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.|maps\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(testo.trim())
}

/** Tempi con i mezzi pubblici tra due punti (Routes API). Da non salvare: si chiedono quando servono. `null` = con i mezzi non c'è. */
export async function percorsoMezzi(da: { lat: number; lng: number }, a: { lat: number; lng: number }, quando: string): Promise<{ secondi: number; metri: number; tracciato: string } | null> {
  const r = await chiama<{ percorso: { secondi: number; metri: number; tracciato: string } | null }>('mezzi', { da: { lat: da.lat, lng: da.lng }, a: { lat: a.lat, lng: a.lng }, quando })
  return r.percorso ?? null
}
