import { describe, expect, it } from 'vitest'
import { paeseDaCoordinate } from './FonteMeteo'

describe('paeseDaCoordinate (fonte del meteo di Giappone e Corea)', () => {
  it('riconosce il Giappone e la Corea', () => {
    expect(paeseDaCoordinate(35.68, 139.76)).toBe('JP') // Tokyo
    expect(paeseDaCoordinate(26.21, 127.68)).toBe('JP') // Naha
    expect(paeseDaCoordinate(43.06, 141.35)).toBe('JP') // Sapporo
    expect(paeseDaCoordinate(37.57, 126.98)).toBe('KR') // Seul
    expect(paeseDaCoordinate(33.5, 126.53)).toBe('KR') // Jeju
  })
  it('altrove niente di locale', () => {
    expect(paeseDaCoordinate(41.9, 12.5)).toBe('') // Roma
    expect(paeseDaCoordinate(39.9, 116.4)).toBe('') // Pechino
  })
})
