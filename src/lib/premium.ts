// Il premium (0068): lo dice il server. Serve a mostrare (o no) ciò che costa a ogni uso: oggi i tempi veri con i mezzi pubblici.
// Il blocco vero sta sul server (funzione `google`): qui si evita solo di chiedere ciò che verrebbe rifiutato.
// Senza rete, in demo, prima della migrazione o se la risposta non arriva: niente premium (resta la stima dalla distanza).
import { useEffect, useState } from 'react'
import { useAuth } from './auth'
import { supabase } from './supabase'

const memoria = new Map<string, Promise<boolean>>()

/** Una sola domanda al server per persona e per sessione dell'app (un cambio di piano si vede alla riapertura). */
export function leggiPremium(uid: string | undefined): Promise<boolean> {
  if (!supabase || !uid) return Promise.resolve(false)
  let p = memoria.get(uid)
  if (!p) {
    p = Promise.resolve(supabase.rpc('sono_premium')).then(
      ({ data, error }) => !error && data === true,
      () => false,
    )
    memoria.set(uid, p)
  }
  return p
}

/** `true` solo quando il server ha detto che si ha il premium. */
export function usePremium(): boolean {
  const uid = useAuth().session?.user.id
  const [si, setSi] = useState(false)
  useEffect(() => {
    let vivo = true
    setSi(false)
    void leggiPremium(uid).then((v) => vivo && setSi(v))
    return () => {
      vivo = false
    }
  }, [uid])
  return si
}
