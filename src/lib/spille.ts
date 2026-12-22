// Spille del profilo (#45): si calcolano dai dati dei viaggi conclusi, senza tabelle. Un viaggio conta il giorno dopo
// la sua fine: per questo le spille «si aggiornano» a fine viaggio. Non contano i viaggi in cui si è solo visualizzatori.
// Le spille con tre soglie hanno i livelli bronzo, argento e oro; quelle da prendere una volta sola sono subito d'oro.
// Le segrete si vedono come «???» finché non si prendono. Disegni in `src/faraway/spilleDisegni.ts`.
import type { DayItem, Trip } from '../types'
import { t as tt } from '../i18n'
import { dateAddDays, daysBetween } from './dates'
import { iconaDalNome, type PinIcon } from './categoryIcon'
import { paesiVisitati } from './profilo'
import { differenzaFusoOre } from './dopoViaggio'
import { riassunto, tutteLeSpese } from './spese'
import { involvesTraveler } from './budget'
import { budgetDi, budgetTotale } from './budgetPersona'

export type GruppoSpille = 'esplora' | 'luoghi' | 'cibo' | 'mezzi' | 'ordine' | 'tempo'

export const GRUPPI_SPILLE: { id: GruppoSpille; nome: string }[] = [
  { id: 'esplora', nome: tt('Esplorazione') },
  { id: 'luoghi', nome: tt('Luoghi') },
  { id: 'cibo', nome: tt('Cibo') },
  { id: 'mezzi', nome: tt('Mezzi') },
  { id: 'ordine', nome: tt('Organizzazione') },
  { id: 'tempo', nome: tt('Tempo e compagnia') },
]

/** Misure calcolate dai viaggi conclusi: una per spilla. */
export interface Misure {
  paesi: number
  luoghi: number
  citta: number
  fedelissimo: number
  viaggi: number
  alloggi: number
  icone: Partial<Record<PinIcon, number>>
  cibo: number
  treni: number
  voli: number
  jetlag: number
  piedi: number
  traghetti: number
  pianificatore: number
  perfetta: number
  maratoneta: number
  testardo: number
  conti: number
  spese: number
  salvadanaio: number
  valute: number
  documenti: number
  valigia: number
  compagnia: number
  capogruppo: number
  mattiniero: number
  nottambulo: number
  nomade: number
  lampo: number
  stagioni: number
  capodanno: number
}

interface DefSpilla {
  id: string
  gruppo: GruppoSpille
  titolo: string
  /** soglie di bronzo, argento e oro; assenti = una volta sola (`regola` dice cosa serve) */
  soglie?: [number, number, number]
  /** «{soglie} paesi» */
  unita?: string
  regola?: string
  segreta?: boolean
  misura: (m: Misure) => number
}

const ic = (icona: PinIcon) => (m: Misure) => m.icone[icona] ?? 0

export const SPILLE: DefSpilla[] = [
  { id: 'curioso', gruppo: 'esplora', titolo: tt('Curioso'), soglie: [3, 5, 7], unita: tt('{soglie} paesi'), misura: (m) => m.paesi },
  { id: 'giramondo', gruppo: 'esplora', titolo: tt('Giramondo'), soglie: [10, 20, 30], unita: tt('{soglie} paesi'), misura: (m) => m.paesi },
  { id: 'esploratore', gruppo: 'esplora', titolo: tt('Esploratore'), soglie: [50, 100, 150], unita: tt('{soglie} luoghi visitati'), misura: (m) => m.luoghi },
  { id: 'collezionista', gruppo: 'esplora', titolo: tt('Collezionista'), soglie: [200, 350, 500], unita: tt('{soglie} luoghi visitati'), misura: (m) => m.luoghi },
  { id: 'cittadino', gruppo: 'esplora', titolo: tt('Cittadino del mondo'), soglie: [10, 25, 50], unita: tt('{soglie} città'), misura: (m) => m.citta },
  { id: 'fedelissimo', gruppo: 'esplora', titolo: tt('Fedelissimo'), regola: tt('Tornare in un paese già visto'), misura: (m) => m.fedelissimo },
  { id: 'siparte', gruppo: 'esplora', titolo: tt('Si parte!'), regola: tt('Il primo viaggio concluso'), misura: (m) => m.viaggi },
  { id: 'passaporto', gruppo: 'esplora', titolo: tt('Passaporto'), soglie: [5, 10, 20], unita: tt('{soglie} viaggi conclusi'), misura: (m) => m.viaggi },
  { id: 'chiavi', gruppo: 'esplora', titolo: tt('Mazzo di chiavi'), soglie: [10, 25, 50], unita: tt('{soglie} alloggi diversi'), misura: (m) => m.alloggi },

  { id: 'pellegrino', gruppo: 'luoghi', titolo: tt('Pellegrino'), soglie: [10, 30, 60], unita: tt('{soglie} templi o santuari'), misura: ic('temple') },
  { id: 'museo', gruppo: 'luoghi', titolo: tt('Topo da museo'), soglie: [5, 15, 30], unita: tt('{soglie} musei'), misura: ic('museum') },
  { id: 'onsen', gruppo: 'luoghi', titolo: tt('Acqua calda'), soglie: [3, 10, 20], unita: tt('{soglie} onsen o terme'), misura: ic('spa') },
  { id: 'vedetta', gruppo: 'luoghi', titolo: tt('Vedetta'), soglie: [5, 15, 30], unita: tt('{soglie} panorami'), misura: ic('viewpoint') },
  { id: 'verde', gruppo: 'luoghi', titolo: tt('Nel verde'), soglie: [10, 25, 50], unita: tt('{soglie} parchi o luoghi nella natura'), misura: ic('nature') },
  { id: 'castellano', gruppo: 'luoghi', titolo: tt('Castellano'), soglie: [3, 8, 15], unita: tt('{soglie} castelli'), misura: ic('castle') },
  { id: 'flaneur', gruppo: 'luoghi', titolo: tt('Flâneur'), soglie: [10, 25, 50], unita: tt('{soglie} quartieri'), misura: ic('district') },
  { id: 'shopping', gruppo: 'luoghi', titolo: tt('Mani piene'), soglie: [10, 25, 50], unita: tt('{soglie} negozi'), misura: ic('shopping') },
  { id: 'mercato', gruppo: 'luoghi', titolo: tt('Al mercato'), soglie: [5, 15, 30], unita: tt('{soglie} mercati o alimentari'), misura: ic('grocery') },
  { id: 'lunapark', gruppo: 'luoghi', titolo: tt('Luna park'), soglie: [5, 15, 30], unita: tt('{soglie} luoghi di svago'), misura: ic('fun') },

  { id: 'buongustaio', gruppo: 'cibo', titolo: tt('Buongustaio'), soglie: [20, 50, 100], unita: tt('{soglie} luoghi o tappe di cibo'), misura: (m) => m.cibo },
  { id: 'gourmet', gruppo: 'cibo', titolo: tt('Gran gourmet'), soglie: [150, 250, 400], unita: tt('{soglie} luoghi o tappe di cibo'), misura: (m) => m.cibo },
  { id: 'caffe', gruppo: 'cibo', titolo: tt('Caffeinomane'), soglie: [15, 40, 80], unita: tt('{soglie} caffè, bar o pasticcerie'), misura: ic('cafe') },

  { id: 'pendolare', gruppo: 'mezzi', titolo: tt('Pendolare'), soglie: [20, 50, 100], unita: tt('{soglie} tratti in treno o metro'), misura: (m) => m.treni },
  { id: 'flyer', gruppo: 'mezzi', titolo: tt('Frequent flyer'), soglie: [10, 25, 50], unita: tt('{soglie} voli'), misura: (m) => m.voli },
  { id: 'jetlag', gruppo: 'mezzi', titolo: tt('Jet lag'), regola: tt('Un volo con 6 ore di fuso'), misura: (m) => m.jetlag },
  { id: 'piedi', gruppo: 'mezzi', titolo: tt('Passo dopo passo'), soglie: [30, 100, 250], unita: tt('{soglie} tratti a piedi'), misura: (m) => m.piedi },
  { id: 'marinaio', gruppo: 'mezzi', titolo: tt('Marinaio'), regola: tt('Una traversata in traghetto'), misura: (m) => m.traghetti },

  { id: 'pianificatore', gruppo: 'ordine', titolo: tt('Pianificatore'), regola: tt('Il 70% dei giorni con 3 tappe'), misura: (m) => m.pianificatore },
  { id: 'perfetta', gruppo: 'ordine', titolo: tt('Giornata perfetta'), regola: tt('Un giorno con tutte le tappe fatte'), misura: (m) => m.perfetta },
  { id: 'maratoneta', gruppo: 'ordine', titolo: tt('Maratoneta'), regola: tt('Un giorno con 10 tappe fatte'), misura: (m) => m.maratoneta },
  { id: 'testardo', gruppo: 'ordine', titolo: tt('Testardo'), regola: tt('5 tappe rimandate e poi fatte'), segreta: true, misura: (m) => (m.testardo >= 5 ? 1 : 0) },
  { id: 'conti', gruppo: 'ordine', titolo: tt('Conti in ordine'), regola: tt('Un viaggio chiuso senza debiti'), misura: (m) => m.conti },
  { id: 'contabile', gruppo: 'ordine', titolo: tt('Contabile'), soglie: [50, 150, 300], unita: tt('{soglie} spese tue'), misura: (m) => m.spese },
  { id: 'salvadanaio', gruppo: 'ordine', titolo: tt('Salvadanaio'), regola: tt('Un viaggio chiuso nel budget'), misura: (m) => m.salvadanaio },
  { id: 'cambiavalute', gruppo: 'ordine', titolo: tt('Cambiavalute'), soglie: [3, 5, 10], unita: tt('{soglie} valute diverse'), misura: (m) => m.valute },
  { id: 'archivista', gruppo: 'ordine', titolo: tt('Archivista'), soglie: [10, 25, 50], unita: tt('{soglie} documenti'), misura: (m) => m.documenti },
  { id: 'valigia', gruppo: 'ordine', titolo: tt('Valigia pronta'), regola: tt('Una checklist completata'), misura: (m) => m.valigia },

  { id: 'compagnia', gruppo: 'tempo', titolo: tt('In compagnia'), regola: tt('Un viaggio in 3 o più'), misura: (m) => m.compagnia },
  { id: 'capogruppo', gruppo: 'tempo', titolo: tt('Capogruppo'), soglie: [3, 5, 10], unita: tt('{soglie} viaggi creati con altri'), misura: (m) => m.capogruppo },
  { id: 'mattiniero', gruppo: 'tempo', titolo: tt('Mattiniero'), regola: tt('Una tappa fatta prima delle 6'), segreta: true, misura: (m) => m.mattiniero },
  { id: 'nottambulo', gruppo: 'tempo', titolo: tt('Nottambulo'), regola: tt('Una tappa fatta dopo le 23'), segreta: true, misura: (m) => m.nottambulo },
  { id: 'nomade', gruppo: 'tempo', titolo: tt('Nomade'), regola: tt('Un viaggio di 14 giorni o più'), misura: (m) => m.nomade },
  { id: 'lampo', gruppo: 'tempo', titolo: tt('Lampo'), regola: tt('Un viaggio di 3 giorni o meno'), misura: (m) => m.lampo },
  { id: 'stagioni', gruppo: 'tempo', titolo: tt('Quattro stagioni'), regola: tt('Viaggi in tutte le stagioni'), misura: (m) => (m.stagioni >= 4 ? 1 : 0) },
  { id: 'capodanno', gruppo: 'tempo', titolo: tt('Capodanno'), regola: tt('In viaggio il 1° gennaio'), segreta: true, misura: (m) => m.capodanno },
]

// ---------- misure ----------

const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase()
const fatta = (i: Pick<DayItem, 'status' | 'done'>) => (i.status ?? (i.done ? 'done' : 'todo')) === 'done'
const attiva = (i: Pick<DayItem, 'status'>) => i.status !== 'cancelled' && i.status !== 'skipped'
/** Tappe vere: non trasporti, voli o note. */
const tappa = (i: Pick<DayItem, 'kind'>) => i.kind !== 'transport' && i.kind !== 'flight' && i.kind !== 'note'

/** Icona di una categoria del viaggio: quella scelta a mano o quella dedotta dal nome (come sulla mappa). */
function iconaIn(trip: Trip, label: string | undefined): PinIcon {
  const l = norm(label)
  if (!l) return 'pin'
  const c = [...trip.categories, ...trip.expenseCategories].find((x) => norm(x.label) === l && x.icon)
  return (c?.icon as PinIcon | undefined) ?? iconaDalNome(label)
}

/** Stagione del mese (0 inverno … 3 autunno); sotto l'equatore le stagioni sono invertite. */
function stagione(ymd: string, lat: number): number {
  const m = Number(ymd.slice(5, 7))
  const nord = m === 12 || m <= 2 ? 0 : m <= 5 ? 1 : m <= 8 ? 2 : 3
  return lat < 0 ? (nord + 2) % 4 : nord
}

/** Viaggi che contano: conclusi prima di `oggi` e non da visualizzatore. */
export function viaggiConclusi(trips: readonly Trip[], oggi: string): Trip[] {
  return trips.filter((t) => t.endDate && t.endDate < oggi && t.myRole !== 'viewer').sort((a, b) => a.startDate.localeCompare(b.startDate))
}

export function misure(trips: readonly Trip[], oggi: string, uid?: string): Misure {
  const viaggi = viaggiConclusi(trips, oggi)
  const m: Misure = {
    paesi: paesiVisitati(viaggi).length, luoghi: 0, citta: 0, fedelissimo: 0, viaggi: viaggi.length, alloggi: 0, icone: {}, cibo: 0, treni: 0, voli: 0,
    jetlag: 0, piedi: 0, traghetti: 0, pianificatore: 0, perfetta: 0, maratoneta: 0, testardo: 0, conti: 0, spese: 0, salvadanaio: 0, valute: 0,
    documenti: 0, valigia: 0, compagnia: 0, capogruppo: 0, mattiniero: 0, nottambulo: 0, nomade: 0, lampo: 0, stagioni: 0, capodanno: 0,
  }
  const citta = new Set<string>()
  const alloggi = new Set<string>()
  const valute = new Set<string>()
  const stagioni = new Set<number>()
  const paesiPrima = new Set<string>()
  const conta = (i: PinIcon) => (m.icone[i] = (m.icone[i] ?? 0) + 1)

  for (const trip of viaggi) {
    const me = trip.myTravelerId ?? (trip.travelers.length === 1 || !uid ? trip.travelers[0]?.id : undefined)
    const items = trip.days.flatMap((d) => d.items)

    // paesi già visti in un viaggio precedente
    const paesi = paesiVisitati([trip])
    if (paesi.some((p) => paesiPrima.has(p))) m.fedelissimo = 1
    paesi.forEach((p) => paesiPrima.add(p))

    // luoghi visitati: stato «visitato» o una tappa fatta che ci porta
    const visitati = new Set(trip.places.filter((p) => p.status === 'done').map((p) => p.id))
    for (const i of items) if (i.placeId && fatta(i)) visitati.add(i.placeId)
    m.luoghi += visitati.size
    for (const p of trip.places) {
      if (!visitati.has(p.id)) continue
      const icona = iconaIn(trip, p.category)
      conta(icona)
      if (icona === 'food' || icona === 'cafe') m.cibo++
    }
    // tappe fatte senza luogo: contano con la loro categoria (un pasto è cibo)
    for (const i of items) {
      if (i.placeId || !fatta(i) || !tappa(i)) continue
      const icona = i.kind === 'meal' ? 'food' : iconaIn(trip, trip.categories.find((c) => c.id === i.categoryId)?.label)
      if (icona === 'pin') continue
      conta(icona)
      if (icona === 'food' || icona === 'cafe') m.cibo++
    }

    for (const d of trip.days) if (d.city?.trim() && d.date < oggi) citta.add(norm(d.city))
    for (const s of trip.stays) if (s.name.trim() && s.checkIn < oggi) alloggi.add(`${norm(s.name)}|${norm(s.city)}`)

    // mezzi
    for (const t of trip.transports) {
      if (t.mode === 'train' || t.mode === 'metro') m.treni++
      if (t.mode === 'ferry') m.traghetti++
    }
    for (const d of trip.days) {
      d.items.forEach((i, k) => {
        if (k === 0 || !fatta(i) || !tappa(i)) return
        const mezzo = i.arriveMode ?? (trip.moveMode === 'walk' ? 'walk' : undefined)
        if (mezzo === 'walk') m.piedi++
        if (mezzo === 'train' || mezzo === 'metro') m.treni++
      })
    }
    for (const f of trip.flights)
      for (const l of f.legs) {
        m.voli++
        if (l.fromTz && l.toTz && Math.abs(differenzaFusoOre(l.toTz, l.fromTz, l.departAt.slice(0, 10))) >= 6) m.jetlag = 1
      }

    // giorni
    const giorniPieni = trip.days.filter((d) => d.items.filter((i) => tappa(i) && attiva(i)).length >= 3).length
    if (trip.days.length >= 3 && giorniPieni / trip.days.length >= 0.7) m.pianificatore = 1
    for (const d of trip.days) {
      const tappe = d.items.filter(tappa)
      if (tappe.length >= 4 && tappe.every(fatta)) m.perfetta = 1
      if (tappe.filter(fatta).length >= 10) m.maratoneta = 1
    }
    for (const i of items) {
      if (!fatta(i)) continue
      if (i.postponedFromDayId) m.testardo++
      if (i.time && i.time < '06:00') m.mattiniero = 1
      if (i.time && i.time >= '23:00') m.nottambulo = 1
    }

    // soldi (il visualizzatore è già escluso)
    if (me) {
      const r = riassunto(trip, me)
      if (trip.travelers.length > 1 && r.spese.length > 0 && !r.summary.transfers.some((x) => x.from === me || x.to === me)) m.conti = 1
      m.spese += tutteLeSpese(trip).filter((e) => involvesTraveler(e, me)).length
      const mio = trip.travelers.length > 1 ? budgetDi(trip, me) : undefined
      const limite = mio ?? budgetTotale(trip).importo
      const speso = mio !== undefined ? (r.summary.spentBy.find((s) => s.travelerId === me)?.amount ?? 0) : r.speso
      if (limite && speso > 0 && speso <= limite) m.salvadanaio = 1
      const lista = trip.checklist.filter((c) => !c.travelerId || c.travelerId === me)
      if (lista.length >= 5 && lista.every((c) => c.done)) m.valigia = 1
    }
    if (trip.localCurrency) valute.add(trip.localCurrency.toUpperCase())
    for (const c of trip.countries ?? []) if (c.currency) valute.add(c.currency.toUpperCase())
    m.documenti += (trip.documents ?? []).filter((d) => !uid || d.ownerId === uid).length

    // durata, persone, date
    const giorni = daysBetween(trip.startDate, trip.endDate) + 1
    if (giorni >= 14) m.nomade = 1
    if (giorni <= 3) m.lampo = 1
    if (trip.travelers.length >= 3) m.compagnia = 1
    if (trip.myRole === 'owner' && trip.travelers.length >= 2) m.capogruppo++
    stagioni.add(stagione(trip.startDate, trip.center?.lat ?? 0))
    for (let y = Number(trip.startDate.slice(0, 4)) + 1; y <= Number(trip.endDate.slice(0, 4)); y++) m.capodanno = 1
    if (trip.startDate.slice(5) === '01-01') m.capodanno = 1
  }
  m.citta = citta.size
  m.alloggi = alloggi.size
  m.valute = valute.size
  m.stagioni = stagioni.size
  return m
}

// ---------- spille ----------

export type Metallo = 'bronzo' | 'argento' | 'oro'
const METALLI: Metallo[] = ['bronzo', 'argento', 'oro']

/** Cosa vuol dire ogni spilla (il popup che si apre toccandola). */
const DESCRIZIONI: Record<string, () => string> = {
  curioso: () => tt('Hai cominciato a vedere il mondo: conta i paesi diversi dei tuoi viaggi conclusi.'),
  giramondo: () => tt('Per chi ha il passaporto pieno di timbri: tanti paesi diversi visitati nei viaggi conclusi.'),
  esploratore: () => tt('Conta i luoghi che hai segnato come visitati, nell’elenco dei luoghi o nelle tappe fatte.'),
  collezionista: () => tt('Centinaia di luoghi visitati: una collezione di posti che pochi possono vantare.'),
  cittadino: () => tt('Conta le città diverse in cui hai passato almeno un giorno dei tuoi viaggi.'),
  fedelissimo: () => tt('Sei tornato in un paese che avevi già visto in un viaggio precedente: ti è rimasto nel cuore.'),
  siparte: () => tt('Il tuo primo viaggio concluso con Faraway. Il primo di tanti.'),
  passaporto: () => tt('Conta i viaggi che hai concluso: ogni viaggio finito è un timbro in più.'),
  chiavi: () => tt('Conta gli alloggi diversi in cui hai dormito: hotel, ryokan, appartamenti.'),
  pellegrino: () => tt('Templi e santuari visitati, riconosciuti dall’icona della categoria del luogo.'),
  museo: () => tt('Musei visitati, riconosciuti dall’icona della categoria del luogo.'),
  onsen: () => tt('Onsen e terme visitati: un bagno caldo dopo tanti passi.'),
  vedetta: () => tt('Panorami e punti di vista visitati: la città vista dall’alto.'),
  verde: () => tt('Parchi, giardini e luoghi nella natura visitati.'),
  castellano: () => tt('Castelli visitati, riconosciuti dall’icona della categoria del luogo.'),
  flaneur: () => tt('Quartieri esplorati a passo lento, senza fretta.'),
  shopping: () => tt('Negozi visitati: le mani tornano sempre piene.'),
  mercato: () => tt('Mercati, alimentari e supermercati visitati.'),
  lunapark: () => tt('Luoghi di svago visitati: parchi a tema, giochi, divertimento.'),
  buongustaio: () => tt('Ristoranti, locali e tappe di cibo fatte durante i viaggi.'),
  gourmet: () => tt('Tantissime tappe di cibo: ormai sei un vero intenditore.'),
  caffe: () => tt('Caffè, bar e pasticcerie visitati: una pausa non si nega a nessuno.'),
  pendolare: () => tt('Tratti fatti in treno o in metro, tra trasporti e tappe raggiunte su rotaia.'),
  flyer: () => tt('Conta i voli dei tuoi viaggi conclusi.'),
  jetlag: () => tt('Hai preso un volo con almeno 6 ore di differenza di fuso orario.'),
  piedi: () => tt('Tratti tra una tappa e l’altra fatti a piedi.'),
  marinaio: () => tt('Hai fatto una traversata in traghetto: c’è un trasporto in traghetto in un viaggio concluso.'),
  pianificatore: () => tt('In un viaggio almeno il 70% dei giorni aveva 3 tappe o più: i giorni di volo non rovinano niente.'),
  perfetta: () => tt('Un giorno con almeno 4 tappe, tutte fatte: nessuna saltata.'),
  maratoneta: () => tt('Un giorno con 10 tappe fatte. Le gambe ringraziano.'),
  testardo: () => tt('Hai rimandato almeno 5 tappe a un altro giorno e poi le hai fatte davvero.'),
  conti: () => tt('Un viaggio in gruppo con delle spese, finito senza debiti né crediti da sistemare.'),
  contabile: () => tt('Conta le spese che ti riguardano, scritte nei tuoi viaggi.'),
  salvadanaio: () => tt('Un viaggio finito spendendo meno del budget che ti eri dato.'),
  cambiavalute: () => tt('Conta le valute locali diverse dei tuoi viaggi.'),
  archivista: () => tt('Conta i documenti che hai caricato: biglietti, prenotazioni, assicurazioni.'),
  valigia: () => tt('Una checklist di almeno 5 voci, tutte spuntate prima di partire.'),
  compagnia: () => tt('Un viaggio con almeno 3 viaggiatori: più si è, più ci si diverte.'),
  capogruppo: () => tt('Conta i viaggi che hai creato tu e condiviso con altri viaggiatori.'),
  mattiniero: () => tt('Una tappa fatta prima delle 6 del mattino: l’alba vale la sveglia.'),
  nottambulo: () => tt('Una tappa fatta dopo le 23: la città di notte è un’altra.'),
  nomade: () => tt('Un viaggio lungo almeno 14 giorni.'),
  lampo: () => tt('Un viaggio di 3 giorni o meno: pochi giorni, tanti ricordi.'),
  stagioni: () => tt('Hai viaggiato in primavera, estate, autunno e inverno (con le stagioni giuste anche sotto l’equatore).'),
  capodanno: () => tt('Eri in viaggio il 1° gennaio: anno nuovo, posto nuovo.'),
}

/** La descrizione di una spilla, per il popup. */
export const descrizioneSpilla = (id: string): string => DESCRIZIONI[id]?.() ?? ''

export interface Spilla {
  id: string
  gruppo: GruppoSpille
  titolo: string
  /** «10 · 20 · 30 paesi» o la regola della spilla singola */
  regola: string
  segreta: boolean
  /** ha bronzo, argento e oro (le altre si prendono una volta sola) */
  livelli: boolean
  /** 0 = da prendere, 1 bronzo, 2 argento, 3 oro (le singole vanno da 0 a 3) */
  livello: 0 | 1 | 2 | 3
  metallo?: Metallo
  /** verso la prossima soglia (assenti quando non c'è una prossima soglia) */
  have?: number
  need?: number
  /** «Ti mancano 3 paesi» */
  mancano?: string
}

export function spille(m: Misure): Spilla[] {
  return SPILLE.map((d) => {
    const v = d.misura(m)
    const segreta = !!d.segreta
    if (!d.soglie) {
      const presa = v >= 1
      return { id: d.id, gruppo: d.gruppo, titolo: d.titolo, regola: d.regola ?? '', segreta, livelli: false, livello: presa ? 3 : 0, ...(presa ? { metallo: 'oro' as const } : {}) }
    }
    const livello = d.soglie.filter((s) => v >= s).length as 0 | 1 | 2 | 3
    const regola = tt(d.unita ?? '{soglie}', { soglie: d.soglie.join(' · ') })
    const need = livello < 3 ? (d.soglie as readonly number[])[livello] : undefined
    return {
      id: d.id,
      gruppo: d.gruppo,
      titolo: d.titolo,
      regola,
      segreta,
      livelli: true,
      livello,
      ...(livello > 0 ? { metallo: METALLI[livello - 1] } : {}),
      ...(need !== undefined ? { have: Math.min(v, need), need, mancano: need - v === 1 ? tt('Ne manca 1') : tt('Ne mancano {n}', { n: need - v }) } : {}),
    }
  })
}

export function nomeMetallo(m: Metallo): string {
  return m === 'bronzo' ? tt('Bronzo') : m === 'argento' ? tt('Argento') : tt('Oro')
}

/** Spille prese o salite di livello grazie a un viaggio: confronto fra i viaggi finiti prima e quelli con lui. */
export function spilleDelViaggio(trips: readonly Trip[], trip: Trip, uid?: string): { spilla: Spilla; nuova: boolean }[] {
  if (trip.myRole === 'viewer' || !trip.endDate) return []
  const dopo = dateAddDays(trip.endDate, 1)
  const prima = trips.filter((t) => t.id !== trip.id && t.endDate && t.endDate < trip.endDate)
  const a = spille(misure(prima, dopo, uid))
  const b = spille(misure([...prima, trip], dopo, uid))
  return b.flatMap((s, k) => (s.livello > a[k].livello ? [{ spilla: s, nuova: a[k].livello === 0 }] : []))
}

/**
 * Le spille prese o salite di livello con ognuno dei viaggi conclusi (Profilo), per id del viaggio. Si aggiunge un viaggio alla
 * volta, dal primo finito: così ogni spilla sta in un viaggio solo per livello, e con venti viaggi si fa un giro solo.
 */
export function spillePerViaggio(trips: readonly Trip[], oggi: string, uid?: string): Map<string, Spilla[]> {
  const conclusi = viaggiConclusi(trips, oggi).sort((a, b) => a.endDate.localeCompare(b.endDate))
  const per = new Map<string, Spilla[]>()
  let prima = spille(misure([], oggi, uid))
  conclusi.forEach((trip, k) => {
    const dopo = spille(misure(conclusi.slice(0, k + 1), dateAddDays(trip.endDate, 1), uid))
    per.set(trip.id, dopo.filter((s, i) => s.livello > prima[i].livello))
    prima = dopo
  })
  return per
}
