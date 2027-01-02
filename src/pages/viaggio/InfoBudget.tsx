import { t as tt } from '../../i18n'

export const TITOLO_INFO_BUDGET = tt('Che cosa conta nel budget')
/** Testo della «i» del budget, lo stesso in «Nuovo viaggio» e «Modifica viaggio». */
export const InfoBudget = () => (
  <>
    <p>{tt('È quanto pensi di spendere')}{' '}<b>{tt('tu')}</b>{tt(' per tutto il viaggio. Ognuno mette il suo: il budget del viaggio è la somma di quelli messi.')}</p>
    <p>{tt('Ci rientra')}{' '}<b>{tt('ogni acquisto')}</b>{tt(': voli, alloggi, trasporti, prenotazioni e tutte le altre spese, non solo quelle fatte sul posto.')}</p>
  </>
)
