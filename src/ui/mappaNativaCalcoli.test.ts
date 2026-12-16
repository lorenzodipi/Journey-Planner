import { describe, expect, it } from 'vitest'
import { daMondo, dentro, mondo } from './mappaNativaCalcoli'

describe('mappa nativa: proiezione', () => {
  it('come fromLatLngToPoint di Google × 2^z', () => {
    expect(mondo({ lat: 0, lng: 0 }, 0)).toEqual({ x: 128, y: 128 })
    // Tokyo a zoom 10 sta nella tessera 909/403 (tessere di 256 px, stesso schema di Google)
    const p = mondo({ lat: 35.6812, lng: 139.7671 }, 10)
    expect([Math.floor(p.x / 256), Math.floor(p.y / 256)]).toEqual([909, 403])
  })
  it('andata e ritorno', () => {
    for (const q of [{ lat: 38.7223, lng: -9.1393 }, { lat: -34.6037, lng: -58.3816 }, { lat: 64.1466, lng: -21.9426 }]) {
      const w = mondo(q, 14)
      const r = daMondo(w.x, w.y, 14)
      expect(r.lat).toBeCloseTo(q.lat, 9)
      expect(r.lng).toBeCloseTo(q.lng, 9)
    }
  })
  it('punti in vista, anche oltre la linea del cambio di data', () => {
    expect(dentro({ southwest: { lat: 35, lng: 139 }, northeast: { lat: 36, lng: 140 } }, { lat: 35.5, lng: 139.5 })).toBe(true)
    expect(dentro({ southwest: { lat: 35, lng: 139 }, northeast: { lat: 36, lng: 140 } }, { lat: 37, lng: 139.5 })).toBe(false)
    expect(dentro({ southwest: { lat: -20, lng: 170 }, northeast: { lat: -10, lng: -170 } }, { lat: -15, lng: 179 })).toBe(true)
    expect(dentro({ southwest: { lat: -20, lng: 170 }, northeast: { lat: -10, lng: -170 } }, { lat: -15, lng: 0 })).toBe(false)
  })
})
