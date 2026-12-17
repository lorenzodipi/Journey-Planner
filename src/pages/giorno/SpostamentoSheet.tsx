// Foglio «Da A a B» (0045): come si va da una tappa alla successiva. Mezzi a riquadri con il tempo di ciascuno, la durata
// vera se la si conosce (vince sulla stima) e il controllo su Google Maps. Senza scelte vale il mezzo del viaggio.
import { useState } from 'react'
import { Pulsante } from '../../faraway/base'
import { CampoDurata } from '../../faraway/CampoDurata'
import { Foglio } from '../../faraway/Foglio'
import { Riquadri } from '../../faraway/Moduli'
import { Sv } from '../../faraway/icons'
import type { Leg, WalkRoute } from '../../lib/dayRoute'
import type { TrattoMezzi } from '../../lib/mezziGoogle'
import { formatDuration, parseDuration } from '../../lib/duration'
import { durata, etichettaMezzo, MEZZI_TRATTO, NOME_MEZZO, scegliMezzo, sceltoPer, spostamento, tipoSuMappa, type Impostazioni, type MezzoTratto } from '../../lib/spostamenti'
import { formatDistance } from '../../lib/dayRoute'
import { usePremium } from '../../lib/premium'
import { useTrips } from '../../state/trip'
import type { DayItem } from '../../types'
import { t as tt } from '../../i18n'

type Scelta = MezzoTratto | 'viaggio' | ''

const GLIFO: Record<MezzoTratto, string> = { walk: 'g-tra-walk', bike: 'g-tra-bike', metro: 'g-tra-metro', bus: 'g-tra-bus', train: 'g-tra-train', car: 'g-tra-car' }

export function SpostamentoSheet({ open, onClose, da, a, leg, strada, mezzi, imp }: {
  open: boolean
  onClose: () => void
  da: DayItem
  a: DayItem
  leg: Leg
  /** percorso su strada già calcolato per questo tratto (a piedi o in auto) */
  strada?: WalkRoute | null
  /** tempo con i mezzi pubblici di Google per questo tratto (solo in memoria), se c'è */
  mezzi?: TrattoMezzi | null
  imp: Impostazioni
}) {
  const t = useTrips()
  const premium = usePremium()
  const scelto = sceltoPer(a)
  const predefinito = scegliMezzo(leg.straightM, { via: leg.via?.mode, imp }).mezzo
  // il mezzo che vale senza scelte non è sempre tra i riquadri («Con i mezzi», un traghetto del giorno…): allora ha un
  // riquadro suo, «del viaggio», così quello che si vede tra le tappe è sempre preselezionato (sceglierlo = nessuna scelta)
  const predInRiquadri = (MEZZI_TRATTO as string[]).includes(predefinito)
  const g = mezzi && !leg.via ? { meters: mezzi.metri, seconds: mezzi.secondi } : undefined
  const delViaggio = spostamento(leg.straightM, { via: leg.via?.mode, imp, strada: strada && tipoSuMappa(predefinito) === leg.kind && leg.kind !== 'line' ? strada : undefined, mezzi: g })
  const iniziale: Scelta = scelto ?? (predInRiquadri ? (predefinito as MezzoTratto) : 'viaggio')
  const [mezzo, setMezzo] = useState<Scelta>(iniziale)
  const [testo, setTesto] = useState(a.arriveMinutes ? formatDuration(a.arriveMinutes) : '')
  const [errore, setErrore] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  /** Tempo con un mezzo: dal percorso su strada se è già calcolato per quel tipo di tratto, altrimenti stimato. */
  const tempo = (m: MezzoTratto) => {
    const usaStrada = strada && tipoSuMappa(m) === leg.kind && leg.kind !== 'line'
    return spostamento(leg.straightM, { scelto: m, imp, strada: usaStrada ? strada : undefined }).minutes
  }
  const manuale = !!(scelto || a.arriveMinutes)
  const ll = (p: { lat: number; lng: number }) => encodeURIComponent(`${p.lat},${p.lng}`)
  const modoDi = mezzo === 'viaggio' ? predefinito : mezzo
  const modo = modoDi === 'walk' ? 'walking' : modoDi === 'bike' ? 'bicycling' : modoDi === 'car' ? 'driving' : 'transit'
  const maps = `https://www.google.com/maps/dir/?api=1&origin=${ll(leg.from)}&destination=${ll(leg.to)}&travelmode=${modo}`

  async function salva(nuovo: MezzoTratto | null, minuti: number | null) {
    setBusy(true)
    const msg = await t.setItemArrive(a.id, nuovo, minuti)
    setBusy(false)
    if (msg) setErrore(msg)
    else onClose()
  }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const min = parseDuration(testo)
    if (min !== null && Number.isNaN(min)) return setErrore(tt('Scrivi la durata in ore e minuti, da 1 minuto a 24 ore.'))
    // scegliere il mezzo che il viaggio darebbe comunque non lo fissa: se cambia il mezzo del viaggio, lo spostamento lo segue
    const nuovo = !mezzo || mezzo === 'viaggio' ? null : scelto || mezzo !== predefinito ? mezzo : null
    void salva(nuovo, min)
  }

  return (
    <Foglio
      open={open}
      title={tt('Da {title} a {title2}', { title: da.title, title2: a.title })}
      onClose={onClose}
      footer={
        <Pulsante type="submit" form="spostamento-form" isLoading={busy}>
          {tt('Salva lo spostamento')}
        </Pulsante>
      }
    >
      <form id="spostamento-form" className="frm" onSubmit={submit} noValidate>
        <Riquadri<MezzoTratto | 'viaggio'>
          label={tt('Come ci vai')}
          cols={3}
          value={mezzo}
          onChange={(m) => (setMezzo(m), setErrore(null))}
          options={[
            ...(predInRiquadri ? [] : [{ value: 'viaggio' as const, label: etichettaMezzo(predefinito), glifo: delViaggio.icon, sub: durata(delViaggio.minutes) }]),
            ...MEZZI_TRATTO.map((m) => ({ value: m, label: NOME_MEZZO[m], glifo: GLIFO[m], sub: durata(tempo(m)) })),
          ]}
        >
          <span className="fa-help">
            {tt('{v0} in linea d’aria. ', { v0: formatDistance(leg.straightM) })}
            {scelto ? tt('Scelto a mano per questo spostamento.') : tt('Senza scelte vale il mezzo del viaggio: {v0}.', { v0: etichettaMezzo(predefinito).toLowerCase() })}
            {delViaggio.google ? ` ${tt('Tempi con i mezzi: Google Maps')}` : ''}
            {delViaggio.stima ? ` ${premium ? tt('Per questo tratto Google non ha tempi con i mezzi: il tempo è una stima dalla distanza.') : tt('Il tempo con i mezzi è una stima dalla distanza; con il premium arrivano i tempi veri di Google Maps.')}` : ''}
          </span>
        </Riquadri>
        <CampoDurata
          label={tt('Durata')}
          value={testo}
          onChange={(v) => (setTesto(v), setErrore(null))}
          hint={tt('Se la conosci, per esempio da Google Maps, scrivila: vale più della stima.')}
          error={errore}
        />
        <a className="fa-btn out" href={maps} target="_blank" rel="noopener noreferrer" style={{ minHeight: 44, fontSize: 14 }}>
          <Sv name="pin" size={20} />
          {tt('Controlla su Maps')}
        </a>
        {manuale ? (
          <Pulsante color="tertiary" iconLeading="refresh" isLoading={busy} onPress={() => void salva(null, null)}>
            {tt('Torna al mezzo del viaggio')}
          </Pulsante>
        ) : null}
      </form>
    </Foglio>
  )
}
