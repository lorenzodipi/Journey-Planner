// Legge nome, coordinate e place_id da un indirizzo lungo di Google Maps (già risolto, se era corto).
// Solo funzioni pure, senza import di Deno: le prova anche vitest (src/lib/linkGoogle.test.ts).

const dec = (s: string) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '))
  } catch {
    return s
  }
}

export interface LinkLetto {
  nome: string
  lat: number | null
  lng: number | null
  placeId: string | null
}

/**
 * Forme che Google (e l'app) usano per un luogo:
 *  - `/maps/place/<nome>/@lat,lng,17z/data=…!3d…!4d…`  (da computer, lungo)
 *  - `/maps/search/<nome>/@lat,lng,…`                  (ricerca)
 *  - `?q=<nome, indirizzo>` o `?query=<nome>`           (anche con `&query_place_id=…`)
 *  - `?q=place_id:<id>`                                 (il link che fa l'app: niente nome, solo place_id)
 */
export function leggi(url: string): LinkLetto {
  const u = new URL(url)
  const q = u.searchParams.get('q') ?? u.searchParams.get('query') ?? ''
  const daQ = /^place_id:(\S+)$/i.exec(q.trim())?.[1] ?? null
  const percorso = /\/maps\/(?:place|search)\/([^/]+)/.exec(u.pathname)?.[1]
  const nome = dec(percorso ?? (daQ ? '' : q)).split(',')[0].trim()
  const d =
    url.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) ??
    url.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/) ??
    (u.searchParams.get('q') ?? u.searchParams.get('ll') ?? '').match(/^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/)
  const lat = d ? Number(d[1]) : null
  const lng = d ? Number(d[2]) : null
  const placeId = u.searchParams.get('query_place_id') ?? u.searchParams.get('place_id') ?? daQ
  const coordinateComeNome = /^-?\d+(\.\d+)?$/.test(nome)
  return { nome: coordinateComeNome ? '' : nome, lat, lng, placeId }
}
