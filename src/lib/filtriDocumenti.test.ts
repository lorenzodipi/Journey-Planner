import { describe, expect, it } from 'vitest'
import type { Documento, Expense } from '../types'
import { SPRITE } from '../ui/spriteData'
import { categoriaDocumento, categorieUsate, discoDocumento, filtraDocumenti, FILTRI_DOCUMENTI_VUOTI, filtriDocumentiAttivi } from './filtriDocumenti'

const doc = (o: Partial<Documento>): Documento => ({ id: 'd', path: 't/doc/x.pdf', name: 'x', mime: 'application/pdf', visibility: 'all', access: [], links: [], createdAt: '2026-11-01', ownerId: 'io', ...o })
const spesa = (id: string, category?: string) => ({ id: 's' + id, label: 'x', category, source: { kind: 'document', id } }) as unknown as Expense
const a = doc({ id: 'a', name: 'Polizza viaggio', category: 'Assicurazione' })
const b = doc({ id: 'b', name: 'Foto', path: 't/doc/passaporto.jpg', mime: 'image/jpeg', visibility: 'private' })
const c = doc({ id: 'c', name: 'Ricetta', category: 'Regali', visibility: 'selected', ownerId: 'altro' })

describe('categoria del documento', () => {
  it('con un costo è quella della spesa', () => {
    const trip = { expenses: [spesa('c', 'Salute'), spesa('b')] }
    expect([a, b, c].map((d) => categoriaDocumento(trip, d))).toEqual(['Assicurazione', 'Altro', 'Salute'])
    expect(categorieUsate(trip, [a, b, c, a])).toEqual(['Altro', 'Assicurazione', 'Salute'])
    expect(categoriaDocumento({ expenses: [] }, b)).toBeUndefined()
  })
  it('ogni disco esiste nello sprite', () => {
    for (const x of ['Documenti', 'Passaporto', 'Visto', 'Patente', 'Assicurazione', undefined]) expect(SPRITE).toContain(`id="${discoDocumento(x)}"`)
    expect(['Documenti', 'Passaporto', 'Visto', 'Patente'].map(discoDocumento)).toEqual(['i-cat-file', 'i-cat-passport', 'i-cat-visa', 'i-cat-license'])
  })
})

describe('ricerca e filtri', () => {
  const trip = { expenses: [spesa('c', 'Salute')] }
  const ids = (f: object) => filtraDocumenti(trip, [a, b, c], { ...FILTRI_DOCUMENTI_VUOTI, ...f }, 'io').map((d) => d.id).join('')
  it('cerca in nome, categoria (anche della spesa) e nome del file', () => {
    expect([ids({ q: 'polizza' }), ids({ q: 'assicur' }), ids({ q: 'PASSAPORTO' }), ids({ q: 'viaggio assicurazione' }), ids({ q: 'salute' }), ids({ q: 'zzz' }), ids({})]).toEqual(['a', 'a', 'b', 'a', 'c', '', 'abc'])
  })
  it('filtra per categoria, visibilità, formato e chi l’ha caricato', () => {
    expect([ids({ categoria: 'Salute' }), ids({ categoria: '' }), ids({ vede: 'all' }), ids({ vede: 'private' }), ids({ formato: 'foto' }), ids({ formato: 'pdf' }), ids({ da: 'me' }), ids({ da: 'altri', formato: 'foto' })]).toEqual(['c', 'b', 'a', 'b', 'b', 'ac', 'ab', ''])
    expect(filtriDocumentiAttivi({ ...FILTRI_DOCUMENTI_VUOTI, q: 'x', categoria: 'Salute', vede: 'all', da: 'me' })).toBe(2)
  })
})
