// Quante attese del server ci sono in questo momento, per bloccare tutta la pagina (vedi `BarraAttesa` in
// src/faraway/Attesa.tsx). Sta qui, senza React, perché lo usano anche l'accesso (auth) e il tasto indietro di Android.
let fuori = 0
let daRun = false
const ascoltatori = new Set<() => void>()
const avvisa = () => ascoltatori.forEach((f) => f())

export const iscrivitiAttesa = (f: () => void) => (ascoltatori.add(f), () => void ascoltatori.delete(f))

/** true finché la pagina è bloccata da un'attesa: il tasto indietro di Android non deve fare niente. */
export const paginaBloccata = (): boolean => fuori > 0 || daRun

/** Lo dice `BarraAttesa`: c'è una scrittura in corso dentro `run` (state/trips). */
export function impostaAttesaDaRun(on: boolean): void {
  if (daRun === on) return
  daRun = on
  avvisa()
}

/** Esegue un'operazione che aspetta il server fuori da `run` (accesso, nome del profilo…) e intanto blocca tutta la pagina. */
export async function attendi<T>(job: () => Promise<T>): Promise<T> {
  fuori += 1
  avvisa()
  try {
    return await job()
  } finally {
    fuori = Math.max(0, fuori - 1)
    avvisa()
  }
}
