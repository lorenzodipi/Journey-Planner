import { useEffect } from 'react'
import { useLocation, useSearch } from 'wouter'

/**
 * Da un link con `?apri=id` (es. «Modifica in Alloggi» in Dettaglio spese): la carta indicata si apre da sola e la pagina
 * scorre fino a lei (`id="carta-<id>"`). Il parametro si toglie subito, anche se la voce non c'è più, così ricaricando
 * non succede di nuovo.
 */
export function useApriDaLink(esiste: (id: string) => boolean, apri: (id: string) => void): void {
  const search = useSearch()
  const [loc, navigate] = useLocation()
  const daAprire = new URLSearchParams(search).get('apri')
  useEffect(() => {
    if (!daAprire) return
    navigate(loc, { replace: true })
    if (!esiste(daAprire)) return
    apri(daAprire)
    window.setTimeout(() => {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      document.getElementById(`carta-${daAprire}`)?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
    }, 60)
  }, [daAprire]) // eslint-disable-line react-hooks/exhaustive-deps
}
