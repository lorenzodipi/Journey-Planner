// Dati sul telefono (#42, #45), copie e file, Google Maps: il contenuto di tre voci di Impostazioni.
import { describeError } from '../../lib/db'
import { useMemo, useState } from 'react'
import { clearSnapshot, loadSnapshot } from '../../lib/cache'
import { clearForecasts } from '../../lib/weather'
import { buildExport, downloadJson, exportFileName, scaricaFile, serializeExport } from '../../lib/exportData'
import { luoghiCsv, nomeFileLuoghi } from '../../lib/luoghiCsv'
import { riepilogoViaggio } from '../../lib/ricerca'
import { esportaRiepilogo } from '../../lib/riepilogoImmagine'
import { soloLettura } from '../../lib/ruolo'
import { showToast } from '../../state/toast'
import { useTrip, useTrips } from '../../state/trip'
import { Pulsante } from '../../faraway/base'
import type { useConferma } from '../../faraway/Foglio'
import { Sv, type SvName } from '../../faraway/icons'
import { useInCorso } from '../../faraway/Attesa'
import { LOCALE, t as tt } from '../../i18n'
import { TrovaPosizioni } from '../luoghi/TrovaPosizioni'
import { ImportaKmz } from './ImportaKmz'
import { RipristinaFile } from './RipristinaFile'

const clock = (ms: number) => new Date(ms).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })
const when = (ms: number) => new Date(ms).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const esportato = () => showToast(__NATIVE__ ? tt('File pronto: scegli dove salvarlo') : tt('File scaricato'))
const nonEsportato = (e: unknown) => showToast(e ? describeError(e) : tt('Esportazione non riuscita'))

/** «Aggiornati alle 12:14»: a che ora è stata salvata la copia sul telefono. */
export function useAggiornati(): string {
  const { trips, pending } = useTrips()
  // la copia si rilegge solo quando può essere cambiata: è tutto il viaggio, non va letta a ogni tocco
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const savedAt = useMemo(() => loadSnapshot()?.savedAt, [trips, pending])
  return savedAt ? tt('Aggiornati alle {v0}', { v0: clock(savedAt) }) : tt('Nessuna copia salvata')
}

export function DatiSulTelefono({ ask }: { ask: ReturnType<typeof useConferma>[0] }) {
  const t = useTrips()
  const build = typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : ''
  const [occ, faiOcc] = useInCorso()
  async function riscarica() {
    const ok = await ask({
      title: tt('Scaricare di nuovo i dati?'),
      message: tt('Cancello la copia salvata sul telefono (dati, meteo, biglietti offline) e la riscarico. Serve la connessione.{v0}', { v0: t.pending > 0 ? tt(' Le modifiche da inviare restano in coda.') : '' }),
      confirm: tt('Scarica di nuovo'),
      cancel: tt('Annulla'),
      destructive: false,
    })
    if (!ok) return
    clearSnapshot()
    clearForecasts()
    await faiOcc('riscarica', () => t.refresh())
    showToast(tt('Copia locale svuotata e riscaricata'))
  }
  return (
    <>
      <p className="fa-m">
        {tt('{v0} · app del {v1}', { v0: t.pending === 0 ? tt('Nessuna modifica in coda') : t.pending === 1 ? tt('1 modifica in coda') : tt('{pending} modifiche in coda', { pending: t.pending }), v1: build ? when(Date.parse(build)) : 'sviluppo' })}
      </p>
      <Pulsante color="secondary" iconLeading="refresh" isLoading={occ === 'riscarica'} onPress={() => void riscarica()}>
        {tt('Scarica di nuovo i dati')}
      </Pulsante>
    </>
  )
}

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

/** Importa (solo chi può modificare) ed esporta i luoghi per Google My Maps. */
export function GoogleMapsLuoghi() {
  const trip = useTrip()
  const legge = soloLettura(trip)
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
      {legge ? null : (
        <>
          <ImportaKmz />
          <TrovaPosizioni />
          <hr />
        </>
      )}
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
