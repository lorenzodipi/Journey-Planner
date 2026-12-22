// Meteo del Giorno: la stessa card della Home (temperatura, ora per ora, alba e tramonto), per il giorno aperto.
// Oggi parte dall'ora attuale; per gli altri giorni mostra tutte le ore del giorno. Un giorno con più città ha una card per città.
import { useEffect, useMemo, useRef } from 'react'
import { FonteMeteo } from '../../faraway/FonteMeteo'
import { MeteoCard, MeteoScheletro } from '../../faraway/Home'
import { paeseDelGiorno } from '../../lib/paesi'
import { descrizione, notteAlle, rigaSole } from '../../lib/oggi'
import { cittaDelGiorno, indiceCittaAdesso, oraDelMeteo } from '../../lib/meteoGiorno'
import { minutesOfDay, sunForDay } from '../../lib/sun'
import { dateAddDays } from '../../lib/dates'
import { tripToday } from '../../lib/today'
import { cityCenters, useCityForecastsStato } from '../../state/cityForecast'
import type { Day, Trip } from '../../types'
import { t as tt, tc } from '../../i18n'

const pad = (n: number) => String(n).padStart(2, '0')
const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`

export function MeteoGiornoCard({ trip, day }: { trip: Trip; day: Pick<Day, 'date' | 'city' | 'items'> }) {
  const tratti = useMemo(() => cittaDelGiorno(trip, day), [trip, day])
  const citta = tratti.map((t) => t.city)
  const { map: previsioni, inAttesa } = useCityForecastsStato(trip, citta)
  const centri = cityCenters(trip, citta)
  const oggi = day.date === tripToday(trip)
  const nowMin = minutesOfDay(new Date(), trip.timezone)
  const adesso = indiceCittaAdesso(tratti, oggi ? nowMin : null)
  const riga = useRef<HTMLDivElement>(null)
  // si parte dalla città di adesso (oggi) o dalla prima
  useEffect(() => {
    const r = riga.current
    const slide = r?.children[adesso] as HTMLElement | undefined
    if (r && slide) r.scrollTo({ left: r.scrollLeft + slide.getBoundingClientRect().left - r.getBoundingClientRect().left - 16, behavior: 'auto' })
  }, [adesso, citta.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  const multi = citta.length > 1
  const cards = (
    <>
      {citta.map((c, idx) => {
        const giorni = previsioni.get(c)
        const g = giorni?.find((d) => d.date === day.date)
        const centro = centri.find((x) => x.city === c) ?? trip.center
        const ore = (g?.hours ?? []).filter((h) => !oggi || h.h >= Math.floor(nowMin / 60))
        if (!g && inAttesa.has(c)) {
          const sk = <MeteoScheletro key={c} city={c} />
          return multi ? (
            <div key={c} className="fa-meteo-slide">
              {sk}
            </div>
          ) : (
            sk
          )
        }
        if (!g) return null
        const sole = sunForDay(day.date, centro.lat, centro.lng, trip.timezone)
        const domani = sunForDay(dateAddDays(day.date, 1), centro.lat, centro.lng, trip.timezone)
        // le ore ci sono solo per i primi tre giorni (Google): dopo, la card mostra massima, minima e pioggia del giorno
        const primo = oggi ? ore[0] : (oraDelMeteo(g, 14) ?? ore[0])
        const notte = primo ? notteAlle(primo.h, sole) : false
        const luce = sole.sunrise !== null && sole.sunset !== null ? sole.sunset - sole.sunrise : null
        // oggi: stessa riga della Home; altri giorni: alba e tramonto di quel giorno con le ore di luce
        const rigaSole_ = oggi
          ? rigaSole(sole, domani, nowMin)
          : sole.sunrise !== null && sole.sunset !== null
            ? { first: { k: tt('Alba'), v: hhmm(sole.sunrise), down: false }, second: { k: tt('Tramonto'), v: hhmm(sole.sunset), down: true }, next: tt('Luce'), inText: tt('{v0} h {v1} min', { v0: Math.floor((luce ?? 0) / 60), v1: (luce ?? 0) % 60 }), pct: 50, moon: false }
            : undefined
        const card = (
          <MeteoCard
            key={c}
            city={c}
            t={primo?.t ?? g.max}
            code={primo?.code ?? g.code}
            night={notte}
            desc={primo || g.rainPct === null ? descrizione(primo?.code ?? g.code, g.min, notte) : tt('{desc}, pioggia {p}%', { desc: descrizione(g.code, g.min, false), p: g.rainPct })}
            hours={ore.map((h, i) => ({ label: oggi && i === 0 ? tc('Ora', 'adesso') : `${pad(h.h)}:00`, t: h.t, code: h.code, night: notteAlle(h.h, sole), rain: (h.rain ?? 0) >= 50 || (h.mm ?? 0) >= 0.5, now: oggi && i === 0 }))}
            sun={rigaSole_}
            fonte={<FonteMeteo paesi={[paeseDelGiorno(trip, day.date).country]} punti={[centro]} />}
          />
        )
        return multi ? (
          <div key={c} className="fa-meteo-slide" role="group" aria-roledescription="slide" aria-label={tt('{c}, {v1} di {length}', { c, v1: idx + 1, length: citta.length })}>
            {card}
          </div>
        ) : (
          card
        )
      })}
    </>
  )
  if (!multi) return cards
  return (
    <section aria-label={tt('Meteo del giorno per città')} aria-roledescription="carosello">
      <div ref={riga} className="fa-meteo-slider" tabIndex={0} role="group" aria-label={tt('Scorri in orizzontale per cambiare città')}>
        {cards}
      </div>
    </section>
  )
}
