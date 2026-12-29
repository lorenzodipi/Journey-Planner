import { useEffect } from 'react'
import { useLocation, useSearch } from 'wouter'

/** Porta in vista la carta appena aperta: al centro se ci sta, altrimenti con il titolo in alto, sotto la barra. */
export function scorriAllaCarta(idElemento: string): void {
  const el = document.getElementById(idElemento)
  if (!el) return
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const alta = el.getBoundingClientRect().height > window.innerHeight - 240 // barra in alto, schede in basso e un po' d'aria
  el.style.scrollMarginTop = alta ? '96px' : ''
  el.scrollIntoView({ block: alta ? 'start' : 'center', behavior: calm ? 'auto' : 'smooth' })
}

/**
 * Da un link con `?apri=id` (le righe in fondo al giorno, la ricerca, «Modifica in Alloggi» in Dettaglio spese): la carta
 * indicata si apre da sola e la pagina scorre fino a lei (`id="carta-<id>"`). `apri` toglie anche i filtri che la nascondono.
 * Il parametro si toglie subito, anche se la voce non c'è più, così ricaricando non succede di nuovo.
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
    // dopo il rendering con la carta aperta (e i filtri azzerati)
    window.setTimeout(() => scorriAllaCarta(`carta-${daAprire}`), 60)
  }, [daAprire]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** L'indirizzo che apre una voce nella sua pagina. */
export const linkCheApre = (pagina: string, id: string) => `${pagina}?apri=${encodeURIComponent(id)}`
