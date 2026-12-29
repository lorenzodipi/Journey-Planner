import { describeError } from '../../lib/db'
import type React from 'react'
import { useMemo, useRef, useState } from 'react'
import { readKmzFile, type KmzContent } from '../../lib/kmz'
import { planImport } from '../../lib/kmzPlan'
import { startPositionJob } from '../../state/positionJob'
import { showToast } from '../../state/toast'
import { useTrips } from '../../state/trips'
import { Banner, Interruttore, Pulsante } from '../../faraway/base'
import { Sv } from '../../faraway/icons'
import { t as tt } from '../../i18n'

const MAX_BYTES = 30 * 1024 * 1024

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Importa i luoghi di una mappa Google My Maps (.kmz) nel viaggio aperto, con il link al punto su Google Maps. */
export function ImportaKmz() {
  const t = useTrips()
  const trip = t.active
  const input = useRef<HTMLInputElement>(null)
  const [content, setContent] = useState<KmzContent | null>(null)
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [replaceLinks, setReplaceLinks] = useState(false)

  const plan = useMemo(
    () => (content && trip ? planImport(content.points, trip.places, trip.categories.map((c) => c.label), { replaceLinks }) : null),
    [content, trip, replaceLinks],
  )
  if (!trip) return null

  function reset() {
    setContent(null)
    setFileName('')
    setError(null)
    setReplaceLinks(false)
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const el = e.currentTarget as HTMLInputElement
    const file = el.files?.[0]
    el.value = '' // permette di scegliere di nuovo lo stesso file
    if (!file) return
    setError(null)
    setContent(null)
    setFileName(file.name)
    if (file.size > MAX_BYTES) {
      setError(tt('Il file è troppo grande (oltre 30 MB): non sembra una mappa esportata da Google.'))
      return
    }
    setReading(true)
    try {
      setContent(await readKmzFile(file))
    } catch (err) {
      setError(err ? describeError(err) : tt('Non riesco a leggere il file.'))
    } finally {
      setReading(false)
    }
  }

  async function run() {
    if (!plan || !trip || busy) return
    setBusy(true)
    setError(null)
    const { error: message, undo } = await t.importPlaces(trip.id, plan)
    setBusy(false)
    if (message) {
      setError(message)
      return
    }
    const parts = [plan.updates.length > 0 && `${plural(plan.updates.length, tt('luogo aggiornato'), tt('luoghi aggiornati'))}`, plan.fresh.length > 0 && `${plural(plan.fresh.length, tt('aggiunto'), tt('aggiunti'))}`].filter(Boolean)
    showToast(parts.join(' · ') || tt('Nulla da importare'), { label: tt('Annulla'), run: () => void undo().then((m) => showToast(m ?? tt('Import annullato'))) })
    reset()
    // i luoghi senza coordinate (il file di Google non le contiene) vengono cercati subito, così compaiono sulla mappa
    // (una breve attesa: i luoghi appena importati devono essere già arrivati nello stato dell'app)
    if (plan.fresh.some((p) => p.lat == null) || plan.withoutCoords > 0) {
      const host = { getTrip: t.getTrip, setPlacePositions: t.setPlacePositions }
      setTimeout(() => void startPositionJob(host, trip.id), 500)
    }
  }

  const nothing = plan && plan.updates.length === 0 && plan.fresh.length === 0

  return (
    <>
      <div className="fa-imp-t">
        <h3>{tt('Importa')}</h3>
        <p className="fa-m">
          {tt('Scegli il file .kmz della tua mappa (Google My Maps → ⋮ → Esporta in KML/KMZ). I luoghi che hai già ricevono il link a Google Maps, quelli che mancano vengono aggiunti a «{title}».', { title: trip.title })}
        </p>
      </div>
      <input
        ref={input}
        type="file"
        // niente `accept`: iOS non conosce il tipo .kmz e metterebbe in grigio il file, che non si potrebbe scegliere.
        // Il contenuto si controlla dopo la scelta (se non è una mappa Google compare un errore chiaro).
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => void onFile(e)}
        aria-label={tt('File della mappa Google')}
      />
      <Pulsante color="secondary" iconLeading="upload" isLoading={reading} onPress={() => input.current?.click()}>
        {reading ? tt('Leggo il file…') : plan ? tt('Scegli un altro file') : tt('Scegli il file .kmz')}
      </Pulsante>

      {error ? (
        <span className="fa-help bad" role="alert">
          <Sv name="err" size={16} />
          {error}
        </span>
      ) : null}

      {plan && content ? (
        <div className="fa-card pad fa-imp-c">
          <p className="fa-m">
            <b>{fileName}</b> · {plural(content.points.length, tt('luogo'), tt('luoghi'))}
            {content.skipped > 0 && ` (${plural(content.skipped, tt('linea o area ignorata'), tt('linee o aree ignorate'))})`}
          </p>
          <ul>
            <li>
              <b>{plan.matched}</b>{' '}{tt('già nell\'app{v0}', { v0: plan.updates.length > 0 ? ` · ${plural(plan.updates.length, tt('riceve il link'), tt('ricevono il link'))}` : plan.matched > 0 ? tt(' · già a posto') : '' })}
            </li>
            <li>
              <b>{plan.fresh.length}</b>{' '}{tt('da aggiungere')}
              {plan.newCategories.length > 0 && <span className="fa-m">{' '}{tt('· nuove categorie: {v0}', { v0: plan.newCategories.join(', ') })}</span>}
            </li>
          </ul>
          {plan.fresh.length > 0 && (
            <details>
              <summary>{tt('Vedi i luoghi da aggiungere')}</summary>
              <ul className="el">
                {plan.fresh.slice(0, 60).map((p, i) => (
                  <li key={i}>
                    {p.name}
                    {p.city && <span className="fa-m"> · {p.city}</span>}
                  </li>
                ))}
                {plan.fresh.length > 60 && <li className="fa-m">{tt('…e altri {v0}', { v0: plan.fresh.length - 60 })}</li>}
              </ul>
            </details>
          )}
          {plan.withoutCoords > 0 && (
            <p className="fa-c">
              {tt('Il file non contiene le coordinate: il link è una ricerca su Google per nome e indirizzo. Dopo l\'import l\'app cerca da sola la posizione dei luoghi senza pallino (qualche minuto, con l\'avanzamento qui sotto); i pin che hai già non vengono spostati.')}
            </p>
          )}
          {plan.far.length > 0 && (
            <Banner tone="cor" icon="warn">
              {tt('Controlla questi: nell\'app sono a più di 2 km da dove li mette Google — {v0}.', { v0: plan.far.map((f) => tt('{name} ({km} km)', { name: f.name, km: f.km })).join(', ') })}
            </Banner>
          )}
          {plan.matched > 0 && <Interruttore label={tt('Sostituisci anche i link che i luoghi hanno già')} isSelected={replaceLinks} onChange={setReplaceLinks} />}
          {nothing ? (
            <>
              <p className="fa-m">{tt('Non c\'è nulla da cambiare: i luoghi sono già tutti aggiornati.')}</p>
              <Pulsante color="secondary" onPress={reset}>{tt('Chiudi')}</Pulsante>
            </>
          ) : (
            <>
              <Pulsante isLoading={busy} onPress={() => void run()}>
                {busy ? tt('Importo…') : tt('Importa{v0}', { v0: plan.fresh.length + plan.updates.length > 0 ? ` (${plan.fresh.length + plan.updates.length})` : '' })}
              </Pulsante>
              <Pulsante color="secondary" isDisabled={busy} onPress={reset}>{tt('Annulla')}</Pulsante>
            </>
          )}
        </div>
      ) : null}
    </>
  )
}
