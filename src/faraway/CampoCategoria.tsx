// «Categoria», la stessa in Nuova spesa, Nuovo documento e Nuova prenotazione: riquadri con l'icona, «Nuova…» per scriverne
// una e sceglierne l'icona. La lista è una sola, quella delle categorie di spesa del viaggio (0083).
import { Campo } from './base'
import { Riquadri } from './Moduli'
import { SceltaIcona } from './SceltaIcona'
import { glifoCategoria, iconaDalNome } from '../lib/categoryIcon'
import { CATEGORIE_BASE, catKey } from '../lib/ricevuta'
import { nomeCategoria, t } from '../i18n'
import type { Trip } from '../types'

const NUOVA = '__nuova__'
/** Glifo della categoria di spesa: quello delle categorie base, altrimenti dall'icona scelta o dedotta dal nome. */
export function glifoSpesa(label: string): string {
  const base = CATEGORIE_BASE.find((c) => catKey(c.label) === catKey(label))
  return base ? base.icon.replace(/^i-/, 'g-') : glifoCategoria(label)
}

export interface SceltaCategoria {
  label: string
  /** sta scrivendo una categoria nuova */
  nuova: boolean
  /** icona scelta a mano per la nuova; finché non la si tocca segue il nome che si scrive */
  icona: string | null
}
export const sceltaCategoria = (label = ''): SceltaCategoria => ({ label, nuova: false, icona: null })

/** Icona da salvare: solo per una categoria nuova che nel viaggio non c'è ancora (o se la si è scelta a mano). */
export const iconaDaSalvare = (trip: Pick<Trip, 'expenseCategories'>, s: SceltaCategoria): string | undefined =>
  s.nuova && s.label.trim() ? (s.icona ?? (trip.expenseCategories.some((c) => catKey(c.label) === catKey(s.label)) ? undefined : iconaDalNome(s.label))) : undefined

export function CampoCategoria({ trip, value, onChange, facoltativa, suggerite = [], aiuto }: {
  trip: Pick<Trip, 'expenseCategories'>
  value: SceltaCategoria
  onChange: (s: SceltaCategoria) => void
  /** toccando di nuovo la scelta la si toglie */
  facoltativa?: boolean
  /** altre categorie da proporre finché il viaggio non le ha */
  suggerite?: readonly string[]
  aiuto?: string
}) {
  const personali = trip.expenseCategories.filter((c) => !c.archived || catKey(c.label) === catKey(value.label)).map((c) => c.label).filter((l) => !CATEGORIE_BASE.some((b) => catKey(b.label) === catKey(l)))
  const altre = suggerite.filter((s) => !personali.some((p) => catKey(p) === catKey(s)))
  const scelte = ['Cibo', 'Trasporti', 'Alloggi', 'Attività', 'Voli', ...altre, ...personali, 'Altro']
  // la categoria già scritta resta tra le scelte anche se non è più proposta
  const opzioni = !value.nuova && value.label && !scelte.some((c) => catKey(c) === catKey(value.label)) ? [...scelte, value.label] : scelte
  return (
    <Riquadri<string>
      label={facoltativa ? t('Categoria (facoltativa)') : t('Categoria')}
      cols={4}
      value={value.nuova ? NUOVA : (opzioni.find((c) => catKey(c) === catKey(value.label)) ?? '')}
      deselezionabile={facoltativa}
      onChange={(c) => {
        if (!c && !facoltativa) return
        onChange(c === NUOVA ? { label: '', nuova: true, icona: null } : sceltaCategoria(c))
      }}
      options={[...opzioni.map((c) => ({ value: c, label: nomeCategoria(c), glifo: glifoSpesa(c) })), { value: NUOVA, label: t('Nuova…'), glifo: 'g-plus' }]}
    >
      {value.nuova ? <Campo label={t('Nuova categoria')} hideLabel value={value.label} onChange={(label) => onChange({ ...value, label })} placeholder={t('es. Souvenir')} maxLength={40} autoFocus /> : null}
      {value.nuova ? <SceltaIcona perSpese value={value.icona ?? iconaDalNome(value.label)} onChange={(icona) => onChange({ ...value, icona })} /> : null}
      {aiuto ? <span className="fa-help">{aiuto}</span> : null}
    </Riquadri>
  )
}
