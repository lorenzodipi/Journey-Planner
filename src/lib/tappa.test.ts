import { describe, expect, it } from 'vitest'
import { daAggiornare, fase, riepilogo, riepilogoPercorso, stimaSpostamento, statusOf, rigaOrario } from './tappa'
import { formatOpening, openingFor, type OpeningSpec } from './opening'
import { groupDays } from './dayGroups'
import type { Day, DayItem } from '../types'

const it0 = (o: Partial<DayItem>): DayItem => ({ id: o.id ?? 'x', title: 'T', kind: 'visit', ...o })

describe('stati della tappa', () => {
  it('ricava lo stato da done per le tappe vecchie', () => {
    expect(statusOf({ done: true })).toBe('done')
    expect(statusOf({})).toBe('todo')
    // «In ritardo» non c'è più (al suo posto «Slitta»): le tappe segnate così valgono «Da fare»
    expect(statusOf({ status: 'late', done: false })).toBe('todo')
  })
  it('riepilogo: chiuse, saltate e prossima', () => {
    const items = [it0({ id: 'a', time: '08:30', status: 'done' }), it0({ id: 'b', time: '09:30', status: 'skipped' }), it0({ id: 'c', time: '12:45' }), it0({ id: 'd', time: '15:30' })]
    const r = riepilogo(items, { isToday: true, nowMin: 13 * 60 })
    expect(r.line).toBe('2 di 4 tappe chiuse · 1 saltata')
    expect(r.next).toBe('15:30')
  })
  it('fase «now» solo dentro l\'intervallo di oggi', () => {
    const item = it0({ time: '12:45', durationMinutes: 75 })
    expect(fase(item, undefined, { isToday: true, isPast: false, nowMin: 13 * 60 })).toBe('now')
    expect(fase(item, undefined, { isToday: true, isPast: false, nowMin: 12 * 60 })).toBe('next')
    expect(fase(item, undefined, { isToday: false, isPast: false, nowMin: 13 * 60 })).toBe('next')
  })
  it('«Era previsto alle… / Saltata alle…»', () => {
    const r = rigaOrario(it0({ time: '09:30', status: 'skipped', statusChangedAt: '2026-11-26T00:20:00.000Z' }), undefined, { isToday: false, nowMin: 0, timeZone: 'Asia/Tokyo' })
    expect(r).toEqual({ main: 'Era previsto alle 09:30', sub: 'Saltata alle 09:20' })
  })
})

describe('spostamenti stimati', () => {
  it('a piedi i tratti brevi, poi con i mezzi o col mezzo del viaggio', () => {
    const a = { lat: 35.0, lng: 135.76 }
    expect(stimaSpostamento(a, { lat: 35.005, lng: 135.76 }).text).toMatch(/^A piedi · \d+ min$/)
    expect(stimaSpostamento(a, { lat: 35.05, lng: 135.76 }).text).toMatch(/^Con i mezzi · \d+ min$/)
    expect(stimaSpostamento(a, { lat: 35.05, lng: 135.76 }, [], { mezzo: 'car', sogliaMin: 15 }).text).toMatch(/^In auto · \d+ min$/)
  })
  it('riepilogo del percorso', () => {
    const r = riepilogoPercorso(3, [
      { mode: 'walk', text: '', minutes: 8, meters: 600, icon: '', fonte: 'breve', manuale: false },
      { mode: 'metro', text: '', minutes: 9, meters: 3800, icon: '', fonte: 'scelto', manuale: false },
    ])
    expect(r.title).toBe('3 tappe · 4,4 km')
    expect(r.sub).toBe('17 min tra metro e a piedi')
  })
  it('riepilogo del percorso: «stima» se un tratto con i mezzi è calcolato dalla distanza', () => {
    const r = riepilogoPercorso(3, [
      { mode: 'walk', text: '', minutes: 8, meters: 600, icon: '', fonte: 'breve', manuale: false },
      { mode: 'transit', text: '', minutes: 9, meters: 3800, icon: '', fonte: 'viaggio', manuale: false, stima: true },
    ])
    expect(r.sub).toBe('17 min tra mezzi pubblici e a piedi · stima')
  })
})

describe('orari strutturati', () => {
  const spec = { w: { 1: [{ from: '11:30', to: '15:00' }, { from: '17:30', to: '21:00' }], 2: [{ from: '11:30', to: '15:00' }, { from: '17:30', to: '21:00' }], 4: [{ from: '11:30', to: '15:00' }, { from: '17:30', to: '21:00' }], 5: [{ from: '11:30', to: '15:00' }, { from: '17:30', to: '21:00' }], 6: [{ from: '11:30', to: '15:00' }, { from: '17:30', to: '21:00' }], 7: [{ from: '11:30', to: '15:00' }, { from: '17:30', to: '21:00' }] } } as OpeningSpec
  it('aperto, apre, chiuso oggi', () => {
    // 26/11/2026 è un giovedì, 25/11 un mercoledì
    expect(openingFor(spec, '2026-11-26', 13 * 60)?.text).toBe('Aperto fino alle 15:00')
    expect(openingFor(spec, '2026-11-26', 16 * 60)?.text).toBe('Apre alle 17:30')
    expect(openingFor(spec, '2026-11-25', 13 * 60)).toEqual({ text: 'Chiuso oggi', closed: true })
  })
  it('testo: «Gio–Mar · … · Chiuso il mercoledì»', () => {
    expect(formatOpening(spec)).toBe('Gio–Mar · 11:30–15:00 e 17:30–21:00 · Chiuso il mercoledì')
  })
})

describe('gruppi di Giorni', () => {
  const day = (id: string, date: string, city: string, items = 1): Day => ({ id, date, city, items: Array.from({ length: items }, (_, i) => it0({ id: `${id}${i}` })) })
  it('città consecutive, città che torna = gruppo nuovo, rientro', () => {
    const trip = {
      days: [day('a', '2026-11-23', 'Kyoto'), day('b', '2026-11-24', 'Kyoto'), day('c', '2026-11-25', 'Osaka'), day('d', '2026-11-26', 'Kyoto', 0), day('e', '2026-11-27', 'Kyoto', 0)],
      flights: [{ id: 'f', title: '', currency: 'EUR', scope: 'total' as const, paid: true, legs: [{ id: 'l', seq: 1, from: 'KIX', to: 'MXP', departAt: '2026-11-27T07:30:00.000Z', arriveAt: '2026-11-27T20:00:00.000Z', fromTz: 'Asia/Tokyo', toTz: 'Europe/Rome' }] }],
    }
    const g = groupDays(trip, '2026-11-24')
    expect(g.map((x) => x.title)).toEqual(['Kyoto', 'Osaka', 'Kyoto', 'Rientro'])
    expect(g[0].cells.map((c) => c.state)).toEqual(['past', 'today'])
    expect(g[2].meta).toBe('1 giorno · 26 nov · 1 libero')
  })
  it('a inizio viaggio i giorni di volo sono «Partenza» e il giorno d\'arrivo va nella città', () => {
    const lg = (n: number, dep: string, arr: string, fromTz: string, toTz: string) => ({ id: `l${n}`, seq: n, from: 'MXP', to: 'HND', departAt: dep, arriveAt: arr, fromTz, toTz })
    const trip = {
      days: [day('a', '2026-11-21', 'Tokyo', 0), day('b', '2026-11-22', 'Tokyo', 0), day('c', '2026-11-23', 'Tokyo', 0), day('d', '2026-11-24', 'Tokyo')],
      flights: [{ id: 'f', title: '', currency: 'EUR', scope: 'total' as const, paid: true, legs: [lg(1, '2026-11-21T10:00:00.000Z', '2026-11-21T22:00:00.000Z', 'Europe/Rome', 'Asia/Shanghai'), lg(2, '2026-11-21T17:00:00.000Z', '2026-11-22T06:00:00.000Z', 'Asia/Shanghai', 'Asia/Tokyo')] }],
    }
    const g = groupDays(trip, '2026-11-01')
    expect(g.map((x) => x.title)).toEqual(['Partenza', 'Tokyo'])
    expect(g[0].cells.map((c) => [c.day.id, c.label])).toEqual([['a', 'Partenza']])
    expect(g[1].cells.map((c) => c.day.id)).toEqual(['b', 'c', 'd'])
    expect(g[1].cells[0].label).toBe('Arrivo')
  })
  it('il giorno della partenza prima del rientro va sotto «Rientro», non in un gruppo a sé', () => {
    const lg = (n: number, dep: string, arr: string, fromTz: string, toTz: string) => ({ id: `l${n}`, seq: n, from: 'KIX', to: 'MXP', departAt: dep, arriveAt: arr, fromTz, toTz })
    const trip = {
      days: [day('a', '2026-12-04', 'Osaka'), day('b', '2026-12-05', 'Osaka', 0), day('c', '2026-12-08', 'Osaka', 0), day('d', '2026-12-09', 'Milano', 0)],
      flights: [{ id: 'f', title: '', currency: 'EUR', scope: 'total' as const, paid: true, legs: [lg(1, '2026-12-08T07:30:00.000Z', '2026-12-08T10:20:00.000Z', 'Asia/Tokyo', 'Asia/Shanghai'), lg(2, '2026-12-08T17:30:00.000Z', '2026-12-09T06:15:00.000Z', 'Asia/Shanghai', 'Europe/Rome')] }],
    }
    const g = groupDays(trip, '2026-11-01')
    expect(g.map((x) => x.title)).toEqual(['Osaka', 'Rientro'])
    expect(g[1].cells.map((c) => c.day.id)).toEqual(['c', 'd'])
    expect(g[1].meta).toBe('2 giorni · 8–9 dic')
  })
})

describe('tappe passate da aggiornare', () => {
  const oggi = (nowMin: number) => ({ isToday: true, isPast: false, nowMin })
  const nessuno = () => undefined
  const h = (hh: number, mm = 0) => hh * 60 + mm
  const da = (items: DayItem[], idx: number, nowMin: number) => daAggiornare(items, idx, nessuno, oggi(nowMin))
  it('alle 12 con durata di un\'ora: segnalata dalle 13, anche se dopo ci sono solo tappe senza orario', () => {
    const items = [it0({ id: 'a', time: '12:00', durationMinutes: 60 }), it0({ id: 'b' }), it0({ id: 'c' })]
    expect(da(items, 0, h(12, 30))).toBe(false)
    expect(da(items, 0, h(13, 15))).toBe(true)
  })
  it('la durata del posto conta come durata', () => {
    const items = [it0({ id: 'a', time: '12:00' })]
    expect(daAggiornare(items, 0, () => ({ visitMinutes: 30 }), oggi(h(12, 45)))).toBe(true)
  })
  it('alle 12 senza durata, dopo solo tappe senza orario: segnalata solo se una dopo è fatta, o a fine giornata', () => {
    const items = [it0({ id: 'a', time: '12:00' }), it0({ id: 'b' }), it0({ id: 'c' })]
    expect(da(items, 0, h(20))).toBe(false)
    expect(da([items[0], it0({ id: 'b', status: 'done' }), items[2]], 0, h(14))).toBe(true)
    expect(daAggiornare(items, 0, nessuno, { isToday: false, isPast: true, nowMin: 0 })).toBe(true)
    expect(daAggiornare(items, 2, nessuno, { isToday: false, isPast: true, nowMin: 0 })).toBe(true)
  })
  it('alle 12 senza durata e la dopo alle 13: segnalata quando la dopo è iniziata', () => {
    const items = [it0({ id: 'a', time: '12:00' }), it0({ id: 'b', time: '13:00' })]
    expect(da(items, 0, h(12, 50))).toBe(false)
    expect(da(items, 0, h(13, 15))).toBe(true)
  })
  it('una tappa senza orario prima di una tappa con orario già iniziata si segnala', () => {
    const items = [it0({ id: 'a' }), it0({ id: 'b', time: '15:00' })]
    expect(da(items, 0, h(14, 30))).toBe(false)
    expect(da(items, 0, h(15, 30))).toBe(true)
  })
  it('mai le tappe fatte o saltate, mai i giorni che devono arrivare; le vecchie «in ritardo» sono da fare', () => {
    const fatta = [it0({ id: 'a', time: '08:00', status: 'done' }), it0({ id: 'b', status: 'done' })]
    expect(da(fatta, 0, h(23))).toBe(false)
    expect(da([it0({ id: 'a', time: '08:00', status: 'skipped' })], 0, h(23))).toBe(false)
    expect(da([it0({ id: 'a', time: '08:00', durationMinutes: 30, status: 'late' })], 0, h(23))).toBe(true)
    expect(daAggiornare([it0({ id: 'a', time: '08:00', durationMinutes: 30 })], 0, nessuno, { isToday: false, isPast: false, nowMin: h(23) })).toBe(false)
  })
})
