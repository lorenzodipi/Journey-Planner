import { describe, expect, it } from 'vitest'
import type { Documento } from '../types'
import { SPRITE } from '../ui/spriteData'
import { categoriaDaSalvare, categoriePerScelta, categorieUsate, discoDocumento, filtraDocumenti, FILTRI_DOCUMENTI_VUOTI, filtriDocumentiAttivi, glifoDocumento, ICONE_DOCUMENTO, iconaDocumento, iconaDocumentoDalNome } from './categorieDocumento'

const doc = (o: Partial<Documento>): Documento => ({ id: 'd', path: 't/doc/x.pdf', name: 'x', mime: 'application/pdf', visibility: 'all', access: [], links: [], createdAt: '2026-11-01', ownerId: 'io', ...o })

describe('icone', () => {
  it('dal nome, con il foglio come riserva', () => {
    expect(['Passaporto', 'Visto USA', 'Patente', 'eSIM / SIM', 'Assicurazione', 'Garanzie', ''].map(iconaDocumentoDalNome)).toEqual(['passport', 'visa', 'license', 'connection', 'shield', 'file', 'file'])
  })
  it('quella scelta vince, una sconosciuta no', () => {
    expect(iconaDocumento({ category: 'Garanzie', categoryIcon: 'cash' })).toBe('cash')
    expect(iconaDocumento({ category: 'Garanzie', categoryIcon: 'boh' })).toBe('file')
  })
  it('ogni icona ha disco e glifo nello sprite', () => {
    for (const { id } of ICONE_DOCUMENTO) for (const s of [discoDocumento({ category: 'x', categoryIcon: id }), glifoDocumento(id)]) expect(SPRITE).toContain(`id="${s}"`)
  })
})

describe('categorie', () => {
  const docs = [doc({ category: 'Garanzie', categoryIcon: 'cash' }), doc({ category: 'garanzie' }), doc({ category: 'Assicurazione' }), doc({})]
  it('una volta sola, quelle dell’app prima', () => {
    expect(categorieUsate(docs).map((c) => c.label)).toEqual(['Assicurazione', 'Garanzie'])
    const s = categoriePerScelta(docs)
    expect(s.filter((c) => c.label === 'Assicurazione')).toHaveLength(1)
    expect(s.at(-1)).toEqual({ label: 'Garanzie', icona: 'cash' })
  })
  it('si salva quella che c’è già, altrimenti la nuova con la sua icona', () => {
    const note = categoriePerScelta(docs)
    expect(categoriaDaSalvare('GARANZIE', 'home', note)).toEqual({ category: 'Garanzie', categoryIcon: 'cash' })
    expect(categoriaDaSalvare('  Casa   mia ', null, note)).toEqual({ category: 'Casa mia', categoryIcon: 'home' })
    expect(categoriaDaSalvare('  ', 'home', note)).toEqual({ category: null, categoryIcon: null })
    expect(categoriaDaSalvare('a'.repeat(60), null, note).category).toHaveLength(40)
  })
})

describe('ricerca e filtri', () => {
  const a = doc({ id: 'a', name: 'Polizza viaggio', category: 'Assicurazione' })
  const b = doc({ id: 'b', name: 'Foto', path: 't/doc/passaporto.jpg', mime: 'image/jpeg', visibility: 'private' })
  const c = doc({ id: 'c', name: 'Ricetta', category: 'Salute', visibility: 'selected', ownerId: 'altro' })
  const ids = (f: object) => filtraDocumenti([a, b, c], { ...FILTRI_DOCUMENTI_VUOTI, ...f }, 'io').map((d) => d.id).join('')
  it('cerca in nome, categoria e nome del file', () => {
    expect([ids({ q: 'polizza' }), ids({ q: 'assicur' }), ids({ q: 'PASSAPORTO' }), ids({ q: 'viaggio assicurazione' }), ids({ q: 'zzz' }), ids({})]).toEqual(['a', 'a', 'b', 'a', '', 'abc'])
  })
  it('filtra per categoria, visibilità, formato e chi l’ha caricato', () => {
    expect([ids({ categoria: 'Salute' }), ids({ categoria: '' }), ids({ vede: 'all' }), ids({ vede: 'private' }), ids({ formato: 'foto' }), ids({ formato: 'pdf' }), ids({ da: 'me' }), ids({ da: 'altri', formato: 'foto' })]).toEqual(['c', 'b', 'a', 'b', 'b', 'ac', 'ab', ''])
    expect(filtriDocumentiAttivi({ ...FILTRI_DOCUMENTI_VUOTI, q: 'x', categoria: 'Salute', vede: 'all', da: 'me' })).toBe(2)
  })
})
