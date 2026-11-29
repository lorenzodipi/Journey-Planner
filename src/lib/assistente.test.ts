import { beforeAll, describe, expect, it, vi } from 'vitest'
import { demoTrip } from '../demo/demoTrip'
import { _impostaAttesaProva, blocchi, chiedi, contestoViaggio, rispostaDiProva } from './assistente'

vi.mock('./supabase', () => ({ supabase: null }))

beforeAll(() => _impostaAttesaProva(0))

describe('contestoViaggio', () => {
  it('riassume date, giorni con le tappe e alloggi', () => {
    const c = contestoViaggio(demoTrip, '2026-11-23', { soldi: true })
    expect(c).toContain('Dal 2026-11-22 al 2026-11-26')
    expect(c).toContain('(giorno 2 di')
    expect(c).toContain('Giorno 2, 2026-11-23')
    expect(c).toContain('Hotel Asakusa')
    expect(c).toContain('Speso finora')
  })
  it('a chi segue soltanto il viaggio non manda i soldi', () => {
    expect(contestoViaggio(demoTrip, '2026-11-23', { soldi: false })).not.toContain('Speso finora')
  })
  it('dice se oggi è prima della partenza', () => {
    expect(contestoViaggio(demoTrip, '2026-11-01', { soldi: false })).toContain('prima della partenza')
  })
})

describe('rispostaDiProva', () => {
  it('dà il programma di domani', () => {
    const r = rispostaDiProva('Cosa facciamo domani?', demoTrip, '2026-11-22', { soldi: true })
    expect(r).toMatch(/programma/)
    expect(r.split('\n').filter((x) => x.startsWith('- ')).length).toBeGreaterThan(0)
  })
  it('dice dove si dorme stanotte', () => {
    expect(rispostaDiProva('Dove dormiamo stanotte?', demoTrip, '2026-11-23', { soldi: true })).toContain('Hotel Asakusa')
  })
  it('non parla di soldi a chi segue soltanto', () => {
    expect(rispostaDiProva('Quanto abbiamo speso finora?', demoTrip, '2026-11-23', { soldi: false })).toMatch(/non sono visibili/)
    expect(rispostaDiProva('Quanto abbiamo speso finora?', demoTrip, '2026-11-23', { soldi: true })).toMatch(/Finora avete speso/)
  })
  it('per il resto spiega che è in prova', () => {
    expect(rispostaDiProva('Che tempo fa a Kyoto?', demoTrip, '2026-11-23', { soldi: true })).toMatch(/modalità prova/)
  })
})

describe('chiedi', () => {
  it('senza Supabase risponde in modalità prova', async () => {
    const r = await chiedi([{ ruolo: 'utente', testo: 'Dove dormiamo stanotte?' }], demoTrip, '2026-11-23', { soldi: true })
    expect(r.prova).toBe(true)
    expect(r.testo).toContain('Hotel Asakusa')
  })
})

describe('blocchi', () => {
  it('separa paragrafi ed elenchi', () => {
    expect(blocchi('Ecco:\n- uno\n• due\n\nFine')).toEqual([
      { tipo: 'p', testo: 'Ecco:' },
      { tipo: 'ul', voci: ['uno', 'due'] },
      { tipo: 'p', testo: 'Fine' },
    ])
  })
})
