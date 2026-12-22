// Uscire da un viaggio (0078): si può solo con i conti chiusi. Il server rifà il controllo (`saldo_viaggiatore`).
import { debitiPerSpesa, totaliAperti } from './debitiSpese'
import { rimborsiValidi } from './rimborsi'
import { riassunto } from './spese'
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
