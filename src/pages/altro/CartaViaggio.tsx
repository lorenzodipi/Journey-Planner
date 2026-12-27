// «Viaggio attuale» in cima ad Altro: l'illustrazione del paese con il logo, sotto il viaggio (nome, date, tutte le città),
// poi budget e persone. Stile in app.css, «.fa-viaggio».
import { Avatars, Pulsante } from '../../faraway/base'
import { Copertina } from '../../faraway/Copertina'
import { Simbolo } from '../../faraway/Home'
import { budgetEValute, cittaDelViaggio, periodo, personeText } from '../../lib/altro'
import { presenti } from '../../lib/presenti'
import { soloLettura } from '../../lib/ruolo'
import { discOf, initials } from '../../state/me'
import type { Trip } from '../../types'
import { cx } from '../../faraway/cx'
import { t as tt } from '../../i18n'

export function CartaViaggio({ trip, onModifica }: { trip: Trip; onModifica?: () => void }) {
  // tutte le città, anche se sono tante; il «·» resta attaccato alla città che lo precede, mai a inizio riga
  const citta = cittaDelViaggio(trip).replaceAll(' · ', '\u00a0· ')
  // una parola che non ci sta si rimpicciolisce (data-adatta); solo quelle lunghissime vanno a capo a metà
  const parolona = trip.title.split(/\s+/).some((p) => p.length > 18)
  const persone = presenti(trip.travelers)
  // il visualizzatore non vede i soldi: resta solo la riga delle persone
  const soldi = soloLettura(trip) ? null : budgetEValute(trip)
  return (
    <section className="fa-viaggio" aria-label={tt('Viaggio attuale')}>
      <div className="foto">
        <Copertina trip={trip} />
      </div>
      <span className="logo" aria-hidden="true">
        <Simbolo tinta="#FFFFFF" />
      </span>
      <div className="corpo">
        <div className="testa">
          <p className="et">{tt('Viaggio attuale')}</p>
          <h2 data-adatta="" data-adatta-min="0.3" className={cx(trip.title.length > 24 && 'lungo', parolona && 'spezza')}>{trip.title}</h2>
          <p className="date">{periodo(trip)}</p>
          {citta ? <p className="sec">{citta}</p> : null}
        </div>
        <div className={soldi ? 'conti' : 'conti sole'}>
          {soldi ? (
            <div className="soldi">
              <p className="date">{soldi.budget}</p>
              <p className="sec">{soldi.valute}</p>
            </div>
          ) : null}
          <div className="gente">
            <Avatars people={persone.map((p) => ({ initials: initials(p.name), n: discOf(trip, p.id) }))} max={3} />
            <span>{personeText(persone.length)}</span>
          </div>
        </div>
        {onModifica ? (
          <Pulsante color="secondary" iconLeading="pencil" onPress={onModifica}>
            {tt('Modifica dati del viaggio')}
          </Pulsante>
        ) : null}
      </div>
    </section>
  )
}
