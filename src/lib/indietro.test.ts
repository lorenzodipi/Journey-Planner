import { describe, expect, it } from 'vitest'
import { genitore } from './indietro'

describe('genitore', () => {
  it('senza sapere da dove si arriva sale alla madre della sezione', () => {
    expect(genitore('/giorni/d3')).toBe('/giorni')
    expect(genitore('/spese/bilancio')).toBe('/spese')
    expect(genitore('/spese/budget')).toBe('/spese')
    expect(genitore('/altro/trasporti?')).toBe('/altro')
    expect(genitore('/altro/account')).toBe('/altro')
    expect(genitore('/altro/account/amici')).toBe('/altro/account')
    expect(genitore('/altro/account/amici/cerca')).toBe('/altro/account/amici')
    expect(genitore('/altro/account/amici/cerca', '/altro/viaggiatori')).toBe('/altro/viaggiatori')
    expect(genitore('/viaggi')).toBe('/altro')
  })
  it('il Registro modifiche torna alle Impostazioni, non ad Altro', () => {
    expect(genitore('/altro/registro')).toBe('/altro/impostazioni')
    expect(genitore('/altro/registro', '/altro/impostazioni')).toBe('/altro/impostazioni')
    expect(genitore('/altro/registro', '/altro')).toBe('/altro')
  })
  it('una pagina aperta da un\'altra pagina dell\'app torna a quella', () => {
    expect(genitore('/spese/budget', '/altro')).toBe('/altro')
    expect(genitore('/spese/budget', '/spese')).toBe('/spese')
    expect(genitore('/altro/checklist', '/')).toBe('/')
    expect(genitore('/altro/prenotazioni', '/')).toBe('/')
    expect(genitore('/giorni/d3', '/')).toBe('/')
    expect(genitore('/giorni/d3', '/spese/dettaglio')).toBe('/spese/dettaglio')
    expect(genitore('/altro/alloggi', '/giorni/d2')).toBe('/giorni/d2')
    expect(genitore('/altro/alloggi', '/spese/dettaglio')).toBe('/spese/dettaglio')
    expect(genitore('/altro/account', '/viaggi')).toBe('/viaggi')
    expect(genitore('/altro/account', '/')).toBe('/')
    expect(genitore('/spese/bilancio', '/spese/dettaglio')).toBe('/spese/dettaglio')
  })
  it('la query e la barra finale non contano', () => {
    expect(genitore('/altro/checklist?nuova=1', '/?x=1')).toBe('/')
    expect(genitore('/altro/voli/', '/giorni/d1/')).toBe('/giorni/d1')
  })
  it('una partenza che non è una pagina dell\'app, o è la pagina stessa, si ignora', () => {
    expect(genitore('/altro/voli', '/chissà')).toBe('/altro')
    expect(genitore('/altro/voli', '/altro/voli')).toBe('/altro')
    expect(genitore('/giorni/d3', '/giorni/d3')).toBe('/giorni')
  })
  it('le schede principali non hanno madre, da qualunque pagina si arrivi', () => {
    for (const p of ['/', '/giorni', '/luoghi', '/spese', '/altro', '/luoghi?vista=mappa']) {
      expect(genitore(p)).toBeNull()
      expect(genitore(p, '/altro/voli')).toBeNull()
    }
  })
})
