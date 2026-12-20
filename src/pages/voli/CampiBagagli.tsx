// Bagagli del volo (0074): per zainetti e valigie una riga «quanti» e «peso di ciascuno»; sotto, un testo per aggiungere
// un'altra riga dello stesso tipo con un peso diverso (es. 2 valigie da 10 kg e 2 da 23 kg).
import { Campo } from '../../faraway/base'
import { PulsanteIcona } from '../../faraway/base'
import { erroreRiga, rigaVuota, type RigaBagaglio, type TipoBagaglio } from '../../lib/bagagli'
import { Ic } from '../../ui/Sprite'
import { Sv } from '../../faraway/icons'
import { cx } from '../../faraway/cx'
import { t } from '../../i18n'

const TESTI: Record<TipoBagaglio, { titolo: string; quanti: string; peso: string; altro: string; togli: string; icona: string }> = {
  zaino: { titolo: t('Zainetto'), quanti: t('Quanti zainetti'), peso: t('Peso di ogni zainetto'), altro: t('Aggiungi zainetti di un altro peso'), togli: t('Togli questa riga di zainetti'), icona: 'i-bag-zaino' },
  valigia: { titolo: t('Valigia'), quanti: t('Quante valigie'), peso: t('Peso di ogni valigia'), altro: t('Aggiungi valigie di un altro peso'), togli: t('Togli questa riga di valigie'), icona: 'i-bag-valigia' },
}

export function CampiBagagli({ righe, onChange }: { righe: RigaBagaglio[]; onChange: (r: RigaBagaglio[]) => void }) {
  const cambia = (key: number, patch: Partial<RigaBagaglio>) => onChange(righe.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  return (
    <>
      {(['zaino', 'valigia'] as const).map((tipo) => {
        const x = TESTI[tipo]
        const mie = righe.filter((r) => r.tipo === tipo)
        return (
          <div key={tipo} className="fa-bagagli" role="group" aria-label={x.titolo}>
            <div className="tt">
              <Ic name={x.icona} size={32} />
              <b>{x.titolo}</b>
            </div>
            {mie.map((r, i) => {
              const err = erroreRiga(r)
              const n = i + 1
              return (
                <div key={r.key} className="rgw">
                <div className={cx('rg', err && 'errata')}>
                  <div className="fa-2c">
                    <Campo label={n > 1 ? `${x.quanti} (${n})` : x.quanti} hideLabel={n > 1} inputMode="numeric" value={r.n} onChange={(v) => cambia(r.key, { n: v.replace(/[^0-9]/g, '').slice(0, 2) })} placeholder={t('es. 1')} aria-invalid={err ? true : undefined} aria-describedby={err ? `bg-err-${r.key}` : undefined} />
                    <Campo label={n > 1 ? `${x.peso} (${n})` : x.peso} hideLabel={n > 1} inputMode="decimal" value={r.kg} onChange={(v) => cambia(r.key, { kg: v.replace(/[^0-9.,]/g, '').slice(0, 5) })} placeholder={t('es. 23')} trailing={<span className="fa-m">kg</span>} />
                  </div>
                  {mie.length > 1 ? <PulsanteIcona icon="close" label={`${x.togli} (${n})`} onPress={() => onChange(righe.filter((y) => y.key !== r.key))} /> : null}
                </div>
                {/* l'errore sotto la riga intera: dentro il campo spingerebbe giù solo il primo dei due */}
                {err ? (
                  <span id={`bg-err-${r.key}`} className="fa-help bad" role="alert">
                    <Sv name="err" size={16} />
                    {err}
                  </span>
                ) : null}
                </div>
              )
            })}
            <button type="button" className="fa-lnk agg" onClick={() => onChange([...righe, rigaVuota(tipo)])}>
              {x.altro}
            </button>
          </div>
        )
      })}
    </>
  )
}
