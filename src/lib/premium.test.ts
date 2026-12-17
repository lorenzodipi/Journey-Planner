import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('./supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }))
vi.mock('./auth', () => ({ useAuth: () => ({ session: null }) }))

describe('premium', () => {
  beforeEach(() => {
    vi.resetModules()
    rpc.mockReset()
  })

  it('il server dice sì: premium', async () => {
    rpc.mockResolvedValue({ data: true, error: null })
    const { leggiPremium } = await import('./premium')
    expect(await leggiPremium('a')).toBe(true)
    expect(rpc).toHaveBeenCalledWith('sono_premium')
  })

  it('il server dice no, un errore (anche prima della migrazione) o la rete che cade: niente premium', async () => {
    const { leggiPremium } = await import('./premium')
    rpc.mockResolvedValueOnce({ data: false, error: null })
    expect(await leggiPremium('b')).toBe(false)
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'function sono_premium() does not exist' } })
    expect(await leggiPremium('c')).toBe(false)
    rpc.mockRejectedValueOnce(new Error('rete'))
    expect(await leggiPremium('d')).toBe(false)
  })

  it('senza accesso non chiede niente al server', async () => {
    const { leggiPremium } = await import('./premium')
    expect(await leggiPremium(undefined)).toBe(false)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('chiede una volta sola per persona', async () => {
    rpc.mockResolvedValue({ data: true, error: null })
    const { leggiPremium } = await import('./premium')
    await leggiPremium('e')
    await leggiPremium('e')
    expect(rpc).toHaveBeenCalledTimes(1)
  })
})
