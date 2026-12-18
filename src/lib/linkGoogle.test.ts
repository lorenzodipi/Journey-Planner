import { linkMapsDaPlaceId, mapsLinkFor } from './mapsUrl'
import { describe, expect, it } from 'vitest'
import { estraiLinkMaps, placeIdDalLink, sembraLinkMaps } from './google'
import { leggi } from '../../supabase/functions/google/link'

const LUNGO =
  'https://www.google.com/maps/place/Past%C3%A9is+de+Bel%C3%A9m/@38.6975105,-9.2032276,17z/data=!3m1!4b1!4m6!3m5!1s0xd1ecb452efd715b:0xffeff6c6b46d9665!8m2!3d38.6975105!4d-9.2032276!16s%2Fg%2F1q5bm9555?entry=ttu&g_ep=EgoyMDI2MTIxNS4wIKXMDSoASAFQAw%3D%3D'

describe('lettura dei link di Google Maps (funzione google)', () => {
  it('link lungo da computer: nome e coordinate esatte dal link', () => {
    expect(leggi(LUNGO)).toEqual({ nome: 'Pastéis de Belém', lat: 38.6975105, lng: -9.2032276, placeId: null })
  })
  it('link fatto dall’app (solo place_id): nessun nome inventato, l’id si legge', () => {
    expect(leggi('https://www.google.com/maps/place/?q=place_id:ChIJabc_123-xyz')).toEqual({ nome: '', lat: null, lng: null, placeId: 'ChIJabc_123-xyz' })
  })
  it('link di ricerca con il nome nel percorso', () => {
    expect(leggi('https://www.google.com/maps/search/ramen+kyoto/@35.0116,135.7681,14z/data=!3m1!4b1')).toEqual({ nome: 'ramen kyoto', lat: 35.0116, lng: 135.7681, placeId: null })
  })
  it('link con q (nome, indirizzo) e con query + query_place_id', () => {
    expect(leggi('https://www.google.com/maps?q=Fushimi+Inari,+Kyoto&hl=it').nome).toBe('Fushimi Inari')
    expect(leggi('https://www.google.com/maps/search/?api=1&query=Kotoku-in&query_place_id=ChIJxyz')).toEqual({ nome: 'Kotoku-in', lat: null, lng: null, placeId: 'ChIJxyz' })
  })
  it('coordinate al posto del nome: nessun nome', () => {
    expect(leggi('https://www.google.com/maps/place/38.6975105,-9.2032276/@38.6975105,-9.2032276,17z').nome).toBe('')
    expect(leggi('https://www.google.com/maps?q=35.01,135.76').nome).toBe('')
  })
})

describe('il link dentro il testo del campo', () => {
  it('un link solo resta com’è', () => {
    expect(estraiLinkMaps(`  ${LUNGO}  `)).toBe(LUNGO)
    expect(estraiLinkMaps('https://maps.app.goo.gl/abc123')).toBe('https://maps.app.goo.gl/abc123')
  })
  it('incollato sopra un altro (in modifica) conta l’ultimo', () => {
    expect(estraiLinkMaps(`https://www.google.com/maps/${LUNGO}`)).toBe(LUNGO)
    expect(estraiLinkMaps('https://maps.app.goo.gl/vecchiohttps://maps.app.goo.gl/nuovo')).toBe('https://maps.app.goo.gl/nuovo')
  })
  it('come lo manda «Condividi»: nome del luogo e poi il link', () => {
    expect(estraiLinkMaps('Pastéis de Belém\nhttps://maps.app.goo.gl/abc123')).toBe('https://maps.app.goo.gl/abc123')
  })
  it('se non c’è un link di Maps lascia il testo (e il campo dirà che non lo è)', () => {
    expect(estraiLinkMaps('https://example.com/x')).toBe('https://example.com/x')
    expect(sembraLinkMaps(estraiLinkMaps('ciao'))).toBe(false)
  })
  it('l’id del luogo dal link fatto dall’app', () => {
    expect(placeIdDalLink('https://www.google.com/maps/place/?q=place_id:ChIJabc')).toBe('ChIJabc')
    expect(placeIdDalLink(linkMapsDaPlaceId('ChIJabc_1-x', 35.6586, 139.7454))).toBe('ChIJabc_1-x')
    expect(placeIdDalLink('https://www.google.com/maps/search/?api=1&query=Kotoku-in&query_place_id=ChIJxyz')).toBeNull()
    expect(placeIdDalLink(LUNGO)).toBeNull()
  })
})

describe('link per aprire il luogo in Maps', () => {
  it('il link nuovo ha query e query_place_id', () => {
    expect(linkMapsDaPlaceId('ChIJabc', 35.5, 139.5)).toBe('https://www.google.com/maps/search/?api=1&query=35.5%2C139.5&query_place_id=ChIJabc')
  })
  it('un link vecchio salvato (q=place_id:) si riscrive al volo', () => {
    const l = mapsLinkFor({ mapsUrl: 'https://www.google.com/maps/place/?q=place_id:ChIJabc', lat: 35.5, lng: 139.5, name: 'X' })
    expect(l).toContain('query_place_id=ChIJabc')
    expect(l).not.toContain('q=place_id:')
  })
  it('un altro link salvato resta com’è', () => {
    expect(mapsLinkFor({ mapsUrl: 'https://maps.app.goo.gl/abc', lat: null, lng: null, name: 'X' })).toBe('https://maps.app.goo.gl/abc')
  })
})
