// Registro delle modifiche (#60, COL-003): chi ha cambiato cosa e quando, dal più recente. Non mostra dati privati.
import { NON_ANCORA_ATTIVA } from '../../lib/db'
import { useMemo } from 'react'
import { quandoModifica, rigaRegistro } from '../../lib/registro'
import { useMe } from '../../state/me'
import { useTrip } from '../../state/trip'
import { BarraIndietro, Schermata } from '../../faraway/shell'
import { Vuoto } from '../../faraway/Stati'
import { t } from '../../i18n'

export function RegistroPage() {
  const trip = useTrip()
  const me = useMe(trip)
  const righe = useMemo(() => [...(trip.activity ?? [])].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200), [trip.activity])
  return (
    <Schermata bar={<BarraIndietro title={t('Registro modifiche')} back="/altro/impostazioni" />} gap={12}>
      {!trip.activity ? (
        <p className="fa-m" style={{ margin: 0 }}>{NON_ANCORA_ATTIVA}</p>
      ) : righe.length === 0 ? (
        <Vuoto title={t('Ancora nessuna modifica')} text={t('Qui compaiono chi aggiunge, cambia o elimina luoghi, tappe, alloggi, prenotazioni e spese.')} />
      ) : (
        <div className="fa-list">
          {righe.map((a) => (
            <div key={a.id} className="fa-row" style={{ cursor: 'default', gridTemplateColumns: 'minmax(0,1fr)' }}>
              <span style={{ minWidth: 0 }}>
                <span className="t" style={{ display: 'block' }}>{rigaRegistro(trip, a, me?.userId)}</span>
                <span className="s" style={{ display: 'block' }}>{quandoModifica(a.at, new Date(), trip.timezone)}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </Schermata>
  )
}
