// Foglio dell'assistente aperto o chiuso: lo aprono la mascotte sulla barra in basso e la voce «Assistente» della barra
// laterale; il foglio sta nella radice dell'app (AssistenteFoglio) così la conversazione resta tra un'apertura e l'altra.
import { useSyncExternalStore } from 'react'

let aperto = false
const ascolta = new Set<() => void>()
const avvisa = () => ascolta.forEach((f) => f())

export function apriAssistente() {
  aperto = true
  avvisa()
}

export function chiudiAssistente() {
  aperto = false
  avvisa()
}

export function useAssistenteAperto(): boolean {
  return useSyncExternalStore(
    (f) => (ascolta.add(f), () => ascolta.delete(f)),
    () => aperto,
    () => false,
  )
}
