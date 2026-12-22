// Uscire da un viaggio (0078): si può solo con i conti chiusi. Togliere un'altra persona (0079): con i conti aperti l'app avvisa.
// Il server rifà il controllo in tutti e due i casi (`saldo_viaggiatore`).
import { debitiPerSpesa, totaliAperti } from './debitiSpese'
import { rimborsiValidi } from './rimborsi'
import { beneficiari, riassunto, tutteLeSpese } from './spese'
import type { Trip } from '../types'

export interface ContiAperti {
  daDare: number
  daRicevere: number
  /** rimborsi dichiarati, mio o verso di me, che aspettano una risposta */
  inAttesa: number
}

/** Scarto ammesso sul saldo complessivo, lo stesso del server: gli arrotondamenti non tengono dentro nessuno. */
export const TOLLERANZA_SALDO = 0.5

/** I conti ancora aperti di una persona del viaggio; `null` se è tutto a posto. */
export function contiAperti(trip: Trip, me: string | undefined): ContiAperti | null {
  if (!me) return null
  const r = riassunto(trip, me)
  const v = rimborsiValidi(trip)
  const t = totaliAperti(debitiPerSpesa(r.spese, trip.travelers, r.fx, me, v.settled, v.settlements))
  const inAttesa = (trip.settlements ?? []).filter((s) => s.status === 'in_attesa' && (s.fromId === me || s.toId === me)).length
  const saldo = r.mioSaldo ?? 0
  if (t.daDare < 0.01 && t.daRicevere < 0.01 && inAttesa === 0) {
    // nessuna voce aperta ma il saldo non torna (per esempio un rimborso più alto del dovuto)
    if (Math.abs(saldo) <= TOLLERANZA_SALDO) return null
    return { daDare: saldo < 0 ? -saldo : 0, daRicevere: saldo > 0 ? saldo : 0, inAttesa }
  }
  return { ...t, inAttesa }
}

/**
 * I conti di un'altra persona, per chi la toglie dal viaggio: solo il saldo complessivo, come sul server (il dettaglio dei
 * suoi rimborsi con gli altri è privato). Le richieste in attesa si contano solo quelle tra lei e me.
 */
export function contiDellAltro(trip: Trip, id: string): ContiAperti | null {
  const saldo = riassunto(trip, id).mioSaldo ?? 0
  const inAttesa = (trip.settlements ?? []).filter((s) => s.status === 'in_attesa' && (s.fromId === id || s.toId === id)).length
  if (Math.abs(saldo) <= TOLLERANZA_SALDO && inAttesa === 0) return null
  return { daDare: saldo < 0 ? -saldo : 0, daRicevere: saldo > 0 ? saldo : 0, inAttesa }
}

/** La persona compare nelle spese o nei rimborsi: tolta dal viaggio resta in elenco (lo decide il server, `viaggiatore_ha_tracce`). */
export function haSpese(trip: Trip, id: string): boolean {
  return (
    tutteLeSpese(trip).some((e) => e.paidBy === id || e.payers?.some((p) => p.travelerId === id) || beneficiari(e, trip.travelers).includes(id)) ||
    (trip.settled ?? []).some((r) => r.fromId === id || r.toId === id)
  )
}
