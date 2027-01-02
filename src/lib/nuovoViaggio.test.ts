import { describe, expect, it } from 'vitest'
import { cambiaFine, controllaTappe, dateDelViaggio, datiDelViaggio, incongruenza, nazioneDelTelefono, nomeProposto, nomeTappa, senzaCambio, valuteDaCambiare, type Nuovo, type Tappa } from './nuovoViaggio'
import { validateTrip } from './tripForm'
import { validaPaesi } from './paesi'

const T = (id: string, country: string, startDate: string, endDate: string): Tappa => ({ id, country, startDate, endDate })
const CJC = [T('a', 'CN', '2027-04-03', '2027-04-08'), T('b', 'JP', '2027-04-08', '2027-04-16'), T('c', 'CN', '2027-04-16', '2027-04-18')]
const nuovo = (x: Partial<Nuovo> = {}): Nuovo => ({ title: '', tappe: CJC, origin: 'IT', home: 'EUR', cambi: { CNY: '8', JPY: '160' }, budget: null, mezzo: 'transit', mezzoDaSalvare: false, soglia: 15, ...x })

describe('nuovo viaggio a passi', () => {
  it('le date del viaggio vengono dalle nazioni', () => {
    expect(dateDelViaggio(CJC)).toEqual({ startDate: '2027-04-03', endDate: '2027-04-18', giorni: 16 })
    expect(dateDelViaggio([T('a', 'CH', '2027-04-03', '2027-04-03')])?.giorni).toBe(1)
    expect(dateDelViaggio([T('a', 'CN', '', '')])).toBeNull()
  })
  it('un giorno in comune va bene, due no, e si propone la correzione', () => {
    expect(incongruenza(CJC)).toBeNull()
    expect(incongruenza([T('a', 'CN', '2027-04-03', '2027-04-10'), T('b', 'JP', '2027-04-08', '2027-04-18')])).toMatchObject({ tipo: 'sovrapposte', da: '2027-04-08', a: '2027-04-10', inizio: '2027-04-10' })
    // una dentro l'altra: nessuna correzione automatica
    expect(incongruenza([T('a', 'CN', '2027-04-03', '2027-04-18'), T('b', 'JP', '2027-04-05', '2027-04-07')])).toMatchObject({ tipo: 'sovrapposte', inizio: null })
  })
  it('i giorni senza nazione si segnalano; il giorno dopo non è un buco', () => {
    expect(incongruenza([T('a', 'CN', '2027-04-03', '2027-04-08'), T('b', 'JP', '2027-04-09', '2027-04-18')])).toBeNull()
    expect(incongruenza([T('b', 'JP', '2027-04-11', '2027-04-18'), T('a', 'CN', '2027-04-03', '2027-04-08')])).toMatchObject({ tipo: 'scoperti', da: '2027-04-09', a: '2027-04-10', inizio: '2027-04-08' })
  })
  it('spostando la fine, la nazione dopo la segue', () => {
    expect(cambiaFine(CJC, 'a', '2027-04-10')[1].startDate).toBe('2027-04-10')
    expect(cambiaFine(CJC, 'a', '2027-04-17')[1].startDate).toBe('2027-04-08')
  })
  it('controlla nazione e date', () => {
    expect(controllaTappe(CJC)).toBeNull()
    expect(controllaTappe([T('a', '', '', '')])?.campo).toBe('nazione')
    expect(controllaTappe([T('a', 'JP', '2027-04-18', '2027-04-03')])?.campo).toBe('al')
  })
  it('nomi: di nuovo, e quello proposto', () => {
    expect(CJC.map((_, i) => nomeTappa(CJC, i))).toEqual(['Cina', 'Giappone', 'Cina, di nuovo'])
    expect(nomeProposto(CJC)).toBe('Cina e Giappone')
    expect(nomeProposto(['TH', 'LA', 'VN', 'KH'].map((c) => T(c, c, '', '')))).toBe('Thailandia e altre 3 nazioni')
  })
  it('un cambio per valuta, niente per quella di casa', () => {
    expect(valuteDaCambiare(CJC, 'EUR')).toEqual([{ valuta: 'CNY', nazioni: ['Cina'] }, { valuta: 'JPY', nazioni: ['Giappone'] }])
    const FC = [T('a', 'FR', '', ''), T('b', 'CH', '', '')]
    expect(valuteDaCambiare(FC, 'EUR')).toEqual([{ valuta: 'CHF', nazioni: ['Svizzera'] }])
    expect(senzaCambio(FC, 'EUR')).toEqual(['Francia'])
  })
  it('salva tre nazioni in ordine, con la principale e i due cambi', () => {
    const d = datiDelViaggio(nuovo({ tappe: [CJC[2], CJC[0], CJC[1]] }))
    expect(d).toMatchObject({ destination: 'Giappone', localCurrency: 'JPY', timezone: 'Asia/Tokyo', startDate: '2027-04-03', endDate: '2027-04-18', originCountry: 'IT' })
    expect(d.countries?.map((c) => `${c.country} ${c.startDate}`)).toEqual(['CN 2027-04-03', 'JP 2027-04-08', 'CN 2027-04-16'])
    expect(datiDelViaggio(nuovo()).title).toBe('Cina e Giappone')
    expect(d.fxRate).toBeCloseTo(1 / 160)
    expect(d.fxRates).toEqual({ CNY: 1 / 8 })
    expect(validateTrip(d)).toBeNull()
    expect(validaPaesi(d.countries ?? [], d.startDate, d.endDate)).toBeNull()
  })
  it('se si torna nella nazione principale, la sua valuta non finisce tra le altre', () => {
    const d = datiDelViaggio(nuovo({ tappe: [T('a', 'CN', '2027-04-03', '2027-04-12'), T('b', 'JP', '2027-04-12', '2027-04-15'), T('c', 'CN', '2027-04-15', '2027-04-20')] }))
    expect(d.localCurrency).toBe('CNY')
    expect(Object.keys(d.fxRates ?? {})).toEqual(['JPY'])
  })
  it('propone da dove si parte dalla lingua del telefono', () => {
    expect(nazioneDelTelefono(['it', 'it-IT'])).toBe('IT')
    expect(nazioneDelTelefono(['en'])).toBe('')
  })
})
