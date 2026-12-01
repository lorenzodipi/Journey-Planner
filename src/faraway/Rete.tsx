// Stati di sistema (mock Fa-49, Fa-50, Fa-07, issue #25 e #49): avvio con gli scheletri, errore con «Riprova»
// e «Usa i dati salvati», modifiche in coda, voci non salvate e la pillola «Sei offline».
import { Loader } from './Loader'
import { useOnline, savedAtText } from '../state/online'
import { useTrips } from '../state/trip'
import { Banner, Pulsante } from './base'
import { Sv } from './icons'
import { BarraGrande, Schermata } from './shell'
import { t } from '../i18n'

/**
 * Avvio: finché non si sa dove andare (un viaggio o «Tutti i viaggi») solo l'indicatore di caricamento, senza testata
 * né barra delle schede, che farebbero pensare di essere già dentro un viaggio.
 */
export function SchermataCaricamento() {
  return (
    <Schermata tabs={false} rete={false}>
      <div className="fa-avvio">
        <Loader size={40} label={t('Caricamento in corso')} />
      </div>
    </Schermata>
  )
}

/**
 * Errore all'avvio (Fa-49 scuro): il servizio non risponde entro il tempo limite, o manca la rete.
 * «Usa i dati salvati» c'è solo se sul telefono c'è una copia dei dati.
 */
export function SchermataErrore({ title, onRetry, onSaved }: { title: string; onRetry: () => void; onSaved?: () => void }) {
  const online = useOnline()
  const at = savedAtText()
  return (
    <Schermata bar={<BarraGrande title={title} />} rete={false}>
      <section className="fa-card xl pad fa-errcard" role="alert" style={{ display: 'grid', gap: 16 }}>
        <Sv name={online ? 'err' : 'wifi'} size={28} className="ei" />
        <h2 className="fa-h3">{online ? t('Non riesco a caricare il viaggio') : t('Sei offline')}</h2>
        <p className="fa-m">
          {online
            ? t('La connessione è lenta o il servizio non risponde. I dati salvati sul telefono sono al sicuro.')
            : onSaved
              ? t('Non c’è connessione. I dati salvati sul telefono sono al sicuro.')
              : t('Per caricare il viaggio la prima volta serve la rete. Collegati e tocca Riprova.')}
        </p>
        <Pulsante onPress={onRetry}>{t('Riprova')}</Pulsante>
        {onSaved ? (
          <Pulsante color="secondary" onPress={onSaved}>
            {t('Usa i dati salvati')}
          </Pulsante>
        ) : null}
      </section>
      {onSaved && at ? (
        <Banner tone="az" icon="info" title={t('Ultimo aggiornamento alle {at}.', { at })}>
          {t('Fino a quando torna la rete vedi i dati salvati.')}
        </Banner>
      ) : null}
    </Schermata>
  )
}

/** In cima alle pagine: modifiche rifiutate dal server e modifiche in attesa senza rete. */
export function StatoRete() {
  const { stale, pending, failed, dismissFailed } = useTrips()
  const online = useOnline()
  const offline = !online || stale
  return (
    <>
      {failed.map((f) => (
        <Banner
          key={f.id}
          tone="cor"
          icon="err"
          title={t('Non salvata: {label}.', { label: f.label })}
          action={
            <button type="button" className="fa-btn txt" onClick={() => dismissFailed(f.id)}>
              {t('Scarta')}
            </button>
          }
        >
          {f.error}
        </Banner>
      ))}
      {offline && pending > 0 ? (
        <Banner tone="az" icon="clock" title={`${pending} ${pending === 1 ? t('modifica in attesa.') : t('modifiche in attesa.')}`}>
          {t('{v0} appena torna la rete.', { v0: pending === 1 ? t('Parte') : t('Partono') })}
        </Banner>
      ) : null}
      {/* i salvataggi in sottofondo (check, «fatto», stato, spese) si vedono subito e non mostrano nessun caricamento:
          errori e coda offline hanno i loro avvisi qui sopra; ai lettori di schermo basta un annuncio */}
      <span className="sr-only" role="status" aria-live="polite">
        {!offline && pending > 0 ? t('Salvataggio in corso') : ''}
      </span>
    </>
  )
}

/** In fondo alle pagine senza rete: «Sei offline» (Fa-50). */
export function PillolaOffline() {
  const { stale } = useTrips()
  const online = useOnline()
  if (online && !stale) return null
  return (
    <p className="fa-off" style={{ justifySelf: 'center' }}>
      <Sv name="wifi" size={16} />
      {t('Sei offline')}
    </p>
  )
}
