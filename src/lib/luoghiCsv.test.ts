import { describe, expect, it } from 'vitest'
import type { Place } from '../types'
import { luoghiCsv, nomeFileLuoghi } from './luoghiCsv'

const luogo = (x: Partial<Place>): Place => ({ id: 'p', name: 'Tempio', city: 'Kyoto', category: 'Cibo', status: 'idea', lat: null, lng: null, ...x }) as Place
const righe = (p: Place[]) => luoghiCsv(p).trimEnd().split('\r\n')

describe('esporta i luoghi per Google My Maps', () => {
  it('testata e colonne che «Importa» sa rileggere', () => {
    expect(righe([])).toEqual(['"Nome","Indirizzo","Città","Tipologia","Note","Link"'])
    expect(righe([luogo({ address: 'Via 1', note: 'presto', mapsUrl: 'https://maps.app.goo.gl/abc' })])[1]).toBe('"Tempio","Via 1","Kyoto","Cibo","presto","https://maps.app.goo.gl/abc"')
  })
  it('senza indirizzo si cerca con nome e città', () => {
    expect(righe([luogo({})])[1]).toContain('"Tempio, Kyoto"')
    expect(righe([luogo({ city: '' })])[1]).toContain('"Tempio","Tempio",""')
  })
  it('mai coordinate, nemmeno nel link fatto dall’app', () => {
    const p = luogo({ lat: 35.123456, lng: 139.654321, googlePlaceId: 'ChIJx', coordsGoogle: true, mapsUrl: 'https://www.google.com/maps/search/?api=1&query=35.123456%2C139.654321&query_place_id=ChIJx' })
    const csv = luoghiCsv([p, luogo({ lat: 35.123456, lng: 139.654321 })])
    expect(csv).not.toMatch(/35\.12|139\.65/)
    expect(csv).toContain('query=Tempio&query_place_id=ChIJx')
  })
  it('virgolette, virgole e a capo non rompono le righe', () => {
    const r = righe([luogo({ name: 'Bar "Da Pino", centro', note: 'uno\n\ndue\r\ntre' })])
    expect(r).toHaveLength(2)
    expect(r[1]).toContain('"Bar ""Da Pino"", centro"')
    expect(r[1]).toContain('"uno · due · tre"')
  })
  it('nessun testo può diventare una formula nel foglio di calcolo', () => {
    const r = righe([luogo({ name: '=HYPERLINK("http://x")', address: '+39 055', city: '@casa', note: '- portare la giacca' })])[1]
    expect(r).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(r).toContain(`"'+39 055"`)
    expect(r).toContain(`"'@casa"`)
    expect(r).toContain('"– portare la giacca"')
    expect(righe([luogo({ note: '\t =1+1' })])[1]).toContain(`"'=1+1"`)
  })
  it('nome del file', () => {
    const now = new Date('2026-12-29T10:00:00Z')
    expect(nomeFileLuoghi({ title: 'Giappone 2026 ⛩️' }, now)).toBe('faraway-luoghi-giappone-2026-2026-12-29.csv')
    expect(nomeFileLuoghi({ title: '⛩️' }, now)).toBe('faraway-luoghi-viaggio-2026-12-29.csv')
  })
})
