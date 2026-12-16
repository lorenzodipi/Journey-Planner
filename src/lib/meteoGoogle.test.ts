import { describe, expect, it } from 'vitest'
import { giorniOpenMeteo, oreOpenMeteo, wmo } from '../../supabase/functions/google/meteo'
import { parseForecast } from './weather'

describe('meteo di Google tradotto per l’app', () => {
  it('tipi di tempo comuni', () => {
    expect(wmo('CLEAR')).toBe(0)
    expect(wmo('MOSTLY_CLEAR')).toBe(1)
    expect(wmo('PARTLY_CLOUDY')).toBe(2)
    expect(wmo('CLOUDY')).toBe(3)
    expect(wmo('LIGHT_RAIN')).toBe(61)
    expect(wmo('RAIN')).toBe(63)
    expect(wmo('HEAVY_RAIN')).toBe(65)
    expect(wmo('SCATTERED_SHOWERS')).toBe(81)
    expect(wmo('SNOW')).toBe(73)
    expect(wmo('SNOW_SHOWERS')).toBe(85)
    expect(wmo('THUNDERSTORM')).toBe(95)
    expect(wmo('HAIL')).toBe(96)
    expect(wmo('')).toBe(3)
  })

  it('tipi di tempo solo per Giappone e Corea', () => {
    expect(wmo('CLEAR_WITH_RAIN_LATER')).toBe(63)
    expect(wmo('CLEAR_WITH_BRIEF_RAIN')).toBe(81)
    expect(wmo('CLOUDY_WITH_PERIODIC_SNOW')).toBe(85)
    expect(wmo('CLOUDY_BUT_CLEAR_LATER')).toBe(2)
    expect(wmo('CLEAR_BUT_LATER_TURNING_CLOUDY')).toBe(1)
    expect(wmo('CLOUDY_WITH_BRIEF_THUNDERSTORM')).toBe(95)
    expect(wmo('RAIN_ACCOMPANIED_BY_LIGHTNING')).toBe(95)
    expect(wmo('FOG')).toBe(45)
    expect(wmo('CLOUDY_WITH_RAIN_FROM_EVENING')).toBe(63)
  })

  it('giorni: in Giappone si legge «tutta la giornata»', () => {
    const daily = giorniOpenMeteo([
      { displayDate: { year: 2026, month: 12, day: 17 }, daytimeForecast: { weatherCondition: { type: 'RAIN' }, precipitation: { probability: { percent: 70 } } }, nighttimeForecast: { precipitation: { probability: { percent: 20 } } }, maxTemperature: { degrees: 9.4 }, minTemperature: { degrees: 3.1 } },
      { displayDate: { year: 2026, month: 12, day: 18 }, fullDayForecast: { weatherCondition: { type: 'CLEAR_WITH_RAIN_LATER' }, precipitation: { probability: { percent: 55 } } }, maxTemperature: { degrees: 11 }, minTemperature: { degrees: 4 } },
      { displayDate: {} },
    ])
    expect(daily.time).toEqual(['2026-12-17', '2026-12-18'])
    expect(daily.weather_code).toEqual([63, 63])
    expect(daily.precipitation_probability_max).toEqual([70, 55])
    const letti = parseForecast({ daily })
    expect(letti.map((d) => [d.date, d.max, d.min, d.rainPct])).toEqual([
      ['2026-12-17', 9, 3, 70],
      ['2026-12-18', 11, 4, 55],
    ])
  })

  it('ore: stesso formato di Open-Meteo, lette da parseForecast', () => {
    const hourly = oreOpenMeteo([
      { displayDateTime: { year: 2026, month: 12, day: 17, hours: 9 }, weatherCondition: { type: 'LIGHT_RAIN' }, temperature: { degrees: 8.2 }, feelsLikeTemperature: { degrees: 6 }, precipitation: { probability: { percent: 60 }, qpf: { quantity: 0.4 } }, wind: { speed: { value: 12 }, gust: { value: 25 }, direction: { degrees: 180 } }, relativeHumidity: 80 },
      { displayDateTime: {} },
    ])
    expect(hourly.time).toEqual(['2026-12-17T09:00'])
    const [giorno] = parseForecast({ hourly, daily: { time: ['2026-12-17'], weather_code: [61], temperature_2m_max: [9], temperature_2m_min: [3], precipitation_probability_max: [60] } })
    expect(giorno.hours).toEqual([{ h: 9, t: 8, code: 61, rain: 60, feels: 6, wind: 12, windDir: 180, gust: 25, hum: 80, mm: 0.4 }])
  })
})
