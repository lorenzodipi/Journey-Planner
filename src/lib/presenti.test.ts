import { describe, expect, it } from 'vitest'
import type { Trip } from '../types'
import { modoPerChi, selezionePerModo } from './moduli'
import { ciSonoTutti, perChiIniziale, presenti, sceglibili } from './presenti'
import { riassunto, sezioneSpesa } from './spese'
import { contiDellAltro, haSpese } from './uscita'

const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase(), color: '#000' }))
const via = { ...c, leftAt: '2026-12-01T00:00:00Z' }
const gruppo = [a, b, via]

describe('chi ha lasciato il viaggio', () => {
  it('non conta nelle voci nuove, resta in quelle di prima', () => {
    expect(presenti(gruppo).map((p) => p.id)).toEqual(['a', 'b'])
    expect(perChiIniziale(gruppo, undefined, false)).toEqual(['a', 'b'])
    expect(perChiIniziale(gruppo, [], true)).toEqual(['a', 'b', 'c'])
    expect(perChiIniziale(gruppo, ['c'], true)).toEqual(['c'])
  })
  it('senza nessuno uscito non cambia niente', () => {
    expect(perChiIniziale([a, b, c], undefined, false)).toEqual(['a', 'b', 'c'])
    expect(ciSonoTutti(['a', 'b'], [a, b, c])).toBe(false)
  })
  it('si propone solo se era già scelto', () => {
    expect(sceglibili(gruppo).map((p) => p.id)).toEqual(['a', 'b'])
    expect(sceglibili(gruppo, ['c'])).toHaveLength(3)
  })
  it('«Tutti» sono i presenti; con chi è uscito è una scelta a mano', () => {
    const all = ['a', 'b', 'c'], qui = ['a', 'b']
    expect(modoPerChi(['a', 'b'], all, 'a', false, qui)).toBe('all')
    expect(modoPerChi(all, all, 'a', false, qui)).toBe('pick')
    expect(modoPerChi(['a'], all, 'a', false, qui)).toBe('me')
    expect(selezionePerModo('all', all, all, 'a', qui)).toEqual(['a', 'b'])
  })
  it('una spesa tra chi è rimasto è «di tutti»', () => {
    const s = (ids: string[]) => ({ shares: ids.map((travelerId) => ({ travelerId, weight: 1 })), paidBy: 'a' })
    expect(sezioneSpesa(s(['a', 'b']), gruppo, 'a')).toBe('tutti')
    expect(sezioneSpesa(s(['a']), gruppo, 'a')).toBe('mie')
  })

  const viaggio = (forTravelers?: string[]) =>
    ({
      id: 't', startDate: '2026-12-01', endDate: '2026-12-10', timezone: 'Europe/Rome', baseCurrency: 'EUR', localCurrency: 'EUR', fxRates: {}, travelers: gruppo,
      days: [], places: [], categories: [], expenseCategories: [], budget: [], checklist: [], expenses: [], flights: [], transports: [], bookings: [],
      stays: [{ id: 's', name: 'Hotel', checkIn: '2026-12-05', checkOut: '2026-12-06', totalCost: 300, currency: 'EUR', paid: true, paidBy: 'a', forTravelers }],
    }) as unknown as Trip
  it('un alloggio nuovo da 300 € si divide in due e i suoi conti restano chiusi', () => {
    const t = viaggio(perChiIniziale(gruppo, undefined, false))
    expect(riassunto(t, 'b').mioSaldo).toBe(-150)
    expect(contiDellAltro(t, 'c')).toBeNull()
    expect(haSpese(t, 'c')).toBe(false)
  })
  it('per toglierlo si vede quanto manca', () => {
    expect(contiDellAltro(viaggio(), 'c')).toMatchObject({ daDare: 100, daRicevere: 0 })
    expect(contiDellAltro(viaggio(), 'a')).toMatchObject({ daDare: 0, daRicevere: 200 })
    expect(haSpese(viaggio(), 'c')).toBe(true)
  })
})
