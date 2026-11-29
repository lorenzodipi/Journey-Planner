// Valuta scelta tra tutte le valute del mondo (valuta di casa del viaggio): un campo in cui si scrive il codice o il
// nome (CampoCerca), le più usate prima. Il costo di una voce si scrive con `CampoCosto` (CampoImporto.tsx), che ha già
// le valute del viaggio.
import { useMemo } from 'react'
import type { VoceCerca } from '../lib/cerca'
import { currencyGroups } from '../lib/currencies'
import { currencyName } from '../lib/money'
import { CampoCerca } from './CampoCerca'
import { t } from '../i18n'

export function CampoValuta({ value, onChange, label = t('Valuta'), hint }: { value: string; onChange: (valuta: string) => void; label?: string; hint?: string }) {
  const voci = useMemo<VoceCerca[]>(() => currencyGroups(value).flatMap((g) => g.valute.map((v) => ({ id: v.code, codice: v.code, label: currencyName(v.code) || v.code }))), [value])
  return (
    <CampoCerca
      label={label}
      value={value}
      onChange={onChange}
      voci={voci}
      hint={hint}
      placeholder={t('Codice o nome della valuta')}
      testoDi={(c) => (currencyName(c) ? `${c} · ${currencyName(c)}` : c)}
      segno={(v) => <b className="cod">{v.codice}</b>}
    />
  )
}
