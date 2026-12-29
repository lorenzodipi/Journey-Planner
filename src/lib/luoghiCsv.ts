// «Esporta i luoghi» (Impostazioni → Google Maps): un CSV da importare in Google My Maps, che mette i pin partendo da nome e indirizzo.
// Niente coordinate: quelle di Google non possono uscire dall'app (docs/linee-guida/02, «Google Maps»).
import { nomeCategoria, tc, t } from '../i18n'
import type { Place, Trip } from '../types'
import { linkSenzaCoordinate, slug } from './exportData'
import { mapsLinkFor } from './mapsUrl'

/** Un foglio di calcolo eseguirebbe un testo che comincia così come una formula; il testo può averlo scritto un altro viaggiatore. */
function sicuro(v: string): string {
  if (/^[-−]/.test(v)) return v.replace(/^[-−]+/, '–')
  return /^[=+@]/.test(v) ? `'${v}` : v
}

const cella = (v: string | undefined) => `"${sicuro((v ?? '').replace(/\s*[\r\n]+\s*/g, ' · ').replace(/\s+/g, ' ').trim()).replace(/"/g, '""')}"`

/** Dove cercarlo: l'indirizzo, o nome e città se manca (My Maps lascerebbe fuori le righe vuote). */
const doveCercarlo = (p: Place) => p.address?.trim() || [p.name, p.city].filter(Boolean).join(', ')

export function luoghiCsv(places: Place[]): string {
  const righe = places.map((p) => [
    p.name,
    doveCercarlo(p),
    p.city,
    p.category ? nomeCategoria(p.category) : '',
    p.note,
    mapsLinkFor({ mapsUrl: linkSenzaCoordinate(p), lat: null, lng: null, name: p.name, city: p.city }),
  ])
  // le stesse colonne che «Importa» sa rileggere (src/lib/kmz.ts)
  const testata = [tc('Nome', 'luogo'), t('Indirizzo'), t('Città'), t('Tipologia'), t('Note'), t('Link')]
  return [testata, ...righe].map((r) => r.map(cella).join(',')).join('\r\n') + '\r\n'
}

export const nomeFileLuoghi = (trip: Pick<Trip, 'title'>, now: Date = new Date()) => `faraway-luoghi-${slug(trip.title) || 'viaggio'}-${now.toISOString().slice(0, 10)}.csv`
