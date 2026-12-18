import { describe, expect, it } from 'vitest'
import { erroreEmail, erroreUsername, normalizzaUsername } from './accesso'

describe('erroreEmail', () => {
  it('accetta indirizzi normali e il vuoto', () => {
    expect(erroreEmail('')).toBeNull()
    expect(erroreEmail(' nome@esempio.it ')).toBeNull()
  })
  it('spiega cosa manca', () => {
    expect(erroreEmail('nome')).toMatch(/Manca la chiocciola/)
    expect(erroreEmail('nome@')).toMatch(/dopo la chiocciola/)
    expect(erroreEmail('nome@esempio')).toMatch(/dopo la chiocciola/)
    expect(erroreEmail('@esempio.it')).toMatch(/prima della chiocciola/)
    expect(erroreEmail('a b@esempio.it')).toMatch(/non è scritto bene/)
  })
})

describe('erroreUsername', () => {
  it('accetta uno username valido e ignora maiuscole e spazi ai bordi', () => {
    expect(erroreUsername('  Mario.Rossi_9 ')).toBeNull()
    expect(normalizzaUsername('  Mario.Rossi_9 ')).toBe('mario.rossi_9')
  })
  it('vuoto: nessun messaggio (lo dice il pulsante disattivato)', () => {
    expect(erroreUsername('')).toBeNull()
  })
  it('rifiuta troppo corto, troppo lungo, accenti, spazi e bordi con simboli', () => {
    expect(erroreUsername('ab')).not.toBeNull()
    expect(erroreUsername('a'.repeat(21))).not.toBeNull()
    expect(erroreUsername('perché')).not.toBeNull()
    expect(erroreUsername('due parole')).not.toBeNull()
    expect(erroreUsername('.mario')).not.toBeNull()
    expect(erroreUsername('mario-')).not.toBeNull()
  })
})
