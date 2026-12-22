// Amici (0080), dal Profilo: richieste ricevute, amici, richieste inviate e il proprio username. Non è un social: di un amico si
// vedono solo nome e username, e l'unica cosa che si può fare è toglierlo.
import { useState } from 'react'
import { useLocation } from 'wouter'
import { attendi } from '../../lib/attesa'
import { useAuth } from '../../lib/auth'
import { discoDi, erroreAmici, type Amico } from '../../lib/amici'
import { rispondiAmicizia, togliAmicizia } from '../../lib/amiciApi'
import { ricaricaAmici, useAmici } from '../../state/amici'
import { initials } from '../../state/me'
import { showToast } from '../../state/toast'
import { Avatar, Pulsante } from '../../faraway/base'
import { useConferma } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { Loader } from '../../faraway/Loader'
import { Azioni, RigaApribile, useUnaAperta } from '../../faraway/Righe'
import { Persona } from '../../faraway/SceltaAmici'
import { Affianca, BarraIndietro, Colonna, Schermata } from '../../faraway/shell'
import { NomeUsername } from './NomeUsername'
import { t } from '../../i18n'

/** Scrive sul server, rilegge gli amici e dice com'è andata. */
export async function eseguiAmici(job: () => Promise<unknown>, fatto: string): Promise<void> {
  try {
    await attendi(async () => {
      await job()
      await ricaricaAmici()
    })
    showToast(fatto)
  } catch (e) {
    void ricaricaAmici()
    showToast(erroreAmici(e))
  }
}

export function RichiestaRicevuta({ a }: { a: Amico }) {
  return (
    <div className="fa-card xl pad" style={{ display: 'grid', gap: 16 }}>
      <div className="fa-persona">
        <Avatar initials={initials(a.nome)} n={discoDi(a)} large />
        <span style={{ minWidth: 0 }}>
          <b className="fa-b" style={{ display: 'block', overflowWrap: 'anywhere' }}>{a.nome}</b>
          <span className="fa-m" style={{ overflowWrap: 'anywhere' }}>{a.username ? t('@{username} vuole aggiungerti', { username: a.username }) : t('Vuole aggiungerti')}</span>
        </span>
      </div>
      <div className="fa-due">
        <Pulsante color="secondary" aria-label={t('Rifiuta {nome}', { nome: a.nome })} onPress={() => void eseguiAmici(() => rispondiAmicizia(a.id, false), t('Richiesta rifiutata'))}>{t('Rifiuta')}</Pulsante>
        <Pulsante aria-label={t('Accetta {nome}', { nome: a.nome })} onPress={() => void eseguiAmici(() => rispondiAmicizia(a.id, true), t('Ora tu e {nome} siete amici', { nome: a.nome }))}>{t('Accetta')}</Pulsante>
      </div>
    </div>
  )
}

export function AmiciPage({ senzaSchede = false }: { senzaSchede?: boolean }) {
  const s = useAmici()
  const auth = useAuth()
  const [, navigate] = useLocation()
  const [ask, confirmNode] = useConferma()
  const aperta = useUnaAperta()
  const [scegli, setScegli] = useState(false)
  const cerca = () => navigate('/altro/account/amici/cerca')

  async function togli(a: Amico) {
    const ok = await ask({ title: t('Togliere {nome} dagli amici?', { nome: a.nome }), message: t('Non potrete più invitarvi nei viaggi. I viaggi che avete insieme restano.'), confirm: t('Togli dagli amici'), cancel: t('Tieni'), destructive: true })
    if (ok) await eseguiAmici(() => togliAmicizia(a.id), t('{nome} non è più tra i tuoi amici', { nome: a.nome }))
  }
  async function copia() {
    try {
      await navigator.clipboard.writeText(s.username ?? '')
      showToast(t('Username copiato'))
    } catch {
      showToast(t('Non riesco a copiarlo: tienilo premuto e copialo a mano.'))
    }
  }

  return (
    <Schermata
      tabs={!senzaSchede}
      bar={<BarraIndietro title={t('Amici')} back="/altro/account" />}
      overlay={
        <>
          {confirmNode}
          <NomeUsername open={scegli} onClose={() => setScegli(false)} nome={auth.profileName} username={s.username} />
        </>
      }
    >
      {s.stato === 'attesa' ? (
        <div style={{ display: 'grid', placeItems: 'center', padding: 48 }}><Loader size={40} label={t('Caricamento degli amici')} /></div>
      ) : s.stato === 'errore' ? (
        <div className="fa-card xl pad" style={{ display: 'grid', gap: 16 }}>
          <p className="fa-m" role="alert" style={{ margin: 0 }}>{t('Non riesco a leggere i tuoi amici. Controlla la connessione.')}</p>
          <Pulsante color="secondary" iconLeading="refresh" onPress={() => void ricaricaAmici()}>{t('Riprova')}</Pulsante>
        </div>
      ) : (
        <Affianca>
          <Colonna lato="sinistra">
            <Pulsante color="secondary" iconLeading="search" onPress={cerca}>{t('Cerca per username')}</Pulsante>
            {s.ricevute.length ? (
              <section style={{ display: 'grid', gap: 16 }}>
                <h2 className="fa-h3" style={{ margin: '8px 0 0' }}>{t('Richieste ricevute')}</h2>
                {s.ricevute.map((a) => <RichiestaRicevuta key={a.id} a={a} />)}
              </section>
            ) : null}
            {s.amici.length ? (
              <section style={{ display: 'grid', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 16, marginTop: 8 }}>
                  <h2 className="fa-h3" style={{ margin: 0 }}>{t('I tuoi amici')}</h2>
                  <span className="fa-m">{s.amici.length}</span>
                </div>
                <div className="fa-list">
                  {s.amici.map((a) => (
                    <RigaApribile key={a.id} icon={<Avatar initials={initials(a.nome)} n={discoDi(a)} large />} title={a.nome} sub={a.username ? `@${a.username}` : undefined} open={aperta.isOpen(a.id)} onToggle={() => aperta.toggle(a.id)}>
                      <Azioni>
                        <Pulsante size="sm" color="tertiary-destructive" iconLeading="trash" onPress={() => void togli(a)}>{t('Togli dagli amici')}</Pulsante>
                      </Azioni>
                    </RigaApribile>
                  ))}
                </div>
              </section>
            ) : (
              <section style={{ display: 'grid', gap: 8, justifyItems: 'center', textAlign: 'center', padding: '24px 8px' }}>
                <h2 className="fa-h3" style={{ margin: 0 }}>{t('Nessun amico ancora')}</h2>
                <p className="fa-m" style={{ margin: 0 }}>{t('Fatti dire lo username e cercalo qui. Quando accetta, puoi invitarlo nei tuoi viaggi.')}</p>
              </section>
            )}
          </Colonna>
          <Colonna lato="destra">
            {s.inviate.length ? (
              <section style={{ display: 'grid', gap: 16 }}>
                <h2 className="fa-h3" style={{ margin: '8px 0 0' }}>{t('Richieste inviate')}</h2>
                <div className="fa-list">
                  {s.inviate.map((a) => (
                    <div key={a.id} className="fa-row" style={{ cursor: 'default' }}>
                      <Avatar initials={initials(a.nome)} n={discoDi(a)} large />
                      <Persona a={a} />
                      <span className="end">
                        <Pulsante size="sm" color="secondary" aria-label={t('Annulla la richiesta a {nome}', { nome: a.nome })} onPress={() => void eseguiAmici(() => togliAmicizia(a.id), t('Richiesta annullata'))}>{t('Annulla')}</Pulsante>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
            <section className="fa-card xl pad fa-miouser" aria-label={t('Il tuo username')}>
              <span style={{ minWidth: 0 }}>
                <span className="fa-m" style={{ display: 'block' }}>{t('Il tuo username')}</span>
                <b className="fa-b" style={{ overflowWrap: 'anywhere' }}>{s.username ? `@${s.username}` : t('Non l’hai ancora scelto: senza, nessuno può trovarti.')}</b>
              </span>
              {s.username ? (
                <Pulsante size="sm" color="secondary" iconLeading="copy" onPress={() => void copia()}>{t('Copia')}</Pulsante>
              ) : (
                <Pulsante size="sm" onPress={() => setScegli(true)}><Sv name="pencil" size={18} />{t('Scegli')}</Pulsante>
              )}
            </section>
          </Colonna>
        </Affianca>
      )}
    </Schermata>
  )
}
