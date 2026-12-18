import { describe, expect, it } from 'vitest'
import { controlliPassword, volteRubata } from './password'

describe('password', () => {
  it('almeno 8 caratteri, maiuscola, minuscola, numero, simbolo e scritta due volte uguale', () => {
    expect(controlliPassword('corta', 'corta')).toMatchObject({ lunga: false, uguali: true, valida: false })
    expect(controlliPassword('Lunga-abbastanza1', 'Lunga-abbastanzA1')).toMatchObject({ valida: true, uguali: false })
    expect(controlliPassword('', '')).toMatchObject({ lunga: false, uguali: false, valida: false })
    expect(controlliPassword('senzamaiuscole1!', '')).toMatchObject({ maiuscola: false, minuscola: true, valida: false })
    expect(controlliPassword('SENZAMINUSCOLE1!', '')).toMatchObject({ minuscola: false, valida: false })
    expect(controlliPassword('SenzaNumeri!', '')).toMatchObject({ numero: false, valida: false })
    expect(controlliPassword('SenzaSimboli1', '')).toMatchObject({ speciale: false, valida: false })
    // lettere accentate e spazi non contano: il server conta solo A–Z, a–z, 0–9 e i suoi simboli
    expect(controlliPassword('ÀÈÌÒÙàèìòù 12', '')).toMatchObject({ maiuscola: false, minuscola: false, speciale: false })
    expect(controlliPassword('Aa1!' + 'x'.repeat(69), '')).toMatchObject({ nonTroppo: false, valida: false })
    expect(controlliPassword('Aa1!' + 'x'.repeat(68), '')).toMatchObject({ nonTroppo: true, valida: true })
  })
  it('manda solo i primi 5 caratteri dell’impronta e trova la password tra quelle rubate', async () => {
    // SHA-1 di «password» = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
    let chiesto = ''
    const finto = (async (url: string) => {
      chiesto = url
      return new Response('1E4C9B93F3F0682250B6CF8331B7EE68FD8:9545824\r\n0000000000000000000000000000000000A:0')
    }) as unknown as typeof fetch
    expect(await volteRubata('password', finto)).toBe(9545824)
    expect(chiesto).toBe('https://api.pwnedpasswords.com/range/5BAA6')
    expect(await volteRubata('un’altra frase lunga e mai vista', finto)).toBe(0)
  })
  it('se il servizio non risponde non blocca nessuno', async () => {
    const giu = (async () => new Response('', { status: 503 })) as unknown as typeof fetch
    expect(await volteRubata('password', giu)).toBeNull()
  })
})
