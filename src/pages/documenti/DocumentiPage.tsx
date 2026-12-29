// Documenti (#52): tutti i documenti del viaggio con la loro visibilità, quelli caricati qui (eSIM, assicurazione, passaporti…) e
// quelli collegati ad alloggi, voli e trasporti: collegarne uno non lo toglie da qui. I file delle prenotazioni stanno in Prenotazioni.
// Ogni documento è un biglietto come quelli dei trasporti: chiuso nome, categoria, formato e dimensione; aperto i dati e le azioni.
// In alto ricerca, filtri e pillole delle categorie, come in Prenotazioni.
import { describeError, NON_ANCORA_ATTIVA } from '../../lib/db'
import { useState } from 'react'
import { Campo, Chip, chiudiTastieraAInvio, Pulsante } from '../../faraway/base'
import { cx } from '../../faraway/cx'
import { useConferma } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { useUnaAperta } from '../../faraway/Righe'
import { Affianca, BarraIndietro, Schermata } from '../../faraway/shell'
import { VuotoFiltro } from '../../faraway/Stati'
import { useAuth } from '../../lib/auth'
import { openBookingFile } from '../../lib/bookingFiles'
import { chiVede, collegatoA, dimensione, puoCambiare } from '../../lib/documenti'
import { categoriaDocumento, categorieUsate, discoDocumento, filtraDocumenti, FILTRI_DOCUMENTI_VUOTI, filtriDocumentiAttivi, type FiltriDocumenti } from '../../lib/filtriDocumenti'
import { usePremium } from '../../lib/premium'
import { formatMoney } from '../../lib/money'
import { showToast } from '../../state/toast'
import { useTrip, useTrips } from '../../state/trip'
import type { Documento } from '../../types'
import { Ic } from '../../ui/Sprite'
import { FiltriDocumentiSheet } from './FiltriSheet'
import { DocumentoDettaglio, NuovoDocumentoSheet, spesaDelDocumento } from './DocumentoSheet'
import { useInCorso } from '../../faraway/Attesa'
import { LOCALE, nomeCategoria, t as tt, tc } from '../../i18n'

const formato = (d: Documento) => d.mime?.split('/')[1]?.split(/[.+-]/).pop()?.toUpperCase() || d.name.split('.').pop()?.toUpperCase() || tt('File')
const caricato = (d: Documento) => new Date(d.createdAt).toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' })

export function DocumentiPage() {
  const trip = useTrip()
  const t = useTrips()
  const { session } = useAuth()
  const uid = session?.user.id
  const [ask, confirmNode] = useConferma()
  const open = useUnaAperta()
  const premium = usePremium()
  const [nuovo, setNuovo] = useState(false)
  const [modifica, setModifica] = useState<string | null>(null)
  const lista = trip.documents ?? []
  const [f, setF] = useState<FiltriDocumenti>(FILTRI_DOCUMENTI_VUOTI)
  const [filtriOpen, setFiltriOpen] = useState(false)
  const cats = categorieUsate(trip, lista)
  const senza = cats.length > 0 && lista.some((d) => !categoriaDocumento(trip, d))
  // la categoria scelta può sparire (documento eliminato o spostato): allora valgono tutte
  const catValida = f.categoria === null || (f.categoria === '' ? senza : cats.includes(f.categoria))
  const filtri = catValida ? f : { ...f, categoria: null }
  const visti = filtraDocumenti(trip, lista, filtri, uid)
  const attivi = filtriDocumentiAttivi(filtri)
  const scegliCat = (categoria: string | null) => (setF({ ...filtri, categoria }), open.setOpen(null))
  const doc = lista.find((d) => d.id === modifica)

  const [occ, faiOcc] = useInCorso()
  async function elimina(d: Documento) {
    const ok = await ask({ title: tt('Eliminare il documento?'), message: tt('«{name}» sparisce per tutti, anche dai punti a cui è collegato.', { name: d.name }), confirm: tt('Elimina'), cancel: tt('Tienilo'), destructive: true })
    if (!ok) return
    const spesa = spesaDelDocumento(trip, d.id)
    const m = await faiOcc(d.id, async () => {
      if (spesa) await t.setExpenseDeleted(spesa.id, true)
      return t.deleteDocument(d.id, d.path)
    })
    showToast(m ?? tt('Documento eliminato'))
  }

  return (
    <Schermata
      bar={<BarraIndietro title={tt('Documenti')} back="/altro" />}
      gap={16}
      fab={trip.documents ? { label: tt('Documento'), aria: tt('Aggiungi un documento'), onPress: () => setNuovo(true) } : undefined}
      overlay={
        <>
          {nuovo ? <NuovoDocumentoSheet trip={trip} onClose={() => setNuovo(false)} /> : null}
          {doc ? <DocumentoDettaglio key={doc.id} trip={trip} doc={doc} onClose={() => setModifica(null)} /> : null}
          {filtriOpen ? <FiltriDocumentiSheet trip={trip} docs={lista} filters={filtri} userId={uid} onApply={(x) => (setF(x), open.setOpen(null))} onClose={() => setFiltriOpen(false)} /> : null}
          {confirmNode}
        </>
      }
      fissa={
        lista.length > 0 ? (
          <>
            <Campo label={tt('Cerca')} hideLabel icon="search" enterKeyHint="search" onKeyDown={chiudiTastieraAInvio} value={f.q} onChange={(q) => setF({ ...filtri, q })} placeholder={tt('Cerca nome o categoria')} />
            <div className="fa-frow">
              <button type="button" className={cx('fa-fbtn', attivi > 0 && 'on')} aria-label={attivi > 0 ? tt('Apri i filtri, {attivi} attivi', { attivi }) : tt('Apri i filtri')} onClick={() => setFiltriOpen(true)}>
                <Sv name="filter" size={18} />
                {tt('Filtri')}
                {attivi > 0 ? <b>{attivi}</b> : null}
              </button>
              {cats.length > 0 ? (
                <div className="fa-chips scroll" role="group" aria-label={tt('Categoria')}>
                  <Chip on={filtri.categoria === null} onPress={() => scegliCat(null)}>{tc('Tutti', 'documenti')}</Chip>
                  {cats.map((c) => (
                    <Chip key={c} on={filtri.categoria === c} onPress={() => scegliCat(c)}>{nomeCategoria(c)}</Chip>
                  ))}
                  {senza ? <Chip on={filtri.categoria === ''} onPress={() => scegliCat('')}>{tt('Senza categoria')}</Chip> : null}
                </div>
              ) : null}
            </div>
          </>
        ) : null
      }
    >
      {!trip.documents ? (
        <p className="fa-m" style={{ margin: 0 }}>{NON_ANCORA_ATTIVA}</p>
      ) : lista.length === 0 ? (
        <p className="fa-m" style={{ margin: 0 }}>{tt('Qui trovi tutti i documenti del viaggio: eSIM, assicurazione, passaporti, e quelli collegati ad alloggi, voli e trasporti. Per ogni file scegli chi lo vede.')}</p>
      ) : visti.length === 0 ? (
        <VuotoFiltro title={tt('Nessun documento trovato')} text={tt('Prova con un’altra categoria o togli i filtri.')} action={tc('Mostra tutti', 'documenti')} onAction={() => setF(FILTRI_DOCUMENTI_VUOTI)} />
      ) : (
        <Affianca uguali>
        {visti.map((d) => {
          const isOpen = open.isOpen(d.id)
          const cat = categoriaDocumento(trip, d)
          const mio = puoCambiare(d, uid)
          const spesa = spesaDelDocumento(trip, d.id)
          const vede = chiVede(d, trip.travelers, uid)
          const righe: [string, string][] = [
            [tt('Chi lo vede'), vede],
            [tt('Collegato a'), collegatoA(trip, d).join(', ')],
            [tt('Caricato il'), caricato(d)],
            [tt('Dimensione'), dimensione(d.size)],
            [tt('Costo'), spesa ? formatMoney(spesa.amount, spesa.currency) : ''],
            [tt('Offline'), premium ? tt('Disponibile anche senza rete') : ''],
          ]
          return (
            <div key={d.id} className="k-TicketOrizzontale">
              <div className={cx('tk tv th doc', isOpen && 'open')}>
                <div className="a v-top">
                  <button type="button" className="hdl" aria-expanded={isOpen} onClick={() => open.toggle(d.id)}>
                    <span className="kd kd-disco" aria-hidden="true">
                      <Ic name={discoDocumento(cat)} size={40} />
                    </span>
                    <span className="ti">
                      <b>{d.name}</b>
                      <span>{[cat && nomeCategoria(cat), formato(d), dimensione(d.size)].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="chv" aria-hidden="true">
                      <Sv name="chev" size={20} />
                    </span>
                  </button>
                </div>
                {isOpen ? (
                  <div className="b">
                    <dl className="dl" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
                      {righe
                        .filter(([, v]) => v)
                        .map(([k, v]) => (
                          <div key={k}>
                            <dt>{k}</dt>
                            <dd>{v}</dd>
                          </div>
                        ))}
                    </dl>
                    {mio ? null : <p className="fa-help" style={{ margin: '16px 0 0' }}>{tt('Solo chi l’ha caricato può cambiarne la visibilità o eliminarlo.')}</p>}
                    <div className="acts2">
                      <Pulsante size="sm" color="secondary" iconLeading="file" isLoading={occ === `apri:${d.id}`} onPress={() => void faiOcc(`apri:${d.id}`, () => openBookingFile(d.path)).catch((e: Error) => showToast(describeError(e)))}>
                        {tt('Apri')}
                      </Pulsante>
                      <Pulsante size="sm" color="secondary" iconLeading="pencil" onPress={() => setModifica(d.id)}>
                        {tt('Modifica')}
                      </Pulsante>
                      {mio ? (
                        <Pulsante size="sm" color="tertiary-destructive" iconLeading="trash" isLoading={occ === d.id} onPress={() => void elimina(d)}>
                          {tt('Elimina')}
                        </Pulsante>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )
        })}
        </Affianca>
      )}
    </Schermata>
  )
}
