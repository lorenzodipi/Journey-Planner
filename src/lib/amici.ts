// Amici (0080): tipi, testi e regole senza rete. Un amico si trova solo con lo username intero e deve accettare; di lui si
// vedono solo nome e username. Le chiamate al server stanno in amiciApi.ts, lo stato in src/state/amici.ts.
import type { Trip } from '../types'
import { t } from '../i18n'
import { describeError } from './db'
import { statoInvito } from './inviti'

export type StatoAmicizia = 'amico' | 'inviata' | 'ricevuta'
export interface Amico {
  id: string
  nome: string
  username?: string
  /** colore del disco: dal posto nell'elenco, così due persone vicine non hanno mai lo stesso */
  disco?: number
}
export interface Amicizie {
  username: string | null
  amici: Amico[]
  ricevute: Amico[]
  inviate: Amico[]
}
export interface Trovato extends Amico {
  stato: StatoAmicizia | 'nessuno' | 'tu'
}

/** Colore del disco di una persona fuori da un viaggio (1…5); chi non è in elenco (appena cercato) lo prende dal suo id. */
export const discoDi = ({ id, disco }: Pick<Amico, 'id' | 'disco'>): number => disco ?? ([...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 5) + 1

/** Quello che si scrive per cercare: senza spazi, minuscolo e senza la «@» davanti. */
export const pulisciUsername = (v: string): string => v.trim().toLowerCase().replace(/^@/, '')

/** Se un amico non si può invitare, perché: è già nel viaggio (anche come visualizzatore) o ha già un invito aperto. */
export function giaNelViaggio(trip: Pick<Trip, 'travelers' | 'viewers' | 'invites'>, id: string, now: Date = new Date()): 'dentro' | 'inviato' | null {
  if (trip.travelers.some((p) => p.userId === id) || trip.viewers?.some((v) => v.userId === id)) return 'dentro'
  if (trip.invites?.some((i) => i.userId === id && statoInvito(i, now) === 'inviato')) return 'inviato'
  return null
}

/** I codici d'errore delle funzioni della 0080 con parole normali; il resto passa da `describeError`. */
export function erroreAmici(e: unknown): string {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : ''
  if (/username_preso/.test(m)) return t('Questo username è già preso: provane un altro.')
  if (/username_non_valido/.test(m)) return t('Lo username non va bene: da 3 a 20 caratteri tra lettere, numeri, punto e trattini.')
  if (/troppe_ricerche/.test(m)) return t('Hai fatto troppi tentativi per oggi: riprova domani.')
  if (/troppi_inviti/.test(m)) return t('Hai mandato troppi inviti per oggi: riprova domani.')
  if (/troppe_richieste/.test(m)) return t('Hai troppe richieste in attesa: annullane qualcuna e riprova.')
  if (/richiesta_rifiutata/.test(m)) return t('Per ora non puoi mandare un’altra richiesta a questa persona.')
  if (/richiesta_non_trovata/.test(m)) return t('Questa richiesta non c’è più.')
  if (/sei_tu/.test(m)) return t('Questo sei tu.')
  if (/non_amico/.test(m)) return t('Puoi invitare solo i tuoi amici: chiedi prima l’amicizia.')
  if (/gia_invitato/.test(m)) return t('Ha già un invito per questo viaggio: aspetta che risponda.')
  if (/gia_collegato/.test(m)) return t('Questa persona è già collegata a un altro viaggiatore.')
  if (/non_permesso/.test(m)) return t('Non hai il permesso per questa operazione.')
  if (/nessuno_scelto/.test(m)) return t('Scegli almeno una persona.')
  if (/già nel viaggio/.test(m)) return t('Questa persona è già nel viaggio.')
  return describeError(e)
}
