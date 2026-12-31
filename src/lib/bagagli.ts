// Bagagli di un volo (0074): righe «quanti × peso» per zainetti e valigie, e il testo del riepilogo.
import { testoNumero } from './money'
import type { Bagaglio } from '../types'
import { LOCALE, t } from '../i18n'

export type TipoBagaglio = Bagaglio['tipo']

/** Riga del foglio: testi come scritti, la chiave serve solo a React. */
export interface RigaBagaglio {
  key: number
  tipo: TipoBagaglio
  n: string
  kg: string
}

let chiave = 0
export const rigaVuota = (tipo: TipoBagaglio): RigaBagaglio => ({ key: ++chiave, tipo, n: '', kg: '' })

/** Righe del foglio da quelle salvate, con almeno una riga (vuota) per tipo. */
export function righeDa(bagagli: Bagaglio[] | undefined): RigaBagaglio[] {
  const out: RigaBagaglio[] = (bagagli ?? []).map((b) => ({ key: ++chiave, tipo: b.tipo, n: String(b.n), kg: b.kg != null ? testoNumero(b.kg) : '' }))
  for (const tipo of ['zaino', 'valigia'] as const) if (!out.some((r) => r.tipo === tipo)) out.push(rigaVuota(tipo))
  return out
}

const numero = (s: string): number | null => {
  const x = Number(s.trim().replace(',', '.'))
  return s.trim() && Number.isFinite(x) ? x : null
}

/** Errore di una riga, o null. Una riga senza quantità e senza peso è vuota e non conta. */
export function erroreRiga(r: RigaBagaglio): string | null {
  if (!r.n.trim() && !r.kg.trim()) return null
  const n = numero(r.n)
  if (n === null || !Number.isInteger(n) || n < 1 || n > 20) return t('Scrivi quanti sono, per esempio 1.')
  const kg = numero(r.kg)
  if (r.kg.trim() && (kg === null || kg <= 0 || kg > 99)) return t('Scrivi il peso in kg, per esempio 23.')
  return null
}

/** Bagagli da salvare: solo le righe compilate, prima gli zainetti. */
export function bagagliDa(righe: RigaBagaglio[]): Bagaglio[] {
  return (['zaino', 'valigia'] as const).flatMap((tipo) =>
    righe
      .filter((r) => r.tipo === tipo && numero(r.n))
      .map((r) => {
        const kg = numero(r.kg)
        return { tipo, n: numero(r.n) as number, ...(kg ? { kg } : {}) }
      }),
  )
}

const peso = (kg: number) => `${kg.toLocaleString(LOCALE, { maximumFractionDigits: 1 })} kg`

/** «2 zainetti da 10 kg», «1 valigia da 23 kg», «1 valigia». */
export function testoBagaglio(b: Bagaglio): string {
  const cosa = b.tipo === 'zaino' ? (b.n === 1 ? t('1 zainetto') : t('{n} zainetti', { n: b.n })) : b.n === 1 ? t('1 valigia') : t('{n} valigie', { n: b.n })
  return b.kg ? t('{cosa} da {peso}', { cosa, peso: peso(b.kg) }) : cosa
}
