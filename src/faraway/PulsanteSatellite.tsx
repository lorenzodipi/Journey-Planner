import { t } from '../i18n'
import { useTipoMappa } from '../lib/googleMaps'
import { Sv } from './icons'

/** Passa tra mappa stradale e satellitare: la scelta vale per tutte le mappe e resta sul telefono. Va dentro `.fa-mapctl`, con gli altri pulsanti della mappa. */
export function PulsanteSatellite() {
  const [tipo, alterna] = useTipoMappa()
  const sat = tipo === 'satellite'
  return (
    <button type="button" className="fa-ib" aria-label={t('Mappa satellitare')} aria-pressed={sat} onClick={alterna}>
      <Sv name="satellite" size={22} />
    </button>
  )
}
