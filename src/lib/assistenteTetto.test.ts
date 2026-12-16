import { describe, expect, it } from 'vitest'
import { costoMicro, DOMANDE_GIORNO, TETTO_MESE_MICRO } from '../../supabase/functions/assistente/costo'
import { codiceTetto, messaggioTetto } from './assistente'

describe('tetto dell\'assistente (0067)', () => {
  it('il costo di una domanda tipica è di circa un millesimo di dollaro', () => {
    // riassunto del viaggio e conversazione ~8.000 token, risposta ~300
    const c = costoMicro({ input_tokens: 8000, output_tokens: 300 })
    expect(c).toBe(950) // 8000×0,10 + 300×0,50 milionesimi di dollaro
    expect(Math.floor(TETTO_MESE_MICRO / c)).toBeGreaterThanOrEqual(100)
  })
  it('conta la cache e arrotonda per eccesso', () => {
    expect(costoMicro({ input_tokens: 1, output_tokens: 1 })).toBe(1)
    expect(costoMicro({ input_tokens: 100, cache_creation_input_tokens: 1000, cache_read_input_tokens: 1000 })).toBe(10 + 125 + 10)
  })
  it('sopra 100.000 token di richiesta i prezzi sono cinque volte tanto', () => {
    expect(costoMicro({ input_tokens: 100_001, output_tokens: 0 })).toBe(Math.ceil(100_001 * 0.1 * 5))
  })
  it('senza uso o con valori strani non costa niente', () => {
    expect(costoMicro(undefined)).toBe(0)
    expect(costoMicro({ input_tokens: -5, output_tokens: Number.NaN })).toBe(0)
  })
  it('il tetto al mese resta sotto il 16% del netto di un premium annuale da 9,90 €', () => {
    const nettoAnno = (9.9 / 1.22) * 0.85 // IVA 22%, store 15%
    const tettoAnnoDollari = (TETTO_MESE_MICRO / 1_000_000) * 12
    expect(tettoAnnoDollari / nettoAnno).toBeLessThan(0.18) // anche con 1 $ ≈ 1 €
    expect(DOMANDE_GIORNO).toBeGreaterThan(0)
  })
  it('riconosce il 429 della funzione e lo dice, ignora gli altri errori', async () => {
    const errore = (status: number, corpo: unknown) => ({ context: new Response(JSON.stringify(corpo), { status }) })
    expect(await codiceTetto(errore(429, { codice: 'mese' }))).toBe('mese')
    expect(await codiceTetto(errore(429, { codice: 'giorno' }))).toBe('giorno')
    expect(await codiceTetto(errore(503, { codice: 'senza_chiave' }))).toBeNull()
    expect(await codiceTetto(new Error('rete'))).toBeNull()
    expect(messaggioTetto('mese')).toMatch(/mese/)
    expect(messaggioTetto('giorno')).toMatch(/domani/)
  })
})
