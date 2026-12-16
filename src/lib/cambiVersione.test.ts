import { describe, expect, it } from 'vitest'
import { versioniCambi } from './moneyApi'

describe('ripiego dei cambi (currency-api)', () => {
  it('usa le pubblicazioni datate di ieri e dell\'altro ieri, mai @latest', () => {
    expect(versioniCambi(new Date('2026-12-16T08:00:00Z'))).toEqual(['2026-12-15', '2026-12-14'])
    expect(versioniCambi(new Date('2027-01-01T00:30:00Z'))).toEqual(['2026-12-31', '2026-12-30'])
  })
})
