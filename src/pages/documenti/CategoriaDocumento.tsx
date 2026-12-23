// Categoria di un documento (0082), come quella dei luoghi: riquadri con l'icona, «Altra…» per scriverne una nuova e
// sceglierne l'icona. Facoltativa: toccando di nuovo la scelta la si toglie.
import { Campo } from '../../faraway/base'
import { Riquadri } from '../../faraway/Moduli'
import { SceltaIcona } from '../../faraway/SceltaIcona'
import { categoriaDaSalvare, categoriePerScelta, glifoDocumento, ICONE_DOCUMENTO, iconaDocumentoDalNome } from '../../lib/categorieDocumento'
import { nomeCategoria, t } from '../../i18n'
import type { Trip } from '../../types'

export interface SceltaCategoria {
  testo: string
  /** sta scrivendo una categoria nuova («Altra…») */
  altra: boolean
  /** icona scelta a mano; finché non la si tocca segue il nome */
  icona: string | null
}

const ALTRA = '__altra'
export const categoriaDiPartenza = (category?: string): SceltaCategoria => ({ testo: category ?? '', altra: false, icona: null })
export const categoriaScelta = (trip: Trip, s: SceltaCategoria) => categoriaDaSalvare(s.testo, s.icona, categoriePerScelta(trip.documents))

export function CategoriaDocumento({ trip, value, onChange }: { trip: Trip; value: SceltaCategoria; onChange: (s: SceltaCategoria) => void }) {
  const scelte = categoriePerScelta(trip.documents)
  const scelta = scelte.find((c) => c.label.toLowerCase() === value.testo.toLowerCase())?.label ?? value.testo
  return (
    <Riquadri<string>
      label={t('Categoria (facoltativa)')}
      cols={4}
      value={value.altra ? ALTRA : scelta}
      deselezionabile
      onChange={(v) => onChange(v === ALTRA ? { testo: '', altra: true, icona: null } : { testo: v, altra: false, icona: null })}
      options={[...scelte.map((c) => ({ value: c.label, label: nomeCategoria(c.label), glifo: glifoDocumento(c.icona) })), { value: ALTRA, label: t('Altra…'), glifo: 'g-plus' }]}
    >
      {value.altra ? <Campo label={t('Nuova categoria')} hideLabel value={value.testo} onChange={(testo) => onChange({ ...value, testo })} placeholder={t('es. Garanzie')} maxLength={40} autoFocus /> : null}
      {value.altra ? <SceltaIcona value={value.icona ?? iconaDocumentoDalNome(value.testo)} onChange={(icona) => onChange({ ...value, icona })} icone={ICONE_DOCUMENTO} /> : null}
    </Riquadri>
  )
}
