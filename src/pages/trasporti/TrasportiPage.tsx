// Pagina Trasporti (mock Fa-40, Fa-41, #37): biglietti orizzontali raggruppati per data, aperti in linea uno alla volta, FAB «+ Trasporto».
import { conDipendenze, dipendenze } from '../../lib/registro'
import { useApriDaLink } from '../../lib/apriDaLink'
import { useMemo, useState } from 'react'
import { nomeTrasporto, perData } from '../../lib/trasporti'
import { showToast } from '../../state/toast'
import { useTrip, useTrips } from '../../state/trip'
import type { Transport } from '../../types'
import { CartaTrasporto } from '../../faraway/CartaTrasporto'
import { useConferma } from '../../faraway/Foglio'
import { useUnaAperta } from '../../faraway/Righe'
import { Affianca, BarraIndietro, Schermata } from '../../faraway/shell'
import { Vuoto } from '../../faraway/Stati'
import { CodiceBiglietto } from '../../faraway/CodiceBiglietto'
import { TrasportoSheet } from './TrasportoSheet'
import { soloLettura } from '../../lib/ruolo'
import { t as tt } from '../../i18n'

export function TrasportiPage() {
  const trip = useTrip()
  const t = useTrips()
  const [ask, confirmNode] = useConferma()
  const open = useUnaAperta()
  useApriDaLink((id) => trip.transports.some((x) => x.id === id), open.setOpen)
  const [sheet, setSheet] = useState<{ transport?: Transport; focus?: 'prezzo' } | null>(null)
  const [codice, setCodice] = useState<Transport | null>(null)
  const gruppi = useMemo(() => perData(trip), [trip])
  const lettura = soloLettura(trip)

  async function elimina(x: Transport) {
    const ok = await ask({ title: tt('Eliminare il trasporto?'), message: conDipendenze(tt('{from} → {to} sparisce dai trasporti e dalle spese. Puoi annullare subito dopo.', { from: x.from, to: x.to }), dipendenze(trip, 'trasporto', x.id)), confirm: tt('Elimina il trasporto'), cancel: tt('Tieni il trasporto'), destructive: true })
    if (!ok) return
    const m = await t.setTransportDeleted(x.id, true)
    showToast(m ?? tt('Trasporto eliminato'), m ? undefined : { label: tt('Annulla'), run: () => void t.setTransportDeleted(x.id, false) })
  }

  return (
    <Schermata
      bar={<BarraIndietro title={tt('Trasporti')} back="/altro" />}
      fab={gruppi.length === 0 || lettura ? null : { label: tt('Trasporto'), aria: tt('Aggiungi un trasporto'), onPress: () => setSheet({}) }}
      overlay={
        <>
          {sheet ? <TrasportoSheet key={sheet.transport?.id ?? 'new'} trip={trip} transport={sheet.transport} focus={sheet.focus} open onClose={() => setSheet(null)} /> : null}
          {codice ? <CodiceBiglietto key={codice.id} trip={trip} kind="transport" refId={codice.id} title={`${nomeTrasporto(codice)}${codice.title ? ` · ${codice.from} → ${codice.to}` : ''}`} detail={codice.refCode} travelerIds={codice.forTravelers} open onClose={() => setCodice(null)} /> : null}
          {confirmNode}
        </>
      }
    >
      {gruppi.length === 0 ? (
        lettura ? (
          <Vuoto title={tt('Nessun trasporto')} text={tt('Treni, autobus, metro e taxi del viaggio compariranno qui.')} />
        ) : (
          <Vuoto title={tt('Nessun trasporto')} text={tt('Treni, autobus, metro e taxi: orari, prezzo e se è già pagato.')} action={tt('Aggiungi un trasporto')} onAction={() => setSheet({})} />
        )
      ) : null}
      <Affianca uguali>
        {/* pieghevole aperto: a righe, 1 a sinistra, 2 a destra, 3 sotto l’1… */}
          {gruppi.map((g) => (
          <section key={g.key} aria-label={g.title} className="fa-gruppo">
            <div className="fa-sech">
              <h2 className="fa-h3">{g.title}</h2>
            </div>
            {g.items.map((x) => (
              <CartaTrasporto key={x.id} trip={trip} transport={x} open={open.isOpen(x.id)} onToggle={() => open.toggle(x.id)} lettura={lettura} onEdit={(focus) => setSheet({ transport: x, focus })} onDelete={() => void elimina(x)} onCode={() => setCodice(x)} />
            ))}
          </section>
        ))}
      </Affianca>
    </Schermata>
  )
}
