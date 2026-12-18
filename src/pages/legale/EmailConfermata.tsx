// Pagina del sito aperta dal link dell'email di conferma (https://faraway-travel.it/email-confermata).
// Supabase ha già confermato l'account prima di arrivare qui; l'app non entra con il link (niente sessione presa
// dall'indirizzo): si torna ad accedere con email e password, nell'app o sul sito. I gettoni nell'indirizzo si tolgono subito.
import { useState } from 'react'
import { esitoConferma } from '../../lib/legale'
import { Pulsante } from '../../faraway/base'
import { Sv } from '../../faraway/icons'
import { Schermata } from '../../faraway/shell'
import { t } from '../../i18n'

export function EmailConfermata() {
  const [esito] = useState(() => {
    const e = esitoConferma(location.hash, location.search)
    try {
      history.replaceState(null, '', location.pathname)
    } catch {
      // ignorato
    }
    return e
  })
  const ok = esito === 'ok'
  return (
    <Schermata tabs={false} rete={false} mainStyle={{ paddingTop: 56 }}>
      <div style={{ display: 'grid', gap: 24, maxWidth: 560 }}>
        <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 64, height: 64, borderRadius: '50%', background: ok ? 'var(--acqua-soft)' : 'var(--azzurro-soft)', color: ok ? 'var(--acqua-ink)' : 'var(--azzurro-ink)' }}>
          <Sv name={ok ? 'check' : 'mail'} size={32} />
        </span>
        <div style={{ display: 'grid', gap: 8 }}>
          <h1 className="fa-h2" style={{ margin: 0 }}>{ok ? t('Email confermata') : t('Il link non vale più')}</h1>
          <p className="fa-lead" style={{ margin: 0, color: 'var(--ink-muted)' }}>
            {ok ? t('Il tuo account è attivo. Ora accedi con email e password, nell’app o qui sul sito.') : t('Il link è scaduto o è già stato usato. Se hai già confermato, accedi; altrimenti, dall’accesso fatti mandare un link nuovo.')}
          </p>
        </div>
        <Pulsante onPress={() => location.assign(import.meta.env.BASE_URL)}>{t('Vai all’accesso')}</Pulsante>
      </div>
    </Schermata>
  )
}
