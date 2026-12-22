// L'illustrazione di un viaggio: quella del paese in cui passa più giorni (Viaggi, Profilo). Riempie il riquadro che la contiene.
import { useState } from 'react'
import { copertinaDelViaggio } from '../lib/copertine'
import { scenaDelViaggio } from '../lib/viaggi'
import type { Trip } from '../types'
import { ART } from '../ui/art'

const SCENE = { tempio: ART.tempio, mare: ART.mare, citta: ART.citta, natura: ART.natura, panorama: ART.panorama }

/** L'illustrazione del paese in cui il viaggio passa più giorni; se manca o non si carica, la scena generica. */
export function Copertina({ trip }: { trip: Trip }) {
  const paese = copertinaDelViaggio(trip)
  // si ricorda quale indirizzo non si è caricato: se il paese cambia, si riprova con la nuova immagine
  const [rotta, setRotta] = useState<string | null>(null)
  const src = paese && paese !== rotta ? paese : SCENE[scenaDelViaggio(trip)]
  return <img src={src} alt="" loading="lazy" decoding="async" onError={() => paese && setRotta(paese)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
}
