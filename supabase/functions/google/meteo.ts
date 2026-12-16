// Previsioni di Google (Weather API) tradotte nel formato di Open-Meteo, che l'app legge con parseForecast
// (src/lib/weather.ts): codici WMO per icone e testi, ore e giorni in ora locale della destinazione.
// Nessun import di Deno: si prova anche con vitest (src/lib/meteoGoogle.test.ts).

/**
 * Il tipo di tempo di Google come codice WMO. Per Giappone e Corea Google dà descrizioni lunghe
 * («CLEAR_WITH_RAIN_LATER», «CLOUDY_BUT_CLEAR_LATER»…): si leggono dalle parole che contengono.
 */
export function wmo(tipo = ''): number {
  const t = tipo.toUpperCase()
  if (!t || t === 'TYPE_UNSPECIFIED') return 3
  if (t.includes('THUNDER') || t.includes('LIGHTNING')) return 95
  if (t.includes('HAIL')) return 96
  if (t === 'FOG' || t.includes('FOG')) return 45
  const neve = t.includes('SNOW')
  const pioggia = t.includes('RAIN') || t.includes('SLEET')
  const rovescio = t.includes('SHOWER') || t.includes('BRIEF') || t.includes('PERIODIC') || t.includes('STOPS')
  if (neve && (!pioggia || t.includes('SNOW_AS_MAIN') || t.startsWith('SNOW'))) return rovescio ? 85 : 73
  if (pioggia || t.includes('SHOWER')) {
    if (rovescio) return 81
    if (t.includes('HEAVY') || t.includes('STORM')) return 65
    if (t.includes('LIGHT')) return 61
    return 63
  }
  if (t === 'CLEAR' || t === 'VERY_HOT') return 0
  if (t === 'MOSTLY_CLEAR') return 1
  if (t === 'PARTLY_CLOUDY') return 2
  if (t.startsWith('CLEAR')) return 1
  if (t.includes('CLEAR')) return 2 // «cloudy but clear later», «periodically clear»…
  return 3
}

interface DataG {
  year?: number
  month?: number
  day?: number
  hours?: number
}
export interface OraG {
  displayDateTime?: DataG
  weatherCondition?: { type?: string }
  temperature?: { degrees?: number }
  feelsLikeTemperature?: { degrees?: number }
  precipitation?: { probability?: { percent?: number }; qpf?: { quantity?: number } }
  wind?: { speed?: { value?: number }; gust?: { value?: number }; direction?: { degrees?: number } }
  relativeHumidity?: number
}
interface ParteG {
  weatherCondition?: { type?: string }
  precipitation?: { probability?: { percent?: number } }
}
export interface GiornoG {
  displayDate?: DataG
  daytimeForecast?: ParteG
  nighttimeForecast?: ParteG
  /** solo Giappone e Corea: al posto di giorno e notte */
  fullDayForecast?: ParteG
  maxTemperature?: { degrees?: number }
  minTemperature?: { degrees?: number }
}

const due = (n: number) => String(n).padStart(2, '0')
const data = (d?: DataG) => (d?.year ? `${d.year}-${due(d.month ?? 1)}-${due(d.day ?? 1)}` : '')

export function oreOpenMeteo(ore: OraG[]) {
  const hourly = {
    time: [] as string[],
    temperature_2m: [] as (number | null)[],
    apparent_temperature: [] as (number | null)[],
    precipitation_probability: [] as (number | null)[],
    precipitation: [] as (number | null)[],
    weather_code: [] as (number | null)[],
    wind_speed_10m: [] as (number | null)[],
    wind_direction_10m: [] as (number | null)[],
    wind_gusts_10m: [] as (number | null)[],
    relative_humidity_2m: [] as (number | null)[],
  }
  for (const o of ore) {
    const d = o.displayDateTime
    if (!d?.year) continue
    hourly.time.push(`${data(d)}T${due(d.hours ?? 0)}:00`)
    hourly.temperature_2m.push(o.temperature?.degrees ?? null)
    hourly.apparent_temperature.push(o.feelsLikeTemperature?.degrees ?? null)
    hourly.precipitation_probability.push(o.precipitation?.probability?.percent ?? null)
    hourly.precipitation.push(o.precipitation?.qpf?.quantity ?? null)
    hourly.weather_code.push(wmo(o.weatherCondition?.type))
    hourly.wind_speed_10m.push(o.wind?.speed?.value ?? null)
    hourly.wind_direction_10m.push(o.wind?.direction?.degrees ?? null)
    hourly.wind_gusts_10m.push(o.wind?.gust?.value ?? null)
    hourly.relative_humidity_2m.push(o.relativeHumidity ?? null)
  }
  return hourly
}

export function giorniOpenMeteo(giorni: GiornoG[]) {
  const daily = {
    time: [] as string[],
    weather_code: [] as number[],
    temperature_2m_max: [] as (number | null)[],
    temperature_2m_min: [] as (number | null)[],
    precipitation_probability_max: [] as (number | null)[],
  }
  for (const g of giorni) {
    const giorno = data(g.displayDate)
    if (!giorno) continue
    const parteGiorno = g.daytimeForecast ?? g.fullDayForecast
    daily.time.push(giorno)
    daily.weather_code.push(wmo(parteGiorno?.weatherCondition?.type))
    daily.temperature_2m_max.push(g.maxTemperature?.degrees ?? null)
    daily.temperature_2m_min.push(g.minTemperature?.degrees ?? null)
    const pp = [g.daytimeForecast, g.nighttimeForecast, g.fullDayForecast]
      .map((p) => p?.precipitation?.probability?.percent)
      .filter((x): x is number => typeof x === 'number')
    daily.precipitation_probability_max.push(pp.length ? Math.max(...pp) : null)
  }
  return daily
}
