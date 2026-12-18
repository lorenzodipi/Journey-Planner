import { describe, expect, it } from 'vitest'
import { controlliPassword, volteRubata } from './password'

describe('password', () => {
  it('almeno 8 caratteri e scritta due volte uguale', () => {
    expect(controlliPassword('corta', 'corta')).toEqual({ lunga: false, uguali: true })
    expect(controlliPassword('lunga-abbastanza', 'lunga-abbastanzA')).toEqual({ lunga: true, uguali: false })
    expect(controlliPassword('', '')).toEqual({ lunga: false, uguali: false })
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
