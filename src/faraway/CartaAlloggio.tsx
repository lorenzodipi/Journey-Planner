// Biglietto lavanda di un alloggio (componente Biglietto, mock Fa-37, #39): «Alloggio · N notti», pillola Pagato / Non pagato,
// nome grande, indirizzo · città; dopo la perforazione Check-in, Check-out e Camera, il codice di prenotazione e «Apri sulla mappa».
// Al tocco si apre in linea: costo e chi ha pagato, persone, contatti, codice d'accesso e Wi-Fi (da copiare), pasti, note,
// Modifica, Elimina.
import { Fragment } from 'react'
import { cameraDi, camereDi, inclusi, nomeCamera, nomeCodiceCamera, notti, orarioCheck } from '../lib/alloggi'
import { leggiCodici } from '../lib/codiciAccesso'
import { formatShort } from '../lib/dates'
import { convert, formatMoney, rateFor } from '../lib/money'
import { nightsOf } from '../lib/stays'
import type { CameraAlloggio, Stay, Trip } from '../types'
import { Ic } from '../ui/Sprite'
import { Pulsante } from './base'
import { cx } from './cx'
import { Sv } from './icons'
import { PersoneRiga, stessePersone } from './Persone'
import { RigaApribile } from './Righe'
import { TestoConLink } from './TestoConLink'
import { showToast } from '../state/toast'
import { t } from '../i18n'

export function mappaAlloggio(s: Stay): string | null {
  if (s.mapsUrl) return s.mapsUrl
  const q = [s.name, s.address, s.city].filter(Boolean).join(' ')
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null
}


async function copia(testo: string, fatto: string) {
  try {
    await navigator.clipboard.writeText(testo)
    showToast(fatto)
  } catch {
    showToast(t('Non riesco a copiare: seleziona il testo a mano.'))
  }
}

/** Il codice di una camera da copiare (0062): nessuna riga se la camera non ha codice. */
function rigaCodiceCamera(c: CameraAlloggio, i: number, sola: boolean) {
  if (!c.code) return null
  const nome = nomeCodiceCamera(c, i, sola)
  return (
    <div>
      <dt>{nome}</dt>
      <dd className="cpy">
        <span className="v">{c.code}</span>
        <button type="button" className="fa-lnk" aria-label={t('Copia il codice: {v0}', { v0: nome })} onClick={() => void copia(c.code as string, t('Codice d\'accesso copiato'))}>
          <Sv name="copy" size={20} />
        </button>
      </dd>
    </div>
  )
}

/**
 * Codice d'accesso e Wi-Fi (0052): righe con la sola icona «copia» (area da 44 px, nome per il lettore di schermo), nella card e
 * nella riga del giorno. Prima i codici delle camere (0062), se `conCamere` (la card con più camere li mette sotto ogni camera).
 */
function RigheAccesso({ s, conCamere = true }: { s: Stay; conCamere?: boolean }) {
  const riga = (k: string, v: string | undefined, nomeCopia: string, fatto: string) =>
    v ? (
      <div>
        <dt>{k}</dt>
        <dd className="cpy">
          <span className="v">{v}</span>
          <button type="button" className="fa-lnk" aria-label={nomeCopia} onClick={() => void copia(v, fatto)}>
            <Sv name="copy" size={20} />
          </button>
        </dd>
      </div>
    ) : null
  // più codici (portone, stanza…): ognuno con il suo nome, e «Copia» copia solo quello
  const codici = leggiCodici(s.accessCode)
  const camere = conCamere ? camereDi(s) : []
  return (
    <>
      {camere.map((c, i) => (
        <Fragment key={c.k}>{rigaCodiceCamera(c, i, camere.length === 1)}</Fragment>
      ))}
      {codici.map((c, i) => (
        <Fragment key={i}>
          {riga(c.nome || t('Codice d\'accesso'), c.codice, c.nome ? t('Copia il codice: {v0}', { v0: c.nome }) : t('Copia il codice d\'accesso'), t('Codice d\'accesso copiato'))}
        </Fragment>
      ))}
      {riga(t('Rete Wi-Fi'), s.wifiName, t('Copia il nome della rete Wi-Fi'), t('Nome della rete copiato'))}
      {riga(t('Password Wi-Fi'), s.wifiPassword, t('Copia la password del Wi-Fi'), t('Password del Wi-Fi copiata'))}
    </>
  )
}

interface Props {
  trip: Trip
  stay: Stay
  open: boolean
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
  /** visualizzatore (0049): niente «Pagato», costo, «Pagato da», Modifica ed Elimina */
  lettura?: boolean
}

export function CartaAlloggio({ trip, stay: s, open, onToggle, onEdit, onDelete, lettura }: Props) {
  const n = nightsOf(s)
  const href = mappaAlloggio(s)
  const rate = s.totalCost != null && trip.baseCurrency !== s.currency ? rateFor(trip, s.currency) : undefined
  const approx = s.totalCost != null && rate ? convert(s.totalCost, rate) : null
  const ids = s.forTravelers?.length ? s.forTravelers : trip.travelers.map((p) => p.id)
  // «Diviso tra» è un dato sul costo: il visualizzatore non lo vede e vede sempre «Dormono qui»
  const perChi = !lettura && ids.length > 0 && trip.travelers.length > 1
  const paidBy = trip.travelers.find((p) => p.id === s.paidBy)
  const pasti = inclusi(s)
  const indirizzo = [s.address, s.city && s.city !== s.name ? s.city : ''].filter(Boolean).join(' · ')
  // «Dormono qui» solo se sono persone diverse da «Diviso tra» (altrimenti è una ripetizione)
  // più camere (0062): ognuna con chi ci dorme e il suo codice, al posto di «Dormono qui»
  const camere = camereDi(s)
  const piuCamere = camere.length > 1
  const dormono = !piuCamere && Boolean(s.participants?.length) && !(perChi && stessePersone(s.participants ?? [], ids))
  // il visualizzatore non vede costi e pulsanti: se non resta niente da mostrare, la card non si apre (niente freccia)
  const apribile = !lettura || Boolean(s.guests || dormono || piuCamere || camere.some((c) => c.code) || s.phone || s.email || pasti || s.notes || s.accessCode || s.wifiName || s.wifiPassword)
  const testa = (
    <>
      <span className="hd">
        <span className="kind">
          <Ic name="i-sez-bed-gl" size={24} />
          {t('Alloggio · {v0}', { v0: notti(n) })}
        </span>
        {lettura ? null : (
          <span className={cx('ok', !s.paid && 'td')}>
            <Sv name={s.paid ? 'check' : 'clock'} size={16} />
            {s.paid ? t('Pagato') : t('Non pagato')}
          </span>
        )}
      </span>
      <span className="nm">{s.name}</span>
      {indirizzo ? <span className="indirizzo">{indirizzo}</span> : null}
    </>
  )
  return (
    <div className="k-Biglietto fa-stay" id={`carta-${s.id}`}>
      <article className="tk t-lavanda" aria-label={s.name}>
        <div className="top">
          {apribile ? (
            <button type="button" className="hdl" aria-expanded={open} onClick={onToggle}>
              {testa}
              <Sv name="chev" size={20} className={cx('chv', open && 'up')} />
            </button>
          ) : (
            <div className="hdl fermo">{testa}</div>
          )}
          <div className="f3" data-adatta="celle">
            <div>
              <span className="k">{t('Check-in')}</span>
              <b>{formatShort(s.checkIn)}</b>
              <em>{orarioCheck(s.checkInInfo, 'in') || '—'}</em>
            </div>
            <div>
              <span className="k">{t('Check-out')}</span>
              <b>{formatShort(s.checkOut)}</b>
              <em>{orarioCheck(s.checkOutInfo, 'out') || '—'}</em>
            </div>
            <div>
              <span className="k">{piuCamere ? t('Camere') : t('Camera')}</span>
              <b>{cameraDi(s)}</b>
              {piuCamere ? <em>{t('{n} camere', { n: camere.length })}</em> : null}
            </div>
          </div>
        </div>
        <div className="bot">
          <div className="fr">
            <span>
              <span className="k">{t('Codice di prenotazione')}</span>
              <b className="cd">{s.bookingCode || '—'}</b>
            </span>
            {href ? (
              <Pulsante size="sm" color="secondary" iconLeading="pin" href={href} target="_blank" aria-label={t('Apri {name} sulla mappa', { name: s.name })}>
                {t('Maps')}
              </Pulsante>
            ) : null}
          </div>
          {open && apribile ? (
            <div className="dt">
              <dl className="dl">
                {lettura ? null : (
                  <div>
                    <dt>{t('Costo')}</dt>
                    <dd>{s.totalCost == null ? t('Non ancora inserito') : approx != null ? `${formatMoney(s.totalCost, s.currency)} ≈ ${formatMoney(approx, trip.baseCurrency)}` : formatMoney(s.totalCost, s.currency)}</dd>
                  </div>
                )}
                {paidBy && !lettura ? (
                  <div>
                    <dt>{t('Pagato da')}</dt>
                    <dd>{paidBy.name.split(/\s+/)[0]}</dd>
                  </div>
                ) : null}
                {perChi ? (
                  <div>
                    <dt>{t('Diviso tra')}</dt>
                    <dd>
                      <PersoneRiga trip={trip} ids={ids} />
                    </dd>
                  </div>
                ) : null}
                {s.guests ? (
                  <div>
                    <dt>{t('Persone nella prenotazione')}</dt>
                    <dd>{s.guests}</dd>
                  </div>
                ) : null}
                {dormono ? (
                  <div>
                    <dt>{t('Dormono qui')}</dt>
                    <dd>
                      <PersoneRiga trip={trip} ids={s.participants ?? []} />
                    </dd>
                  </div>
                ) : null}
                {piuCamere
                  ? camere.map((c, i) => (
                      <Fragment key={c.k}>
                        <div>
                          <dt>{nomeCamera(c, i)}</dt>
                          <dd>{c.people.length > 0 ? <PersoneRiga trip={trip} ids={c.people} /> : c.type || '—'}</dd>
                        </div>
                        {rigaCodiceCamera(c, i, false)}
                      </Fragment>
                    ))
                  : null}
                {s.phone ? (
                  <div>
                    <dt>{t('Telefono')}</dt>
                    <dd><a className="fa-lnk" href={`tel:${s.phone.replace(/\s+/g, '')}`}>{s.phone}</a></dd>
                  </div>
                ) : null}
                {s.email ? (
                  <div>
                    <dt>{t('Email')}</dt>
                    <dd><a className="fa-lnk" href={`mailto:${s.email}`}>{s.email}</a></dd>
                  </div>
                ) : null}
                <RigheAccesso s={s} conCamere={!piuCamere} />
                {pasti ? (
                  <div>
                    <dt>{t('Pasti e servizi')}</dt>
                    <dd>{pasti}</dd>
                  </div>
                ) : null}
                {s.notes ? (
                  <div>
                    <dt>{t('Nota')}</dt>
                    <dd style={{ whiteSpace: 'pre-line' }}>
                      <TestoConLink testo={s.notes} />
                    </dd>
                  </div>
                ) : null}
              </dl>
              {lettura ? null : (
                <div className="acts2">
                  <Pulsante size="sm" color="secondary" iconLeading="pencil" onPress={onEdit}>
                    {t('Modifica')}
                  </Pulsante>
                  <Pulsante size="sm" color="tertiary-destructive" iconLeading="trash" onPress={onDelete}>
                    {t('Elimina')}
                  </Pulsante>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </article>
    </div>
  )
}


/** Versione compatta per la pagina del giorno: una riga («Check-in», «Check-out» o «Si dorme qui») che si apre sui dettagli essenziali. */
export function RigaAlloggio({ stay: s, date, open, onToggle, onEdit, onDelete, lettura }: Omit<Props, 'stay'> & { stay: Stay; date: string }) {
  const href = mappaAlloggio(s)
  const ruolo = s.checkOut === date ? 'Check-out' : s.checkIn === date ? 'Check-in' : t('Si dorme qui')
  const orario = s.checkOut === date ? orarioCheck(s.checkOutInfo, 'out') : s.checkIn === date ? orarioCheck(s.checkInInfo, 'in') : ''
  return (
    <RigaApribile icon="i-sez-bed" title={s.name} sub={[ruolo, orario || null, s.city && s.city !== s.name ? s.city : null].filter(Boolean).join(' · ')} open={open} onToggle={onToggle}>
      <dl className="fa-dlc">
        <div>
          <dt>{t('Soggiorno')}</dt>
          <dd>{formatShort(s.checkIn)} → {formatShort(s.checkOut)} · {notti(nightsOf(s))}</dd>
        </div>
        {s.address ? (
          <div>
            <dt>{t('Indirizzo')}</dt>
            <dd>{s.address}</dd>
          </div>
        ) : null}
        {s.bookingCode ? (
          <div>
            <dt>{t('Codice')}</dt>
            <dd>{s.bookingCode}</dd>
          </div>
        ) : null}
        {cameraDi(s) !== '—' ? (
          <div>
            <dt>{(s.rooms?.length ?? 0) > 1 ? t('Camere') : t('Camera')}</dt>
            <dd>{cameraDi(s)}</dd>
          </div>
        ) : null}
        <RigheAccesso s={s} />
      </dl>
      <div className="fa-acts">
        {href ? (
          <Pulsante size="sm" color="secondary" iconLeading="pin" href={href} target="_blank" aria-label={t('Apri {name} sulla mappa', { name: s.name })}>
            {t('Maps')}
          </Pulsante>
        ) : null}
        {lettura ? null : (
          <>
            <Pulsante size="sm" color="secondary" iconLeading="pencil" onPress={onEdit}>
              {t('Modifica')}
            </Pulsante>
            <Pulsante size="sm" color="tertiary-destructive" iconLeading="trash" onPress={onDelete}>
              {t('Elimina')}
            </Pulsante>
          </>
        )}
      </div>
    </RigaApribile>
  )
}
