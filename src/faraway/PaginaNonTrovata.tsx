// Un indirizzo che non esiste (un link vecchio o scritto male): dice cosa è successo e riporta a Oggi.
import { useLocation } from 'wouter'
import { BarraIndietro, Schermata } from './shell'
import { Vuoto } from './Stati'
import { t } from '../i18n'

export function PaginaNonTrovata() {
  const [, navigate] = useLocation()
  return (
    <Schermata bar={<BarraIndietro title={t('Pagina non trovata')} back="/" />}>
      <Vuoto title={t('Qui non c’è niente')} text={t('Il link è vecchio o scritto male. I tuoi viaggi sono tutti al loro posto.')} action={t('Vai a Oggi')} actionIcon="back" onAction={() => navigate('/', { replace: true })} />
    </Schermata>
  )
}
