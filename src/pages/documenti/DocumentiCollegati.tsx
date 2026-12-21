// Documenti di un alloggio, volo, trasporto (#52, MOVE-004, STAY-006): più file per voce, caricati una volta.
import { useState } from 'react'
import { Pulsante, PulsanteIcona } from '../../faraway/base'
import { useConferma } from '../../faraway/Foglio'
import { chiVede, perRiferimento, puoCambiare, senzaCollegamenti } from '../../lib/documenti'
import { useAuth } from '../../lib/auth'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trip'
import type { DocKind, Trip } from '../../types'
import { DocumentoDettaglio, NuovoDocumentoSheet, spesaDelDocumento } from './DocumentoSheet'
import { t as tt } from '../../i18n'

export function DocumentiCollegati({ trip, kind, refId, passeggeri }: { trip: Trip; kind: DocKind; refId: string; passeggeri?: string[] }) {
  const t = useTrips()
  const { session } = useAuth()
  const [nuovo, setNuovo] = useState(false)
  const [aperto, setAperto] = useState<string | null>(null)
  const [ask, confirmNode] = useConferma()
  if (!trip.documents) return null
  const docs = perRiferimento(trip.documents, kind, refId)
  const altri = senzaCollegamenti(trip.documents).filter((d) => !docs.some((x) => x.id === d.id) && d.ownerId === session?.user.id)
  const doc = docs.find((d) => d.id === aperto)
  /** Toglie un solo file: se è collegato anche altrove lo scollega da qui, altrimenti lo elimina. La voce resta com'è. */
  async function togli(d: (typeof docs)[number]) {
    const altrove = d.links.some((l) => !(l.kind === kind && l.refId === refId))
    const ok = await ask({
      title: altrove ? tt('Togliere il file da qui?') : tt('Eliminare il file?'),
      message: altrove ? tt('«{name}» resta negli altri punti a cui è collegato.', { name: d.name }) : tt('«{name}» sparisce per tutti.', { name: d.name }),
      confirm: altrove ? tt('Togli') : tt('Elimina'),
      cancel: tt('Tienilo'),
      destructive: true,
    })
    if (!ok) return
    if (altrove) return showToast((await t.unlinkDocument(d.id, kind, refId)) ?? tt('File tolto'))
    const spesa = spesaDelDocumento(trip, d.id)
    if (spesa) await t.setExpenseDeleted(spesa.id, true)
    showToast((await t.deleteDocument(d.id, d.path)) ?? tt('File eliminato'))
  }
  return (
    <div className="fa-fld">
      {tt('Documenti')}
      {docs.map((d) => (
        <div key={d.id} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
          <Pulsante color="link-color" size="sm" iconLeading="file" onPress={() => setAperto(d.id)}>
            {d.name}
          </Pulsante>
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="fa-help">{chiVede(d, trip.travelers, session?.user.id)}</span>
            {puoCambiare(d, session?.user.id) ? <PulsanteIcona icon="trash" label={tt('Togli «{name}»', { name: d.name })} onPress={() => void togli(d)} /> : null}
          </span>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Pulsante color="secondary" size="sm" iconLeading="plus" onPress={() => setNuovo(true)}>
          {tt('Aggiungi un documento')}
        </Pulsante>
        {altri.length > 0 ? (
          <Pulsante color="tertiary" size="sm" onPress={() => void t.linkDocument(altri[0].id, kind, refId).then((m) => showToast(m ?? tt('«{name}» collegato', { name: altri[0].name })))}>
            {tt('Collega «{name}»', { name: altri[0].name })}
          </Pulsante>
        ) : null}
      </div>
      {nuovo ? <NuovoDocumentoSheet trip={trip} link={{ kind, refId }} passeggeri={passeggeri} onClose={() => setNuovo(false)} /> : null}
      {confirmNode}
      {doc ? <DocumentoDettaglio key={doc.id} trip={trip} doc={doc} onClose={() => setAperto(null)} /> : null}
    </div>
  )
}
