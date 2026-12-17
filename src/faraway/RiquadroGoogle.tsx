// Riquadro «Su Google Maps» (fogli Luogo e Alloggio): nome, indirizzo e città come li dà Google, da copiare a mano.
// Le condizioni di Google non permettono di salvare questi dati: l'app non li mette nei campi, chi la usa scrive
// (o incolla) i suoi. Si salvano solo il place_id e le coordinate, che il server rinnova (src/lib/google.ts).
import type { LuogoGoogle } from '../lib/google'
import { showToast } from '../state/toast'
import { Sv } from './icons'
import { t } from '../i18n'

async function copia(testo: string, fatto: string) {
  try {
    await navigator.clipboard.writeText(testo)
    showToast(fatto)
  } catch {
    showToast(t('Non riesco a copiare: seleziona il testo a mano.'))
  }
}

export function RiquadroGoogle({ luogo }: { luogo: LuogoGoogle }) {
  const righe: [string, string, string, string][] = [
    [t('Nome'), luogo.nome, t('Copia il nome'), t('Nome copiato')],
    [t('Indirizzo'), luogo.indirizzo, t('Copia l’indirizzo'), t('Indirizzo copiato')],
    [t('Città'), luogo.citta, t('Copia la città'), t('Città copiata')],
  ]
  const piene = righe.filter(([, v]) => v.trim())
  return (
    <section className="fa-ggl" aria-label={t('Su Google Maps')}>
      <h4 className="fa-ggl-t">
        <Sv name="pin" size={16} />
        {t('Su Google Maps')}
      </h4>
      {piene.length > 0 ? (
        <dl className="fa-dlc">
          {piene.map(([k, v, nome, fatto]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className="cpy">
                <span className="v">{v}</span>
                <button type="button" className="fa-lnk" aria-label={nome} onClick={() => void copia(v, fatto)}>
                  <Sv name="copy" size={20} />
                </button>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <span className="fa-help">
        {piene.length > 0 ? (
          // un solo elemento dentro la riga flex di `.fa-help`, perché il testo non si spezzi in colonne
          <span>
            {t('Posizione presa da Google Maps.')} <b>{t('Nome e indirizzo li scrivi tu')}</b>: {t('se ti servono, copiali da qui.')}
          </span>
        ) : (
          t('Posizione presa da Google Maps.')
        )}
      </span>
    </section>
  )
}
