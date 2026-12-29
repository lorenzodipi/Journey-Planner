// Copie e file, Google Maps: il contenuto di due voci di Impostazioni.
import { describeError } from '../../lib/db'
import { useState } from 'react'
import { buildExport, downloadJson, exportFileName, scaricaFile, serializeExport } from '../../lib/exportData'
import { luoghiCsv, nomeFileLuoghi } from '../../lib/luoghiCsv'
import { riepilogoViaggio } from '../../lib/ricerca'
import { esportaRiepilogo } from '../../lib/riepilogoImmagine'
import { showToast } from '../../state/toast'
import { useTrip, useTrips } from '../../state/trip'
import { Pulsante } from '../../faraway/base'
import { Sv, type SvName } from '../../faraway/icons'
import { t as tt } from '../../i18n'
import { TrovaPosizioni } from '../luoghi/TrovaPosizioni'
import { ImportaKmz } from './ImportaKmz'
import { RipristinaFile } from './RipristinaFile'

const esportato = () => showToast(__NATIVE__ ? tt('File pronto: scegli dove salvarlo') : tt('File scaricato'))
const nonEsportato = (e: unknown) => showToast(e ? describeError(e) : tt('Esportazione non riuscita'))

function Azione({ icona, titolo, sotto, onTocca, aperta }: { icona: SvName; titolo: string; sotto: string; onTocca: () => void; aperta?: boolean }) {
  return (
    <button type="button" className="fa-row" onClick={onTocca} aria-expanded={aperta}>
      <Sv name={icona} size={22} />
      <span style={{ minWidth: 0 }}>
        <span className="t">{titolo}</span>
        <span className="s">{sotto}</span>
      </span>
    </button>
  )
}

export function CopieEFile() {
  const trip = useTrip()
  const { trips } = useTrips()
  const [ripristina, setRipristina] = useState(false)
  async function esporta(tutti: boolean) {
    try {
      const list = tutti ? trips : [trip]
      await downloadJson(exportFileName(list), serializeExport(buildExport(list)))
      esportato()
    } catch (e) {
      nonEsportato(e)
    }
  }
  return (
    <>
      <div className="fa-list fa-voce-l">
        <Azione icona="share" titolo={tt('Esporta il riepilogo')} sotto={tt('Immagine con statistiche e il tuo bilancio')} onTocca={() => void esportaRiepilogo(riepilogoViaggio(trip)).catch(nonEsportato)} />
        <Azione icona="download" titolo={tt('Esporta questo viaggio')} sotto={tt('«{title}» in un file, con i codici di prenotazione', { title: trip.title })} onTocca={() => void esporta(false)} />
        {trips.length > 1 ? <Azione icona="download" titolo={tt('Esporta tutti i {length} viaggi', { length: trips.length })} sotto={tt('Un solo file con tutto, da conservare')} onTocca={() => void esporta(true)} /> : null}
        <Azione icona="file" titolo={tt('Ripristina da file')} sotto={tt('Riporta i viaggi da un file esportato')} onTocca={() => setRipristina(!ripristina)} aperta={ripristina} />
      </div>
      {ripristina ? <RipristinaFile /> : null}
    </>
  )
}

/** Importa ed esporta i luoghi per Google My Maps (solo per chi partecipa al viaggio). */
export function GoogleMapsLuoghi() {
  const trip = useTrip()
  async function esporta() {
    if (trip.places.length === 0) return showToast(tt('Non ci sono ancora luoghi da esportare.'))
    try {
      await scaricaFile(nomeFileLuoghi(trip), luoghiCsv(trip.places), 'text/csv;charset=utf-8')
      esportato()
    } catch (e) {
      nonEsportato(e)
    }
  }
  return (
    <>
      <ImportaKmz />
      <TrovaPosizioni />
      <hr />
      <div className="fa-imp-t">
        <h3>{tt('Esporta')}</h3>
        <p className="fa-m">{tt('Crea un file con i luoghi di «{title}», da aprire dal computer in Google My Maps (Crea una nuova mappa → Importa).', { title: trip.title })}</p>
      </div>
      <Pulsante color="secondary" iconLeading="download" onPress={() => void esporta()}>
        {tt('Esporta i luoghi')}
      </Pulsante>
    </>
  )
}
