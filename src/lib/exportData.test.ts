import { describe, expect, it } from 'vitest'
import { demoTrip } from '../demo/demoTrip'
import { parseExport } from './restore'
import { buildExport, exportFileName, serializeExport } from './exportData'

const now = new Date('2026-11-13T10:00:00Z')

describe('esportazione', () => {
  it('contiene formato, versione e viaggi completi', () => {
    const file = buildExport([demoTrip], now)
    expect(file).toMatchObject({ format: 'journey-planner-export', version: 1, exportedAt: '2026-11-13T10:00:00.000Z' })
    const back = JSON.parse(serializeExport(file))
    expect(back.trips[0].id).toBe(demoTrip.id)
    expect(back.trips[0].days.length).toBe(demoTrip.days.length)
  })

  it('nome file: viaggio singolo o tutti', () => {
    expect(exportFileName([{ ...demoTrip, title: 'Giappone 2026 ⛩️' }], now)).toBe('journey-planner-giappone-2026-2026-11-13.json')
    expect(exportFileName([demoTrip, demoTrip], now)).toBe('journey-planner-tutti-i-viaggi-2026-11-13.json')
    expect(exportFileName([{ ...demoTrip, title: '⛩️' }], now)).toBe('journey-planner-viaggio-2026-11-13.json')
  })

  it('non contiene account, email né ruolo', () => {
    const trip = {
      ...demoTrip,
      myRole: 'owner' as const,
      travelers: demoTrip.travelers.map((t, i) => ({ ...t, userId: `uid-${i}`, email: `persona${i}@example.com` })),
    }
    const text = serializeExport(buildExport([trip], now))
    expect(text).not.toMatch(/example\.com|uid-|myRole|userId|"email"/)
    expect(JSON.parse(text).trips[0].travelers[0]).toMatchObject({ name: demoTrip.travelers[0].name })
  })

  it('toglie le coordinate di Google e tiene quelle messe a mano o importate', () => {
    const p = demoTrip.places[0]
    const google = { ...p, id: 'g', name: 'Tempio', address: 'Via 1', note: 'presto', lat: 35.123456, lng: 139.654321, googlePlaceId: 'ChIJx', coordsGoogle: true, mapsUrl: 'https://www.google.com/maps/search/?api=1&query=35.123456%2C139.654321&query_place_id=ChIJx' }
    const spostato = { ...google, id: 's', lat: 1.5, lng: 2.5, coordsGoogle: false }
    const vecchiaCopia = { ...google, id: 'v', coordsGoogle: undefined }
    const importato = { ...p, id: 'i', lat: 3.5, lng: 4.5, googlePlaceId: undefined }
    const file = buildExport([{ ...demoTrip, places: [google, spostato, vecchiaCopia, importato], archivedPlaces: [google] }], now)
    const [g, s, v, i] = file.trips[0].places
    expect(g).toMatchObject({ name: 'Tempio', address: 'Via 1', note: 'presto', googlePlaceId: 'ChIJx', lat: null, lng: null })
    expect(g.mapsUrl).toBe('https://www.google.com/maps/search/?api=1&query=Tempio&query_place_id=ChIJx')
    expect(s).toMatchObject({ lat: 1.5, lng: 2.5 })
    expect(v).toMatchObject({ lat: null, lng: null })
    expect(i).toMatchObject({ lat: 3.5, lng: 4.5 })
    expect(JSON.stringify([g, v, file.trips[0].archivedPlaces])).not.toMatch(/35\.12|139\.65|coordsGoogle/)
    // il file resta ripristinabile: i luoghi ci sono tutti
    const back = parseExport(serializeExport(file))
    expect(back.ok && back.trips[0].trip.places.map((x) => x.id).length).toBe(4)
  })
})
