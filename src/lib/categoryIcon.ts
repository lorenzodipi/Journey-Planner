import {
  faBagShopping,
  faArchway,
  faDove,
  faFaceSmileBeam,
  faCameraRetro,
  faChurch,
  faFutbol,
  faGamepad,
  faHouse,
  faMonument,
  faPalette,
  faShip,
  faTents,
  faUmbrellaBeach,
  faBed,
  faBuildingColumns,
  faCartShopping,
  faChessRook,
  faCity,
  faGasPump,
  faHotTubPerson,
  faLocationDot,
  faMasksTheater,
  faMoon,
  faBus,
  faMountainSun,
  faMugHot,
  faPlane,
  faToriiGate,
  faTrainSubway,
  faTree,
  faUtensils,
  faShieldHalved,
  faArrowsUpDown,
  faGift,
  faTicket,
  faKitMedical,
  faShirt,
  faJugDetergent,
  faSquareParking,
  faMoneyBillWave,
  faPassport,
  faStamp,
  faIdCard,
  faFile,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons'
import { t, tc } from '../i18n'

// Icona di un luogo in base alla sua categoria. Le categorie sono etichette libere («Tempio»,
// «Ristorante», «Punto panoramico»…): si riconoscono per parole chiave, senza badare a maiuscole e accenti.

export type PinIcon =
  | 'temple'
  | 'food'
  | 'cafe'
  | 'shopping'
  | 'nature'
  | 'viewpoint'
  | 'district'
  | 'museum'
  | 'castle'
  | 'spa'
  | 'stay'
  | 'train'
  | 'airport'
  | 'transit'
  | 'night'
  | 'fun'
  | 'grocery'
  | 'fuel'
  | 'shield'
  | 'connection'
  | 'gift'
  | 'ticket'
  | 'health'
  | 'clothes'
  | 'laundry'
  | 'parking'
  | 'cash'
  | 'attraction'
  | 'leisure'
  | 'theater'
  | 'home'
  | 'church'
  | 'art'
  | 'monument'
  | 'obelisk'
  | 'cemetery'
  | 'beach'
  | 'sport'
  | 'fair'
  | 'boat'
  | 'passport'
  | 'visa'
  | 'license'
  | 'file'
  | 'pin'

// L'ordine conta: «parco giochi» deve battere «parco».
const RULES: [PinIcon, RegExp][] = [
  ['shield', /assicura|polizza|insurance/],
  ['connection', /connession|\besim\b|e-sim|\bsim\b|internet|roaming|dati mobili|router|pocket wi/],
  ['passport', /passaport|passport/],
  ['visa', /\bvist[oi]\b|\bvisas?\b/],
  ['license', /\bpatent[ei]\b|carta d.identita|\btesser[ae]\b|driving licen[cs]e/],
  ['file', /^document[oi]?s?$/],
  // icone pensate per le spese (valgono anche per i luoghi con lo stesso nome)
  ['gift', /regal|gift|pensierin/],
  ['health', /farmac|medic|salute|ospedal|dottor|pharma|clinic/],
  ['laundry', /lavanderi|laundry|bucato/],
  ['cash', /contant|prelievo|prelevat|bancomat|\batm\b|\bmanc(e|ia)\b|cambio valuta|\bcash\b/],
  ['clothes', /vestit|abbigliam|scarpe|magli[ae]|giacc|felp|cloth/],
  ['parking', /parchegg|parking/],
  // prima di «shopping» («supermercato» contiene «mercat») e di «transit» («stazione di servizio»)
  ['grocery', /supermerc|alimentar|\bspesa\b|konbini|conbini|minimarket|drogheria|negozio di alimenti/],
  ['fuel', /benzin|carburant|rifornimento|distributor|stazione di servizio|area di servizio|gas station|\bgpl\b|\bpompa\b/],
  // ogni categoria comune ha la sua icona: attrazione, divertimento, svago e teatro sono quattro disegni diversi
  ['attraction', /attrazion|da vedere|sightseeing|esperienz/],
  ['theater', /teatr|spettacol|\bshow\b|cinema|concert|opera\b|musical|intrattenim/],
  ['fun', /divertiment|parco giochi|lunapark|luna park|gioc|arcade|anime|manga|karaoke/],
  ['leisure', /svago|tempo libero/],
  ['beach', /spiagg|\bmare\b|beach|\blido\b/],
  ['sport', /stadi|\bsport|calcio|arena\b|palestr|partit[ae]\b/],
  ['fair', /\bfier[ae]\b|sagr[ae]|festival|\bevent[oi]\b/],
  // prima di «natura» («escursione fluviale» è in barca)
  ['boat', /fluvial|\bbarc[ah]|battell|crocier|navigazion|kayak|gondol/],
  ['church', /chies|cattedral|basilic|\bduomo\b|cappell/],
  ['temple', /tempi|templ|santuar|shrine|torii|pagod|moschea|monaster|buddh/],
  ['spa', /onsen|term[ae]|\bspa\b|relax|benessere|bagni/],
  ['castle', /castell|fortezz|forte\b|palazzo|reggia|samurai/],
  ['art', /scultur|\barte\b|galleri|street art|mural/],
  ['cemetery', /cimiter|camposanto|mausole/],
  ['obelisk', /obelisc|memorial/],
  ['monument', /monument|statu[ae]|arco di trionfo/],
  ['museum', /muse[oi]|mostra|storic|archeolog|biblioteca/],
  ['viewpoint', /panoram|belvedere|osservator|\bvista|skyline|montagn|monte\b|vulcan|cima|torre/],
  ['nature', /natur|parco|giardin|lago|foresta|bosco|cascat|fiume|isola|sentier|trekking|escursion|hike|ciliegi|fioritur/],
  ['cafe', /caff|\bbar\b|\bte\b|tea|dolc|pasticc|gelat|colazion|bevand/],
  ['food', /cibo|ristorant|trattor|osteria|izakaya|pizzer|\bcena\b|tavola|ramen|sushi|pranzo|street food|cucina|mangiare|food|udon|soba|tempura|yakitori|pizz/],
  ['shopping', /shopping|negozi|acquist|mercat|market|souvenir|outlet|centro commerciale|boutique/],
  ['home', /\bcasa\b|\bcase\b|homestay/],
  ['stay', /alloggi|hotel|ryokan|hostel|dormire|\bbnb\b|pernott|appartament|airbnb|ostell/],
  // «aeroporto» prima di «porto» (traghetti) e le stazioni dei treni prima dei trasporti generici
  ['airport', /aeropor|airport|\bvol[oi]\b|scalo/],
  ['train', /stazion|trenit?|treno|treni|ferrovi|shinkansen|binario|metro\b|metropolitana|\bjr\b/],
  ['transit', /trasport|autobus|\bbus\b|pullman|taxi|porto\b|traghett|terminal/],
  // dopo treni e aerei: «biglietto del treno» resta un treno
  ['ticket', /bigliett|ingress|ticket|entrat[ae]\b/],
  ['night', /nott|nightlife|vita notturna|locali|discoteca|club\b|pub\b/],
  ['district', /quartier|citta|zona|strada|centro|distretto|via\b|borgo|villaggio/],
]

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

/** Icone che si possono scegliere per una categoria nuova, con il nome per chi usa lo screen reader. */
export const ICONE_CATEGORIA: { id: PinIcon; nome: string }[] = [
  { id: 'food', nome: t('Cibo') },
  { id: 'cafe', nome: t('Caffè') },
  { id: 'shopping', nome: t('Shopping') },
  { id: 'grocery', nome: tc('Spesa', 'alimentari') },
  { id: 'stay', nome: t('Alloggio') },
  { id: 'home', nome: t('Casa') },
  { id: 'airport', nome: t('Aereo') },
  { id: 'train', nome: t('Treno') },
  { id: 'transit', nome: t('Bus e trasporti') },
  { id: 'fuel', nome: t('Carburante') },
  { id: 'temple', nome: t('Tempio') },
  { id: 'church', nome: t('Chiesa') },
  { id: 'museum', nome: t('Museo') },
  { id: 'art', nome: t('Arte') },
  { id: 'monument', nome: t('Monumento') },
  { id: 'obelisk', nome: t('Obelisco e memoriale') },
  { id: 'cemetery', nome: t('Cimitero') },
  { id: 'castle', nome: t('Castello') },
  { id: 'viewpoint', nome: t('Panorama') },
  { id: 'nature', nome: t('Natura') },
  { id: 'district', nome: t('Quartiere') },
  { id: 'spa', nome: t('Terme e relax') },
  { id: 'night', nome: t('Sera') },
  { id: 'attraction', nome: t('Attrazione') },
  { id: 'fun', nome: t('Divertimento') },
  { id: 'leisure', nome: t('Svago') },
  { id: 'beach', nome: t('Spiaggia e mare') },
  { id: 'theater', nome: t('Teatro e spettacoli') },
  { id: 'sport', nome: t('Sport') },
  { id: 'fair', nome: t('Fiere ed eventi') },
  { id: 'boat', nome: t('Barca') },
  { id: 'shield', nome: t('Assicurazione') },
  { id: 'connection', nome: t('Connessione') },
  { id: 'pin', nome: t('Generica') },
]

/** Fila in più per le categorie delle spese (dopo quelle comuni con i luoghi). */
export const ICONE_SPESA: { id: PinIcon; nome: string }[] = [
  { id: 'gift', nome: t('Regali') },
  { id: 'ticket', nome: t('Biglietti e ingressi') },
  { id: 'health', nome: t('Salute e farmacia') },
  { id: 'clothes', nome: t('Abbigliamento') },
  { id: 'laundry', nome: t('Lavanderia') },
  { id: 'parking', nome: t('Parcheggio') },
  { id: 'cash', nome: t('Contanti e mance') },
  { id: 'passport', nome: t('Passaporto') },
  { id: 'visa', nome: t('Timbro o visto') },
  { id: 'license', nome: t('Patente o tessera') },
  { id: 'file', nome: t('Documento') },
]
const SCEGLIBILI = new Set<string>([...ICONE_CATEGORIA, ...ICONE_SPESA].map((x) => x.id))

/** Icone scelte per le categorie del viaggio attivo (per nome): hanno la precedenza su quelle dedotte. */
const scelte = new Map<string, PinIcon>()
export function impostaIconeScelte(cats: readonly { label: string; icon?: string }[]): void {
  scelte.clear()
  // «Ristorante» non è più una categoria a sé: un'icona «restaurant» ancora salvata vale «Cibo»
  for (const c of cats) {
    const icona = c.icon === 'restaurant' ? 'food' : c.icon
    if (icona && SCEGLIBILI.has(icona)) scelte.set(normalize(c.label), icona as PinIcon)
  }
}

/** Icona dedotta dal nome, senza guardare quelle scelte (per proporla mentre si scrive il nome). */
export function iconaDalNome(label: string | undefined | null): PinIcon {
  const text = normalize(label ?? '')
  if (!text) return 'pin'
  return RULES.find(([, re]) => re.test(text))?.[0] ?? 'pin'
}

export function categoryIcon(label: string | undefined | null): PinIcon {
  const text = normalize(label ?? '')
  if (!text) return 'pin'
  const scelta = scelte.get(text)
  if (scelta) return scelta
  return RULES.find(([, re]) => re.test(text))?.[0] ?? 'pin'
}

// Icone dei marcatori della mappa (elementi DOM, non componenti) e dei cerchi delle categorie.
// Sono di Font Awesome Free (https://fontawesome.com, licenza CC BY 4.0).
export const PIN_ICONS: Record<PinIcon, IconDefinition> = {
  temple: faToriiGate,
  food: faUtensils,
  attraction: faCameraRetro,
  leisure: faFaceSmileBeam,
  theater: faMasksTheater,
  home: faHouse,
  church: faChurch,
  art: faPalette,
  monument: faArchway,
  obelisk: faMonument,
  cemetery: faDove,
  beach: faUmbrellaBeach,
  sport: faFutbol,
  fair: faTents,
  boat: faShip,
  cafe: faMugHot,
  shopping: faBagShopping,
  nature: faTree,
  viewpoint: faMountainSun,
  district: faCity,
  museum: faBuildingColumns,
  castle: faChessRook,
  spa: faHotTubPerson,
  stay: faBed,
  train: faTrainSubway,
  airport: faPlane,
  transit: faBus,
  night: faMoon,
  fun: faGamepad,
  grocery: faCartShopping,
  fuel: faGasPump,
  shield: faShieldHalved,
  connection: faArrowsUpDown,
  gift: faGift,
  ticket: faTicket,
  health: faKitMedical,
  clothes: faShirt,
  laundry: faJugDetergent,
  parking: faSquareParking,
  cash: faMoneyBillWave,
  passport: faPassport,
  visa: faStamp,
  license: faIdCard,
  file: faFile,
  pin: faLocationDot,
}

/** Glifo pieno dello sprite per una categoria (riquadri dei fogli): dall'icona scelta o dedotta dal nome. */
export function glifoCategoria(label: string): string {
  const i = categoryIcon(label)
  return i === 'shield' ? 'g-sez-shield' : i === 'connection' ? 'g-sez-sim' : `g-cat-${i}`
}
