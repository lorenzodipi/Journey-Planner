// Tetto di spesa dell'Assistente per persona (migrazione 0067). Funzioni pure: le usa la funzione e i test dell'app.
//
// Conti (16/12/2026), pensati per un premium da 9,90 € a persona, nel caso peggiore che sia annuale:
// 9,90 € − IVA 22% = 8,11 €; − commissione degli store 15% = circa 6,90 € netti all'anno.
// Tetto: 0,10 $ al mese a persona (circa 1,10 € all'anno, al massimo il 16% del netto, solo per chi lo usa tutto ogni mese).
// Con Haiku 5.5 una domanda costa circa 0,001 $ (riassunto del viaggio + conversazione + risposta), quindi il tetto vale
// circa 100 domande al mese; con un premium mensile il peso scende sotto il 2%.
// In più un massimo di domande al giorno, perché un abuso non bruci il mese in un'ora.

/** Prezzi di Claude Haiku 5.5 in dollari per milione di token (fino a 100.000 token di richiesta). */
export const PREZZI = { input: 0.1, output: 0.5, cacheScrittura: 0.125, cacheLettura: 0.01 }
/** Sopra i 100.000 token di richiesta Anthropic moltiplica tutti i prezzi per 5. */
export const SOGLIA_TOKEN = 100_000
export const MOLTIPLICATORE_SOPRA_SOGLIA = 5

/** Tetto al mese per persona, in milionesimi di dollaro (100.000 = 0,10 $). */
export const TETTO_MESE_MICRO = 100_000
/** Domande al giorno per persona. */
export const DOMANDE_GIORNO = 30

export interface Uso {
  input_tokens?: number
  output_tokens?: number
  cache_creation_input_tokens?: number
  cache_read_input_tokens?: number
}

const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0)

/** Costo di una risposta in milionesimi di dollaro, arrotondato per eccesso (mai sotto 1 se c'è stato uso). */
export function costoMicro(uso: Uso | null | undefined): number {
  if (!uso) return 0
  const input = n(uso.input_tokens)
  const output = n(uso.output_tokens)
  const scrittura = n(uso.cache_creation_input_tokens)
  const lettura = n(uso.cache_read_input_tokens)
  const molt = input + scrittura + lettura > SOGLIA_TOKEN ? MOLTIPLICATORE_SOPRA_SOGLIA : 1
  // $ per milione di token × token = milionesimi di dollaro
  const micro = (input * PREZZI.input + output * PREZZI.output + scrittura * PREZZI.cacheScrittura + lettura * PREZZI.cacheLettura) * molt
  return Math.ceil(micro)
}
