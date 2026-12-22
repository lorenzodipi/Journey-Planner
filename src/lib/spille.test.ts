import { describe, expect, it } from 'vitest'
import { misure, spille, spilleDelViaggio, spillePerViaggio, SPILLE, viaggiConclusi } from './spille'
import type { Trip } from '../types'

let n = 0
const viaggio = (o: Partial<Trip>): Trip =>
  ({
    id: `t${++n}`, title: '', destination: '', startDate: '2025-03-01', endDate: '2025-03-05', timezone: 'Asia/Tokyo', theme: 'default', baseCurrency: 'EUR',
    center: { lat: 35, lng: 139 }, travelers: [{ id: 'io', name: 'Io', color: '' }], days: [], places: [], categories: [], expenseCategories: [], stays: [],
    transports: [], flights: [], budget: [], expenses: [], checklist: [], bookings: [], myRole: 'owner', ...o,
  }) as Trip
const giorno = (date: string, items: object[], city = '') => ({ id: `d${date}`, date, city, items: items.map((x, k) => ({ id: `i${date}${k}`, title: '', kind: 'visit', ...x })) })
const oggi = '2026-12-07'
const di = (id: string, t: Trip[]) => spille(misure(t, oggi)).find((s) => s.id === id)!

describe('spille', () => {
  it('ci sono 45 spille con id diversi', () => {
    expect(SPILLE).toHaveLength(45)
    expect(new Set(SPILLE.map((s) => s.id)).size).toBe(45)
  })

  it('contano solo i viaggi conclusi e non da visualizzatore', () => {
    const t = [viaggio({}), viaggio({ endDate: '2026-12-07' }), viaggio({ myRole: 'viewer' })]
    expect(viaggiConclusi(t, oggi)).toHaveLength(1)
    expect(di('siparte', t).livello).toBe(3)
  })

  it('livelli e quanto manca', () => {
    const paesi = (c: string) => viaggio({ countries: [{ id: c, country: c, name: c, currency: '', timezone: '', startDate: '', endDate: '', position: 0 }] })
    const s = di('curioso', ['JP', 'KR', 'FR', 'DE', 'IT'].map(paesi))
    expect(s.livello).toBe(2)
    expect(s.metallo).toBe('argento')
    expect(s.regola).toBe('3 · 5 · 7 paesi')
    expect(s.mancano).toBe('Ne mancano 2')
    expect(di('giramondo', [paesi('JP')]).livello).toBe(0)
  })

  it('luoghi per icona della categoria, anche scelta a mano', () => {
    const t = viaggio({
      categories: [{ id: 'c1', label: 'Posti belli', icon: 'temple' }],
      places: [
        { id: 'p1', name: '', city: '', category: 'Tempio', status: 'done', lat: null, lng: null },
        { id: 'p2', name: '', city: '', category: 'Posti belli', status: 'idea', lat: null, lng: null },
        { id: 'p3', name: '', city: '', category: 'Caffè', status: 'done', lat: null, lng: null },
      ],
      days: [giorno('2025-03-02', [{ placeId: 'p2', status: 'done' }, { kind: 'meal', status: 'done' }])] as never,
    })
    const m = misure([t], oggi)
    expect(m.icone.temple).toBe(2)
    expect(m.icone.cafe).toBe(1)
    expect(m.cibo).toBe(2)
    expect(m.luoghi).toBe(3)
  })

  it('giornate, orari e tappe rimandate', () => {
    const fatte = (k: number, x: object = {}) => Array.from({ length: k }, () => ({ status: 'done', ...x }))
    const t = viaggio({
      days: [giorno('2025-03-01', fatte(10)), giorno('2025-03-02', [{ status: 'done', time: '05:30' }, { status: 'todo' }, { status: 'done', time: '23:15' }]), giorno('2025-03-03', fatte(5, { postponedFromDayId: 'x' }))] as never,
    })
    const m = misure([t], oggi)
    expect(m.maratoneta).toBe(1)
    expect(m.perfetta).toBe(1)
    expect(m.mattiniero).toBe(1)
    expect(m.nottambulo).toBe(1)
    expect(di('testardo', [t]).livello).toBe(3)
    // tutti e 3 i giorni hanno almeno 3 tappe
    expect(m.pianificatore).toBe(1)
    expect(misure([{ ...t, days: [...t.days, giorno('2025-03-04', []), giorno('2025-03-05', [])] as never }], oggi).pianificatore).toBe(0)
  })

  it('pianificatore: il 70% dei giorni pieni basta anche con giorni di volo', () => {
    const pieno = (d: string) => giorno(d, [{}, {}, {}])
    const t = viaggio({ days: [giorno('2025-03-01', []), ...['02', '03', '04', '05', '06', '07', '08', '09'].map((x) => pieno(`2025-03-${x}`)), giorno('2025-03-10', [])] as never, endDate: '2025-03-10' })
    expect(misure([t], oggi).pianificatore).toBe(1)
  })

  it('stagioni con l’emisfero, capodanno, durata', () => {
    const t = [
      viaggio({ startDate: '2025-01-05', endDate: '2025-01-06' }),
      viaggio({ startDate: '2025-04-05', endDate: '2025-04-30' }),
      viaggio({ startDate: '2025-07-05', endDate: '2025-07-08', center: { lat: -33, lng: 151 } }),
      viaggio({ startDate: '2025-12-28', endDate: '2026-01-03' }),
    ]
    const m = misure(t, oggi)
    expect(m.stagioni).toBe(2) // inverno, primavera, inverno (Sydney a luglio), inverno
    expect(m.capodanno).toBe(1)
    expect(m.lampo).toBe(1)
    expect(m.nomade).toBe(1)
  })

  it('jet lag, traghetti, voli', () => {
    const t = viaggio({
      flights: [{ id: 'f', legs: [{ id: 'l', seq: 1, from: 'FCO', to: 'HND', departAt: '2025-03-01T10:00:00Z', arriveAt: '2025-03-02T06:00:00Z', fromTz: 'Europe/Rome', toTz: 'Asia/Tokyo' }] }] as never,
      transports: [{ id: 'x', from: '', to: '', mode: 'ferry', currency: 'EUR', scope: 'total', bought: false }],
    })
    const m = misure([t], oggi)
    expect(m.jetlag).toBe(1)
    expect(m.voli).toBe(1)
    expect(m.traghetti).toBe(1)
  })

  it('le segrete restano tali finché non si prendono', () => {
    const s = di('nottambulo', [])
    expect(s.segreta).toBe(true)
    expect(s.livello).toBe(0)
  })

  it('spille del viaggio: nuove e salite di livello', () => {
    const vecchi = [1, 2].map((k) => viaggio({ startDate: `202${k}-03-01`, endDate: `202${k}-03-05` }))
    const ultimo = viaggio({ startDate: '2025-03-01', endDate: '2025-03-05', travelers: [{ id: 'io', name: '', color: '' }, { id: 'a', name: '', color: '' }, { id: 'b', name: '', color: '' }] })
    const nuove = spilleDelViaggio([...vecchi, ultimo], ultimo)
    expect(nuove.map((x) => x.spilla.id)).toContain('compagnia')
    expect(nuove.find((x) => x.spilla.id === 'compagnia')?.nuova).toBe(true)
    expect(nuove.map((x) => x.spilla.id)).not.toContain('siparte')
    expect(spilleDelViaggio([ultimo], { ...ultimo, myRole: 'viewer' })).toEqual([])
  })
})

describe('spillePerViaggio', () => {
  it('mette ogni spilla nel viaggio che l’ha fatta prendere, e solo lì', () => {
    const paese = (c: string, startDate: string, endDate: string, o: Partial<Trip> = {}) =>
      viaggio({ startDate, endDate, countries: [{ id: c, country: c, name: c, currency: '', timezone: '', startDate: '', endDate: '', position: 0 }], ...o })
    const uno = paese('FR', '2025-01-10', '2025-01-14')
    const due = paese('DE', '2025-03-10', '2025-03-14')
    const tre = paese('ES', '2025-05-10', '2025-05-14')
    const futuro = paese('JP', '2027-01-10', '2027-01-14')
    const visto = paese('IT', '2025-04-10', '2025-04-14', { myRole: 'viewer' })
    const per = spillePerViaggio([tre, futuro, visto, uno, due], oggi)
    const ids = (t: Trip) => (per.get(t.id) ?? []).map((s) => s.id)
    expect(ids(uno)).toContain('siparte')
    expect(ids(due)).not.toContain('siparte')
    expect(ids(tre)).toContain('curioso')
    expect(per.has(futuro.id)).toBe(false)
    expect(per.has(visto.id)).toBe(false)
  })

  it('i livelli dei viaggi sommati sono quelli del profilo, e coincidono con «Com’è andata»', () => {
    const t = ['FR', 'DE', 'ES', 'IT', 'JP'].map((c, k) =>
      viaggio({ startDate: `2025-0${k + 1}-10`, endDate: `2025-0${k + 1}-14`, countries: [{ id: c, country: c, name: c, currency: '', timezone: '', startDate: '', endDate: '', position: 0 }] }),
    )
    const per = spillePerViaggio(t, oggi)
    const finali = spille(misure(t, oggi)).filter((s) => s.livello > 0).map((s) => s.id)
    expect(new Set([...per.values()].flat().map((s) => s.id))).toEqual(new Set(finali))
    for (const x of t) expect(per.get(x.id)?.map((s) => [s.id, s.livello])).toEqual(spilleDelViaggio(t, x).map(({ spilla: s }) => [s.id, s.livello]))
  })
})
