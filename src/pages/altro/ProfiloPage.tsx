// Profilo (mock Fa-47, #45): avatar, tre numeri e spille calcolate dai viaggi conclusi. Niente foto né «Ricordi».
import { useMemo, useState } from 'react'
import { useAuth } from '../../lib/auth'
import { showToast } from '../../state/toast'
import { numeriProfilo, sottotitoloProfilo } from '../../lib/profilo'
import { misure, spille } from '../../lib/spille'
import { todayYmd } from '../../lib/dates'
import { discOf, initials, useMe } from '../../state/me'
import { useTrips } from '../../state/trip'
import { Avatar, Campo, Pulsante } from '../../faraway/base'
import { useLocation } from 'wouter'
import { Foglio, useConferma } from '../../faraway/Foglio'
import { GrigliaSpille } from '../../faraway/Spilla'
import { Riga } from '../../faraway/Righe'
import { Affianca, BarraIndietro, Colonna, Schermata } from '../../faraway/shell'
import { EliminaAccount, scaricaTuttiIDati } from './EliminaAccount'
import { t as tt } from '../../i18n'

/** `senzaSchede`: aperto dalla scelta del viaggio, dove non si è dentro un viaggio e la barra delle schede (Oggi, Giorni…) non ha senso. */
export function ProfiloPage({ senzaSchede: fuori = false }: { senzaSchede?: boolean } = {}) {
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
  const [bozza, setBozza] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [ask, confirmNode] = useConferma()
  const [, navigate] = useLocation()
  const nome = auth.profileName || me?.name || (email ? email.split('@')[0].replace(/^./, (c) => c.toUpperCase()) : tt('Anteprima demo'))
  const n = numeriProfilo(t.trips)
  const uid = auth.session?.user.id
  const lista = useMemo(() => spille(misure(t.trips, todayYmd(), uid)), [t.trips, uid])
  const prese = lista.filter((s) => s.livello > 0).length
  const sub = sottotitoloProfilo(auth.session?.user.created_at, t.trips)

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

  async function salva(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const err = await auth.setProfileName(bozza)
    setBusy(false)
    if (err) return setErrore(err)
    setCambia(false)
    showToast(bozza.trim() ? tt('Nome del profilo salvato') : tt('Nome del profilo tolto'))
  }

  return (
    <Schermata
      tabs={!senzaSchede}
      bar={<BarraIndietro title={tt('Profilo')} back="/altro" />}
      overlay={
        <>
        <Foglio open={cambia} title={tt('Nome del profilo')} onClose={() => setCambia(false)}>
          <form onSubmit={salva} noValidate style={{ display: 'grid', gap: 16 }}>
            <p className="fa-m" style={{ margin: 0 }}>{tt('È il nome che trovi già scritto quando crei un viaggio. In ogni viaggio puoi cambiarlo.')}</p>
            <Campo label={tt('Il tuo nome')} value={bozza} onChange={setBozza} maxLength={40} autoComplete="off" placeholder={tt('Come vuoi essere chiamato')} error={errore} autoFocus />
            <Pulsante type="submit" isLoading={busy}>
              {tt('Salva il nome')}
            </Pulsante>
          </form>
        </Foglio>
        {confirmNode}
        <EliminaAccount aperto={elimina} onClose={() => setElimina(false)} />
        </>
      }
    >
      <Affianca>
        <Colonna lato="sinistra">
          <section style={{ display: 'grid', justifyItems: 'center', gap: 8, textAlign: 'center', padding: '8px 0' }}>
            <Avatar initials={initials(nome)} n={trip && me ? discOf(trip, me.id) : 1} large />
            <h2 className="fa-h2" style={{ margin: 0 }}>{nome}</h2>
            <p className="fa-m" style={{ margin: 0 }}>{sub}</p>
            <Pulsante color="secondary" iconLeading="pencil" onPress={() => (setBozza(auth.profileName || nome), setErrore(null), setCambia(true))}>
              {tt('Cambia il nome')}
            </Pulsante>
            {auth.status === 'signed-in' ? (
              <Pulsante color="secondary" iconLeading="lock" onPress={() => navigate('/altro/account/password')}>
                {tt('Cambia password')}
              </Pulsante>
            ) : null}
            {email ? <p className="fa-c" style={{ margin: 0, color: 'var(--ink-muted)' }}>{email}</p> : null}
          </section>
        </Colonna>

        <Colonna lato="destra">
          <section aria-label={tt('I tuoi numeri')} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {[
              { v: n.viaggi, l: n.viaggi === 1 ? tt('Viaggio') : tt('Viaggi'), c: 'var(--tinta-acqua)' },
              { v: n.luoghi, l: n.luoghi === 1 ? tt('Luogo') : tt('Luoghi'), c: 'var(--tinta-azzurro)' },
              { v: n.paesi, l: n.paesi === 1 ? tt('Paese') : tt('Paesi'), c: 'var(--tinta-lavanda)' },
            ].map((x) => (
              <div key={x.l} style={{ background: x.c, color: 'var(--on-tinta)', borderRadius: 'var(--radius-lg)', padding: '16px 8px', display: 'grid', justifyItems: 'center' }}>
                <b style={{ font: '500 32px/36px var(--font-display)', fontVariantNumeric: 'tabular-nums' }}>{x.v}</b>
                <span style={{ font: '600 13px/18px var(--font-sans)' }}>{x.l}</span>
              </div>
            ))}
          </section>
        </Colonna>
      </Affianca>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '4px 16px', marginTop: 8 }}>
        <h2 className="fa-h3" style={{ margin: 0 }}>{tt('Spille')}</h2>
        <span className="fa-m">{tt('{n} su {tot}', { n: prese, tot: lista.length })}</span>
      </div>
      <p className="fa-m" style={{ margin: 0 }}>{tt('Si aggiornano alla fine di ogni viaggio.')}</p>
      <GrigliaSpille spille={lista} />
      {auth.status === 'signed-in' ? (
        <>
          <h2 className="fa-h3" style={{ margin: '16px 0 0' }}>{tt('Privacy e dati')}</h2>
          <div className="fa-list">
            <Riga icon="i-sez-shield" title={tt('Privacy policy')} onPress={() => navigate('/privacy')} />
            <Riga icon="i-sez-file" title={tt('Termini d’uso')} onPress={() => navigate('/termini')} />
            <Riga icon="i-azi-download" title={tt('Scarica i tuoi dati')} sub={tt('Un file con tutti i tuoi viaggi')} onPress={() => void scaricaTuttiIDati(t.trips)} />
            <Riga icon="i-azi-trash" title={<span style={{ color: 'var(--danger)' }}>{tt('Elimina l’account')}</span>} onPress={() => setElimina(true)} />
          </div>
        </>
      ) : null}
      {auth.status === 'signed-in' ? (
        <div style={{ marginTop: 8 }}>
          <Pulsante color="tertiary-destructive" iconLeading="out" onPress={() => void esci()}>
            {tt('Esci dall’account')}
          </Pulsante>
        </div>
      ) : null}
    </Schermata>
  )
}
