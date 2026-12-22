import { describe, expect, it } from 'vitest'
import { discoDi, erroreAmici, giaNelViaggio, pulisciUsername } from './amici'

describe('amici', () => {
  it('lo username cercato si pulisce da spazi, maiuscole e @', () => {
    expect(pulisciUsername('  @Marta.Vola ')).toBe('marta.vola')
    expect(pulisciUsername('')).toBe('')
  })
  it('il colore di una persona è sempre lo stesso, tra 1 e 5', () => {
    for (const id of ['a', 'b7c1', '', '9f1e-22']) {
      expect(discoDi({ id })).toBe(discoDi({ id }))
      expect(discoDi({ id })).toBeGreaterThanOrEqual(1)
      expect(discoDi({ id })).toBeLessThanOrEqual(5)
    }
  })
  it('chi è già nel viaggio o ha un invito aperto non si sceglie', () => {
    const now = new Date('2026-12-22T10:00:00Z')
    const inv = (userId: string, status: string, expiresAt: string) => ({ id: userId, userId, status, createdAt: '', expiresAt })
    const trip = {
      travelers: [{ id: '1', name: 'A', color: '', userId: 'a' }],
      viewers: [{ userId: 'v' }],
      invites: [inv('i', 'inviato', '2026-12-25T00:00:00Z'), inv('s', 'inviato', '2026-12-20T00:00:00Z'), inv('r', 'rifiutato', '2026-12-25T00:00:00Z')],
    } as never
    expect(giaNelViaggio(trip, 'a', now)).toBe('dentro')
    expect(giaNelViaggio(trip, 'v', now)).toBe('dentro')
    expect(giaNelViaggio(trip, 'i', now)).toBe('inviato')
    // un invito scaduto o rifiutato si può rimandare
    expect(giaNelViaggio(trip, 's', now)).toBeNull()
    expect(giaNelViaggio(trip, 'r', now)).toBeNull()
    expect(giaNelViaggio(trip, 'z', now)).toBeNull()
  })
  it('gli errori del server diventano frasi, mai codici', () => {
    for (const c of ['username_preso', 'username_non_valido', 'troppe_ricerche', 'troppe_richieste', 'richiesta_rifiutata', 'richiesta_non_trovata', 'sei_tu', 'non_amico', 'gia_invitato', 'gia_collegato', 'non_permesso', 'nessuno_scelto']) {
      expect(erroreAmici({ message: c })).not.toContain('_')
    }
    expect(erroreAmici({ message: 'relation "x" does not exist' })).not.toContain('relation')
  })
})
