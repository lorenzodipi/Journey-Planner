// Struttura delle schermate Faraway: barra in alto (grande o con «indietro»), contenuto,
// barra delle schede (BarraSchede) e pulsante volante «+ …» (FAB), come nel mock.
import type { CSSProperties, ReactNode } from 'react'
import { Children, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'wouter'
import { cx } from './cx'
import { tornaSu } from '../lib/indietro'
import { useVaiAllErrore } from './useVaiAllErrore'
import { Sv, TAB_PATHS } from './icons'
import { PulsanteIcona } from './base'
import { PillolaOffline, StatoRete } from './Rete'
import { useNovitaRimborsi, useRichiesteDaDecidere } from '../pages/spese/Rimborsi'
import { useTrips } from '../state/trip'
import { paginaPermessa, soloLettura } from '../lib/ruolo'
import { apriAssistente, useAssistenteAperto } from '../lib/assistenteStato'
import { Mascotte } from './Mascotte'
import { t as tt, tc, tv } from '../i18n'

const TABS = [
  { href: '/', label: 'Oggi' },
  { href: '/giorni', label: 'Giorni' },
  { href: '/luoghi', label: 'Luoghi' },
  { href: '/spese', label: 'Spese' },
  { href: '/altro', label: 'Altro' },
] as const

export type TabName = (typeof TABS)[number]['label']

/** Quale scheda è attiva per una rotta. */
export function tabFor(location: string): TabName {
  if (location === '/' || location === '') return 'Oggi'
  if (location.startsWith('/giorni')) return 'Giorni'
  if (location.startsWith('/luoghi')) return 'Luoghi'
  if (location.startsWith('/spese')) return 'Spese'
  return 'Altro'
}

/** Barra delle schede (componente BarraSchede): pillola sull'icona attiva, etichetta sotto, area sicura in basso. */
export function BarraSchede() {
  const [location] = useLocation()
  const active = tabFor(location)
  const attivo = useTrips().active
  const richieste = useRichiesteDaDecidere(attivo).length + useNovitaRimborsi(attivo).nuovi.length
  const schede = soloLettura(attivo) ? TABS.filter((t) => paginaPermessa(t.href, attivo)) : TABS
  return (
    <>
    <nav className={cx('fa-tabs', schede.length === 3 && 'tre')} aria-label={tt('Sezioni')}>
      {schede.map((t) => {
        const on = t.label === active
        return (
          <Link key={t.href} href={t.href} className={cx('fa-tab', on && 'on')} aria-current={on ? 'page' : undefined}>
            <span className="pill">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {TAB_PATHS[t.label]}
              </svg>
              {t.label === 'Spese' && richieste > 0 ? <span className="fa-tbn" role="img" aria-label={tt('{richieste} richieste di rimborso da confermare', { richieste })}>{richieste}</span> : null}
            </span>
            <span className="tl" data-adatta="">{t.label === 'Altro' ? tc('Altro', 'scheda') : tv(t.label)}</span>
          </Link>
        )
      })}
      {attivo ? (
        <button type="button" className="fa-tab ai" onClick={apriAssistente}>
          <span className="pill">
            <Mascotte braccia={false} />
          </span>
          <span className="tl" data-adatta="">
            {tt('Assistente')}
          </span>
        </button>
      ) : null}
    </nav>
    {attivo ? <MascotteBarra /> : null}
    </>
  )
}

/**
 * Ingresso dell'assistente sul telefono: la mascotte appoggiata sulla linea della barra in basso, a sinistra (i «+» delle
 * pagine stanno a destra). Sta dietro la barra con le manine sul bordo; scorrendo verso il basso si abbassa un po', risalendo
 * torna su. Dagli 840 px (barra laterale) non c'è: c'è la voce «Assistente» in fondo alla barra.
 */
function MascotteBarra() {
  const aperto = useAssistenteAperto()
  const [giu, setGiu] = useState(false)
  const [salta, setSalta] = useState(false)
  useEffect(() => {
    let y = -1
    const suScorri = (e: Event) => {
      const el = e.target instanceof Element ? e.target : document.scrollingElement
      if (!el || el.closest?.('dialog')) return
      const ora = el.scrollTop
      if (y >= 0 && ora - y > 4 && ora > 16) setGiu(true)
      else if (y >= 0 && ora - y < -4) setGiu(false)
      y = ora
    }
    document.addEventListener('scroll', suScorri, { capture: true, passive: true })
    return () => document.removeEventListener('scroll', suScorri, { capture: true })
  }, [])
  const apri = () => {
    setSalta(true)
    window.setTimeout(() => (setSalta(false), apriAssistente()), 160)
  }
  return (
    <>
      <button type="button" className={cx('fa-ai', giu && 'giu', salta && 'salta', aperto && 'via')} aria-label={tt('Apri l\'assistente')} onClick={apri}>
        <span className="mb">
          <Mascotte braccia={false} />
        </span>
      </button>
      <span className={cx('fa-ai-mani', (giu || aperto) && 'via')} aria-hidden="true">
        <i />
        <i />
      </span>
    </>
  )
}

/**
 * Due colonne affiancate dagli 840 px (pieghevoli aperti in orizzontale, tablet, computer: dove c'è la barra laterale); sul telefono non esiste (display: contents), quindi
 * ordine, spazi e aspetto restano quelli di sempre. Con la piega verticale le colonne si dividono esattamente sulla piega.
 * Figli diretti senza `Colonna`: a righe, 1 a sinistra, 2 a destra, 3 sotto l'1 e così via (con `uguali` le card della stessa
 * riga hanno la stessa altezza). Con `Colonna` si sceglie il lato; `alta` occupa due righe.
 */
export function Affianca({ children, className, pesi, uguali }: { children: ReactNode; className?: string; pesi?: number[]; uguali?: boolean }) {
  // `uguali`: le card della stessa riga hanno la stessa altezza (la più bassa si allunga fino alla più alta)
  if (!pesi) return <DueColonne className={cx(uguali && 'fa-uguali', className)}>{children}</DueColonne>
  // Elenco di gruppi: due colonne indipendenti (nessuna riga in comune, quindi nessun vuoto) divise dove i pesi si
  // bilanciano. L'ordine resta quello del codice (prima tutta la sinistra), così sul telefono e per lo screen reader non cambia nulla.
  const figli = Children.toArray(children)
  // un gruppo solo resta in una colonna (a sinistra), mai a tutta larghezza
  if (figli.length < 2) return <div className={cx('fa-duo', className)}><Colonna lato="sinistra">{figli}</Colonna></div>
  const k = taglio(pesi.length === figli.length ? pesi : figli.map(() => 1))
  return (
    <div className={cx('fa-duo', className)}>
      <Colonna lato="sinistra">{figli.slice(0, k)}</Colonna>
      <Colonna lato="destra">{figli.slice(k)}</Colonna>
    </div>
  )
}

/** Il gruppo `mobile` (il secondo di sinistra) passa a destra, sotto la colonna alta, solo se lì ci sta senza superare il
 *  primo gruppo di sinistra: così la destra non resta vuota quando ha poco, e non si allunga quando ha molto. */
export function spostaADestra(primoSinistra: number, alta: number, mobile: number, spazio = 16): boolean {
  return primoSinistra > 0 && alta + spazio + mobile <= primoSinistra
}

function DueColonne({ children, className }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [destra, setDestra] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const misura = () => {
      // le colonne esistono solo come griglia (da 840 px, non a libro mezzo aperto né nel pannello di Giorni)
      if (getComputedStyle(el).display !== 'grid') return setDestra(false)
      const l = el.querySelector<HTMLElement>(':scope>.fa-duo-c.l:not(.mob)')
      const a = el.querySelector<HTMLElement>(':scope>.fa-duo-c.alta')
      const m = el.querySelector<HTMLElement>(':scope>.fa-duo-c.mob')
      if (!l || !a || !m) return setDestra(false)
      const h = (x: HTMLElement) => x.getBoundingClientRect().height
      setDestra(spostaADestra(h(l), h(a), h(m)))
    }
    const ro = new ResizeObserver(misura)
    for (const c of Array.from(el.children)) ro.observe(c)
    ro.observe(el)
    misura()
    return () => ro.disconnect()
  })
  return (
    <div ref={box} className={cx('fa-duo', className)} data-mobile-a-destra={destra || undefined}>
      {children}
    </div>
  )
}

/** Dove dividere una sequenza di pesi in due parti consecutive il più possibile uguali (almeno uno per parte). */
export function taglio(pesi: number[]): number {
  const tot = pesi.reduce((a, b) => a + b, 0)
  let k = 1, best = Infinity, acc = 0
  for (let i = 1; i < pesi.length; i++) {
    acc += pesi[i - 1]
    const d = Math.abs(tot - 2 * acc)
    if (d < best) (best = d), (k = i)
  }
  return k
}

/** Un gruppo di elementi nella stessa colonna di `Affianca` (sul telefono anche questo è trasparente); `tutta` va da un bordo all'altro. */
export function Colonna({ lato, alta, mobile, children }: { lato: 'sinistra' | 'destra' | 'tutta'; alta?: boolean; /** secondo gruppo di sinistra che passa sotto la colonna alta se lì c'è posto (vedi `spostaADestra`) */ mobile?: boolean; children: ReactNode }) {
  return <div className={cx('fa-duo-c', lato === 'sinistra' ? 'l' : lato === 'destra' ? 'r' : 'tutta', alta && 'alta', mobile && 'mob')}>{children}</div>
}

/** Barra grande delle pagine principali: azioni rotonde in alto a destra, titolo grande e sottotitolo. */
export function BarraGrande({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="fa-bar">
      <div className="tp">{actions}</div>
      <h1>{title}</h1>
      {sub ? <span className="sub">{sub}</span> : null}
    </div>
  )
}

/** «Indietro» in alto a sinistra: sale sempre alla pagina madre `madre` (es. «Giorni»), non alla pagina precedente. */
export function useBack(madre: string) {
  return () => tornaSu(madre)
}

/** Barra delle pagine secondarie: «indietro» a sinistra, titolo al centro, azione a destra. */
export function BarraIndietro({ title, back, right, senzaIndietro }: { title: ReactNode; back: string; right?: ReactNode; senzaIndietro?: boolean }) {
  const goBack = useBack(back)
  return (
    <div className="fa-bar">
      <div className="tp back">
        {senzaIndietro ? <span aria-hidden="true" style={{ minWidth: 44 }} /> : <PulsanteIcona icon="back" label={tt('Indietro')} onPress={goBack} />}
        <h1 className="mid" data-adatta="" data-adatta-min="0.75">{title}</h1>
        <span style={{ display: 'flex', gap: 8, minWidth: 44, justifyContent: 'flex-end' }}>{right}</span>
      </div>
    </div>
  )
}

/** Pulsante volante «+ Cosa» in basso a destra: testo bianco in chiaro e in scuro. */
export function Fab({ label, onPress, aria }: { label: string; onPress: () => void; aria?: string }) {
  return (
    <button type="button" className="fa-fab" onClick={onPress} aria-label={aria ?? tt('Aggiungi {v0}', { v0: label.toLowerCase() })}>
      <Sv name="plus" size={24} />
      {label}
    </button>
  )
}

interface ScreenProps {
  bar?: ReactNode
  children: ReactNode
  /** Mostra la barra delle schede (pagine principali e sezioni di Altro). */
  tabs?: boolean
  fab?: { label: string; onPress: () => void; aria?: string } | null
  /** Spazio tra le sezioni (15px nelle Home e nelle liste). */
  gap?: number
  mainStyle?: CSSProperties
  overlay?: ReactNode
  className?: string
  /** Contenuto senza il <main> con i margini (es. la Mappa a tutto schermo). */
  bare?: boolean
  /** Banner delle modifiche in coda in cima e «Sei offline» in fondo (#49); `pill: false` senza la pillola. */
  rete?: boolean | { pill: false }
  /** Testa (barra e `fissa`) in cima che si nasconde scorrendo giù e ricompare risalendo. È così in ogni pagina con una
   *  barra; `fisso={false}` la lascia scorrere via con il resto. */
  fisso?: boolean
  /** Contenuto che sta nella testa sotto la barra (ricerca, scelta della vista, filtri). Da un componente figlio si usa `<InTesta>`. */
  fissa?: ReactNode
  /** Pagina dentro un pannello di un'altra (Giorno accanto a Giorni): niente schede e non tocca lo stato della pagina. */
  incastrata?: boolean
}

/**
 * Testa della pagina (barra e `fissa`): scorrendo verso il basso si nasconde tutta, appena si torna un po' su ricompare,
 * come nelle app di iPhone e Android (sotto l'orologio resta la fascia `.fa-orologio`). In cima alla pagina, con il focus dentro (tastiera, ricerca aperta) o con un foglio
 * aperto resta visibile. Dice anche quando il contenuto sta scorrendo sotto di lei (per il filo sottile in fondo) e tiene
 * in `--head-h` la sua altezza, così `scrollIntoView` e i salti ai punti della pagina non finiscono nascosti dietro.
 */
function useTestaFissa(attiva: boolean, incastrata: boolean) {
  const testa = useRef<HTMLDivElement>(null)
  const sentinella = useRef<HTMLDivElement>(null)
  const [scorre, setScorre] = useState(false)
  const [nascosta, setNascosta] = useState(false)
  useEffect(() => {
    if (!attiva || !sentinella.current) return
    const io = new IntersectionObserver(([e]) => setScorre(!e.isIntersecting), { threshold: 0 })
    io.observe(sentinella.current)
    return () => io.disconnect()
  }, [attiva])
  useEffect(() => {
    const el = testa.current
    // la pagina dentro un pannello non tocca l'altezza della testa della pagina che la contiene
    if (!attiva || !el || incastrata) return
    const root = document.documentElement
    const misura = () => root.style.setProperty('--head-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    misura()
    const ro = new ResizeObserver(misura)
    ro.observe(el)
    return () => {
      ro.disconnect()
      root.style.removeProperty('--head-h')
    }
  }, [attiva, incastrata])
  useEffect(() => {
    const el = testa.current
    if (!attiva || !el) return
    // dentro un pannello che scorre da solo (il giorno accanto a Giorni) si guarda il pannello, altrimenti la finestra
    const pannello = el.closest<HTMLElement>('.fa-gpanel')
    const pos = () => (pannello ? pannello.scrollTop : window.scrollY)
    const massimo = () => (pannello ? pannello.scrollHeight - pannello.clientHeight : document.documentElement.scrollHeight - window.innerHeight)
    let ultima = pos()
    let verso = 0 // quanto si è scorso nella stessa direzione
    let raf = 0
    const giro = () => {
      raf = 0
      // l'elastico di iOS in cima e in fondo non conta come scorrimento
      const y = Math.min(Math.max(pos(), 0), Math.max(massimo(), 0))
      const d = y - ultima
      ultima = y
      if (d === 0) return
      verso = Math.sign(d) === Math.sign(verso) ? verso + d : d
      const alta = el.offsetHeight
      // con un foglio aperto la pagina sotto è ferma: niente da cambiare
      if (document.querySelector('dialog[open]')) return
      if (y <= alta) setNascosta(false)
      else if (el.contains(document.activeElement)) setNascosta(false)
      else if (verso > 8) setNascosta(true)
      else if (verso < -8) setNascosta(false)
    }
    const suScorri = () => {
      if (!raf) raf = requestAnimationFrame(giro)
    }
    // il focus che entra nella testa (Tab, ricerca) la fa ricomparire
    const suFocus = () => setNascosta(false)
    const bersaglio: HTMLElement | Window = pannello ?? window
    bersaglio.addEventListener('scroll', suScorri, { passive: true })
    el.addEventListener('focusin', suFocus)
    return () => {
      bersaglio.removeEventListener('scroll', suScorri)
      el.removeEventListener('focusin', suFocus)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [attiva])
  return { testa, sentinella, scorre, nascosta }
}

const PostoTesta = createContext<{ posto: HTMLDivElement | null } | null>(null)

/**
 * Porta i figli nella testa della pagina, sotto la barra (es. i filtri del bilancio, che nascono dentro un elenco):
 * così si nascondono e ricompaiono con lei. Senza testa (pagina senza barra) restano dove sono.
 */
export function InTesta({ children }: { children: ReactNode }) {
  const ctx = useContext(PostoTesta)
  if (!ctx) return <>{children}</>
  return ctx.posto ? createPortal(children, ctx.posto) : null
}

/** Una schermata dell'app: la «cornice del telefono» del mock è la pagina intera. */
export function Schermata({ bar, children, tabs = true, fab, gap, mainStyle, overlay, className, bare, rete = true, fisso, fissa, incastrata }: ScreenProps) {
  const main = useRef<HTMLElement>(null)
  const fissata = !bare && (fisso ?? !!bar)
  const { testa, sentinella, scorre, nascosta } = useTestaFissa(fissata, !!incastrata)
  // posto nella testa per i controlli che vengono da un figlio (<InTesta>); la riga vuota non si vede (CSS, .fa-posto)
  const [posto, setPosto] = useState<HTMLDivElement | null>(null)
  const testaCtx = useMemo(() => (fissata ? { posto } : null), [fissata, posto])
  useVaiAllErrore(main)
  useEffect(() => {
    if (incastrata) return
    const root = document.documentElement
    if (tabs) root.removeAttribute('data-no-tabs')
    else root.setAttribute('data-no-tabs', '')
  }, [tabs, incastrata])
  return (
    <div className={cx('fa-phone', tabs && 'has-tabs', fab && 'has-fab', className)}>
      {fissata ? (
        <>
          <div ref={sentinella} className="fa-sent" aria-hidden="true" />
          <div className="fa-orologio" aria-hidden="true" />
          <div ref={testa} className="fa-head" data-scrolled={scorre || undefined} data-nascosta={nascosta || undefined}>
            <div className="fa-top" />
            {bar}
            <div className="fa-fissa">
              {fissa}
              <div ref={setPosto} className="fa-posto" />
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="fa-top" />
          {bar}
        </>
      )}
      <PostoTesta.Provider value={testaCtx}>
        {bare ? (
          children
        ) : (
          <main ref={main} className="fa-main" style={{ ...(gap ? { gap } : null), ...mainStyle }}>
            {rete ? <StatoRete /> : null}
            {children}
            {rete === true ? <PillolaOffline /> : null}
          </main>
        )}
      </PostoTesta.Provider>
      {tabs ? <BarraSchede /> : null}
      {fab ? <Fab {...fab} /> : null}
      {overlay}
    </div>
  )
}
