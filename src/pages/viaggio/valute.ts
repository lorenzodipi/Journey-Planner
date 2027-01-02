// Testi di valute e date nei fogli del viaggio.
import { formatShort } from '../../lib/dates'
import { currencyName } from '../../lib/money'
import { LOCALE, t } from '../../i18n'

export const nomeValuta = (c: string) => {
  const n = currencyName(c)
  return n ? `${n.charAt(0).toUpperCase()}${n.slice(1)} · ${c}` : c
}
export const symbolOf = (cur: string) => {
  try {
    return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? cur
  } catch {
    return cur
  }
}
/** Intervallo breve: «22 nov – 9 dic», o «21 – 22 nov» nello stesso mese. */
export function intervallo(a: string, b: string): string {
  if (!a || !b) return t('Scegli le date')
  if (a === b) return formatShort(a)
  const [da, ma] = formatShort(a).split(' ')
  const [db, mb] = formatShort(b).split(' ')
  return ma === mb ? `${da} – ${db} ${mb}` : `${da} ${ma} – ${db} ${mb}`
}
