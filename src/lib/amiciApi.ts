// Chiamate al server per username e amici (0080). Le tabelle non si leggono direttamente: solo queste funzioni.
import type { Amicizie, Trovato } from './amici'
import { client } from './db'

interface Riga {
  user_id: string
  nome: string
  username: string | null
  stato: string
}
const persona = (r: Riga) => ({ id: r.user_id, nome: r.nome, ...(r.username ? { username: r.username } : {}) })

async function rpc<T>(nome: string, dati?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(nome, dati)
  if (error) throw error
  return data as T
}

export async function leggiAmicizie(): Promise<Amicizie> {
  const [righe, username] = await Promise.all([rpc<Riga[] | null>('mie_amicizie'), rpc<string | null>('mio_username')])
  const di = (stato: string) => (righe ?? []).filter((r) => r.stato === stato).map((r, i) => ({ ...persona(r), disco: (i % 5) + 1 }))
  return { username, amici: di('amico'), ricevute: di('ricevuta'), inviate: di('inviata') }
}
export async function cercaUtente(username: string): Promise<Trovato | null> {
  const r = (await rpc<Riga[] | null>('cerca_utente', { _username: username }))?.[0]
  return r ? { ...persona(r), stato: r.stato as Trovato['stato'] } : null
}
/** Il server risponde null se è già preso (0081): così il tentativo resta contato. */
export async function impostaUsername(username: string) {
  if (!(await rpc<string | null>('imposta_username', { _username: username }))) throw new Error('username_preso')
}
export const chiediAmicizia = (username: string) => rpc<'amico' | 'inviata' | 'non_trovato'>('chiedi_amicizia', { _username: username })
export const rispondiAmicizia = (id: string, accetta: boolean) => rpc<null>('rispondi_amicizia', { _user: id, _accetta: accetta })
export const togliAmicizia = (id: string) => rpc<null>('togli_amicizia', { _user: id })
