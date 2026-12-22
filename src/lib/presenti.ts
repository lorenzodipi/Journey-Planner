// Chi è ancora nel viaggio e chi l'ha lasciato (0078, 0079). Chi è uscito resta tra i viaggiatori con le sue spese e i suoi
// rimborsi, ma nelle voci nuove non conta: «Tutti» sono le persone presenti. Le voci di prima restano com'erano.
import type { Traveler } from '../types'

type Persona = Pick<Traveler, 'id'> & Partial<Pick<Traveler, 'leftAt'>>

/** Le persone ancora nel viaggio (tutte, se per qualche motivo non resta nessuno). */
export function presenti<T extends Persona>(travelers: readonly T[]): T[] {
  const p = travelers.filter((t) => !t.leftAt)
  return p.length > 0 ? p : [...travelers]
}

/** Le persone tra cui scegliere: chi è presente, più chi è uscito ma era già stato scelto. */
export const sceglibili = <T extends Persona>(travelers: readonly T[], scelti: readonly string[] = []): T[] => travelers.filter((t) => !t.leftAt || scelti.includes(t.id))

/**
 * «Diviso tra» all'apertura di un foglio: le persone scelte; senza una scelta, in una voce già salvata vale «tutti i
 * viaggiatori» come quando è nata, in una nuova solo chi c'è ancora.
 */
export function perChiIniziale(travelers: readonly Persona[], scelti: readonly string[] | undefined, esiste: boolean): string[] {
  if (scelti?.length) return [...scelti]
  return (esiste ? travelers : presenti(travelers)).map((t) => t.id)
}

/** Vero se tra `ids` ci sono tutte le persone presenti (chi è uscito non conta). */
export const ciSonoTutti = (ids: readonly string[], travelers: readonly Persona[]): boolean => travelers.length > 0 && presenti(travelers).every((t) => ids.includes(t.id))
