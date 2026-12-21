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

const CHIAVE_PREMIUM = 'jp.premium'

/**
 * Per le copie sui telefono (file offline): l'ultima risposta del server, ricordata, perché senza rete (proprio quando
 * le copie servono) la domanda non arriva e non si deve perdere ciò che è già sul telefono. Mai ricordato per un altro account.
 */
export async function premiumPerOffline(uid: string | undefined): Promise<boolean> {
  if (!supabase || !uid) return false
  const memo = (() => {
    try {
      return localStorage.getItem(CHIAVE_PREMIUM)
    } catch {
      return null
    }
  })()
  const ricordato = memo === `${uid}:1` ? true : memo === `${uid}:0` ? false : null
  if (!navigator.onLine) return ricordato ?? false
  const { data, error } = await Promise.resolve(supabase.rpc('sono_premium')).catch(() => ({ data: null, error: true as unknown }))
  if (error) return ricordato ?? false
  const si = data === true
  try {
    localStorage.setItem(CHIAVE_PREMIUM, `${uid}:${si ? 1 : 0}`)
  } catch {
    // storage bloccato: vale per ora
  }
  return si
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
