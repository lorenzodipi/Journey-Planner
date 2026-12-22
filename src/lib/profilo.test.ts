import { describe, expect, it } from 'vitest'
import * as p from './profilo'

const trip = (o: object) => ({ destination: '', places: [], days: [], ...o }) as never
describe('profilo', () => {
  it('paesi distinti, con ripiego sulla destinazione', () => {
    expect(p.paesiVisitati([trip({ countries: [{ country: 'jp' }, { country: 'KR' }] }), trip({ countries: [{ country: 'JP' }] }), trip({ destination: 'Islanda' }), trip({ destination: 'islanda ' })])).toHaveLength(3)
  })
  it('numeri: luoghi fatti e cibo', () => {
    const t = trip({ places: [{ status: 'done', category: 'Ristorante' }, { status: 'idea', category: 'Ristorante' }, { status: 'done', category: 'Tempio' }], days: [{ items: [{ kind: 'meal', status: 'done' }, { kind: 'meal', status: 'todo' }] }] })
    expect(p.numeriProfilo([t])).toEqual({ viaggi: 1, luoghi: 2, paesi: 0, cibo: 2 })
  })
  it('sottotitolo', () => {
    expect(p.sottotitoloProfilo('2024-03-01T00:00:00Z', [{ originCountry: 'IT', startDate: '2026-01-01' }] as never)).toBe('Viaggiatore dal 2024 · Italia')
    expect(p.sottotitoloProfilo(undefined, [])).toBe('Viaggiatore')
  })
  it('percorso: dal più recente, per anno, senza i viaggi che si guardano soltanto', () => {
    const v = (id: string, startDate: string, myRole = 'owner') => ({ id, startDate, endDate: startDate, myRole }) as never as { id: string; startDate: string; endDate: string; myRole: 'owner' }
    const l = p.viaggiDelPercorso([v('a', '2025-05-01'), v('b', '2026-04-01'), v('c', '2025-12-27'), v('d', '2026-01-01', 'viewer')])
    expect(l.map((x) => x.id)).toEqual(['b', 'c', 'a'])
    expect(p.perAnno(l).map((g) => [g.anno, g.viaggi.length])).toEqual([['2026', 1], ['2025', 2]])
    expect(p.perAnno([])).toEqual([])
  })
  it('date brevi, anche a cavallo di mese e anno', () => {
    const d = (startDate: string, endDate: string) => p.dateBrevi({ startDate, endDate })
    expect(d('2026-04-03', '2026-04-17')).toBe('3 – 17 apr')
    expect(d('2026-11-21', '2026-12-09')).toBe('21 nov – 9 dic')
    expect(d('2024-12-27', '2025-01-04')).toBe('27 dic – 4 gen')
    expect(d('2024-12-27', '2024-12-27')).toBe('27 dic')
  })
  it('spille in fila: tutte se ci stanno, altrimenti l’ultimo posto conta le altre', () => {
    expect(p.spilleInFila([1, 2, 3, 4, 5, 6, 7])).toEqual({ viste: [1, 2, 3, 4, 5, 6, 7], altre: 0 })
    expect(p.spilleInFila([1, 2, 3, 4, 5, 6, 7, 8])).toEqual({ viste: [1, 2, 3, 4, 5, 6], altre: 2 })
  })
})
