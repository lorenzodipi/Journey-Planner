import { Capacitor } from '@capacitor/core'

/**
 * Il selettore dell'ora si apre al tocco sul campo nell'app e sui telefoni. Da computer (mouse) no: con la rotellina di Chrome
 * aperta i tasti vanno alla rotellina e non al campo, quindi lì il clic serve a scrivere e la rotellina si apre dall'icona.
 */
export function selettoreAlTocco(): boolean {
  if (typeof window === 'undefined') return true
  if (__NATIVE__ && Capacitor.isNativePlatform()) return true
  return !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches
}

// Apre il selettore del browser (rotellina dell'ora, calendario della data).
export function apriSelettore(el: HTMLInputElement): void {
  try {
    el.showPicker?.()
  } catch {
    // il browser non lo permette (es. fuori da un gesto dell'utente): resta il campo normale
  }
}
