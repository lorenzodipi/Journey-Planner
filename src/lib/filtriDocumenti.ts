// Pagina Documenti: categoria, ricerca e filtri. La categoria è una di quelle di spesa del viaggio (0083). Se il documento
// ha un costo vale quella della sua spesa, così Documenti e Dettaglio spese dicono sempre la stessa cosa.
import type { Documento, Trip, Visibilita } from '../types'
import { LINGUA, nomeCategoria } from '../i18n'
import { nomeDalPercorso } from './bookingFiles'
import { corrisponde } from './cerca'
import { anteprimaImmagine } from './documenti'
import { categoriaDi, catKey, iconaCategoria } from './ricevuta'

/** Proposte in «Nuovo documento» finché il viaggio non le ha: scegliendole diventano categorie del viaggio. */
export const CATEGORIE_DOCUMENTO = ['Assicurazione', 'Documenti'] as const

export function categoriaDocumento(trip: Pick<Trip, 'expenses'>, d: Pick<Documento, 'id' | 'category'>): string | undefined {
  const spesa = trip.expenses.find((e) => e.source?.kind === 'document' && e.source.id === d.id)
  return spesa ? categoriaDi(spesa) : d.category
}

/** Disco della card: l'icona della categoria, o il foglio di carta. */
export const discoDocumento = (categoria: string | undefined) => (categoria ? iconaCategoria(categoria) : 'i-cat-file')

/** Le categorie dei documenti dati, una volta sola, in ordine alfabetico (nella lingua dell'app). */
export function categorieUsate(trip: Pick<Trip, 'expenses'>, docs: readonly Documento[]): string[] {
  const out: string[] = []
  for (const d of docs) {
    const c = categoriaDocumento(trip, d)
    if (c && !out.some((x) => catKey(x) === catKey(c))) out.push(c)
  }
  return out.sort((a, b) => nomeCategoria(a).localeCompare(nomeCategoria(b), LINGUA))
}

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

export function filtraDocumenti(trip: Pick<Trip, 'expenses'>, docs: readonly Documento[], f: FiltriDocumenti, userId: string | undefined): Documento[] {
  return docs.filter((d) => {
    const c = categoriaDocumento(trip, d)
    return (
      (f.categoria === null || (f.categoria === '' ? !c : !!c && catKey(c) === catKey(f.categoria))) &&
      (!f.vede || d.visibility === f.vede) &&
      (!f.formato || (f.formato === 'foto') === anteprimaImmagine(d)) &&
      (!f.da || (f.da === 'me') === (!!userId && d.ownerId === userId)) &&
      corrisponde(f.q, d.name, c, c && nomeCategoria(c), nomeDalPercorso(d.path))
    )
  })
}
