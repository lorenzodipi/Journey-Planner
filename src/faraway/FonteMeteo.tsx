// Fonte dei dati meteo: Google la chiede accanto ai dati («Source: Includes weather data from Google.»), in inglese e senza tradurla
// (translate="no"), e per Giappone e Corea anche la riga del fornitore locale. Sta dentro una «i» con popover, vicino al titolo
// del meteo (come le fonti della mappa). Regole in docs/linee-guida/02-regole-generali, «Meteo».
import { t } from '../i18n'
import { Info } from './base'

const PER_PAESE: Record<string, { testo: string; href: string }> = {
  JP: { testo: '気象データ提供：株式会社ウェザーニューズ', href: 'https://jp.weathernews.com/' },
  KR: { testo: '날씨 정보 제공: 웨더뉴스', href: 'https://kr.weathernews.com/' },
}

/** Giappone o Corea dalle coordinate (la regola di Google guarda dove sono i dati, non come si chiama la destinazione scritta). */
export function paeseDaCoordinate(lat: number, lng: number): 'JP' | 'KR' | '' {
  if (lat >= 33 && lat <= 38.7 && lng >= 124.5 && lng <= 129.6) return 'KR'
  if (lat >= 24 && lat <= 45.6 && lng >= 122.9 && lng <= 146.2) return 'JP'
  return ''
}

/** `paesi`: i codici ISO dei paesi dei dati che si vedono; `punti`: i loro centri (si guarda anche lì, se il paese non è scritto). */
export function FonteMeteo({ paesi, punti = [], piccola = false }: { paesi: string[]; punti?: { lat: number; lng: number }[]; /** nella riga delle città: icona più piccola (l'area di tocco resta da 44 px) */ piccola?: boolean }) {
  const locali = [...new Set([...paesi, ...punti.map((p) => paeseDaCoordinate(p.lat, p.lng))])].filter((c) => PER_PAESE[c])
  return (
    <Info label={t('Fonte dei dati meteo')} className="fa-fontemeteo-i" size={piccola ? 18 : 22}>
      <div className="fa-fontemeteo" translate="no">
        <p>Source: Includes weather data from Google.</p>
        {locali.map((c) => (
          <p key={c}>
            <a href={PER_PAESE[c].href} target="_blank" rel="noopener noreferrer">
              {PER_PAESE[c].testo}
            </a>
          </p>
        ))}
      </div>
    </Info>
  )
}
