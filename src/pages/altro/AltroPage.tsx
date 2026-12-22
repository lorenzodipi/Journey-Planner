// Altro (mock Fa-36, #42): «Viaggio attuale» con il simbolo, account, righe del viaggio con riepiloghi calcolati e sezione Faraway.
import { useState, type ReactNode } from 'react'
import { DiscoGlifo, DiscoSprite, GLIFI } from '../../faraway/DiscoSprite'
import { useLocation } from 'wouter'
import { useAmici } from '../../state/amici'
import { useAuth } from '../../lib/auth'
import { cittaDelViaggio, periodo, personeText, riepilogoAlloggi, riepilogoBudget, riepilogoCambio, riepilogoChecklist, riepilogoDocumenti, riepilogoPrenotazioni, riepilogoTrasportiAltro, riepilogoVoli, rigaBudgetValute, viaggiText } from '../../lib/altro'
import { presenti } from '../../lib/presenti'
import { riassunto } from '../../lib/spese'
import { paginaPermessa, soloLettura } from '../../lib/ruolo'
import { discOf, initials, useMe } from '../../state/me'
import { useTrip, useTrips } from '../../state/trip'
import { FxForm } from '../../ui/FxForm'
import { Avatar, Avatars, Campo, Pillola, Pulsante, PulsanteIcona } from '../../faraway/base'
import { RisultatiRicerca } from './RicercaPage'
import { Foglio } from '../../faraway/Foglio'
import { Simbolo } from '../../faraway/Home'
import { Riga } from '../../faraway/Righe'
import { Affianca, BarraGrande, Colonna, Schermata } from '../../faraway/shell'
import { ViaggioSheet } from '../viaggio/ViaggioSheet'
import { t as tt, tc } from '../../i18n'

export function AltroPage() {
  const trip = useTrip()
  const t = useTrips()
  const auth = useAuth()
  const richieste = useAmici().ricevute.length
  const me = useMe(trip)
  const [, navigate] = useLocation()
  const [edit, setEdit] = useState(false)
  const [fx, setFx] = useState(false)
  /** Ricerca in tutto il viaggio: il campo si apre dall'icona in alto a destra, i risultati prendono il posto della pagina. */
  const [cerca, setCerca] = useState(false)
  const [q, setQ] = useState('')
  const mostraRisultati = cerca && q.trim().length >= 2
  const r = riassunto(trip, me?.id)
  const email = auth.session?.user.email ?? ''
  // il viaggiatore legato all'account; senza (visualizzatore) il nome del profilo; solo in mancanza, l'email
  const nome = me?.name || auth.profileName || (email ? email.split('@')[0].replace(/^./, (c) => c.toUpperCase()) : tt('Anteprima demo'))
  const owner = trip.myRole === undefined || trip.myRole === 'owner'
  const lettura = soloLettura(trip)
  const citta = cittaDelViaggio(trip)
  const people = presenti(trip.travelers).map((p) => ({ initials: initials(p.name), n: discOf(trip, p.id) }))

  const righe: { icon: string | ReactNode; title: string; sub: string; to?: string; onPress?: () => void }[] = [
    { icon: 'i-sez-bed', title: tt('Alloggi'), sub: riepilogoAlloggi(trip), to: '/altro/alloggi' },
    { icon: 'i-tra-plane', title: tt('Voli'), sub: riepilogoVoli(trip), to: '/altro/voli' },
    { icon: 'i-tra-train', title: tt('Trasporti'), sub: riepilogoTrasportiAltro(trip), to: '/altro/trasporti' },
    { icon: 'i-sez-ticket', title: tt('Prenotazioni'), sub: riepilogoPrenotazioni(trip), to: '/altro/prenotazioni' },
    { icon: <DiscoSprite name="i-sez-file" colore="#FF7C80" />, title: tt('Documenti'), sub: riepilogoDocumenti(trip), to: '/altro/documenti' },
    { icon: 'i-sez-checklist', title: tt('Checklist'), sub: riepilogoChecklist(trip), to: '/altro/checklist' },
    { icon: 'i-con-spese', title: tt('Budget'), sub: riepilogoBudget(r.speso, r.limit, trip.baseCurrency), to: '/spese/budget' },
    { icon: <DiscoSprite name="i-azi-swap" colore="#FFD23F" />, title: tt('Cambio valuta'), sub: riepilogoCambio(trip), onPress: () => setFx(true) },
    { icon: <DiscoGlifo icona={GLIFI.persona} colore="#D28AE8" />, title: tt('Viaggiatori'), sub: personeText(presenti(trip.travelers).length), to: '/altro/viaggiatori' },
  ].filter((x) => (x.to ? paginaPermessa(x.to, trip) : !lettura)) // il visualizzatore: niente prenotazioni, documenti, checklist, budget, cambio

  return (
    <Schermata
      fisso
      fissa={cerca ? <Campo label={tt('Cerca nel viaggio')} hideLabel icon="search" type="search" value={q} onChange={setQ} placeholder={lettura ? tt('Tappe, alloggi, trasporti, voli') : tt('Luoghi, tappe, prenotazioni, alloggi, trasporti')} autoFocus enterKeyHint="search" /> : null}
      bar={
        <BarraGrande
          title={tc('Altro', 'scheda')}
          sub={auth.status === 'demo' ? tt('Anteprima con dati fittizi') : undefined}
          actions={<PulsanteIcona icon={cerca ? 'close' : 'search'} label={cerca ? tt('Chiudi la ricerca') : tt('Cerca nel viaggio')} expanded={cerca} onPress={() => (setCerca(!cerca), setQ(''))} />}
        />
      }
      overlay={
        <>
          {edit ? <ViaggioSheet key={trip.id} trip={trip} open onClose={() => setEdit(false)} /> : null}
          {fx ? (
            <Foglio open title={tt('Cambio delle valute')} onClose={() => setFx(false)}>
              <FxForm
                  trip={trip}
                  onSubmit={(rate, extra) => (Object.keys(extra).length === 0 && !trip.fxRates ? t.setFxRate(trip.id, rate) : t.setFxRates(trip.id, rate, extra))}
                  onDone={() => setFx(false)}
                />
            </Foglio>
          ) : null}
        </>
      }
    >
      {mostraRisultati ? (
        <RisultatiRicerca trip={trip} q={q} />
      ) : (
        <Affianca>
          {/* pieghevole aperto: a sinistra il viaggio attuale e Faraway, a destra account e sezioni del viaggio */}
          <Colonna lato="sinistra">
            <section aria-label={tt('Viaggio attuale')} style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 8, padding: 24, borderRadius: 'var(--radius-xl)', background: 'var(--tinta-azzurro)', color: 'var(--on-tinta)', border: '1px solid var(--bordo-azzurro)' }}>
              <Simbolo style={{ position: 'absolute', right: 18, top: 16, width: 46, height: 54 }} />
              <p className="fa-m" style={{ margin: 0, color: 'var(--on-tinta-muted)' }}>{tt('Viaggio attuale')}</p>
              <h2 data-adatta="" style={{ margin: 0, paddingRight: 56, font: '500 32px/36px var(--font-display)' }}>{trip.title}</h2>
              <p data-adatta="" style={{ margin: 0, font: '600 15px/22px var(--font-sans)' }}>{periodo(trip)}</p>
              {citta ? <p style={{ margin: 0, font: '400 14px/20px var(--font-sans)', color: 'var(--on-tinta-muted)' }}>{citta}</p> : null}
              {lettura ? null : <p style={{ margin: 0, font: '400 14px/20px var(--font-sans)', color: 'var(--on-tinta-muted)' }}>{rigaBudgetValute(trip)}</p>}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <Avatars people={people.slice(0, 4)} />
                <span style={{ font: '600 14px/20px var(--font-sans)' }}>{personeText(presenti(trip.travelers).length)}</span>
              </div>
              {owner ? (
                <div style={{ marginTop: 8 }}>
                  <Pulsante color="secondary" iconLeading="pencil" onPress={() => setEdit(true)}>
                    {tt('Modifica dati del viaggio')}
                  </Pulsante>
                </div>
              ) : null}
            </section>
          </Colonna>
          <Colonna lato="destra" alta>
            <section className="fa-list" aria-label={tt('Account')}>
              <Riga icon={<Avatar initials={initials(nome)} n={me ? discOf(trip, me.id) : 1} large />} title={nome} sub={tt('Account e profilo')} end={richieste ? <Pillola tone="cor">{richieste === 1 ? tt('1 richiesta') : tt('{n} richieste', { n: richieste })}</Pillola> : undefined} onPress={() => navigate('/altro/account')} />
              <Riga icon="i-sez-bag" title={tt('Tutti i viaggi')} sub={viaggiText(t.trips.length)} onPress={() => navigate('/viaggi')} />
            </section>
            <h2 className="fa-h3" style={{ margin: '8px 0 0' }}>{tt('Il viaggio')}</h2>
            <div className="fa-list">
              {righe.map((x) => (
                <Riga key={x.title} icon={x.icon} title={x.title} sub={x.sub} onPress={() => (x.to ? navigate(x.to) : x.onPress?.())} />
              ))}
            </div>
          </Colonna>
          <Colonna lato="sinistra">
            <h2 className="fa-h3" style={{ margin: '8px 0 0' }}>{tt('Faraway')}</h2>
            <div className="fa-list">
              <Riga icon="i-azi-settings" title={tt('Impostazioni')} sub={t.pending > 0 ? tt('Aspetto, notifiche e dati · {v0} in coda', { v0: t.pending === 1 ? '1 modifica' : tt('{pending} modifiche', { pending: t.pending }) }) : tt('Aspetto, notifiche, lingua e dati')} onPress={() => navigate('/altro/impostazioni')} />
            </div>
          </Colonna>
        </Affianca>
      )}
    </Schermata>
  )
}
