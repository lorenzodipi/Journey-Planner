// «Ottimizza percorso» (#18): le tappe senza orario sul tragitto più breve dall'ultima con orario o dall'alloggio. Lo usano
// la pagina del giorno e «Il programma di oggi» in Oggi, sotto «Aggiungi tappa».
import { useState } from 'react'
import { useInCorso } from '../../faraway/Attesa'
import { formatDistance } from '../../lib/dayRoute'
import { dayStays } from '../../lib/dayView'
import { alloggiDelGiorno } from '../../lib/fattibilita'
import { parseMapsUrl } from '../../lib/mapsUrl'
import { usePremium } from '../../lib/premium'
import { planRoute } from '../../lib/routeOrder'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import type { Day, Trip } from '../../types'
import { t as tt } from '../../i18n'

type Punti = ReadonlyMap<string, { lat?: number; lng?: number } | undefined>

/** `possibile`: ci sono almeno due tappe senza orario e un percorso da calcolare. */
export function useOttimizzaPercorso(trip: Trip, day: Day | undefined, stopById: Punti) {
  const t = useTrips()
  const [occ, faiOcc] = useInCorso()
  const premium = usePremium()
  const [premiumAperto, setPremiumAperto] = useState(false)
  const stays = day ? dayStays(trip.stays, day.date) : null
  const casa = day ? alloggiDelGiorno(trip, day) : null
  const casaUrl = !casa || casa.escluso ? undefined : (casa.partenza ?? casa.arrivo ?? stays?.night)?.mapsUrl
  const homePoint = casaUrl ? parseMapsUrl(casaUrl) : null
  const plan = day ? planRoute(day.items.map((i) => ({ id: i.id, position: i.position, time: i.timeLock === 'locked' ? (i.time ?? '00:00') : i.time, lat: stopById.get(i.id)?.lat, lng: stopById.get(i.id)?.lng })), homePoint) : null
  const ottimizza = async () => {
    if (!premium) return setPremiumAperto(true) // solo per il premium: il pulsante resta, al tocco si spiega
    if (!plan || !day) return
    if (plan.changed.length === 0) return showToast(tt('Il percorso è già il più corto'))
    const old = new Map(day.items.map((i) => [i.id, i.position ?? 0]))
    const previous = plan.changed.map((c) => ({ id: c.id, position: old.get(c.id) ?? 0 }))
    const m = await faiOcc('ottimizza', () => t.setItemPositions(plan.changed))
    if (m) return showToast(m)
    showToast(plan.afterM < plan.beforeM - 50 ? tt('Percorso accorciato da {v0} a {v1}', { v0: formatDistance(plan.beforeM), v1: formatDistance(plan.afterM) }) : tt('Tappe senza orario messe dopo quelle con orario'), {
      label: tt('Annulla'),
      run: () => void t.setItemPositions(previous).then((x) => x && showToast(x)),
    })
  }
  return { possibile: !!plan && !!day && day.items.filter((i) => !i.time).length > 1, inCorso: occ === 'ottimizza', ottimizza, premiumAperto, chiudiPremium: () => setPremiumAperto(false) }
}
