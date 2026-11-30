// Campo «Tappa» del foglio spesa: a quale tappa è collegata la spesa. Al posto del <select> del sistema (lungo da scorrere e
// senza il giorno di oggi in vista) un elenco della libreria (Select di react-aria-components) con le tappe raggruppate per
// giorno: in testa «Nessuna tappa», poi «Giorno 8 · Lun 30 nov» e sotto le sue tappe (nome a sinistra, ora a destra se c'è, con lo stesso margine dai due lati; la voce scelta è tinta, senza spunta, così gli orari restano in colonna). Il giorno di oggi ha la testata
// tinta e la pillola «Oggi»; aprendo l'elenco senza una tappa scelta, l'elenco parte da oggi.
// Dentro un foglio l'elenco nasce nel foglio (strato in alto), come `Info`.
import { useLayoutEffect, useRef, useState } from 'react'
import { Button, Header, Label, ListBox, ListBoxItem, ListBoxSection, Popover, Select, SelectValue } from 'react-aria-components'
import { gruppiTappe } from '../lib/speseTappa'
import { tripToday } from '../lib/today'
import type { Trip } from '../types'
import { cx } from './cx'
import { Sv } from './icons'
import { t } from '../i18n'

const NESSUNA = 'nessuna'

export function CampoTappa({ trip, value, onChange }: { trip: Pick<Trip, 'days' | 'timezone'>; value: string; onChange: (id: string) => void }) {
  const gruppi = gruppiTappe(trip, tripToday(trip))
  const campo = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const [dentro, setDentro] = useState<Element | undefined>(undefined)
  // il riferimento per aprirsi sotto o sopra (e per l'altezza) è il foglio, non tutta la finestra: così sopra non va mai
  // oltre il bordo del foglio, sotto la barra di stato
  const [bordo, setBordo] = useState<HTMLElement | undefined>(undefined)
  // il foglio che contiene il campo: l'elenco deve nascere lì già alla prima apertura
  useLayoutEffect(() => {
    setDentro(campo.current?.closest('dialog') ?? undefined)
    setBordo(campo.current?.closest<HTMLElement>('.fa-sheet') ?? undefined)
  }, [])
  const scelta = gruppi.flatMap((g) => g.voci.map((v) => ({ ...v, n: g.n }))).find((v) => v.id === value)

  const apertura = (aperto: boolean) => {
    if (!aperto) return
    // senza una tappa scelta l'elenco parte dal giorno di oggi (con una tappa scelta la libreria va già su quella)
    if (!scelta)
      window.setTimeout(() => {
        const el = lista.current
        const oggi = el?.querySelector('[data-oggi]')?.closest<HTMLElement>('section')
        if (el && oggi) el.scrollTop = oggi.offsetTop
      }, 60)
  }

  const voce = (cls: string) => ({ isSelected, isFocusVisible }: { isSelected: boolean; isFocusVisible: boolean }) => cx('op', cls, isSelected && 'on', isFocusVisible && 'fv')

  return (
    <Select
      ref={campo}
      className="fa-fld fa-ctappa"
      selectedKey={scelta ? value : NESSUNA}
      onSelectionChange={(k) => onChange(k == null || k === NESSUNA ? '' : String(k))}
      onOpenChange={apertura}
    >
      <Label>{t('Tappa')}</Label>
      <Button className="fa-in fa-ctappa-b">
        <SelectValue className="v">{scelta ? `${t('Giorno {n}', { n: scelta.n })} · ${scelta.ora ? `${scelta.ora} ` : ''}${scelta.titolo}` : t('Nessuna tappa')}</SelectValue>
        <span className="fr" aria-hidden="true">
          <Sv name="chev" size={20} />
        </span>
      </Button>
      <Popover className="fa-selpop k-CampoTappa" placement="bottom" offset={8} maxHeight={420} containerPadding={24} boundaryElement={bordo} UNSTABLE_portalContainer={dentro}>
        <ListBox ref={lista} aria-label={t('Tappa')} className="fa-sell">
          <ListBoxItem id={NESSUNA} textValue={t('Nessuna tappa')} className={voce('nessuna')}>
            <span className="tt">{t('Nessuna tappa')}</span>
          </ListBoxItem>
          {gruppi.map((g) => (
            <ListBoxSection key={g.data} id={g.data} className={cx('gr', g.oggi && 'oggi')}>
              <Header className="gh" data-oggi={g.oggi || undefined}>
                <b>{t('Giorno {n}', { n: g.n })}</b>
                <span className="gd">{g.giorno}</span>
                {g.oggi ? <span className="pl">{t('Oggi')}</span> : null}
              </Header>
              {g.voci.map((v) => (
                <ListBoxItem key={v.id} id={v.id} textValue={v.ora ? `${v.ora} ${v.titolo}` : v.titolo} className={voce('tp')}>
                  <span className="tt">{v.titolo}</span>
                  {v.ora ? <span className="ora">{v.ora}</span> : null}
                </ListBoxItem>
              ))}
            </ListBoxSection>
          ))}
        </ListBox>
      </Popover>
    </Select>
  )
}
