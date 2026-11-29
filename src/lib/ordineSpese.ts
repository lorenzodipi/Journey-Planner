// L'ordine delle spese, «le più recenti in alto». Le spese scritte a mano hanno tutte come ora le 12:00 del loro giorno, quindi
// nello stesso giorno `spentAt` è uguale e decide quando sono state inserite (`createdAt`): l'ultima inserita sta sopra.
// Le date si confrontano come istanti, non come testo: la spesa appena salvata sul telefono ha `…T03:00:00.000Z`, quella
// letta dal server `…T03:00:00+00:00` (stesso istante); confrontate come testo la nuova finiva in fondo per un attimo.

interface ConData {
  spentAt: string
  createdAt?: string
}

const ms = (d: string | undefined): number => {
  const n = d ? Date.parse(d) : NaN
  return Number.isNaN(n) ? -Infinity : n
}

/** Dal più recente al meno recente (istanti; date mancanti o non valide in fondo). */
export const piuRecenteIstante = (a: string | undefined, b: string | undefined): number => {
  const x = ms(a), y = ms(b)
  return x === y ? 0 : y > x ? 1 : -1
}

/** A parità di giorno, l'ultima inserita prima. */
export const poiInseritaPrima = (a: Pick<ConData, 'createdAt'>, b: Pick<ConData, 'createdAt'>): number => piuRecenteIstante(a.createdAt, b.createdAt)

/** Le più recenti prima: per data della spesa, poi per momento in cui è stata inserita. */
export const piuRecentiPrima = (a: ConData, b: ConData): number => piuRecenteIstante(a.spentAt, b.spentAt) || poiInseritaPrima(a, b)
