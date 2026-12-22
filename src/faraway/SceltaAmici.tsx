// Scelta di uno o più amici: chi viene in un viaggio nuovo, chi invitare, a chi collegare un viaggiatore senza account.
import type { ReactNode } from 'react'
import type { Amico } from '../lib/amici'
import { discoDi } from '../lib/amici'
import { initials } from '../state/me'
import { useAmici, ricaricaAmici } from '../state/amici'
import { t } from '../i18n'
import { Avatar, Pillola, Pulsante } from './base'
import { cx } from './cx'
import { Sv } from './icons'
import { Loader } from './Loader'

export const Persona = ({ a }: { a: Amico }) => (
  <span style={{ minWidth: 0 }}>
    <span className="t" style={{ display: 'block' }}>{a.nome}</span>
    {a.username ? <span className="s" style={{ display: 'block', overflowWrap: 'anywhere' }}>@{a.username}</span> : null}
  </span>
)

interface Props {
  /** nome dell'elenco per chi non lo vede */
  label: string
  scelti: readonly string[]
  onScelti: (a: Amico[]) => void
  /** una persona sola (pallino al posto della spunta) */
  unico?: boolean
  /** chi non si può scegliere e perché («dentro» = già nel viaggio, «inviato» = ha già un invito) */
  fermo?: (id: string) => 'dentro' | 'inviato' | null
  /** cosa fare se non c'è nessun amico (un pulsante, o niente dentro un foglio da compilare) */
  vuoto?: ReactNode
}

export function SceltaAmici({ label, scelti, onScelti, unico, fermo, vuoto }: Props) {
  const { amici, stato } = useAmici()
  if (stato === 'attesa') return <div style={{ display: 'grid', placeItems: 'center', padding: 24 }}><Loader size={32} label={t('Caricamento degli amici')} /></div>
  if (stato === 'errore')
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        <p className="fa-m" role="alert" style={{ margin: 0 }}>{t('Non riesco a leggere i tuoi amici. Controlla la connessione.')}</p>
        <Pulsante color="secondary" iconLeading="refresh" onPress={() => void ricaricaAmici()}>{t('Riprova')}</Pulsante>
      </div>
    )
  if (!amici.length)
    return (
      <div style={{ display: 'grid', gap: 16 }}>
        <div>
          <b className="fa-b">{t('Nessun amico ancora')}</b>
          <p className="fa-m" style={{ margin: 0 }}>{t('Nei viaggi si invitano gli amici. Aggiungili dal Profilo cercando il loro username.')}</p>
        </div>
        {vuoto}
      </div>
    )
  const tocca = (a: Amico) => {
    const c = scelti.includes(a.id)
    onScelti(unico ? [a] : amici.filter((x) => (x.id === a.id ? !c : scelti.includes(x.id))))
  }
  return (
    <div className="fa-list" role={unico ? 'radiogroup' : 'group'} aria-label={label}>
      {amici.map((a) => {
        const no = fermo?.(a.id) ?? null
        const on = scelti.includes(a.id)
        return (
          <label key={a.id} className={cx('fa-row fa-amico', no && 'no')}>
            <Avatar initials={initials(a.nome)} n={discoDi(a)} large />
            <Persona a={a} />
            <span className="end">
              {no ? (
                <Pillola tone={no === 'dentro' ? 'acq' : 'soft'}>{no === 'dentro' ? t('Nel viaggio') : t('Inviato')}</Pillola>
              ) : (
                <>
                  <input className="sr-only" type={unico ? 'radio' : 'checkbox'} name={unico ? 'amico' : undefined} checked={on} onChange={() => tocca(a)} />
                  <span className={cx('fa-cbx', on && 'on', unico && 'tondo')} aria-hidden="true">{on ? <Sv name="check" size={16} /> : null}</span>
                </>
              )}
            </span>
          </label>
        )
      })}
    </div>
  )
}
