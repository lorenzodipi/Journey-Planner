// Stato degli amici, uno per tutta l'app: solo in memoria (sono nomi di altre persone), legato all'account che li ha letti.
import { useEffect, useSyncExternalStore } from 'react'
import type { Amicizie } from '../lib/amici'
import { leggiAmicizie } from '../lib/amiciApi'
import { useAuth } from '../lib/auth'

export interface StatoAmici extends Amicizie {
  /** 'attesa' alla prima lettura; 'errore' solo se non c'è ancora niente da mostrare */
  stato: 'attesa' | 'pronto' | 'errore'
}
const VUOTO: StatoAmici = { username: null, amici: [], ricevute: [], inviate: [], stato: 'attesa' }
/** anteprima demo: nessun account, quindi nessun amico; con i dati salvati (senza accesso) non si possono leggere */
const DEMO: StatoAmici = { ...VUOTO, stato: 'pronto' }
const FUORI: StatoAmici = { ...VUOTO, stato: 'errore' }
const FRESCO_MS = 30_000

let di: string | undefined
let ora: StatoAmici = VUOTO
let letto = 0
let giro = 0
const ascoltatori = new Set<() => void>()
const imposta = (s: StatoAmici) => {
  ora = s
  ascoltatori.forEach((f) => f())
}

const iscrivi = (f: () => void) => {
  ascoltatori.add(f)
  return () => void ascoltatori.delete(f)
}

/** Rilegge dal server. Una risposta vecchia (altro account, o superata da una lettura più nuova) si butta. */
export async function ricaricaAmici(): Promise<void> {
  const uid = di
  if (!uid) return
  const mio = ++giro
  letto = Date.now()
  try {
    const a = await leggiAmicizie()
    if (uid === di && mio === giro) imposta({ ...a, stato: 'pronto' })
  } catch (e) {
    console.error('[faraway] amici non letti', e)
    if (uid === di && mio === giro) {
      letto = 0
      if (ora.stato !== 'pronto') imposta({ ...VUOTO, stato: 'errore' })
    }
  }
}

/** Amici, richieste e username di chi usa l'app; si rileggono aprendo la pagina e tornando nell'app. */
export function useAmici(): StatoAmici {
  const auth = useAuth()
  const uid = auth.status === 'signed-in' ? auth.session?.user.id : undefined
  const s = useSyncExternalStore(iscrivi, () => ora)
  useEffect(() => {
    if (uid !== di) {
      di = uid
      letto = 0
      imposta(VUOTO)
    }
    const rileggi = () => {
      if (document.visibilityState === 'visible' && Date.now() - letto > FRESCO_MS) void ricaricaAmici()
    }
    rileggi()
    document.addEventListener('visibilitychange', rileggi)
    return () => document.removeEventListener('visibilitychange', rileggi)
  }, [uid])
  if (!uid) return auth.status === 'demo' ? DEMO : auth.status === 'loading' ? VUOTO : FUORI
  return uid === di ? s : VUOTO
}
