import { useEffect, useState } from 'react'
import { fotoLuogo, type FotoGoogle } from '../lib/google'
import type { Place } from '../types'

export type PhotoState = { status: 'loading' } | { status: 'ready'; photo: FotoGoogle } | { status: 'none' }

// Le foto di Google non si salvano (condizioni di Google): restano solo in memoria finché l'app è aperta,
// così toccare di nuovo lo stesso pin non rifà la richiesta. Una sola richiesta in volo per luogo.
const inMemoria = new Map<string, FotoGoogle | null>()
const inVolo = new Map<string, Promise<FotoGoogle | null>>()

/**
 * Foto del luogo da Google Maps, solo per i luoghi presi da Google (place_id), con il nome di chi l'ha scattata.
 * Prima veniva da Wikipedia, che spesso dava foto di altri posti vicini. Offline o in errore resta `none`: si vede l'icona.
 */
export function usePlacePhoto(place: Pick<Place, 'id' | 'googlePlaceId'>): PhotoState {
  const id = place.googlePlaceId
  const [state, setState] = useState<PhotoState>(() => {
    if (!id) return { status: 'none' }
    const f = inMemoria.get(id)
    return f === undefined ? { status: 'loading' } : f ? { status: 'ready', photo: f } : { status: 'none' }
  })

  useEffect(() => {
    let active = true
    if (!id) return setState({ status: 'none' })
    const salvata = inMemoria.get(id)
    if (salvata !== undefined) return setState(salvata ? { status: 'ready', photo: salvata } : { status: 'none' })
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return setState({ status: 'none' })
    setState({ status: 'loading' })
    let run = inVolo.get(id)
    if (!run) {
      run = fotoLuogo(id).then(
        (f) => {
          inMemoria.set(id, f)
          return f
        },
        () => null,
      )
      inVolo.set(id, run)
      void run.finally(() => inVolo.delete(id))
    }
    void run.then((f) => active && setState(f ? { status: 'ready', photo: f } : { status: 'none' }))
    return () => {
      active = false
    }
  }, [id])

  return state
}
