// Scelte degli spostamenti tra le tappe, uguali in «Nuovo viaggio» e «Modifica viaggio».
import type { Riquadro } from '../../faraway/Moduli'
import type { MezzoViaggio } from '../../types'
import { t } from '../../i18n'

/** Soglie per andare a piedi, in minuti (0 = mai). */
export const SOGLIE: [number, string][] = [[5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min'], [0, t('Mai')]]

export const MEZZI: (Riquadro<MezzoViaggio> & { sub: string })[] = [
  { value: 'car', label: t('In auto'), glifo: 'g-tra-car', sub: t('Tempi su strada') },
  { value: 'transit', label: t('Con i mezzi'), glifo: 'g-tra-metro', sub: t('Metro, bus, treni') },
  { value: 'bike', label: t('In bici'), glifo: 'g-tra-bike', sub: t('Tempi in bici') },
  { value: 'walk', label: t('A piedi'), glifo: 'g-tra-walk', sub: t('Sempre a piedi') },
]
