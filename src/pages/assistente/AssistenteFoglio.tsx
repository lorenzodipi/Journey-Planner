// Foglio della chat con l'assistente (prima versione: solo lettura e aiuto). Sta nella radice dell'app: lo aprono la
// mascotte sulla barra in basso e la voce «Assistente» della barra laterale (`apriAssistente`). La conversazione resta finché
// l'app è aperta e si azzera cambiando viaggio; non si salva sul telefono. Regole: docs/linee-guida/01-prodotto.md, «Assistente».
import { useEffect, useId, useRef, useState } from 'react'
import { Foglio } from '../../faraway/Foglio'
import { Mascotte } from '../../faraway/Mascotte'
import { Sv, type SvName } from '../../faraway/icons'
import { blocchi, chiedi, type Messaggio } from '../../lib/assistente'
import { chiudiAssistente, useAssistenteAperto } from '../../lib/assistenteStato'
import { useAuth } from '../../lib/auth'
import { soloLettura } from '../../lib/ruolo'
import { tripToday } from '../../lib/today'
import { useMe } from '../../state/me'
import { useTrips } from '../../state/trip'
import { t } from '../../i18n'

type Voce = Messaggio & { prova?: boolean }

/** Grassetto con **…** dentro una riga. */
function Riga({ testo }: { testo: string }) {
  const pezzi = testo.split(/(\*\*[^*]+\*\*)/g)
  return <>{pezzi.map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b> : p))}</>
}

function TestoRisposta({ testo }: { testo: string }) {
  return (
    <>
      {blocchi(testo).map((b, i) =>
        b.tipo === 'p' ? (
          <p key={i}>
            <Riga testo={b.testo} />
          </p>
        ) : (
          <ul key={i}>
            {b.voci.map((v, j) => (
              <li key={j}>
                <Riga testo={v} />
              </li>
            ))}
          </ul>
        ),
      )}
    </>
  )
}

export function AssistenteFoglio() {
  const aperto = useAssistenteAperto()
  const trip = useTrips().active
  const me = useMe(trip)
  const { profileName } = useAuth()
  const [storia, setStoria] = useState<Voce[]>([])
  const [testo, setTesto] = useState('')
  const [pensa, setPensa] = useState(false)
  const fine = useRef<HTMLDivElement>(null)
  const id = useId()
  const tripId = trip?.id

  // cambiando viaggio la conversazione riparte da zero
  useEffect(() => {
    setStoria([])
    setTesto('')
    setPensa(false)
  }, [tripId])
  // l'ultima cosa detta resta in vista
  useEffect(() => {
    if (aperto) fine.current?.scrollIntoView({ block: 'end' })
  }, [aperto, storia.length, pensa])

  if (!trip) return null
  const soldi = !soloLettura(trip)
  const nome = (profileName || me?.name || '').trim().split(/\s+/)[0]

  const invia = async (q: string) => {
    const domanda = q.trim()
    if (!domanda || pensa) return
    const nuova: Voce[] = [...storia, { ruolo: 'utente', testo: domanda }]
    setStoria(nuova)
    setTesto('')
    setPensa(true)
    const r = await chiedi(
      nuova.map(({ ruolo, testo: x }) => ({ ruolo, testo: x })),
      trip,
      tripToday(trip),
      { soldi, me: me?.id },
    )
    setStoria((s) => [...s, { ruolo: 'assistente', testo: r.testo, prova: r.prova }])
    setPensa(false)
  }

  const suggerimenti: { icona: SvName; testo: string }[] = [
    { icona: 'cal', testo: t('Cosa facciamo domani?') },
    { icona: 'valigia', testo: t('Dove dormiamo stanotte?') },
    { icona: 'pin', testo: t('Una farmacia aperta qui vicino') },
    ...(soldi ? [{ icona: 'bag' as SvName, testo: t('Quanto abbiamo speso finora?') }] : []),
  ]

  return (
    <Foglio
      open={aperto}
      title={t('Assistente')}
      onClose={chiudiAssistente}
      full
      className="fa-chat"
      headStart={
        <span className="fa-chat-m">
          <Mascotte espressione={pensa ? 'pensa' : 'felice'} />
        </span>
      }
      footer={
        <form
          className="fa-chatin"
          onSubmit={(e) => {
            e.preventDefault()
            void invia(testo)
          }}
        >
          <label className="sr-only" htmlFor={id}>
            {t('Domanda per l\'assistente')}
          </label>
          <textarea
            id={id}
            rows={1}
            value={testo}
            maxLength={1000}
            placeholder={t('Scrivi una domanda')}
            enterKeyHint="send"
            onChange={(e) => setTesto(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void invia(testo)
              }
            }}
          />
          <button type="submit" className="snd" disabled={!testo.trim() || pensa} aria-label={t('Invia la domanda')}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 19V5M6 11l6-6 6 6" />
            </svg>
          </button>
        </form>
      }
    >
      {storia.length === 0 ? (
        <div className="fa-chat-vuota">
          <p className="ciao">{nome ? t('Ciao {nome}! Cosa ti serve?', { nome }) : t('Ciao! Cosa ti serve?')}</p>
          <div className="sugg">
            {suggerimenti.map((s) => (
              <button key={s.testo} type="button" className="fa-chat-sugg" onClick={() => void invia(s.testo)}>
                <Sv name={s.icona} size={20} />
                <span>{s.testo}</span>
              </button>
            ))}
          </div>
          <p className="nota">{t('Rispondo sul viaggio e su dubbi pratici. Posso sbagliare: per salute ed emergenze senti sempre un medico o il numero di emergenza.')}</p>
        </div>
      ) : null}
      <div className="fa-chat-log" role="log" aria-live="polite" aria-label={t('Conversazione con l\'assistente')}>
        {storia.map((m, i) =>
          m.ruolo === 'utente' ? (
            <div key={i} className="mu">
              <p>{m.testo}</p>
            </div>
          ) : (
            <div key={i} className="ma">
              <span className="mi">
                <Mascotte braccia={false} />
              </span>
              <div className="tx">
                <TestoRisposta testo={m.testo} />
                {m.prova ? <span className="pr">{t('Risposta di prova, senza intelligenza artificiale')}</span> : null}
              </div>
            </div>
          ),
        )}
        {pensa ? (
          <div className="ma">
            <span className="mi">
              <Mascotte espressione="pensa" braccia={false} />
            </span>
            <div className="tx">
              <span className="pensa" role="status">
                <span className="sr-only">{t('Sto pensando…')}</span>
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>
        ) : null}
      </div>
      <div ref={fine} />
    </Foglio>
  )
}
