import { describe, expect, it } from 'vitest'
import { decodificaTracciato, oraPartenza, partenza, PUBBLICI } from './mezziGoogle'
import { spostamento } from './spostamenti'
import { leggiMezzi, puntoValido, quandoValido, richiestaMezzi } from '../../supabase/functions/google/mezzi'

describe('tracciato di Google', () => {
  it('decodifica l’esempio della documentazione', () => {
    expect(decodificaTracciato('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ])
  })
  it('un tracciato rotto si ferma senza errori', () => {
    expect(decodificaTracciato('')).toEqual([])
    expect(decodificaTracciato('_p~iF')).toEqual([])
  })
})

describe('quando partire', () => {
  const adesso = new Date('2026-12-16T12:00:00Z')
  it('un giorno futuro: la sua ora nel fuso del viaggio', () => {
    expect(partenza('2027-02-09', '10:00', 'America/Argentina/Buenos_Aires', adesso)).toBe('2027-02-09T13:00:00.000Z')
  })
  it('un giorno passato: lo stesso giorno della settimana più avanti', () => {
    expect(partenza('2026-12-01', '09:30', 'Asia/Tokyo', adesso)).toBe('2026-12-22T00:30:00.000Z')
  })
  it('ora di partenza dalla tappa', () => {
    expect(oraPartenza({ time: '09:00', endTime: '11:15' })).toBe('11:15')
    expect(oraPartenza({ time: '9:00', durationMinutes: 90 })).toBe('10:30')
    expect(oraPartenza({ time: '23:30', durationMinutes: 120 })).toBe('23:59')
    expect(oraPartenza({})).toBe('10:00')
  })
})

describe('funzione google: mezzi', () => {
  it('legge durata, distanza e tracciato', () => {
    expect(leggiMezzi({ routes: [{ duration: '1043s', distanceMeters: 8123, polyline: { encodedPolyline: 'abc' } }] })).toEqual({ secondi: 1043, metri: 8123, tracciato: 'abc' })
  })
  it('nessun percorso → null', () => {
    expect(leggiMezzi({})).toBeNull()
    expect(leggiMezzi({ routes: [{}] })).toBeNull()
    expect(leggiMezzi(null)).toBeNull()
  })
  it('controlla punti e orari', () => {
    expect(puntoValido({ lat: 35, lng: 139 })).toBe(true)
    expect(puntoValido({ lat: 95, lng: 0 })).toBe(false)
    expect(puntoValido({ lat: '35', lng: 139 })).toBe(false)
    const ora = Date.parse('2026-12-16T12:00:00Z')
    expect(quandoValido('2026-12-17T01:00:00Z', ora)).toBe('2026-12-17T01:00:00.000Z')
    expect(quandoValido('2026-12-15T01:00:00Z', ora)).toBeNull()
    expect(quandoValido('domani', ora)).toBeNull()
    expect(quandoValido('2028-12-17T01:00:00Z', ora)).toBeNull()
  })
  it('chiede i mezzi pubblici alla partenza indicata', () => {
    const r = richiestaMezzi({ lat: 1, lng: 2 }, { lat: 3, lng: 4 }, '2026-12-17T01:00:00.000Z', 'it')
    expect(r.travelMode).toBe('TRANSIT')
    expect(r.departureTime).toBe('2026-12-17T01:00:00.000Z')
    expect(r.origin.location.latLng).toEqual({ latitude: 1, longitude: 2 })
  })
})

describe('spostamento con i tempi di Google', () => {
  const imp = { mezzo: 'transit' as const, sogliaMin: 15 }
  it('con i mezzi vince il tempo di Google sulla stima', () => {
    const s = spostamento(8000, { imp, mezzi: { meters: 9500, seconds: 1500 } })
    expect(s.minutes).toBe(25)
    expect(s.meters).toBe(9500)
    expect(s.google).toBe(true)
  })
  it('la durata scritta a mano vince ancora su tutto', () => {
    const s = spostamento(8000, { imp, minuti: 40, mezzi: { meters: 9500, seconds: 1500 } })
    expect(s.minutes).toBe(40)
    expect(s.google).toBeUndefined()
  })
  it('un tratto a piedi ignora i mezzi', () => {
    const s = spostamento(300, { imp, mezzi: { meters: 9500, seconds: 1500 } })
    expect(s.mode).toBe('walk')
    expect(s.google).toBeUndefined()
  })
  it('metro scelta a mano: resta la stima', () => {
    expect(spostamento(8000, { imp, scelto: 'metro', mezzi: { meters: 9500, seconds: 1500 } }).google).toBeUndefined()
  })
  it('i tratti che chiedono a Google', () => {
    expect(PUBBLICI.has('transit')).toBe(true)
    expect(PUBBLICI.has('metro')).toBe(false)
    expect(PUBBLICI.has('car')).toBe(false)
  })
})
