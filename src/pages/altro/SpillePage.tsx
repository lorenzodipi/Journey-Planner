// Tutte le spille (da «Vedi tutte le spille» nel Profilo): titolo del gruppo e sotto le spille, senza card; cambiando gruppo si va a capo.
import { useMemo } from 'react'
import { useAuth } from '../../lib/auth'
import { todayYmd } from '../../lib/dates'
import { misure, spille } from '../../lib/spille'
import { useTrips } from '../../state/trip'
import { GrigliaSpille } from '../../faraway/Spilla'
import { BarraIndietro, Schermata } from '../../faraway/shell'
import { t } from '../../i18n'

export function SpillePage({ senzaSchede = false }: { senzaSchede?: boolean }) {
  const trips = useTrips()
  const uid = useAuth().session?.user.id
  const lista = useMemo(() => spille(misure(trips.trips, todayYmd(), uid)), [trips.trips, uid])
  const prese = lista.filter((s) => s.livello > 0).length
  return (
    <Schermata tabs={!senzaSchede} bar={<BarraIndietro title={t('Spille')} back="/altro/account" />}>
      <p className="fa-m" style={{ margin: 0 }}>
        {t('{n} su {tot}', { n: prese, tot: lista.length })} · {t('Si aggiornano alla fine di ogni viaggio.')}
      </p>
      <GrigliaSpille spille={lista} />
    </Schermata>
  )
}
