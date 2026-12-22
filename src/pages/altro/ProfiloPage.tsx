// Profilo (#45, mock «5 · Percorso»): chi sei, i viaggi collegati tra loro con le spille prese in ognuno, tutte le spille,
// account e privacy. Niente foto né «Ricordi».
import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { viaggiText } from '../../lib/altro'
import { dateBrevi, numeriProfilo, sottotitoloProfilo, viaggiDelPercorso } from '../../lib/profilo'
import { misure, spille, spillePerViaggio, type Spilla } from '../../lib/spille'
import { todayYmd } from '../../lib/dates'
import { discOf, initials, useMe } from '../../state/me'
import { useTrips } from '../../state/trip'
import { Avatar, Avatars, Pillola, Pulsante, PulsanteIcona } from '../../faraway/base'
import { useLocation } from 'wouter'
import { Foglio, useConferma } from '../../faraway/Foglio'
import { PercorsoViaggi } from '../../faraway/PercorsoViaggi'
import { AnteprimaSpille, ElencoSpille, PopupSpilla } from '../../faraway/Spilla'
import { Riga, RigaApribile } from '../../faraway/Righe'
import { Sv } from '../../faraway/icons'
import { DiscoGlifo, GLIFI } from '../../faraway/DiscoSprite'
import { ViaggioSheet } from '../viaggio/ViaggioSheet'
import type { Trip } from '../../types'
import { Affianca, BarraIndietro, Colonna, Schermata } from '../../faraway/shell'
import { discoDi } from '../../lib/amici'
import { useAmici } from '../../state/amici'
import { NomeUsername } from './NomeUsername'
import { EliminaAccount, scaricaTuttiIDati } from './EliminaAccount'
import { t as tt } from '../../i18n'

/** Voci aperte e punto del percorso, da ritrovare tornando indietro (da Cambia password, Spille, Privacy): valgono solo per la
 *  stessa voce della cronologia, un Profilo aperto da capo riparte chiuso e dall'alto. Solo in memoria. */
let memoria: { voce: string; aperte: string[]; y: number } = { voce: '', aperte: [], y: 0 }
function ritrova() {
  const voce = (history.state as { profilo?: string } | null)?.profilo
  return voce && voce === memoria.voce ? memoria : (memoria = { voce: '', aperte: [], y: 0 })
}

/** `senzaSchede`: aperto dalla scelta del viaggio, dove non si è dentro un viaggio e la barra delle schede (Oggi, Giorni…) non ha senso. */
export function ProfiloPage({ senzaSchede: fuori = false, onChosen }: { senzaSchede?: boolean; /** dalla scelta del viaggio: aprendo un viaggio da qui la scelta è fatta */ onChosen?: () => void } = {}) {
  // anche con un viaggio aperto, se il profilo si apre da «Tutti i viaggi» (che non ha la barra) non la mostra nemmeno lui
  const daViaggi = (history.state as { from?: string } | null)?.from === '/viaggi'
  const senzaSchede = fuori || daViaggi
  const t = useTrips()
  const auth = useAuth()
  const trip = t.active
  const me = useMe(trip)
  const email = auth.session?.user.email ?? ''
  const [cambia, setCambia] = useState(false)
  const [elimina, setElimina] = useState(false)
  const amici = useAmici()
  const conUsername = auth.status === 'signed-in' && amici.stato === 'pronto'
  const [ask, confirmNode] = useConferma()
  const [, navigate] = useLocation()
  const nome = auth.profileName || me?.name || (email ? email.split('@')[0].replace(/^./, (c) => c.toUpperCase()) : tt('Anteprima demo'))
  const viaggi = useMemo(() => viaggiDelPercorso(t.trips), [t.trips])
  const n = numeriProfilo(viaggi)
  const uid = auth.session?.user.id
  const lista = useMemo(() => spille(misure(t.trips, todayYmd(), uid)), [t.trips, uid])
  const perViaggio = useMemo(() => spillePerViaggio(t.trips, todayYmd(), uid), [t.trips, uid])
  const [ricordo] = useState(ritrova)
  const [aperte, setAperte] = useState<string[]>(ricordo.aperte)
  const [diViaggio, setDiViaggio] = useState<Trip | null>(null)
  const [spilla, setSpilla] = useState<Spilla | null>(null)
  const [nuovo, setNuovo] = useState(false)
  const prese = lista.filter((s) => s.livello > 0).length
  const sub = sottotitoloProfilo(auth.session?.user.created_at, t.trips)

  useEffect(() => {
    if (memoria.voce) return
    memoria.voce = String(Date.now())
    history.replaceState({ ...(history.state as object | null), profilo: memoria.voce }, '')
  }, [])

  const apriNome = () => setCambia(true)

  function apriChiudi(voce: string) {
    const ora = aperte.includes(voce) ? aperte.filter((x) => x !== voce) : [...aperte, voce]
    memoria.aperte = ora
    setAperte(ora)
  }

  /** Come in «Tutti i viaggi»: il viaggio si apre sempre dalla sua home («Oggi»). */
  function apri(x: Trip) {
    t.setActive(x.id)
    onChosen?.()
    navigate('/', { replace: true })
  }

  /** Uscire cancella dal telefono anche le modifiche non ancora inviate: se ce ne sono, si chiede prima. */
  async function esci() {
    if (t.pending > 0) {
      const ok = await ask({
        title: tt('Uscire senza inviare le modifiche?'),
        message: tt('{v0}: uscendo la perdi. Torna online e aspetta che parta, poi esci.', { v0: t.pending === 1 ? tt('C’è 1 modifica non ancora inviata') : tt('Ci sono {pending} modifiche non ancora inviate', { pending: t.pending }) }),
        confirm: tt('Esci lo stesso'),
        cancel: tt('Resta'),
        destructive: true,
      })
      if (!ok) return
    }
    void auth.signOut()
  }

  return (
    <Schermata
      tabs={!senzaSchede}
      bar={<BarraIndietro title={tt('Profilo')} back="/altro" />}
      overlay={
        <>
        <NomeUsername open={cambia} onClose={() => setCambia(false)} nome={auth.profileName || nome} username={conUsername ? amici.username : undefined} />
        <Foglio
          open={diViaggio !== null}
          title={tt('Spille del viaggio')}
          onClose={() => setDiViaggio(null)}
          footer={diViaggio ? <Pulsante color="secondary" onPress={() => apri(diViaggio)}>{tt('Vai al viaggio')}</Pulsante> : undefined}
        >
          {diViaggio ? (
            <div style={{ display: 'grid', gap: 16 }}>
              <div>
                <h3 className="fa-h3" style={{ margin: 0, overflowWrap: 'anywhere' }}>{diViaggio.title}</h3>
                <p className="fa-m" style={{ margin: 0 }}>{dateBrevi(diViaggio)} {diViaggio.startDate.slice(0, 4)}</p>
              </div>
              <ElencoSpille spille={perViaggio.get(diViaggio.id) ?? []} onApri={setSpilla} />
            </div>
          ) : null}
        </Foglio>
        <PopupSpilla s={spilla} onClose={() => setSpilla(null)} />
        {nuovo ? <ViaggioSheet open onClose={() => setNuovo(false)} onDone={() => (onChosen?.(), navigate('/'))} /> : null}
        {confirmNode}
        <EliminaAccount aperto={elimina} onClose={() => setElimina(false)} />
        </>
      }
    >
      <Affianca>
        <Colonna lato="sinistra">
          <section className="fa-chi" aria-label={tt('Chi sei')}>
            <Avatar initials={initials(nome)} n={trip && me ? discOf(trip, me.id) : 1} large />
            <div>
              <h2 className="fa-h2">{nome}</h2>
              {amici.username ? <p className="fa-m">@{amici.username}</p> : null}
              <p className="fa-m">{sub}</p>
              {conUsername && !amici.username ? (
                <button type="button" className="fa-lnk" style={{ padding: 0, textAlign: 'left' }} onClick={apriNome}>{tt('Scegli il tuo username')}</button>
              ) : null}
            </div>
            <PulsanteIcona icon="pencil" label={tt('Nome e username')} onPress={apriNome} />
          </section>
        </Colonna>

        <Colonna lato="destra" alta>
          <section style={{ display: 'grid', gap: 16, marginTop: 8 }}>
            <div style={{ display: 'grid', gap: 4 }}>
              <h2 className="fa-h3" style={{ margin: 0 }}>{tt('I tuoi viaggi')}</h2>
              {viaggi.length ? (
                <p className="fa-m" style={{ margin: 0 }}>
                  {[viaggiText(n.viaggi), n.paesi === 1 ? tt('1 paese') : tt('{n} paesi', { n: n.paesi }), n.luoghi === 1 ? tt('1 luogo') : tt('{n} luoghi', { n: n.luoghi })].join(' · ')}
                </p>
              ) : null}
            </div>
            {viaggi.length ? (
              <PercorsoViaggi viaggi={viaggi} spille={perViaggio} onApri={apri} onSpille={setDiViaggio} parteDa={ricordo.y} onScorri={(y) => (memoria.y = y)} />
            ) : (
              <div className="fa-card xl pad" style={{ display: 'grid', gap: 16 }}>
                <div>
                  <b style={{ font: '600 16px/24px var(--font-sans)' }}>{tt('Il percorso comincia con il primo viaggio')}</b>
                  <p className="fa-m" style={{ margin: 0 }}>{tt('Ogni viaggio diventa una tappa. Quando finisce, qui trovi anche le spille che hai preso.')}</p>
                </div>
                <Pulsante iconLeading="plus" onPress={() => setNuovo(true)}>{tt('Crea un viaggio')}</Pulsante>
              </div>
            )}
          </section>
        </Colonna>

        <Colonna lato="sinistra">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '4px 16px', marginTop: 8 }}>
            <h2 className="fa-h3" style={{ margin: 0 }}>{tt('Spille')}</h2>
            <span className="fa-m">{tt('{n} su {tot}', { n: prese, tot: lista.length })}</span>
          </div>
          <AnteprimaSpille spille={lista} onTutte={() => navigate('/altro/account/spille')} />
          {auth.status === 'signed-in' ? (
            <>
              <div className="fa-list">
                <button type="button" className="fa-row fa-amici-r" onClick={() => navigate('/altro/account/amici')}>
                  {amici.amici.length ? <Avatars people={amici.amici.slice(0, 3).map((a) => ({ initials: initials(a.nome), n: discoDi(a) }))} /> : <DiscoGlifo icona={GLIFI.persona} colore="var(--disco-glicine)" />}
                  <span style={{ minWidth: 0 }}>
                    <span className="t" style={{ display: 'block' }}>{amici.amici.length > 1 ? tt('{n} amici', { n: amici.amici.length }) : amici.amici.length ? tt('1 amico') : tt('Amici')}</span>
                    <span className="s" style={{ display: 'block' }}>{amici.ricevute.length > 1 ? tt('{n} richieste', { n: amici.ricevute.length }) : amici.ricevute.length ? tt('1 richiesta') : tt('Cercali per username')}</span>
                  </span>
                  <span className="end">
                    {amici.ricevute.length ? <span aria-hidden="true"><Pillola tone="cor">{amici.ricevute.length}</Pillola></span> : null}
                    <Sv name="chevr" size={20} className="chev" />
                  </span>
                </button>
              </div>
              <div className="fa-list">
                <RigaApribile
                  className="voci"
                  icon={<DiscoGlifo icona={GLIFI.lucchetto} colore="var(--disco-cielo)" />}
                  title={tt('Account')}
                  sub={tt('Nome, username, email e password')}
                  open={aperte.includes('account')}
                  onToggle={() => apriChiudi('account')}
                >
                  <Riga icon="i-azi-pencil" title={tt('Nome e username')} sub={amici.username ? `${nome} · @${amici.username}` : nome} onPress={apriNome} />
                  <Riga icon={<DiscoGlifo icona={GLIFI.lucchetto} colore="var(--disco-cielo)" />} title={tt('Cambia password')} onPress={() => navigate('/altro/account/password')} />
                  {email ? (
                    <div className="fa-row">
                      <DiscoGlifo icona={GLIFI.posta} colore="var(--disco-glicine)" />
                      <span style={{ minWidth: 0 }}>
                        <span className="t" style={{ display: 'block' }}>{tt('Email')}</span>
                        <span className="s" style={{ display: 'block', overflowWrap: 'anywhere' }}>{email}</span>
                      </span>
                      <span className="end" />
                    </div>
                  ) : null}
                </RigaApribile>
              </div>
              <div className="fa-list">
                <RigaApribile className="voci" icon="i-sez-shield" title={tt('Privacy e dati')} sub={tt('Privacy, termini, i tuoi dati')} open={aperte.includes('privacy')} onToggle={() => apriChiudi('privacy')}>
                  <Riga icon="i-sez-shield" title={tt('Privacy policy')} onPress={() => navigate('/privacy')} />
                  <Riga icon="i-sez-file" title={tt('Termini d’uso')} onPress={() => navigate('/termini')} />
                  <Riga icon="i-azi-download" title={tt('Scarica i tuoi dati')} sub={tt('Un file con tutti i tuoi viaggi')} onPress={() => void scaricaTuttiIDati(t.trips)} />
                  <Riga icon="i-azi-trash" title={<span style={{ color: 'var(--danger)' }}>{tt('Elimina l’account')}</span>} onPress={() => setElimina(true)} />
                </RigaApribile>
              </div>
              <div style={{ marginTop: 8 }}>
                <Pulsante color="tertiary-destructive" iconLeading="out" onPress={() => void esci()}>
                  {tt('Esci dall’account')}
                </Pulsante>
              </div>
            </>
          ) : null}
        </Colonna>
      </Affianca>
    </Schermata>
  )
}
