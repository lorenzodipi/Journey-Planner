import { useEffect, useLayoutEffect, useState } from 'react'
import { Redirect, Route, Router, Switch, useLocation } from 'wouter'
import type { ReactNode } from 'react'
import { navigate as hashNavigate, useHashLocation } from 'wouter/use-hash-location'
import { navigateClean, percorsoAttuale } from './lib/indietro'
import { paginaPermessa } from './lib/ruolo'
import { alCambioDiPagina, seguiPosizioni } from './lib/posizioni'
import { prendiPaginaDopoUscita, SCEGLI_DOPO_ACCESSO, useAuth } from './lib/auth'
import { paginaPubblicaDa } from './lib/legale'
import { useTrips } from './state/trip'
import { AlloggiPage } from './pages/alloggi/AlloggiPage'
import { NotificheHost } from './state/NotificheHost'
import { ViaggiPage } from './pages/viaggi/ViaggiPage'
import { ViaggiatoriPage } from './pages/altro/ViaggiatoriPage'
import { RegistroPage } from './pages/altro/RegistroPage'
import { DocumentiPage } from './pages/documenti/DocumentiPage'
import { AltroPage } from './pages/altro/AltroPage'
import { BudgetPage } from './pages/spese/BudgetPage'
import { Bilancio } from './pages/spese/Bilancio'
import { Dettaglio } from './pages/spese/Dettaglio'
import { SpesePage } from './pages/spese/SpesePage'
import { VoliPage } from './pages/voli/VoliPage'
import { ChecklistPage } from './pages/checklist/ChecklistPage'
import { PrenotazioniPage } from './pages/prenotazioni/PrenotazioniPage'
import { Giorni } from './pages/Giorni'
import { Giorno } from './pages/Giorno'
import { ImpostazioniPage } from './pages/altro/ImpostazioniPage'
import { ProfiloPage } from './pages/altro/ProfiloPage'
import { Accesso } from './pages/accesso/Accesso'
import { PaginaLegale } from './pages/legale/PaginaLegale'
import { EmailConfermata } from './pages/legale/EmailConfermata'
import { CambiaPasswordPage } from './pages/altro/CambiaPasswordPage'
import { AmiciPage } from './pages/altro/AmiciPage'
import { CercaAmicoPage } from './pages/altro/CercaAmicoPage'
import { SpillePage } from './pages/altro/SpillePage'
import { Luoghi } from './pages/Luoghi'
import { Oggi } from './pages/Oggi'
import { TrasportiPage } from './pages/trasporti/TrasportiPage'
import { PullToRefresh } from './ui/PullToRefresh'
import { ToastHost } from './ui/ToastHost'
import { BarraAttesa } from './faraway/Attesa'
import { AvvisoHost } from './faraway/AvvisoHost'
import { AssistenteFoglio } from './pages/assistente/AssistenteFoglio'
import { EmptyState } from './ui/PageHeader'
import { Sprite } from './ui/Sprite'
import { loadActiveId, loadSnapshot } from './lib/cache'
import { SchermataCaricamento, SchermataErrore } from './faraway/Rete'
import { t as tt } from './i18n'

const useHashLoc = (options?: Parameters<typeof useHashLocation>[0]): [string, typeof hashNavigate] => [useHashLocation(options)[0], navigateClean]
useHashLoc.hrefs = (href: string) => `#${href}`


/** Pagina nuova: riparte dall'alto. «Indietro»: la pagina madre ritrova la posizione di scorrimento che aveva (`lib/posizioni.ts`). */
function ScrollToTop() {
  const [location] = useLocation()
  useEffect(() => {
    try {
      history.scrollRestoration = 'manual'
    } catch {
      // ignorato
    }
    return seguiPosizioni()
  }, [])
  useLayoutEffect(() => alCambioDiPagina(), [location])
  return null
}

/** Il visualizzatore (0049) non apre Luoghi, Spese, Checklist, Prenotazioni, Documenti, Registro: torna a Oggi. */
function SoloPaginePermesse({ trip }: { trip: Parameters<typeof paginaPermessa>[1] }) {
  const [location, navigate] = useLocation()
  const ok = paginaPermessa(location, trip)
  useEffect(() => {
    if (!ok) navigate('/', { replace: true })
  }, [ok, navigate])
  return null
}

/** Pagine di `Accesso` (fuori dall'account) che una ricarica non deve riportare ad «Accedi». */
const PAGINE_SENZA_ACCESSO = ['/iscrizione', '/iscrizione/conferma', '/recupero', '/recupero/codice', '/recupero/nuova', '/privacy', '/termini']

export function App() {
  const auth = useAuth()
  const { active: trip, status, refresh } = useTrips()
  // appena fatto l'accesso si sceglie il viaggio; riaprendo l'app senza uscire dall'account si torna dov'eri
  const [daScegliere, setDaScegliere] = useState(() => {
    try {
      return localStorage.getItem(SCEGLI_DOPO_ACCESSO) === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    // l'accesso avviene con l'app già aperta: rileggo il segno quando si entra
    if (auth.status !== 'signed-in' || auth.recupero) return
    try {
      setDaScegliere(localStorage.getItem(SCEGLI_DOPO_ACCESSO) === '1')
    } catch {
      // ignorato
    }
  }, [auth.status, auth.recupero])
  useEffect(() => {
    // senza viaggi si resta in «Tutti i viaggi»: un viaggio che arriva (invito accettato) non si apre da solo,
    // lo apre chi usa l'app; il primo viaggio creato o duplicato si apre da sé (onChosen)
    if (status !== 'ready' || trip || daScegliere) return
    try {
      localStorage.setItem(SCEGLI_DOPO_ACCESSO, '1')
    } catch {
      // ignorato
    }
    setDaScegliere(true)
  }, [status, trip, daScegliere])

  // uscendo dall'account (o con la sessione scaduta) l'indirizzo torna a «/»: chi entra dopo non deve ritrovarsi nell'ultima pagina vista
  // dall'account precedente (es. il Profilo), ma nella scelta del viaggio
  // Ricaricando la pagina senza accesso (Crea account, Password dimenticata?, Privacy…) si resta dov'eri: il ritorno a «/» vale
  // solo per chi è appena uscito o ha la sessione scaduta su una pagina dell'account.
  useEffect(() => {
    if (auth.status !== 'signed-out') return
    if (PAGINE_SENZA_ACCESSO.includes(percorsoAttuale())) return
    navigateClean(prendiPaginaDopoUscita(), { replace: true })
  }, [auth.status])

  // avvio, errore e caricamento con gli stati del design system (#25, #49)
  const saved = loadSnapshot()
  const title = (saved?.trips.find((t) => t.id === loadActiveId()) ?? saved?.trips[0])?.title ?? tt('Faraway')
  const screen = (node: ReactNode) => (
    <Router hook={useHashLoc}>
      <Sprite />
      {node}
      <ToastHost />
      <BarraAttesa />
      <AvvisoHost />
    </Router>
  )
  // nella scelta del viaggio non c'è il resto dell'app, ma il profilo (icona in alto a destra) si apre lo stesso
  const sceltaViaggio = (onChosen: () => void) => (
    <Switch>
      <Route path="/altro/account">
        <ProfiloPage senzaSchede onChosen={onChosen} />
      </Route>
      <Route path="/altro/account/password">
        <CambiaPasswordPage />
      </Route>
      <Route path="/altro/account/spille">
        <SpillePage senzaSchede />
      </Route>
      <Route path="/altro/account/amici">
        <AmiciPage senzaSchede />
      </Route>
      <Route path="/altro/account/amici/cerca">
        <CercaAmicoPage senzaSchede />
      </Route>
      <Route path="/privacy">
        <PaginaLegale tipo="privacy" />
      </Route>
      <Route path="/termini">
        <PaginaLegale tipo="termini" />
      </Route>
      <Route>
        <ViaggiPage onChosen={onChosen} />
      </Route>
    </Switch>
  )
  // pagine pubbliche del sito (https://faraway-travel.it/privacy, /termini, /email-confermata): si aprono con o senza accesso
  const pubblica = __NATIVE__ ? null : paginaPubblicaDa(location.pathname, import.meta.env.BASE_URL)
  if (pubblica === 'email-confermata') return screen(<EmailConfermata />)
  if (pubblica) return screen(<PaginaLegale tipo={pubblica} fuori />)
  if (auth.status === 'loading') return screen(<SchermataCaricamento />)
  if (auth.status === 'unreachable') return screen(<SchermataErrore title={title} onRetry={auth.retry} onSaved={saved ? auth.useSaved : undefined} />)
  // fuori dall'account, e durante il recupero della password fino a quando la nuova non è salvata
  if (auth.status === 'signed-out' || auth.recupero) return screen(<Accesso />)
  if (status === 'loading') return screen(<SchermataCaricamento />)
  if (status === 'error') return screen(<SchermataErrore title={title} onRetry={() => void refresh()} />)

  // subito dopo l'accesso si sceglie quale viaggio aprire (#43), anche se ce n'è uno solo. Senza viaggi si vede lo stesso
  // «Tutti i viaggi» con lo stato vuoto: è chi entra a creare il primo (nessun foglio aperto da solo)
  if (!trip || (auth.status === 'signed-in' && daScegliere)) {
    const fatto = () => {
      try {
        localStorage.removeItem(SCEGLI_DOPO_ACCESSO)
      } catch {
        // ignorato
      }
      setDaScegliere(false)
    }
    return screen(sceltaViaggio(fatto))
  }

  return (
    <Router hook={useHashLoc}>
      <ScrollToTop />
      <SoloPaginePermesse trip={trip} />
      <Sprite />
      <div>
        {auth.status === 'demo' && (
          <p className="cap" style={{ textAlign: 'center', padding: 'calc(4px + env(safe-area-inset-top)) 16px 4px', background: 'var(--azzurro-soft)', color: 'var(--azzurro-ink)', fontWeight: 600 }}>
            {tt('Anteprima demo · dati fittizi')}
          </p>
        )}
        <Switch>
          <Route path="/" component={Oggi} />
          <Route path="/giorni" component={Giorni} />
          <Route path="/giorni/:id" component={Giorno} />
          <Route path="/luoghi" component={Luoghi} />
          <Route path="/mappa">
            <Redirect to="/luoghi?vista=mappa" replace />
          </Route>
          <Route path="/spese" component={SpesePage} />
          <Route path="/spese/budget" component={BudgetPage} />
          <Route path="/spese/dettaglio" component={Dettaglio} />
          <Route path="/spese/bilancio" component={Bilancio} />
          <Route path="/altro/budget">
            <Redirect to="/spese" replace />
          </Route>
          <Route path="/altro/spese">
            <Redirect to="/spese/dettaglio" replace />
          </Route>
          <Route path="/viaggi">
            <ViaggiPage />
          </Route>
          <Route path="/altro" component={AltroPage} />
          <Route path="/altro/dati">
            <Redirect to="/altro/impostazioni" replace />
          </Route>
          <Route path="/altro/viaggiatori" component={ViaggiatoriPage} />
          <Route path="/altro/alloggi" component={AlloggiPage} />
          <Route path="/altro/voli" component={VoliPage} />
          <Route path="/altro/trasporti" component={TrasportiPage} />
          <Route path="/altro/checklist" component={ChecklistPage} />
          <Route path="/altro/prenotazioni" component={PrenotazioniPage} />
          <Route path="/altro/documenti" component={DocumentiPage} />
          <Route path="/altro/registro" component={RegistroPage} />
          <Route path="/altro/cerca">
            <Redirect to="/altro" replace />
          </Route>
          <Route path="/altro/impostazioni" component={ImpostazioniPage} />
          <Route path="/altro/account">
            <ProfiloPage />
          </Route>
          <Route path="/altro/account/password">
            <CambiaPasswordPage />
          </Route>
          <Route path="/altro/account/spille">
            <SpillePage />
          </Route>
          <Route path="/altro/account/amici">
            <AmiciPage />
          </Route>
          <Route path="/altro/account/amici/cerca">
            <CercaAmicoPage />
          </Route>
          <Route path="/privacy">
            <PaginaLegale tipo="privacy" />
          </Route>
          <Route path="/termini">
            <PaginaLegale tipo="termini" />
          </Route>
          <Route>
            <main className="screen legacy">
              <EmptyState title={tt('Pagina non trovata')} text={tt('Torna alla scheda Oggi dalla barra in basso.')} />
            </main>
          </Route>
        </Switch>
      </div>
      <NotificheHost trip={trip} />
      <PullToRefresh />
      <ToastHost />
      <BarraAttesa />
      <AvvisoHost />
      <AssistenteFoglio />
    </Router>
  )
}
