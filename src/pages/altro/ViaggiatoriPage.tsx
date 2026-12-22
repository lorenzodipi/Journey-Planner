// Viaggiatori (mock Fa-48, #44, FRD TRIP-004/005/006/013): creatore e partecipanti, inviti per email con stato,
// «Rimuovi dal viaggio» e «Invita una persona» solo per chi ha creato il viaggio. Visualizzatori (0049): li invitano creatore
// e partecipanti (dopo la 0050), si possono rendere partecipanti o togliere; il visualizzatore vede la pagina senza azioni.
import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { soloLettura } from '../../lib/ruolo'
import { CONTI_APERTI, visualizzatoriAttivi } from '../../lib/tripApi'
import { erroreInvito, invitiVisibili, riepilogoPartecipanti, ruoloTesto, scadenzaTesto, STATO_INVITO } from '../../lib/inviti'
import { discOf, initials, useMe } from '../../state/me'
import { showToast } from '../../state/toast'
import { useTrip, useTrips } from '../../state/trip'
import { LinkAccount } from '../../ui/LinkAccount'
import { Avatar, Banner, Campo, Pillola, Pulsante, Segmenti } from '../../faraway/base'
import { useAuth } from '../../lib/auth'
import { Foglio, useConferma } from '../../faraway/Foglio'
import { Modale, useConfermaCentrata } from '../../faraway/Modale'
import { showAvviso } from '../../state/avviso'
import { contiAperti, contiDellAltro, haSpese } from '../../lib/uscita'
import type { Traveler } from '../../types'
import { formatMoney } from '../../lib/money'
import { Sv } from '../../faraway/icons'
import { Azioni, KV, RigaApribile, useUnaAperta } from '../../faraway/Righe'
import { Affianca, BarraIndietro, Colonna, Schermata } from '../../faraway/shell'
import { useInCorso } from '../../faraway/Attesa'
import { t as tt } from '../../i18n'

const TONO = { inviato: 'soft', accettato: 'acq', rifiutato: 'mut', scaduto: 'cor' } as const

export function ViaggiatoriPage() {
  const trip = useTrip()
  const t = useTrips()
  const me = useMe(trip)
  const [ask, confirmNode] = useConferma()
  const [askCentro, confermaCentro] = useConfermaCentrata()
  const [, navigate] = useLocation()
  const open = useUnaAperta()
  const [invita, setInvita] = useState(false)
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [collega, setCollega] = useState<string | null>(null)
  const [rinomina, setRinomina] = useState<{ id: string; nome: string } | null>(null)
  const uid = useAuth().session?.user.id
  const creatore = trip.myRole === undefined || trip.myRole === 'owner'
  const lettura = soloLettura(trip)
  const partecipante = !creatore && !lettura
  const inviti = invitiVisibili(trip)
  // inviti come visualizzatore: solo dopo la 0050 (prima i costi stanno ancora nelle righe che leggerebbero)
  const [conVisualizzatori, setConVisualizzatori] = useState(false)
  useEffect(() => {
    let vivo = true
    if (!lettura) void visualizzatoriAttivi().then((ok) => vivo && setConVisualizzatori(ok))
    return () => {
      vivo = false
    }
  }, [lettura])
  const [ruolo, setRuolo] = useState<'editor' | 'viewer'>('editor')
  const ruoloInvito: 'editor' | 'viewer' = creatore ? (conVisualizzatori ? ruolo : 'editor') : 'viewer'
  const puoiInvitare = creatore || (partecipante && conVisualizzatori)

  async function invia() {
    const e = erroreInvito(email, trip)
    if (e) return setError(e)
    setBusy(true)
    setError(null)
    const m = await t.inviteByEmail(trip.id, email.trim().toLowerCase(), ruoloInvito)
    setBusy(false)
    if (m) return setError(m)
    setInvita(false)
    setEmail('')
    showToast(tt('Invito inviato: la persona lo trova in Viaggi, in «Inviti ricevuti»'))
  }

  const [occ, faiOcc] = useInCorso()
  // con dei conti aperti (0079) prima si avvisa: si chiudono, oppure «Togli comunque»
  const [conConti, setConConti] = useState<string | null>(null)
  const daTogliere = conConti ? trip.travelers.find((x) => x.id === conConti) : undefined
  const contiSuoi = daTogliere ? contiDellAltro(trip, daTogliere.id) : null
  async function togliPersona(p: Traveler, comunque: boolean) {
    const m = await faiOcc(`rimuovi:${p.id}`, () => t.removeMember(trip.id, p.id, comunque))
    if (m === CONTI_APERTI) return setConConti(p.id)
    showToast(m ?? tt('{name} non è più nel viaggio', { name: p.name }))
  }
  async function rimuovi(id: string) {
    const p = trip.travelers.find((x) => x.id === id)
    if (!p) return
    if (!p.leftAt && contiDellAltro(trip, p.id)) return setConConti(p.id)
    const ok = await ask({
      title: tt('Togliere {name} dal viaggio?', { name: p.name }),
      message: !haSpese(trip, p.id) ? (p.userId ? tt('Perde l’accesso al viaggio.') : tt('Non è più tra i viaggiatori.')) : p.userId ? tt('Perde subito l’accesso al viaggio. A voi restano il suo nome, le spese e i rimborsi.') : tt('A voi restano il suo nome, le spese e i rimborsi.'),
      confirm: tt('Rimuovi dal viaggio'),
      cancel: tt('Tieni la persona'),
      destructive: true,
    })
    if (ok) await togliPersona(p, false)
  }

  async function passaProprieta(userId: string, nome: string) {
    const ok = await askCentro({
      title: tt('Passare il viaggio a {nome}?', { nome }),
      message: tt('{nome} diventa il creatore: invita e toglie le persone, può eliminare il viaggio. Tu resti tra i viaggiatori come partecipante e non puoi riprenderti il ruolo da solo.', { nome }),
      confirm: tt('Passa il viaggio'),
      cancel: tt('Tienilo tu'),
    })
    if (!ok) return
    const m = await faiOcc(`proprieta:${userId}`, () => t.transferOwnership(trip.id, userId))
    showToast(m ?? tt('{nome} ora è il creatore del viaggio', { nome }))
  }

  const [bloccoUscita, setBloccoUscita] = useState(false)
  const conti = bloccoUscita ? contiAperti(trip, me?.id) : null
  async function esci() {
    const titolo = trip.title
    // con dei conti aperti non si esce (0078): lo ricontrolla anche il server
    if (!lettura && contiAperti(trip, me?.id)) return setBloccoUscita(true)
    const ok = await askCentro({
      title: tt('Uscire da «{titolo}»?', { titolo }),
      message: lettura ? tt('Non vedi più il viaggio. Per rientrare serve un nuovo invito.') : tt('Non vedi più il viaggio. Agli altri restano il tuo nome, le spese e i rimborsi fatti con te. Per rientrare serve un nuovo invito.'),
      confirm: tt('Esci dal viaggio'),
      cancel: tt('Resta nel viaggio'),
    })
    if (!ok) return
    const m = await faiOcc('esci', () => t.leaveTrip(trip.id))
    if (m) return showToast(m)
    // si torna a «Tutti i viaggi», mai dentro un altro viaggio scelto da noi
    navigate('/viaggi', { replace: true })
    showAvviso({ title: tt('Sei uscito dal viaggio'), message: tt('«{titolo}» non è più tra i tuoi viaggi. Per rientrare serve un nuovo invito.', { titolo }) })
  }

  async function salvaNome() {
    if (!rinomina) return
    const p = trip.travelers.find((x) => x.id === rinomina.id)
    const nome = rinomina.nome.trim()
    if (!p || !nome) return
    setRinomina(null)
    const m = await t.updateTraveler(p.id, { name: nome, color: p.color })
    if (m) showToast(m)
  }

  async function promuovi(userId: string, nome: string) {
    const ok = await ask({ title: tt('Rendere {nome} partecipante?', { nome }), message: tt('Entra nel viaggio come viaggiatore: vede e modifica tutto, anche spese e checklist.'), confirm: tt('Rendi partecipante'), cancel: tt('Lascia visualizzatore'), destructive: false })
    if (!ok) return
    const m = await faiOcc(`promuovi:${userId}`, () => t.promoteViewer(trip.id, userId))
    showToast(m ?? tt('{nome} ora è un partecipante', { nome }))
  }

  async function togliVisualizzatore(userId: string, nome: string) {
    const ok = await ask({ title: tt('Togliere {nome}?', { nome }), message: tt('Non vede più il viaggio.'), confirm: tt('Togli dal viaggio'), cancel: tt('Lascialo'), destructive: true })
    if (!ok) return
    const m = await faiOcc(`togli:${userId}`, () => t.removeViewer(trip.id, userId))
    showToast(m ?? tt('{nome} non vede più il viaggio', { nome }))
  }

  async function annulla(id: string, mail: string) {
    const m = await faiOcc(`invito:${id}`, () => t.cancelInvite(id))
    showToast(m ?? tt('Invito a {mail} annullato', { mail }))
  }

  return (
    <Schermata
      bar={<BarraIndietro title={tt('Viaggiatori')} back="/altro" />}
      fab={puoiInvitare ? { label: tt('Persona'), aria: tt('Invita una persona'), onPress: () => setInvita(true) } : null}
      overlay={
        <>
          <Foglio
            open={invita}
            title={tt('Invita una persona')}
            onClose={() => (setInvita(false), setError(null))}
            footer={
              <Pulsante isLoading={busy} onPress={() => void invia()}>
                {tt('Invia l’invito')}
              </Pulsante>
            }
          >
            <div style={{ display: 'grid', gap: 16 }}>
              <Campo label={tt('Email')} type="email" inputMode="email" icon="mail" value={email} onChange={(v) => (setEmail(v), setError(null))} error={error ?? undefined} placeholder={tt('nome@esempio.it')} autoFocus />
              {creatore && conVisualizzatori ? (
                <Segmenti label={tt('Come entra')} value={ruolo} options={[{ value: 'editor', label: tt('Partecipante') }, { value: 'viewer', label: tt('Visualizzatore') }]} onChange={setRuolo} />
              ) : null}
              <p className="fa-m" style={{ margin: 0 }}>
                {tt('{v0}{v1}L’invito vale 7 giorni. La persona lo trova dentro l’app, in Viaggi, appena entra con questo indirizzo: non mandiamo email.', { v0: ruoloInvito === 'viewer'
                  ? tt('Chi accetta vede oggi, i giorni, alloggi, voli e trasporti, ma non li modifica. Non vede spese, budget, luoghi, prenotazioni, documenti e checklist, e non entra nei conti.')
                  : tt('Chi accetta entra come partecipante e può modificare il viaggio.'), v1: ' ' })}
              </p>
            </div>
          </Foglio>
          <Foglio open={collega !== null} title={tt('Collega a un account')} onClose={() => setCollega(null)}>
            <div className="legacy">
              {collega ? <LinkAccount onSubmit={(mail) => t.linkTraveler(collega, mail)} onDone={() => setCollega(null)} /> : null}
            </div>
          </Foglio>
          <Foglio
            open={rinomina !== null}
            title={tt('Nome della persona')}
            onClose={() => setRinomina(null)}
            footer={
              <Pulsante isDisabled={!rinomina?.nome.trim()} onPress={() => void salvaNome()}>
                {tt('Salva il nome')}
              </Pulsante>
            }
          >
            {rinomina ? <Campo label={tt('Nome')} value={rinomina.nome} onChange={(v) => setRinomina({ ...rinomina, nome: v })} maxLength={40} autoFocus /> : null}
          </Foglio>
          {confirmNode}
          {confermaCentro}
          <Modale
            open={bloccoUscita}
            title={tt('Prima chiudi i conti')}
            onClose={() => setBloccoUscita(false)}
            actions={
              <>
                <Pulsante onPress={() => (setBloccoUscita(false), navigate('/spese/bilancio'))}>{tt('Vai al bilancio')}</Pulsante>
                <Pulsante color="secondary-soft" onPress={() => setBloccoUscita(false)}>{tt('Resta nel viaggio')}</Pulsante>
              </>
            }
          >
            <div style={{ display: 'grid', gap: 8 }}>
              <span>{tt('Non puoi uscire dal viaggio finché hai dei conti in sospeso con gli altri.')}</span>
              {conti && conti.daDare >= 0.01 ? <b>{tt('Devi dare {importo}', { importo: formatMoney(conti.daDare, trip.baseCurrency) })}</b> : null}
              {conti && conti.daRicevere >= 0.01 ? <b>{tt('Devi ricevere {importo}', { importo: formatMoney(conti.daRicevere, trip.baseCurrency) })}</b> : null}
              {conti && conti.inAttesa > 0 ? <b>{conti.inAttesa === 1 ? tt('1 rimborso in attesa di risposta') : tt('{n} rimborsi in attesa di risposta', { n: conti.inAttesa })}</b> : null}
            </div>
          </Modale>
          <Modale
            open={!!daTogliere}
            title={tt('{nome} ha dei conti aperti', { nome: daTogliere?.name ?? '' })}
            onClose={() => setConConti(null)}
            actions={
              <>
                <Pulsante onPress={() => (setConConti(null), navigate('/spese/bilancio'))}>{tt('Vai al bilancio')}</Pulsante>
                <Pulsante color="tertiary-destructive" onPress={() => (setConConti(null), daTogliere && void togliPersona(daTogliere, true))}>{tt('Togli comunque')}</Pulsante>
                <Pulsante color="secondary-soft" onPress={() => setConConti(null)}>{tt('Tieni la persona')}</Pulsante>
              </>
            }
          >
            <div style={{ display: 'grid', gap: 8 }}>
              {contiSuoi && contiSuoi.daDare >= 0.01 ? <b>{tt('Deve dare {importo}', { importo: formatMoney(contiSuoi.daDare, trip.baseCurrency) })}</b> : null}
              {contiSuoi && contiSuoi.daRicevere >= 0.01 ? <b>{tt('Deve ricevere {importo}', { importo: formatMoney(contiSuoi.daRicevere, trip.baseCurrency) })}</b> : null}
              {!contiSuoi || contiSuoi.inAttesa > 0 ? <b>{tt('C’è un rimborso in attesa di risposta')}</b> : null}
              <span>{daTogliere?.userId ? tt('Meglio chiudere prima i conti. Con «Togli comunque» perde subito l’accesso, ma resta in elenco con spese e rimborsi: i pagamenti che mancano li segnate voi.') : tt('Meglio chiudere prima i conti. Con «Togli comunque» resta in elenco con spese e rimborsi: i pagamenti che mancano li segnate voi.')}</span>
            </div>
          </Modale>
        </>
      }
    >
      <Affianca>
        <Colonna lato="sinistra">
      {lettura ? (
        <Banner tone="az" icon="info">{tt('Vedi questo viaggio come visualizzatore: puoi seguirlo, ma non modificarlo.')}</Banner>
      ) : null}
      <p className="fa-m" style={{ margin: 0 }}>{riepilogoPartecipanti(trip)}</p>
      <div className="fa-list">
        {trip.travelers.map((p) => {
          const sono = p.id === me?.id
          // chi è già uscito e ha spese resta in elenco: non c'è più niente da togliere
          const puoiRimuovere = creatore && !sono && p.role !== 'owner' && !(p.leftAt && haSpese(trip, p.id))
          return (
            <RigaApribile
              key={p.id}
              icon={<Avatar initials={initials(p.name)} n={discOf(trip, p.id)} large />}
              title={`${p.name}${sono ? tt(' (tu)') : ''}`}
              sub={p.email ?? (p.userId ? undefined : p.leftAt ? tt('Ha lasciato il viaggio') : tt('Senza account · da collegare'))}
              open={open.isOpen(p.id)}
              onToggle={() => open.toggle(p.id)}
            >
              <KV icon="user" title={ruoloTesto(p)} sub={p.role === 'owner' ? tt('Ha creato il viaggio: invita e toglie le persone, elimina il viaggio') : tt('Può modificare il viaggio')} />
              {!lettura && (creatore || sono) ? (
                <Azioni>
                  <Pulsante size="sm" color="secondary" iconLeading="pencil" onPress={() => setRinomina({ id: p.id, nome: p.name })}>
                    {tt('Cambia nome')}
                  </Pulsante>
                </Azioni>
              ) : null}
              {creatore && !p.userId ? (
                <Azioni>
                  <Pulsante size="sm" color="secondary" iconLeading="link" onPress={() => setCollega(p.id)}>
                    {tt('Collega a un account')}
                  </Pulsante>
                </Azioni>
              ) : null}
              {sono && !creatore && !lettura ? (
                <Azioni>
                  <Pulsante size="sm" color="tertiary-destructive" iconLeading="out" isLoading={occ === 'esci'} onPress={() => void esci()}>
                    {tt('Esci dal viaggio')}
                  </Pulsante>
                </Azioni>
              ) : null}
              {sono && creatore && trip.myRole === 'owner' ? (
                <KV icon="info" title={tt('Per uscire dal viaggio')} sub={trip.travelers.some((x) => x.role === 'editor' && x.userId) ? tt('Prima passa il viaggio a un altro partecipante: tocca la sua riga e scegli «Passa il viaggio».') : tt('Prima invita un altro partecipante e passagli il viaggio. Se il viaggio non ti serve più, puoi eliminarlo dalla sua scheda.')} />
              ) : null}
              {creatore && !sono && !lettura && p.userId && p.role === 'editor' ? (
                <Azioni>
                  <Pulsante size="sm" color="secondary" iconLeading="user" isLoading={occ === `proprieta:${p.userId}`} onPress={() => void passaProprieta(p.userId as string, p.name)}>
                    {tt('Passa il viaggio a {nome}', { nome: p.name })}
                  </Pulsante>
                </Azioni>
              ) : null}
              {puoiRimuovere ? (
                <Azioni>
                  <Pulsante size="sm" color="tertiary-destructive" iconLeading="trash" isLoading={occ === `rimuovi:${p.id}`} onPress={() => void rimuovi(p.id)}>
                    {tt('Rimuovi dal viaggio')}
                  </Pulsante>
                </Azioni>
              ) : null}
            </RigaApribile>
          )
        })}
      </div>
        </Colonna>

        <Colonna lato="destra">
      {trip.viewers?.length ? (
        <>
          <h2 className="fa-h3" style={{ margin: '8px 0 0' }}>{tt('Visualizzatori')}</h2>
          <div className="fa-list">
            {trip.viewers.map((v) => {
              const nome = v.email ? v.email.split('@')[0] : tt('Visualizzatore')
              const io = v.userId === uid
              return (
                <RigaApribile
                  key={v.userId}
                  className="invito"
                  icon={<Sv name="eye" size={22} />}
                  title={`${v.email ?? tt('Visualizzatore')}${io ? tt(' (tu)') : ''}`}
                  sub={tt('Vede il viaggio, non lo modifica')}
                  open={open.isOpen(`v:${v.userId}`)}
                  onToggle={() => open.toggle(`v:${v.userId}`)}
                >
                  <KV icon="user" title={tt('Visualizzatore')} sub={tt('Non è tra i viaggiatori: niente spese, checklist, luoghi, prenotazioni e documenti')} />
                  {lettura && io ? (
                    <Azioni>
                      <Pulsante size="sm" color="tertiary-destructive" iconLeading="out" isLoading={occ === 'esci'} onPress={() => void esci()}>
                        {tt('Esci dal viaggio')}
                      </Pulsante>
                    </Azioni>
                  ) : null}
                  {lettura ? null : (
                    <Azioni>
                      <Pulsante size="sm" color="secondary" iconLeading="user" isLoading={occ === `promuovi:${v.userId}`} onPress={() => void promuovi(v.userId, nome)}>
                        {tt('Rendi partecipante')}
                      </Pulsante>
                      <Pulsante size="sm" color="tertiary-destructive" iconLeading="trash" isLoading={occ === `togli:${v.userId}`} onPress={() => void togliVisualizzatore(v.userId, nome)}>
                        {tt('Togli')}
                      </Pulsante>
                    </Azioni>
                  )}
                </RigaApribile>
              )
            })}
          </div>
        </>
      ) : null}
      {inviti.length > 0 && !lettura ? (
        <>
          <h2 className="fa-h3" style={{ margin: '8px 0 0' }}>{tt('Inviti')}</h2>
          <div className="fa-list">
            {inviti.map((i) => (
              <RigaApribile
                key={i.id}
                className="invito"
                icon={<Sv name="mail" size={22} />}
                title={i.email}
                // lo stato sta nella riga sotto, così l'email ha tutta la larghezza per stare su una riga
                sub={
                  <span className="inv-sub">
                    <Pillola tone={TONO[i.stato]}>{STATO_INVITO[i.stato]}</Pillola>
                    {[i.role === 'viewer' ? tt('Visualizzatore') : null, i.stato === 'inviato' ? scadenzaTesto(i.expiresAt) : null].filter(Boolean).join(' · ')}
                  </span>
                }
                open={open.isOpen(i.id)}
                onToggle={() => open.toggle(i.id)}
              >
                <KV icon="info" title={i.stato === 'inviato' ? tt('Aspetta la risposta') : i.stato === 'rifiutato' ? tt('Ha rifiutato l’invito') : tt('L’invito è scaduto')} sub={i.stato === 'inviato' ? tt('La persona deve accettare per vedere il viaggio') : creatore ? tt('Puoi invitarla di nuovo') : undefined} />
                {creatore || (partecipante && i.role === 'viewer') ? (
                  <Azioni>
                    <Pulsante size="sm" color="tertiary-destructive" iconLeading="trash" isLoading={occ === `invito:${i.id}`} onPress={() => void annulla(i.id, i.email)}>
                      {i.stato === 'inviato' ? tt('Annulla l’invito') : tt('Togli dall’elenco')}
                    </Pulsante>
                  </Azioni>
                ) : null}
              </RigaApribile>
            ))}
          </div>
        </>
      ) : null}
        </Colonna>
      </Affianca>
    </Schermata>
  )
}
