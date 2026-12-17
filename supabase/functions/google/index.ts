// Funzione «google» (Supabase Edge Function, Deno): l'unico punto da cui l'app parla con Google Maps Platform.
// La chiave sta solo qui, come segreto della funzione: GOOGLE_SERVER_KEY (Places API (New), Weather API e Routes API).
// Rinnovo delle coordinate: segreto in public.google_segreti (migrazione 0065), mandato da pg_cron nell'header x-cron-secret.
//
// Azioni (POST, JSON { azione, … }):
//  - link        { url }                    → un link di Google Maps (anche corto) → il luogo
//  - suggerisci  { testo, sessione, vicino? } → suggerimenti mentre si scrive
//  - dettagli    { placeId, sessione? }      → il luogo scelto
//  - trova       { testo, vicino? }          → solo place_id e coordinate (Trova posizioni)
//  - foto        { placeId }                 → una foto del luogo con il nome dell'autore
//  - meteo       { lat, lng }                → 72 ore e 10 giorni nel formato che l'app già legge (cache: ore 1 h, giorni 24 h)
//  - mezzi       { da, a, quando }           → durata e tracciato con i mezzi pubblici (Routes API, mai in cache)
//  - rinnova     (solo pg_cron)              → rilegge le coordinate prima dei 30 giorni
//
// Condizioni di Google rispettate qui: nessun nome o indirizzo salvato nel database dell'app (solo place_id e
// coordinate per 30 giorni, rinnovate); previsioni in cache al massimo 1 ora (ore) e 24 ore (giorni); link, luoghi e foto mai salvati.
// Pubblicazione: `supabase functions deploy google --no-verify-jwt` (l'accesso lo controlla la funzione).

import { createClient } from 'jsr:@supabase/supabase-js@2'
import { giorniOpenMeteo, oreOpenMeteo, type GiornoG, type OraG } from './meteo.ts'
import { CAMPI_MEZZI, leggiMezzi, puntoValido, quandoValido, richiestaMezzi, ROUTES_URL } from './mezzi.ts'

const ORIGINI = ['https://faraway-travel.it', 'https://www.faraway-travel.it', 'https://localhost', 'capacitor://localhost', 'http://127.0.0.1:5199', 'http://localhost:5199']
const LIMITE_GIORNO = 400

function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') ?? ''
  return {
    'Access-Control-Allow-Origin': ORIGINI.includes(o) ? o : ORIGINI[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
}

const CHIAVE = () => Deno.env.get('GOOGLE_SERVER_KEY') ?? ''
const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

// ---------- cache ----------
async function daCache<T>(key: string): Promise<T | null> {
  const { data } = await admin().from('google_cache').select('value, expires_at').eq('key', key).maybeSingle()
  if (!data || new Date(data.expires_at).getTime() < Date.now()) return null
  return data.value as T
}
async function inCache(key: string, value: unknown, secondi: number): Promise<void> {
  await admin().from('google_cache').upsert({ key, value, expires_at: new Date(Date.now() + secondi * 1000).toISOString() })
}

// ---------- Places API (New) ----------
const PLACES = 'https://places.googleapis.com/v1'
// Solo campi della fascia «Essentials» dei dettagli: `displayName` e `googleMapsUri` sono della fascia Pro (più cara).
// Il nome arriva da fuori: dal suggerimento scelto (lo manda l'app) o dal link incollato (`leggi`). `googleMapsUri` non lo usa nessuno.
// Solo per chi ha il premium, riaprendo un luogo già salvato, si aggiunge `displayName` (`conNome`): è l'unico caso senza altra fonte.
const CAMPI_DETTAGLI = 'id,formattedAddress,location,addressComponents'

interface Componente {
  longText?: string
  types?: string[]
}
interface PlaceGoogle {
  id?: string
  displayName?: { text?: string }
  formattedAddress?: string
  location?: { latitude?: number; longitude?: number }
  addressComponents?: Componente[]
  googleMapsUri?: string
  photos?: { name?: string; authorAttributions?: { displayName?: string; uri?: string }[] }[]
}

/** La città dai componenti dell'indirizzo; i quartieri di Tokyo diventano «Tokyo». */
function citta(c: Componente[] = []): string {
  const di = (t: string) => c.find((x) => x.types?.includes(t))?.longText ?? ''
  const regione = di('administrative_area_level_1')
  if (/^(tokyo|東京都|tōkyō)/i.test(regione)) return 'Tokyo'
  return di('locality') || di('postal_town') || di('administrative_area_level_2') || regione
}

function luogo(p: PlaceGoogle) {
  return {
    placeId: p.id ?? '',
    nome: p.displayName?.text ?? '',
    indirizzo: p.formattedAddress ?? '',
    citta: citta(p.addressComponents),
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    mapsUri: p.googleMapsUri ?? '',
  }
}

async function places(path: string, init: { metodo?: string; campi: string; corpo?: unknown }): Promise<unknown> {
  const r = await fetch(`${PLACES}${path}`, {
    method: init.metodo ?? 'GET',
    headers: { 'X-Goog-Api-Key': CHIAVE(), 'X-Goog-FieldMask': init.campi, ...(init.corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: init.corpo ? JSON.stringify(init.corpo) : undefined,
  })
  if (r.status === 404) return null
  if (!r.ok) {
    // solo il motivo dato da Google (mai la chiave), per capire gli errori dai log della funzione
    const e = (await r.json().catch(() => null)) as { error?: { status?: string; message?: string; details?: { reason?: string }[] } } | null
    throw new Error(`places ${r.status} ${e?.error?.status ?? ''} ${e?.error?.details?.map((d) => d.reason).filter(Boolean).join(',') ?? ''} ${(e?.error?.message ?? '').slice(0, 160)}`.trim())
  }
  return r.json()
}

const lingua = (l: unknown) => (l === 'en' ? 'en' : 'it')
const vicino = (v: unknown) => {
  const p = v as { lat?: unknown; lng?: unknown } | undefined
  return p && typeof p.lat === 'number' && typeof p.lng === 'number' ? { circle: { center: { latitude: p.lat, longitude: p.lng }, radius: 50000 } } : undefined
}

async function dettagli(placeId: string, l: string, sessione?: string, conNome = false) {
  const q = new URLSearchParams({ languageCode: l })
  if (sessione) q.set('sessionToken', sessione)
  const p = (await places(`/places/${encodeURIComponent(placeId)}?${q}`, { campi: conNome ? `${CAMPI_DETTAGLI},displayName` : CAMPI_DETTAGLI })) as PlaceGoogle | null
  return p ? luogo(p) : null
}

/** Cerca per testo e prende solo l'id (tariffa «IDs Only», gratuita), poi i dettagli. */
async function cercaId(testo: string, bias?: unknown): Promise<string | null> {
  const r = (await places('/places:searchText', { metodo: 'POST', campi: 'places.id', corpo: { textQuery: testo.slice(0, 200), pageSize: 1, ...(bias ? { locationBias: bias } : {}) } })) as { places?: { id?: string }[] } | null
  return r?.places?.[0]?.id ?? null
}

// ---------- link ----------
const HOST_GOOGLE = /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.[a-z.]+|consent\.google\.[a-z.]+)$/i

/** Segue i rimandi di un link di Google Maps (solo verso domini Google) fino all'indirizzo lungo. */
async function risolvi(url: string): Promise<string> {
  let attuale = url.trim()
  for (let i = 0; i < 6; i++) {
    const u = new URL(attuale)
    if (u.protocol !== 'https:' || !HOST_GOOGLE.test(u.hostname)) throw new Error('host')
    // la pagina del consenso tiene l'indirizzo vero in «continue»
    if (/^consent\./i.test(u.hostname)) {
      const c = u.searchParams.get('continue')
      if (!c) break
      attuale = c
      continue
    }
    if (!/goo\.gl$/i.test(u.hostname)) return attuale
    const r = await fetch(attuale, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (Faraway)' } })
    const dove = r.headers.get('location')
    await r.body?.cancel()
    if (!dove) break
    attuale = new URL(dove, attuale).toString()
  }
  return attuale
}

const dec = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '))
  } catch {
    return s
  }
}

/** Nome, coordinate e place_id leggibili da un indirizzo lungo di Google Maps. */
function leggi(url: string): { nome: string; lat: number | null; lng: number | null; placeId: string | null } {
  const u = new URL(url)
  const nome = dec(u.pathname.match(/\/maps\/place\/([^/]+)/)?.[1] ?? u.searchParams.get('q') ?? '').split(',')[0].trim()
  const d = url.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) ?? url.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ?? (u.searchParams.get('q') ?? u.searchParams.get('ll') ?? '').match(/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/)
  const lat = d ? Number(d[1]) : null
  const lng = d ? Number(d[2]) : null
  const placeId = u.searchParams.get('query_place_id') ?? u.searchParams.get('place_id')
  const coordinateComeNome = /^-?\d+(\.\d+)?$/.test(nome)
  return { nome: coordinateComeNome ? '' : nome, lat, lng, placeId }
}

// ---------- meteo ----------
const WEATHER = 'https://weather.googleapis.com/v1'
// Condizioni di Google: previsioni orarie in cache al massimo 1 ora, giornaliere 24 ore.
const ORE_CACHE_S = 3600
const GIORNI_CACHE_S = 24 * 3600
// Le ore arrivano a pagine da 24: 72 ore (3 richieste) bastano per oggi e i due giorni dopo, e in Giappone
// e Corea Google non va oltre. I 10 giorni arrivano in una richiesta sola.
const ORE_PREVISTE = 72

interface Pagina<T> {
  nextPageToken?: string
  forecastHours?: T[]
  forecastDays?: T[]
}

async function tutte<T>(path: string, q: Record<string, string>, chiave: 'forecastHours' | 'forecastDays', max: number): Promise<T[]> {
  const out: T[] = []
  let token = ''
  for (let i = 0; i < 10 && out.length < max; i++) {
    const p = new URLSearchParams({ ...q, key: CHIAVE() })
    if (token) p.set('pageToken', token)
    const r = await fetch(`${WEATHER}${path}?${p}`)
    if (!r.ok) throw new Error(`weather ${r.status}`)
    const j = (await r.json()) as Pagina<T>
    out.push(...(j[chiave] ?? []))
    if (!j.nextPageToken) break
    token = j.nextPageToken
  }
  return out
}

const posto = (lat: number, lng: number) => ({ 'location.latitude': lat.toFixed(2), 'location.longitude': lng.toFixed(2), unitsSystem: 'METRIC' })

/** Un pezzo di previsione, dalla cache se c'è ancora, altrimenti da Google (e allora la richiesta si conta). */
async function pezzo<T>(chiave: string, secondi: number, scarica: () => Promise<T>, conta: () => Promise<boolean>): Promise<T | 'limite'> {
  const salvato = await daCache<T>(chiave)
  if (salvato) return salvato
  if (!(await conta())) return 'limite'
  const nuovo = await scarica()
  await inCache(chiave, nuovo, secondi)
  return nuovo
}

async function meteo(lat: number, lng: number, conta: () => Promise<boolean>) {
  const k = `${lat.toFixed(2)},${lng.toFixed(2)}`
  const [ore, giorni] = await Promise.all([
    pezzo(`meteo-ore:${k}`, ORE_CACHE_S, async () => oreOpenMeteo(await tutte<OraG>('/forecast/hours:lookup', { ...posto(lat, lng), hours: String(ORE_PREVISTE), pageSize: '24' }, 'forecastHours', ORE_PREVISTE)), conta),
    pezzo(`meteo-giorni:${k}`, GIORNI_CACHE_S, async () => giorniOpenMeteo(await tutte<GiornoG>('/forecast/days:lookup', { ...posto(lat, lng), days: '10', pageSize: '10' }, 'forecastDays', 10)), conta),
  ])
  if (ore === 'limite' || giorni === 'limite') return null
  // stesso formato di Open-Meteo: l'app lo legge con parseForecast (src/lib/weather.ts)
  return { hourly: ore, daily: giorni, fonte: 'google' }
}

// ---------- rinnovo delle coordinate ----------
async function rinnova(): Promise<{ rinnovati: number; cancellati: number }> {
  const db = admin()
  const limite = new Date(Date.now() - 25 * 86400_000).toISOString()
  const scaduto = Date.now() - 29 * 86400_000
  let rinnovati = 0
  let cancellati = 0
  for (const tabella of ['places', 'stays'] as const) {
    const { data } = await db.from(tabella).select('id, google_place_id, google_coords_at').not('google_place_id', 'is', null).lt('google_coords_at', limite).is('deleted_at', null).limit(500)
    const righe = data ?? []
    // a gruppi di 8 in parallelo, per restare nel tempo massimo della funzione
    for (let i = 0; i < righe.length; i += 8) {
      const esiti = await Promise.all(righe.slice(i, i + 8).map(async (r) => {
        let p: PlaceGoogle | null = null
        try {
          p = (await places(`/places/${encodeURIComponent(r.google_place_id)}`, { campi: 'id,location' })) as PlaceGoogle | null
        } catch {
          p = null
        }
        const lat = p?.location?.latitude
        const lng = p?.location?.longitude
        if (typeof lat === 'number' && typeof lng === 'number') {
          await db.from(tabella).update({ lat, lng, google_coords_at: new Date().toISOString(), ...(p?.id && p.id !== r.google_place_id ? { google_place_id: p.id } : {}) }).eq('id', r.id)
          return 'rinnovato'
        }
        if (new Date(r.google_coords_at).getTime() < scaduto) {
          // oltre i 30 giorni le coordinate di Google vanno cancellate (resta il place_id, che si può tenere)
          await db.from(tabella).update({ lat: null, lng: null, google_coords_at: null }).eq('id', r.id)
          return 'cancellato'
        }
        return 'riprova'
      }))
      rinnovati += esiti.filter((e) => e === 'rinnovato').length
      cancellati += esiti.filter((e) => e === 'cancellato').length
    }
  }
  await db.from('google_cache').delete().lt('expires_at', new Date().toISOString())
  return { rinnovati, cancellati }
}

/** Ha il premium (e non è scaduto)? Prima della 0068 o se la lettura fallisce: no, e i costosi non partono. */
async function haPremium(user: string): Promise<boolean> {
  const { data } = await admin().from('premium').select('fino').eq('user_id', user).maybeSingle()
  if (!data) return false
  return data.fino == null || new Date(data.fino as string).getTime() > Date.now()
}

// ---------- richiesta ----------
Deno.serve(async (req) => {
  const h = cors(req)
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...h, 'Content-Type': 'application/json' } })
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h })
  if (req.method !== 'POST') return json({ codice: 'metodo' }, 405)
  if (!CHIAVE()) return json({ codice: 'senza_chiave' }, 503)

  let corpo: Record<string, unknown>
  try {
    corpo = await req.json()
  } catch {
    return json({ codice: 'richiesta' }, 400)
  }

  if (corpo.azione === 'rinnova') {
    const { data: riga } = await admin().from('google_segreti').select('valore').eq('nome', 'cron').maybeSingle()
    const segreto = riga?.valore as string | undefined
    if (!segreto || req.headers.get('x-cron-secret') !== segreto) return json({ codice: 'accesso' }, 401)
    return json(await rinnova())
  }

  // tutto il resto solo per chi ha fatto l'accesso, con un limite di richieste al giorno
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: chi } = await admin().auth.getUser(token)
  if (!chi?.user) return json({ codice: 'accesso' }, 401)
  const conta = async () => {
    const { data: sotto } = await admin().rpc('google_conta', { _user: chi.user.id, _limite: LIMITE_GIORNO })
    return sotto !== false
  }
  // i tempi con i mezzi costano a ogni calcolo: solo per chi ha il premium (tabella `premium`, 0068), controllato qui sul server
  if (corpo.azione === 'mezzi' && !(await haPremium(chi.user.id))) return json({ codice: 'premium' }, 403)
  // il meteo si conta solo quando va davvero a Google (la cache non costa niente)
  if (corpo.azione !== 'meteo' && !(await conta())) return json({ codice: 'limite' }, 429)

  const l = lingua(corpo.lingua)
  try {
    switch (corpo.azione) {
      case 'link': {
        const url = typeof corpo.url === 'string' ? corpo.url.slice(0, 2000) : ''
        if (!url) return json({ codice: 'richiesta' }, 400)
        // nessuna cache: nomi e indirizzi di Google non si conservano
        const lungo = await risolvi(url)
        const letto = leggi(lungo)
        const bias = letto.lat != null && letto.lng != null ? { circle: { center: { latitude: letto.lat, longitude: letto.lng }, radius: 300 } } : undefined
        let placeId = letto.placeId
        if (!placeId && letto.nome) placeId = await cercaId(letto.nome, bias)
        const trovato = placeId ? await dettagli(placeId, l) : null
        return json(trovato ? { ...trovato, nome: letto.nome } : { placeId: '', nome: letto.nome, indirizzo: '', citta: '', lat: letto.lat, lng: letto.lng, mapsUri: '' })
      }
      case 'suggerisci': {
        const testo = typeof corpo.testo === 'string' ? corpo.testo.trim().slice(0, 200) : ''
        if (testo.length < 2) return json({ suggerimenti: [] })
        const r = (await places('/places:autocomplete', {
          metodo: 'POST',
          campi: 'suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat',
          corpo: { input: testo, languageCode: l, ...(typeof corpo.sessione === 'string' ? { sessionToken: corpo.sessione } : {}), ...(vicino(corpo.vicino) ? { locationBias: vicino(corpo.vicino) } : {}) },
        })) as { suggestions?: { placePrediction?: { placeId?: string; structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } } } }[] } | null
        const suggerimenti = (r?.suggestions ?? [])
          .map((s) => s.placePrediction)
          .filter((p): p is NonNullable<typeof p> => !!p?.placeId)
          .slice(0, 8)
          .map((p) => ({ placeId: p.placeId, testo: p.structuredFormat?.mainText?.text ?? '', dettaglio: p.structuredFormat?.secondaryText?.text ?? '' }))
        return json({ suggerimenti })
      }
      case 'dettagli': {
        const placeId = typeof corpo.placeId === 'string' ? corpo.placeId.slice(0, 300) : ''
        if (!placeId) return json({ codice: 'richiesta' }, 400)
        // il nome (fascia Pro) solo a chi ha il premium, controllato qui sul server
        const conNome = corpo.conNome === true && (await haPremium(chi.user.id))
        const p = await dettagli(placeId, l, typeof corpo.sessione === 'string' ? corpo.sessione : undefined, conNome)
        return p ? json(p) : json({ codice: 'non_trovato' }, 404)
      }
      case 'trova': {
        const testo = typeof corpo.testo === 'string' ? corpo.testo.trim().slice(0, 200) : ''
        if (!testo) return json({ codice: 'richiesta' }, 400)
        const id = await cercaId(testo, vicino(corpo.vicino))
        if (!id) return json({ placeId: null })
        const p = (await places(`/places/${encodeURIComponent(id)}`, { campi: 'id,location' })) as PlaceGoogle | null
        return json({ placeId: id, lat: p?.location?.latitude ?? null, lng: p?.location?.longitude ?? null })
      }
      case 'foto': {
        const placeId = typeof corpo.placeId === 'string' ? corpo.placeId.slice(0, 300) : ''
        if (!placeId) return json({ codice: 'richiesta' }, 400)
        const p = (await places(`/places/${encodeURIComponent(placeId)}`, { campi: 'photos' })) as PlaceGoogle | null
        const f = p?.photos?.[0]
        if (!f?.name) return json({ foto: null })
        const m = await fetch(`${PLACES}/${f.name}/media?maxWidthPx=800&skipHttpRedirect=true&key=${encodeURIComponent(CHIAVE())}`)
        if (!m.ok) return json({ foto: null })
        const { photoUri } = (await m.json()) as { photoUri?: string }
        const a = f.authorAttributions?.[0]
        return json({ foto: photoUri ? { url: photoUri, autore: a?.displayName ?? '', autoreUrl: a?.uri ?? '' } : null })
      }
      case 'meteo': {
        const lat = Number(corpo.lat)
        const lng = Number(corpo.lng)
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return json({ codice: 'richiesta' }, 400)
        const m = await meteo(lat, lng, conta)
        return m ? json(m) : json({ codice: 'limite' }, 429)
      }
      case 'mezzi': {
        const quando = quandoValido(corpo.quando)
        if (!puntoValido(corpo.da) || !puntoValido(corpo.a) || !quando) return json({ codice: 'richiesta' }, 400)
        // nessuna cache: durate e percorsi di Google non si conservano
        const r = await fetch(ROUTES_URL, {
          method: 'POST',
          headers: { 'X-Goog-Api-Key': CHIAVE(), 'X-Goog-FieldMask': CAMPI_MEZZI, 'Content-Type': 'application/json' },
          body: JSON.stringify(richiestaMezzi(corpo.da, corpo.a, quando, l)),
        })
        if (!r.ok) {
          const e = (await r.json().catch(() => null)) as { error?: { status?: string; message?: string } } | null
          throw new Error(`routes ${r.status} ${e?.error?.status ?? ''} ${(e?.error?.message ?? '').slice(0, 160)}`.trim())
        }
        return json({ percorso: leggiMezzi(await r.json()) })
      }
      default:
        return json({ codice: 'azione' }, 400)
    }
  } catch (e) {
    const testo = String((e as Error)?.message ?? e)
    if (testo === 'host') return json({ codice: 'link' }, 400)
    console.error(testo)
    return json({ codice: 'google' }, 502)
  }
})
