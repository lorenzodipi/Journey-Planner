// Scelta dell'icona di una categoria nuova, tra le icone delle categorie che l'app ha già (dischi «i-cat-*»).
// Per le spese c'è una fila in più (regali, biglietti, salute…), `perSpese`; i documenti hanno le loro, `icone`.
// Gruppo di opzioni di react-aria: frecce per spostarsi, una sola scelta, il nome dell'icona letto dallo screen reader.
import { Label, Radio, RadioGroup } from 'react-aria-components'
import { ICONE_CATEGORIA, ICONE_SPESA } from '../lib/categoryIcon'
import { Ic } from '../ui/Sprite'
import { t } from '../i18n'

export function SceltaIcona({ value, onChange, perSpese, icone: mie }: { value: string; onChange: (icona: string) => void; perSpese?: boolean; icone?: readonly { id: string; nome: string }[] }) {
  const icone = mie ?? (perSpese ? [...ICONE_CATEGORIA, ...ICONE_SPESA] : ICONE_CATEGORIA)
  return (
    <RadioGroup className="fa-icone" value={value} onChange={onChange} orientation="horizontal">
      <Label className="fa-icone-l">{t('Icona')}</Label>
      <div className="fa-icone-g">
        {icone.map((x) => (
          <Radio key={x.id} value={x.id} className="fa-icona" aria-label={x.nome}>
            <Ic name={`i-cat-${x.id}`} size={40} />
          </Radio>
        ))}
      </div>
    </RadioGroup>
  )
}
