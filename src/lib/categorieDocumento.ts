// Categorie dei documenti (0082): facoltative, scritte sul documento con la loro icona. Le prime le propone l'app, le altre
// le crea chi usa l'app («Altra…», come nei luoghi). L'elenco nasce dai documenti che si vedono: una categoria senza
// documenti sparisce da sola, e quella di un documento privato non la vede nessun altro.
import type { Documento, Visibilita } from '../types'
import { LINGUA, nomeCategoria, t } from '../i18n'
import { iconaDalNome, type PinIcon } from './categoryIcon'
import { corrisponde, normalizza } from './cerca'
import { nomeDalPercorso } from './bookingFiles'
import { anteprimaImmagine } from './documenti'

export type IconaDocumento = PinIcon | 'file' | 'passport' | 'visa' | 'license'

/** Proposte nel foglio (salvate in italiano, tradotte quando si mostrano). */
export const CATEGORIE_DOCUMENTO = ['Assicurazione', 'Passaporto', 'Visto', 'eSIM / SIM', 'Biglietti', 'Patente', 'Salute'] as const

/** Icone che si possono scegliere per una categoria nuova. */
export const ICONE_DOCUMENTO: { id: IconaDocumento; nome: string }[] = [
  { id: 'file', nome: t('Documento') },
  { id: 'passport', nome: t('Passaporto') },
  { id: 'visa', nome: t('Timbro o visto') },
  { id: 'license', nome: t('Patente o tessera') },
  { id: 'shield', nome: t('Assicurazione') },
  { id: 'connection', nome: t('Connessione') },
  { id: 'ticket', nome: t('Biglietti e ingressi') },
  { id: 'health', nome: t('Salute e farmacia') },
  { id: 'cash', nome: t('Contanti e mance') },
  { id: 'airport', nome: t('Aereo') },
  { id: 'train', nome: t('Treno') },
  { id: 'transit', nome: t('Bus e trasporti') },
  { id: 'stay', nome: t('Alloggio') },
  { id: 'home', nome: t('Casa') },
]
const SCEGLIBILI = new Set<string>(ICONE_DOCUMENTO.map((x) => x.id))

const REGOLE: [IconaDocumento, RegExp][] = [
  ['passport', /passaport|passport/],
  ['visa', /\bvist[oi]\b|\bvisas?\b|\besta\b|\beta\b|\bk eta\b/],
  ['license', /patent|licen[cs]|carta d identita|identity|tesser/],
  ['airport', /imbarco|boarding/],
]

/** Icona dedotta dal nome; se non dice niente, il foglio di carta. */
export function iconaDocumentoDalNome(categoria: string | undefined): IconaDocumento {
  const n = normalizza(categoria ?? '')
  const mia = REGOLE.find(([, re]) => re.test(n))?.[0] ?? iconaDalNome(categoria)
  return mia === 'pin' ? 'file' : mia
}

export const iconaDocumento = (d: Pick<Documento, 'category' | 'categoryIcon'>): IconaDocumento =>
  d.categoryIcon && SCEGLIBILI.has(d.categoryIcon) ? (d.categoryIcon as IconaDocumento) : iconaDocumentoDalNome(d.category)

/** Glifo (riquadri del foglio) e disco (card) dello sprite. */
export const glifoDocumento = (i: IconaDocumento) => (i === 'shield' ? 'g-sez-shield' : i === 'connection' ? 'g-sez-sim' : `g-cat-${i}`)
export const discoDocumento = (d: Pick<Documento, 'category' | 'categoryIcon'>) => `i-cat-${iconaDocumento(d)}`

export interface CategoriaDoc {
  label: string
  icona: IconaDocumento
}

const stessa = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Le categorie dei documenti dati, una volta sola, in ordine alfabetico (nella lingua dell'app). */
export function categorieUsate(docs: readonly Pick<Documento, 'category' | 'categoryIcon'>[] | undefined): CategoriaDoc[] {
  const out: CategoriaDoc[] = []
  for (const d of docs ?? []) if (d.category && !out.some((c) => stessa(c.label, d.category as string))) out.push({ label: d.category, icona: iconaDocumento(d) })
  return out.sort((a, b) => nomeCategoria(a.label).localeCompare(nomeCategoria(b.label), LINGUA))
}

/** Le scelte del foglio: prima quelle dell'app, poi quelle create a mano. */
export function categoriePerScelta(docs: readonly Pick<Documento, 'category' | 'categoryIcon'>[] | undefined): CategoriaDoc[] {
  const base = CATEGORIE_DOCUMENTO.map((label) => ({ label, icona: iconaDocumentoDalNome(label) }))
  return [...base, ...categorieUsate(docs).filter((c) => !base.some((b) => stessa(b.label, c.label)))]
}

/** Che cosa si salva: scrivendo a mano una categoria che c'è già (anche con altre maiuscole, o tradotta) si usa quella. */
export function categoriaDaSalvare(scritta: string, icona: string | null, note: readonly CategoriaDoc[]): { category: string | null; categoryIcon: string | null } {
  const testo = scritta.trim().replace(/\s+/g, ' ').slice(0, 40).trim()
  if (!testo) return { category: null, categoryIcon: null }
  const gia = note.find((c) => stessa(c.label, testo) || stessa(nomeCategoria(c.label), testo))
  return gia ? { category: gia.label, categoryIcon: gia.icona } : { category: testo, categoryIcon: icona ?? iconaDocumentoDalNome(testo) }
}

// ---------- ricerca e filtri della pagina ----------

/** `null` = nessun filtro; `categoria: ''` = senza categoria. */
export interface FiltriDocumenti {
  q: string
  categoria: string | null
  vede: Visibilita | null
  formato: 'pdf' | 'foto' | null
  da: 'me' | 'altri' | null
}
export const FILTRI_DOCUMENTI_VUOTI: FiltriDocumenti = { q: '', categoria: null, vede: null, formato: null, da: null }

/** Quanti filtri del foglio sono accesi (ricerca e categoria stanno sulla pagina). */
export const filtriDocumentiAttivi = (f: FiltriDocumenti) => [f.vede, f.formato, f.da].filter(Boolean).length

export function filtraDocumenti(docs: readonly Documento[], f: FiltriDocumenti, userId: string | undefined): Documento[] {
  return docs.filter(
    (d) =>
      (f.categoria === null || (f.categoria === '' ? !d.category : !!d.category && stessa(d.category, f.categoria))) &&
      (!f.vede || d.visibility === f.vede) &&
      (!f.formato || (f.formato === 'foto') === anteprimaImmagine(d)) &&
      (!f.da || (f.da === 'me') === (!!userId && d.ownerId === userId)) &&
      corrisponde(f.q, d.name, d.category, d.category && nomeCategoria(d.category), nomeDalPercorso(d.path)),
  )
}
