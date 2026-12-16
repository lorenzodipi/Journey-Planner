import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// public/_headers (Cloudflare): la CSP permette lo script del tema in index.html solo con la sua impronta.
const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8')
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')

describe('header di sicurezza del sito', () => {
  it('ogni script scritto dentro index.html ha la sua impronta nella CSP', () => {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
    expect(inline.length).toBeGreaterThan(0)
    for (const s of inline) {
      const impronta = createHash('sha256').update(s).digest('base64')
      expect(headers, 'impronta dello script del tema da aggiornare in public/_headers').toContain(`'sha256-${impronta}'`)
    }
  })
  it('ci sono gli header di base e la pagina non si apre dentro altri siti', () => {
    for (const h of ['Strict-Transport-Security', 'X-Content-Type-Options: nosniff', 'X-Frame-Options: DENY', 'Referrer-Policy', 'Permissions-Policy']) expect(headers).toContain(h)
    expect(headers).toMatch(/frame-ancestors 'none'/)
    expect(headers).toMatch(/object-src 'none'/)
  })
  it('nessuna riga supera il limite di Cloudflare (2000 caratteri)', () => {
    for (const r of headers.split('\n')) expect(r.length).toBeLessThan(2000)
  })
})
