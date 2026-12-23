// Foglio «Filtri» dei documenti, come quello delle prenotazioni: chi lo vede, formato e (se ci sono file di altri) chi l'ha
// caricato, «Azzera» in alto e il conteggio dal vivo. Ricerca e categoria restano sulla pagina.
import { useState } from 'react'
import { filtraDocumenti, type FiltriDocumenti } from '../../lib/filtriDocumenti'
import { VIS_LABEL } from '../../lib/documenti'
import { Chip, Pulsante } from '../../faraway/base'
import { Foglio } from '../../faraway/Foglio'
import { t } from '../../i18n'
import type { Documento, Trip, Visibilita } from '../../types'

const VEDE: Visibilita[] = ['all', 'selected', 'private']

export function FiltriDocumentiSheet({ trip, docs, filters, userId, onApply, onClose }: { trip: Trip; docs: Documento[]; filters: FiltriDocumenti; userId: string | undefined; onApply: (f: FiltriDocumenti) => void; onClose: () => void }) {
  const [f, setF] = useState(filters)
  const count = filtraDocumenti(trip, docs, f, userId).length
  const diAltri = docs.some((d) => d.ownerId !== userId)
  const gruppo = <V extends string>(titolo: string, scelta: V | null, voci: { v: V; l: string }[], set: (v: V | null) => void) => (
    <div className="fa-fld" role="group" aria-label={titolo}>
      {titolo}
      <div className="fa-chips wrap">
        {voci.map((x) => (
          <Chip key={x.v} on={scelta === x.v} onPress={() => set(scelta === x.v ? null : x.v)}>
            {x.l}
          </Chip>
        ))}
      </div>
    </div>
  )
  return (
    <Foglio
      open
      title={t('Filtri')}
      onClose={onClose}
      headStart={
        <button type="button" className="fa-hdtxt" onClick={() => setF({ ...f, vede: null, formato: null, da: null })}>
          {t('Azzera')}
        </button>
      }
      footer={<Pulsante onPress={() => (onApply(f), onClose())}>{count === 1 ? t('Mostra 1 documento') : t('Mostra {count} documenti', { count })}</Pulsante>}
    >
      <div className="frm" style={{ gap: 'var(--gap-sezioni)' }}>
        {gruppo(t('Chi lo vede'), f.vede, VEDE.map((v) => ({ v, l: VIS_LABEL[v] })), (vede) => setF({ ...f, vede }))}
        {gruppo(t('Formato'), f.formato, [{ v: 'pdf', l: t('PDF') }, { v: 'foto', l: t('Foto') }], (formato) => setF({ ...f, formato }))}
        {diAltri ? gruppo(t('Caricato da'), f.da, [{ v: 'me', l: t('Da me') }, { v: 'altri', l: t('Da altri') }], (da) => setF({ ...f, da })) : null}
      </div>
    </Foglio>
  )
}
