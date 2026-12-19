import { Capacitor } from '@capacitor/core'

/** Da sito sul computer (mouse) l'ora si scrive a mano e la rotellina si apre dall'icona del campo; nell'app e sul telefono si apre al tocco. */
export function selettoreAlTocco(): boolean {
  if (typeof window === 'undefined') return true
  if (__NATIVE__ && Capacitor.isNativePlatform()) return true
  return !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
}

// Apre il selettore dell'orario del browser al tocco sul campo (da computer, sul sito, no: lì si scrive).
export function apriSelettore(el: HTMLInputElement): void {
  if (!selettoreAlTocco()) return
  try {
    el.showPicker?.()
  } catch {
    // il browser non lo permette (es. fuori da un gesto dell'utente): resta il campo normale
  }
}
