// Fonti e diritti della mappa del giorno: la «i» in una riga sopra la mappa (non sopra nel senso di sovrapposta: la mappa resta libera);
// il riquadro raccoglie tutto. Regole in docs/linee-guida/02-regole-generali, «Google Maps».
import { t } from '../i18n'
import { Info } from './base'

const COPYRIGHT_OSM = 'https://www.openstreetmap.org/copyright'
const TERMINI_GOOGLE = 'https://maps.google.com/help/terms_maps/'
const PRIVACY_GOOGLE = 'https://policies.google.com/privacy'

function Collega({ href, children }: { href: string; children: string }) {
  return (
    <a className="fa-fl" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

/** «i» in una riga sopra la mappa, a destra: apre le fonti e i diritti di ciò che si vede. `luoghi`: la mappa dei luoghi (solo Google Maps e le sue foto); `giorno`: la mappa del giorno, con anche i percorsi e i tempi. */
export function InfoMappa({ tipo = 'giorno' }: { tipo?: 'giorno' | 'luoghi' }) {
  return (
    <div className="fa-mapinfo">
      <Info label={t('Informazioni sulla mappa')}>
        <p>
          <b>{t('Mappa')}</b>: Google Maps. <Collega href={TERMINI_GOOGLE}>{t('Termini aggiuntivi di Google Maps')}</Collega> · <Collega href={PRIVACY_GOOGLE}>{t('Privacy di Google')}</Collega>
        </p>
        {tipo === 'giorno' ? (
          <>
            <p>
              <b>{t('Percorsi a piedi, in bici e in auto')}</b>: © <Collega href={COPYRIGHT_OSM}>OpenStreetMap contributors</Collega> ({t('licenza ODbL')}), {t('calcolati con il servizio di routing.openstreetmap.de.')}
            </p>
            <p>
              <b>{t('Tempi con i mezzi')}</b>: {t('con il premium vengono da Google Maps; senza, «Stima» è calcolata dalla distanza.')}
            </p>
          </>
        ) : (
          <p>
            <b>{t('Foto dei luoghi')}</b>: {t('da Google Maps, con il nome di chi le ha scattate.')}
          </p>
        )}
      </Info>
    </div>
  )
}
