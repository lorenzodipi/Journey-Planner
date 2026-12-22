// Cerca un amico: solo con lo username intero, premendo «Cerca» (nessun suggerimento mentre si scrive: gli iscritti non si sfogliano).
import { useState } from 'react'
import { attendi } from '../../lib/attesa'
import { discoDi, erroreAmici, pulisciUsername, type Trovato } from '../../lib/amici'
import { cercaUtente, chiediAmicizia, rispondiAmicizia } from '../../lib/amiciApi'
import { USERNAME_MAX } from '../../lib/accesso'
import { useAuth } from '../../lib/auth'
import { ricaricaAmici } from '../../state/amici'
import { initials } from '../../state/me'
import { showToast } from '../../state/toast'
import { Avatar, Campo, Pillola, Pulsante } from '../../faraway/base'
import { BarraIndietro, Schermata } from '../../faraway/shell'
import { t } from '../../i18n'

export function CercaAmicoPage({ senzaSchede = false }: { senzaSchede?: boolean }) {
  const auth = useAuth()
  const [testo, setTesto] = useState('')
  const [errore, setErrore] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** `null` = cercato e non trovato, `undefined` = non ancora cercato */
  const [trovato, setTrovato] = useState<Trovato | null | undefined>(undefined)

  async function cerca(e: React.FormEvent) {
    e.preventDefault()
    const u = pulisciUsername(testo)
    if (!u) return setErrore(t('Scrivi lo username dell’amico.'))
    if (auth.status !== 'signed-in') return setErrore(t('Per cercare un amico serve l’accesso.'))
    setErrore(null)
    setBusy(true)
    try {
      setTrovato(await cercaUtente(u))
    } catch (err) {
      setTrovato(undefined)
      setErrore(erroreAmici(err))
    }
    setBusy(false)
  }
  async function fai(job: () => Promise<Trovato['stato'] | 'non_trovato'>) {
    try {
      const stato = await attendi(async () => {
        const r = await job()
        await ricaricaAmici()
        return r
      })
      if (stato === 'non_trovato') return setTrovato(null)
      setTrovato((x) => x && { ...x, stato })
      if (stato === 'inviata') showToast(t('Richiesta inviata: sarete amici quando accetta'))
      if (stato === 'amico' && trovato) showToast(t('Ora tu e {nome} siete amici', { nome: trovato.nome }))
    } catch (err) {
      showToast(erroreAmici(err))
    }
  }

  return (
    <Schermata tabs={!senzaSchede} bar={<BarraIndietro title={t('Cerca un amico')} back="/altro/account/amici" />}>
      <div className="fa-stretta" style={{ display: 'grid', gap: 24 }}>
        <form onSubmit={cerca} noValidate data-invio style={{ display: 'grid', gap: 16 }}>
          <Campo
            label={t('Username')}
            icon="search"
            cancellabile
            value={testo}
            onChange={(v) => (setTesto(v), setErrore(null), setTrovato(undefined))}
            placeholder={t('Username dell’amico')}
            hint={t('Scrivilo intero, come te l’ha dato.')}
            error={errore}
            maxLength={USERNAME_MAX + 1}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            autoFocus
          />
          <Pulsante type="submit" isLoading={busy}>{t('Cerca')}</Pulsante>
        </form>
        <div role="status">
          {trovato === null ? (
            <>
              <b className="fa-b">{t('Nessuno con questo username')}</b>
              <p className="fa-m" style={{ margin: 0 }}>{t('Controlla com’è scritto e riprova.')}</p>
            </>
          ) : trovato ? (
            <div className="fa-card xl pad" style={{ display: 'grid', gap: 16 }}>
              <div className="fa-persona">
                <Avatar initials={initials(trovato.nome)} n={discoDi(trovato)} large />
                <span style={{ minWidth: 0 }}>
                  <b className="fa-b" style={{ display: 'block', overflowWrap: 'anywhere' }}>{trovato.nome}</b>
                  <span className="fa-m" style={{ overflowWrap: 'anywhere' }}>@{trovato.username}</span>
                </span>
              </div>
              {trovato.stato === 'nessuno' ? (
                <Pulsante iconLeading="plus" onPress={() => void fai(() => chiediAmicizia(trovato.username ?? ''))}>{t('Chiedi l’amicizia')}</Pulsante>
              ) : trovato.stato === 'ricevuta' ? (
                <Pulsante onPress={() => void fai(async () => (await rispondiAmicizia(trovato.id, true), 'amico'))}>{t('Accetta la sua richiesta')}</Pulsante>
              ) : (
                <span><Pillola tone={trovato.stato === 'inviata' ? 'soft' : 'acq'}>{trovato.stato === 'tu' ? t('Sei tu') : trovato.stato === 'amico' ? t('Siete amici') : t('Richiesta inviata')}</Pillola></span>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </Schermata>
  )
}
