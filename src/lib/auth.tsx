import { createContext } from 'react'
import { describeError } from './db'
import { useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js'
import { SERVE_CODICE_INVITO } from './accesso'
import { attendi } from './attesa'
import { cancellaDatiLocali } from './datiLocali'
import { CHIAVE_SESSIONE, isSupabaseConfigured, provaPassword, supabase } from './supabase'
import { SITO, VERSIONE_TESTI_LEGALI } from './legale'
import { t } from '../i18n'

/** Cartella dello Storage con i file dei viaggi (stessa di `bookingFiles.ts`). */
const BUCKET_FILE = 'bookings'

/** Segnata all'accesso, tolta quando si sceglie il viaggio: l'app apre «Tutti i viaggi» invece dell'ultima pagina. */
export const SCEGLI_DOPO_ACCESSO = 'jp.scegliDopoAccesso'

/**
 * `unreachable`: il servizio non risponde entro il tempo limite (es. progetto Supabase in pausa, #25);
 * `saved`: si usano i dati salvati sul telefono finché il servizio non torna.
 */
export type AuthStatus = 'loading' | 'signed-out' | 'signed-in' | 'demo' | 'unreachable' | 'saved'

/** Tempo limite per sapere se si è dentro (#25). */
export const AUTH_TIMEOUT_MS = 12_000
const LAST_UID = 'jp.lastUid'
const NOME_PROFILO = 'jp.nomeProfilo'

/** Il nome scelto per il profilo (account) o, in demo e con i dati salvati, quello tenuto sul telefono. */
export function nomeProfiloDa(user: { user_metadata?: unknown } | null | undefined, sulTelefono = ''): string {
  // «display_name» è il campo «Display name» di Supabase (si vede e si corregge anche dalla dashboard);
  // «profile_name» è la chiave usata per poche ore in una versione precedente: si legge ancora, non si scrive più
  const meta = user?.user_metadata as { display_name?: unknown; profile_name?: unknown } | undefined
  const testo = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  return testo(meta?.display_name) || testo(meta?.profile_name) || sulTelefono.trim()
}

function leggiNomeTelefono(): string {
  try {
    return localStorage.getItem(NOME_PROFILO) ?? ''
  } catch {
    return ''
  }
}

/** L'ultimo account entrato su questo telefono: serve a riconoscere «me» nei dati salvati. */
export function lastUid(): string | null {
  try {
    return localStorage.getItem(LAST_UID)
  } catch {
    return null
  }
}

/** Errore dell'accesso: `daConfermare` quando l'account c'è ma l'email non è ancora confermata. */
export interface ErroreAccesso {
  messaggio: string
  daConfermare?: boolean
}

interface AuthValue {
  status: AuthStatus
  session: Session | null
  signIn: (email: string, password: string, captcha?: string) => Promise<ErroreAccesso | null>
  /** Iscrizione: l'account resta inattivo finché non si apre il link nell'email. Errore o `null`. */
  signUp: (dati: { nome: string; cognome: string; username: string; email: string; password: string; invito: string; captcha?: string }) => Promise<string | null>
  /** Rimanda l'email con il link di conferma. */
  rimandaConferma: (email: string, captcha?: string) => Promise<string | null>
  /** Recupero, passo 1: manda il codice (la risposta è la stessa anche se l'email non ha un account). */
  inviaCodice: (email: string, captcha?: string) => Promise<string | null>
  /** Recupero, passo 2: controlla il codice. Se va bene si è dentro, ma l'app resta nel recupero (`recupero`) fino al passo 3. */
  verificaCodice: (email: string, codice: string) => Promise<string | null>
  /** Recupero, passo 3: salva la nuova password, chiude le altre sessioni ed entra. */
  salvaNuovaPassword: (password: string) => Promise<string | null>
  /** Esce dal recupero a metà (dopo il codice): si torna fuori dall'account. */
  annullaRecupero: () => Promise<void>
  /** Cambio password da dentro l'app: serve quella attuale. Chiude le sessioni sugli altri dispositivi. */
  cambiaPassword: (attuale: string, nuova: string, captcha?: string) => Promise<string | null>
  /** Controlla la password dell'account senza cambiare nulla (per le azioni definitive). Errore o `null`. */
  verificaPassword: (password: string, captcha?: string) => Promise<string | null>
  /** Elimina l'account (logico: anonimizzato e disattivato, 0072): toglie i file, passa i viaggi condivisi al primo entrato ed esce. Errore o `null`. */
  eliminaAccount: () => Promise<string | null>
  /** Codice di recupero verificato, password nuova ancora da scegliere: l'app mostra il passo 3, non i viaggi. */
  recupero: boolean
  /** Esce dall'account; `dopo` = la pagina fuori dall'account dove andare (es. «/recupero»), altrimenti «Accedi». */
  signOut: (dopo?: string) => Promise<void>
  /** Il nome scelto per il profilo: è quello proposto in ogni nuovo viaggio (vuoto se non scelto). */
  profileName: string
  /** Cambia il nome del profilo; stringa vuota = tornare al nome dell'account. Restituisce un errore, o `null`. */
  setProfileName: (name: string) => Promise<string | null>
  /** Riprova a sapere se si è dentro. */
  retry: () => void
  /** Continua con i dati salvati sul telefono (servizio irraggiungibile). */
  useSaved: () => void
}

const AuthContext = createContext<AuthValue>({
  status: 'loading',
  session: null,
  signIn: async () => ({ messaggio: t('Non pronto') }),
  signUp: async () => t('Non pronto'),
  rimandaConferma: async () => t('Non pronto'),
  inviaCodice: async () => t('Non pronto'),
  verificaCodice: async () => t('Non pronto'),
  salvaNuovaPassword: async () => t('Non pronto'),
  annullaRecupero: async () => undefined,
  cambiaPassword: async () => t('Non pronto'),
  verificaPassword: async () => t('Non pronto'),
  eliminaAccount: async () => t('Non pronto'),
  recupero: false,
  signOut: async () => undefined,
  profileName: '',
  setProfileName: async () => t('Non pronto'),
  retry: () => undefined,
  useSaved: () => undefined,
})

/** Messaggio per chi usa l'app da un errore di Supabase Auth (mai il testo tecnico). */
export function translateError(e: { message: string; code?: string; status?: number }): string {
  const { message, code } = e
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) return t('Email o password non corrette. Controlla i dati e riprova.')
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) return t('Conferma prima la tua email: apri il link che ti abbiamo mandato.')
  if (code === 'otp_expired' || /token has expired|otp.*(expired|invalid)|invalid.*otp/i.test(message)) return t('Il codice non è giusto o è scaduto. Controllalo o fatti mandare un codice nuovo.')
  if (code === 'over_email_send_rate_limit' || /only request this after|email rate limit/i.test(message)) return t('Hai già chiesto un’email da poco. Aspetta un minuto e riprova.')
  if (code === 'over_request_rate_limit' || e.status === 429) return t('Troppi tentativi di fila. Aspetta qualche minuto e riprova.')
  if (code === 'same_password' || /should be different from the old/i.test(message)) return t('La nuova password deve essere diversa da quella di prima.')
  if (code === 'weak_password' || /password should be|weak password|known to be weak/i.test(message)) return t('Questa password non è abbastanza sicura: usane una più lunga, che non usi altrove.')
  if (code === 'signup_disabled' || /signups not allowed/i.test(message)) return t('Le iscrizioni sono chiuse per ora.')
  if (code === 'captcha_failed' || /captcha/i.test(message)) return t('Non siamo riusciti a verificare che non sei un robot. Riprova.')
  if (/failed to fetch|network/i.test(message)) return t('Nessuna connessione: per il primo accesso serve la rete.')
  return describeError({ message })
}

let paginaDopoUscita: string | null = null
/** La pagina dove andare appena usciti dall'account (una sola volta), o «/». */
export function prendiPaginaDopoUscita(): string {
  const p = paginaDopoUscita ?? '/'
  paginaDopoUscita = null
  return p
}

/** Dopo l'accesso si sceglie il viaggio (riaprendo l'app senza uscire, invece, si torna dov'eri). */
function segnaSceltaViaggio(si = true) {
  try {
    if (si) localStorage.setItem(SCEGLI_DOPO_ACCESSO, '1')
    else localStorage.removeItem(SCEGLI_DOPO_ACCESSO)
  } catch {
    // ignorato
  }
}

/**
 * La sessione ancora salvata sul telefono, anche col token scaduto. Offline, con il token d'accesso scaduto (dopo un'ora),
 * supabase-js non riesce a rinnovarlo e risponde «nessuna sessione» pur tenendola salvata: non è un'uscita. Si resta dentro
 * con i dati del telefono e il token si rinnova da solo appena torna la rete.
 */
export function sessioneSalvata(): Session | null {
  if (!CHIAVE_SESSIONE) return null
  try {
    const raw = localStorage.getItem(CHIAVE_SESSIONE)
    const s = raw ? (JSON.parse(raw) as Partial<Session> | null) : null
    return s && typeof s.access_token === 'string' && typeof s.refresh_token === 'string' && s.user?.id ? (s as Session) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // Senza variabili Supabase l'app parte in modalità demo (dati fittizi).
  const [status, setStatus] = useState<AuthStatus>(isSupabaseConfigured ? 'loading' : 'demo')
  const [session, setSession] = useState<Session | null>(null)

  const [attempt, setAttempt] = useState(0)
  const [nomeTelefono, setNomeTelefono] = useState(leggiNomeTelefono)
  const [recupero, setRecupero] = useState(false)

  useEffect(() => {
    if (!supabase) return
    let active = true
    let settled = false
    const timer = window.setTimeout(() => {
      if (active && !settled) setStatus((cur) => (cur === 'loading' ? 'unreachable' : cur))
    }, AUTH_TIMEOUT_MS)

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        settled = true
        if (!active) return
        // offline col token scaduto: la sessione è ancora salvata, quindi si è ancora dentro (non si cancella niente)
        const tenuta = !data.session && error && isAuthRetryableFetchError(error) ? sessioneSalvata() : null
        const s = data.session ?? tenuta
        setSession(s)
        setStatus(s ? 'signed-in' : 'signed-out')
      })
      .catch(() => {
        settled = true
        if (active) setStatus((cur) => (cur === 'loading' ? 'unreachable' : cur))
      })

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      settled = true
      // si esce solo con un'uscita vera (SIGNED_OUT): una sessione «vuota» per la rete assente, con la sessione ancora salvata, non conta
      if (!next && event !== 'SIGNED_OUT' && sessioneSalvata()) return
      setSession(next)
      setStatus(next ? 'signed-in' : 'signed-out')
    })

    return () => {
      active = false
      window.clearTimeout(timer)
      sub.subscription.unsubscribe()
    }
  }, [attempt])

  useEffect(() => {
    if (status === 'signed-out') setNomeTelefono('')
  }, [status])

  useEffect(() => {
    const uid = session?.user.id
    if (!uid) return
    try {
      localStorage.setItem(LAST_UID, uid)
    } catch {
      // ignorato
    }
  }, [session?.user.id])

  const value: AuthValue = {
    status,
    session,
    recupero,
    profileName: nomeProfiloDa(session?.user, nomeTelefono),
    async setProfileName(name) {
      const nuovo = name.trim().slice(0, 40)
      if (supabase && session) {
        const { error } = await attendi(() => supabase!.auth.updateUser({ data: { display_name: nuovo, profile_name: null } }))
        if (error) return translateError(error)
      }
      // sul telefono si tiene sempre una copia: serve in demo, con i dati salvati e se il servizio non risponde
      try {
        if (nuovo) localStorage.setItem(NOME_PROFILO, nuovo)
        else localStorage.removeItem(NOME_PROFILO)
      } catch {
        // ignorato
      }
      setNomeTelefono(nuovo)
      return null
    },
    async signIn(email, password, captcha) {
      if (!supabase) return { messaggio: t('Supabase non è configurato.') }
      // il segno va messo PRIMA: l'evento di accesso arriva mentre la richiesta è ancora in corso e l'app lo legge subito
      segnaSceltaViaggio()
      const { error } = await attendi(() => supabase!.auth.signInWithPassword({ email: email.trim(), password, ...(captcha ? { options: { captchaToken: captcha } } : {}) }))
      if (error) segnaSceltaViaggio(false)
      if (error) return { messaggio: translateError(error), ...(error.code === 'email_not_confirmed' || /email not confirmed/i.test(error.message) ? { daConfermare: true } : {}) }
      return null
    },
    async signUp({ nome, cognome, username, email, password, invito, captcha }) {
      if (!supabase) return t('Supabase non è configurato.')
      const { error } = await attendi(() =>
        supabase!.auth.signUp({
          email: email.trim(),
          password,
          options: {
            // il link dell'email apre il sito (anche dall'app): conferma l'account e dice di tornare ad accedere
            emailRedirectTo: `${SITO}/email-confermata`,
            ...(captcha ? { captchaToken: captcha } : {}),
            // il codice d'invito lo controlla il database (0070) e non resta salvato;
            // il nome del profilo (nome), il cognome, lo username (diventa suo alla conferma dell'email, se è libero: 0080), l'età minima dichiarata (solo l'esito) e la versione dei testi accettati, con la data
            data: { display_name: nome.trim().slice(0, 40), family_name: cognome.trim().slice(0, 40), username: username.trim().toLowerCase(), codice_invito: invito.trim(), eta_minima: true, testi_legali: VERSIONE_TESTI_LEGALI, testi_accettati_il: new Date().toISOString() },
          },
        }),
      )
      // un'email già iscritta non dà errore (Supabase non dice se un indirizzo ha un account): si mostra la stessa schermata
      if (!error) return null
      // Nessun dettaglio che aiuti chi prova a indovinare: codice d'invito sbagliato (0070, il database rifiuta l'utente),
      // email già presente o altro rifiuto del server danno tutti lo stesso messaggio. Restano distinti solo i casi che
      // non dicono nulla dell'account: rete assente, troppi tentativi, verifica anti-robot.
      const m = translateError(error)
      const innocui = [
        t('Troppi tentativi di fila. Aspetta qualche minuto e riprova.'),
        t('Hai già chiesto un’email da poco. Aspetta un minuto e riprova.'),
        t('Non siamo riusciti a verificare che non sei un robot. Riprova.'),
        t('Nessuna connessione: per il primo accesso serve la rete.'),
        t('Le iscrizioni sono chiuse per ora.'),
        t('Questa password non è abbastanza sicura: usane una più lunga, che non usi altrove.'),
      ]
      return innocui.includes(m) ? m : SERVE_CODICE_INVITO ? t('Non siamo riusciti a creare l’account. Controlla i dati e il codice d’invito e riprova.') : t('Non siamo riusciti a creare l’account. Controlla i dati e riprova.')
    },
    async rimandaConferma(email, captcha) {
      if (!supabase) return t('Supabase non è configurato.')
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: `${SITO}/email-confermata`, ...(captcha ? { captchaToken: captcha } : {}) } })
      return error ? translateError(error) : null
    },
    async inviaCodice(email, captcha) {
      if (!supabase) return t('Supabase non è configurato.')
      const { error } = await attendi(() => supabase!.auth.resetPasswordForEmail(email.trim(), captcha ? { captchaToken: captcha } : undefined))
      return error ? translateError(error) : null
    },
    async verificaCodice(email, codice) {
      if (!supabase) return t('Supabase non è configurato.')
      // prima del codice: appena entrati l'app deve restare sul passo 3, non aprire i viaggi
      setRecupero(true)
      const { error } = await attendi(() => supabase!.auth.verifyOtp({ email: email.trim(), token: codice.replace(/\s/g, ''), type: 'recovery' }))
      if (error) {
        setRecupero(false)
        return translateError(error)
      }
      return null
    },
    async salvaNuovaPassword(password) {
      if (!supabase) return t('Supabase non è configurato.')
      const { error } = await attendi(() => supabase!.auth.updateUser({ password }))
      if (error) return translateError(error)
      // dopo il recupero non si entra da soli: si esce da tutti i dispositivi (anche questo) e si torna ad «Accedi»
      // con la password nuova; chi aveva la vecchia (un telefono perso, per esempio) resta fuori
      await supabase.auth.signOut({ scope: 'global' }).catch(() => undefined)
      cancellaDatiLocali()
      setNomeTelefono('')
      setRecupero(false)
      return null
    },
    async annullaRecupero() {
      setRecupero(false)
      await supabase?.auth.signOut({ scope: 'local' })
    },
    async cambiaPassword(attuale, nuova, captcha) {
      if (!supabase || !session?.user.email) return t('Supabase non è configurato.')
      // si controlla la password attuale (vale anche come nuovo accesso recente, che Supabase può chiedere)
      const prova = await attendi(() => supabase!.auth.signInWithPassword({ email: session.user.email!, password: attuale, ...(captcha ? { options: { captchaToken: captcha } } : {}) }))
      if (prova.error) return prova.error.code === 'invalid_credentials' || /invalid login credentials/i.test(prova.error.message) ? t('La password attuale non è giusta.') : translateError(prova.error)
      const { error } = await attendi(() => supabase!.auth.updateUser({ password: nuova }))
      if (error) return translateError(error)
      await supabase.auth.signOut({ scope: 'others' }).catch(() => undefined)
      return null
    },
    async verificaPassword(password, captcha) {
      if (!supabase || !session?.user.email) return t('Supabase non è configurato.')
      const prova = await attendi(() => provaPassword(session.user.email!, password, captcha))
      if (prova.error) return prova.error.code === 'invalid_credentials' || /invalid login credentials/i.test(prova.error.message) ? t('La password non è giusta.') : translateError(prova.error)
      return null
    },
    async eliminaAccount() {
      if (!supabase || !session) return t('Supabase non è configurato.')
      const client = supabase
      try {
        const r = await attendi(async () => {
          // 1. i file da togliere dallo Storage, finché la sessione vale (i viaggi solo tuoi e i documenti non condivisi)
          const { data: percorsi, error: e1 } = await client.rpc('account_file_da_togliere')
          if (e1) return e1
          const lista = (percorsi as string[] | null) ?? []
          for (let i = 0; i < lista.length; i += 50) {
            const { error } = await client.storage.from(BUCKET_FILE).remove(lista.slice(i, i + 50))
            if (error) return error
          }
          // 2. l'eliminazione vera e propria sul server
          const { error: e2 } = await client.rpc('elimina_account')
          return e2
        })
        if (r) return describeError(r)
      } catch (e) {
        return describeError(e)
      }
      paginaDopoUscita = null
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
      cancellaDatiLocali()
      setNomeTelefono('')
      return null
    },
    async signOut(dopo) {
      paginaDopoUscita = dopo ?? null
      await supabase?.auth.signOut()
      // sul telefono non resta niente dell'account: copia dei viaggi, coda, nome, file, avvisi (vedi `cancellaDatiLocali`)
      cancellaDatiLocali()
      setNomeTelefono('')
    },
    retry() {
      setStatus('loading')
      setAttempt((n) => n + 1)
    },
    useSaved() {
      setStatus('saved')
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
