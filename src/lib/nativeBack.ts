// Tasto/gesto "indietro" dell'app Android. Capacitor non lo gestisce da solo: senza questo
// il gesto non fa nulla o chiude l'app. Si importa SOLO dentro `if (__NATIVE__)`.
import { App } from '@capacitor/app'
import { topDialog } from '../ui/dialogStack'
import { paginaBloccata } from './attesa'
import { genitore, percorsoAttuale, tornaSu } from './indietro'

const isHome = () => {
  const h = location.hash.replace(/^#/, '')
  return h === '' || h === '/'
}

/**
 * «Indietro» dell'app, uguale per il tasto Android e per lo swipe dal bordo di iOS.
 * Restituisce `false` se non c'è nulla a cui tornare (già su «Oggi», nessun pannello aperto).
 */
export function goBack(): boolean {
  // 1) un pannello aperto (nuova tappa, modifica…) si chiude per primo
  // (il più in alto è quello aperto per ultimo: una conferma o un selettore si chiudono prima del pannello sotto)
  const top = topDialog()
  if (top) {
    // un foglio a passi può tenere per sé «indietro» (torna al passo prima): glielo si chiede come fa Esc
    if (top.dispatchEvent(new Event('cancel', { cancelable: true }))) top.close()
    return true
  }
  // 2) poi si esce da una modalità della pagina (es. selezione multipla dei luoghi). Una card aperta nella pagina
  //    NON si richiude: «indietro» torna alla pagina precedente, come nelle app di sistema.
  if (document.documentElement.hasAttribute('data-card-open')) {
    window.dispatchEvent(new Event('fa:close-card'))
    return true
  }
  // 3) da una pagina interna si sale alla pagina madre (da un giorno a «Giorni»), come il bottone in alto a sinistra
  const madre = genitore(percorsoAttuale(), (history.state as { from?: string } | null)?.from)
  if (madre) {
    tornaSu(madre)
    return true
  }
  // 4) da una scheda principale torna alla pagina precedente; se non ce n'è, va a "Oggi"
  if (!isHome()) {
    const before = location.hash
    history.back()
    setTimeout(() => {
      if (location.hash === before) location.hash = '#/'
    }, 200)
    return true
  }
  return false
}

export function setupNativeBack(): void {
  void App.addListener('backButton', () => {
    // pagina bloccata da un'attesa del server (BarraAttesa): indietro non fa niente, finisce da sola
    if (paginaBloccata()) return
    // già su "Oggi": esce dall'app
    if (!goBack()) void App.exitApp()
  })
}
