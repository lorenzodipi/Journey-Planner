import { describe, expect, it } from 'vitest'
import { esitoConferma, paginaPubblicaDa } from './legale'

describe('pagine pubbliche', () => {
  it('riconosce /privacy, /termini e /email-confermata sul sito, anche sotto un percorso', () => {
    expect(paginaPubblicaDa('/privacy')).toBe('privacy')
    expect(paginaPubblicaDa('/termini/')).toBe('termini')
    expect(paginaPubblicaDa('/Journey-Planner/privacy', '/Journey-Planner/')).toBe('privacy')
    expect(paginaPubblicaDa('/email-confermata')).toBe('email-confermata')
    expect(paginaPubblicaDa('/')).toBeNull()
    expect(paginaPubblicaDa('/index.html')).toBeNull()
  })
  it('il link di conferma scaduto o già usato arriva con #error', () => {
    expect(esitoConferma('#access_token=x&type=signup', '')).toBe('ok')
    expect(esitoConferma('#error=access_denied&error_code=otp_expired', '')).toBe('scaduto')
    expect(esitoConferma('', '?code=abc')).toBe('ok')
  })
})
