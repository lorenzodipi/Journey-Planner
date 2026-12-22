// Lista delle tappe del giorno (componenti Tappa / TappaStati del design system, mock Fa-09…Fa-11):
// binario con i nodi, stato a destra, spostamenti tra una tappa e l'altra, una card aperta in linea
// con orari, apertura, indirizzo, Maps, costo, menu «Stato della tappa» e Modifica · Sposta · Elimina.
// La usa la pagina Giorno e «Il programma di oggi» in Oggi (#29).
import { TestoConLink } from './TestoConLink'
import { Pulsante } from './base'
import { MenuScelta } from './MenuScelta'
import { ora } from '../lib/formati'
import type { ReactNode } from 'react'
import { Fragment, useRef, useState } from 'react'
import { useTrascinaTappe } from './useTrascinaTappe'
import { categoryIcon } from '../lib/categoryIcon'
import { formatMoney, round2 } from '../lib/money'
import { fxOf } from '../lib/budget'
import { personeDelleSpese, speseDellaTappa, totaleSpese } from '../lib/speseTappa'
import { mapsLinkFor } from '../lib/mapsUrl'
import { openingFor } from '../lib/opening'
import { minutiDiRitardo, puoSlittare } from '../lib/slitta'
import { daAggiornare, durata, fase, riepilogo, rigaOrario, statoOf, statusOf, TAPPA_STATI, toMin, type Fase, type Spostamento } from '../lib/tappa'
import { itemDuration } from '../lib/duration'
import { Sv } from './icons'
import { discOf, initials } from '../state/me'
import { presenti } from '../lib/presenti'
import type { Day, DayItem, ItemStatus, Place, Trip } from '../types'
import { cx } from './cx'
import { t, tc } from '../i18n'

/** Glifo dello sprite senza dimensioni (le mette il CSS del componente). */
export const G = ({ name, cls }: { name: string; cls?: string }) => (
  <svg aria-hidden="true" className={cx('ic', cls)} viewBox="0 0 24 24">
    <use href={`#${name}`} />
  </svg>
)

const PARTS = ['', t('da solo'), t('in due'), t('in tre'), t('in quattro'), t('in cinque'), t('in sei'), t('in sette'), t('in otto')]

export interface TappeCtx {
  isToday: boolean
  isPast: boolean
  nowMin: number
  timeZone: string
}

interface Props {
  trip: Trip
  day: Day
  /** Titolo del gruppo (es. «Giorno 6 · Kyoto») e data. `null` = senza intestazione. */
  header?: { title: string; date: string } | null
  ctx: TappeCtx
  /** Spostamento stimato che porta a ciascuna tappa (per id della tappa). */
  segments: Map<string, Spostamento>
  openId: string | null
  onToggle: (id: string) => void
  onStatus: (item: DayItem, status: ItemStatus) => void
  onEdit: (item: DayItem) => void
  onMove: (item: DayItem) => void
  onDelete: (item: DayItem) => void
  /** Testo della seconda riga dell'indirizzo («8 min a piedi da qui»). */
  fromHere?: (item: DayItem) => string | null
  /** Meteo della tappa, per la sua città e il suo orario («14° · nuvoloso alle 15:30»). */
  meteoDi?: (item: DayItem) => string | null
  /** Id della tappa da evidenziare (tocco su un pin). */
  highlight?: string | null
  /** Riordino a trascinamento delle tappe senza orario: dalla posizione `from` alla posizione `to` della lista. */
  onReorder?: (item: DayItem, to: number) => void
  /** Tocco sullo spostamento che porta alla tappa: si sceglie il mezzo e la durata (0045). */
  onSeg?: (item: DayItem) => void
  readOnly?: boolean
  /** «Slitta»: la tappa di oggi è iniziata da più di 15 minuti ed è ancora da fare (al posto dello stato «In ritardo») */
  onSlitta?: (item: DayItem) => void
}

export function placeOf(trip: Trip, item: DayItem): Place | undefined {
  return item.placeId ? trip.places.find((p) => p.id === item.placeId) : undefined
}

/** Simbolo del glifo della categoria della tappa (g-cat-temple, g-cat-food…). */
export function glyphOf(trip: Trip, item: DayItem): string {
  const cat = item.categoryId ? trip.categories.find((c) => c.id === item.categoryId)?.label : placeOf(trip, item)?.category
  if (item.kind === 'meal') return 'g-cat-food'
  const icon = categoryIcon(cat)
  return icon === 'pin' ? 'g-visit' : `g-cat-${icon}`
}

/** Sottotitolo della tappa: «Nishiki · 45 min», «Kitayama · in quattro». */
function metaOf(trip: Trip, item: DayItem): string {
  const place = placeOf(trip, item)
  const dur = itemDuration(item, place)
  const who = item.participants?.length ?? 0
  const where = place && place.name.trim().toLowerCase() !== item.title.trim().toLowerCase() ? place.name : item.note?.split('\n')[0] || place?.city || ''
  const from = item.postponedFromDayId ? trip.days.findIndex((d) => d.id === item.postponedFromDayId) : -1
  return [from >= 0 ? t('Rimandata dal Giorno {v0}', { v0: from + 1 }) : null, where, who > 1 ? PARTS[who] ?? t('in {who}', { who }) : null, dur ? durata(dur) : null].filter(Boolean).join(' · ')
}

function Pill({ item, f, ctx, slitta }: { item: DayItem; f: Fase; ctx: TappeCtx; slitta: boolean }) {
  const st = statusOf(item)
  if (st === 'done')
    return (
      <span className="st">
        <G name="g-check" />
        {t('Fatta')}
      </span>
    )
  if (st === 'skipped' || st === 'cancelled')
    return (
      <span className="st sk">
        <G name="g-minus" />
        {statoOf(st).label}
      </span>
    )
  if (slitta) {
    const m = minutiDiRitardo(item, ctx.nowMin) ?? 0
    return <span className="rit">{t('iniziava {v0} fa', { v0: durata(m) })}</span>
  }
  if (f === 'now') return <span className="now">{tc('Ora', 'adesso')}</span>
  if (f === 'past') return <span className="next">{t('Da fare')}</span>
  return null
}

/** Menu «Stato della tappa» dentro la card aperta (Select della libreria: vedi MenuScelta). */
function StatoMenu({ item, onPick, disabled }: { item: DayItem; onPick: (s: ItemStatus) => void; disabled?: boolean }) {
  const cur = statoOf(statusOf(item))
  return (
    <MenuScelta<ItemStatus>
      label={t('Stato della tappa')}
      titolo={t('Stato della tappa')}
      value={cur.value}
      onChange={(v) => {
        if (v !== cur.value) onPick(v)
      }}
      isDisabled={disabled}
      ambito="k-Tappa"
      classePulsante="stbtn"
      pulsante={
        <>
          <span className={cx('cn', cur.cls)}>
            <G name={cur.icon} />
          </span>
          <span className="sx">
            <span className="sl">{t('Stato')}</span>
            <b className="sn">{cur.label}</b>
          </span>
          <span className="sc">
            <G name="g-chev" />
          </span>
        </>
      }
      spunta={<G name="g-check" />}
      voci={TAPPA_STATI.map((s) => ({
        id: s.value,
        nome: s.label,
        descrizione: s.hint,
        segno: (
          <span className={cx('cn', s.cls)}>
            <G name={s.icon} />
          </span>
        ),
      }))}
    />
  )
}

function Riga({ icon, main, sub, action }: { icon: string; main: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rw">
      <span className="ri">
        <G name={icon} />
      </span>
      <div className="rx">
        <div className="rm">{main}</div>
        {sub ? <div className="rs">{sub}</div> : null}
      </div>
      {action}
    </div>
  )
}

export function TappeLista({ trip, day, header, ctx, segments, openId, onToggle, onStatus, onEdit, onMove, onDelete, fromHere, meteoDi, highlight, onReorder, onSeg, readOnly, onSlitta }: Props) {
  const items = day.items
  const listRef = useRef<HTMLOListElement>(null)
  const [annuncio, setAnnuncio] = useState('')
  const { trascinata, inizia, premi, tasto, spostamento } = useTrascinaTappe(listRef, items.length, (from, to) => {
    onReorder?.(items[from], to)
    setAnnuncio(t('{title}: posizione {v1} di {length}', { title: items[from].title, v1: to + 1, length: items.length }))
  })
  const sum = riepilogo(items, ctx)
  const payer = new Map(trip.travelers.map((p) => [p.id, p.name]))
  const phases = items.map((i) => fase(i, placeOf(trip, i), ctx))

  return (
    <div className="k-Tappa" style={{ display: 'grid', gap: 16 }}>
      {header ? (
        <header>
          <h2>{header.title}</h2>
          <span className="cap">{header.date}</span>
        </header>
      ) : null}
      {items.length > 0 ? (
        <div className="prog">
          <div className="pl">
            <b>{sum.line}</b>
            {sum.next ? <span>{t('Prossima: {next}', { next: sum.next })}</span> : null}
          </div>
          <div className="pb" role="progressbar" aria-label={t('Tappe chiuse')} aria-valuemin={0} aria-valuemax={sum.total} aria-valuenow={sum.closed}>
            <i style={{ width: `${sum.total ? (sum.closed / sum.total) * 100 : 0}%` }} />
          </div>
        </div>
      ) : null}
      <ol ref={listRef} className={cx('steps', trascinata !== null && 'trascina')}>
        {items.map((item, idx) => {
          const f = phases[idx]
          const place = placeOf(trip, item)
          const open = openId === item.id
          const seg = segments.get(item.id)
          const prevF = idx > 0 ? phases[idx - 1] : null
          const spese = speseDellaTappa(trip, item.id)
          const exp = spese.length === 1 ? spese[0] : undefined
          const tot = spese.length > 1 ? totaleSpese(spese, fxOf(trip)) : null
          const haSpese = spese.length > 0
          const ndCls = f === 'done' ? 'done' : f === 'skip' ? 'skip' : f === 'now' ? 'now' : 'next'
          const ndIcon = f === 'done' ? 'g-check' : f === 'skip' ? 'g-minus' : glyphOf(trip, item)
          const orario = rigaOrario(item, place, ctx)
          const startAt = toMin(item.time) ?? ctx.nowMin
          const opening = place?.openingSpec ? openingFor(place.openingSpec, day.date, f === 'now' ? ctx.nowMin : startAt) : null
          const address = place?.address || [place?.name, place?.city].filter(Boolean).join(', ')
          const hereText = fromHere?.(item) ?? null
          // note della tappa e del luogo collegato (senza ripetere la stessa): si vedono aprendo la card, solo se ci sono
          const note = [...new Set([item.note, place?.note].map((n) => n?.trim()).filter((n): n is string => !!n))]
          const bloccata = !!item.time && item.timeLock === 'locked'
          const puoiTrascinare = !!onReorder && !readOnly && !item.time && items.length > 1
          const dy = spostamento(idx)
          const stile = trascinata !== null ? ({ transform: `translateY(${dy}px)`, transition: idx === trascinata ? 'none' : undefined } as const) : undefined
          const people = haSpese ? personeDelleSpese(spese, trip.travelers.map((p) => p.id)) : []
          // in sola lettura (visualizzatore) non ci sono stato e pulsanti: se aprendo si vedrebbe solo l'ora già scritta
          // in alto, la tappa non si apre (niente freccia)
          const orarioUtile = !!orario && (orario.sub != null || opening != null || orario.main !== (item.time ?? '').slice(0, 5))
          const apribile = !readOnly || orarioUtile || !!place || !!item.note || haSpese
          // mentre si trascina, una card aperta si richiude (è piccola come le altre); al rilascio torna aperta
          const aperta = open && apribile && trascinata !== idx
          // passata e ancora «Da fare»: bordo e «!» perché qualcuno ne aggiorni lo stato
          const scaduta = daAggiornare(items, idx, (i) => placeOf(trip, i), ctx)
          // iniziata da più di 15 minuti e ancora da fare: «Slitta» sposta l'orario (anche delle tappe dopo)
          const slittabile = !readOnly && !!onSlitta && puoSlittare(trip, item, ctx)
          return (
            <Fragment key={item.id}>
              {seg && idx > 0 ? (
                <li className={cx('seg', prevF !== 'done' && prevF !== 'skip' && 'after')} style={stile}>
                  <span className="rail" />
                  {onSeg && !readOnly ? (
                    <button type="button" className="sg tap" aria-label={t('Da {title} a {title2}: {v2}{v3}. Cambia il mezzo', { title: items[idx - 1].title, title2: item.title, v2: seg.text.charAt(0).toLowerCase(), v3: seg.text.slice(1).replace(' · ', ', ') }) + (seg.stima ? ` ${t('Tempo stimato dalla distanza.')}` : '')} onClick={() => onSeg(item)}>
                      <G name={seg.icon} />
                      <span className="tx">{seg.text}</span>
                      {seg.stima ? <span className="stm">{t('Stima')}</span> : null}
                      <G name="g-chev" cls="chv" />
                    </button>
                  ) : (
                    <span className="sg">
                      <G name={seg.icon} />
                      {seg.text}
                      {seg.stima ? <span className="stm">{t('Stima')}</span> : null}
                    </span>
                  )}
                </li>
              ) : null}
              <li id={`tappa-${item.id}`} className={cx('stp', ndCls, aperta && 'sel', scaduta && 'da-aggiornare', puoiTrascinare && 'spostabile', highlight === item.id && 'fa-flash', trascinata === idx && 'drag')}
                style={stile}
                onPointerDownCapture={puoiTrascinare ? (e) => premi(e, idx) : undefined}
                onContextMenu={puoiTrascinare ? (e) => e.preventDefault() : undefined}>
                <span className="rail">
                  <span className={cx('nd', ndCls)}>
                    <G name={ndIcon} />
                  </span>
                </span>
                <div className="body">
                  {scaduta ? (
                    <span className="agg-segno" aria-hidden="true">
                      !
                    </span>
                  ) : null}
                  <div className={cx('tw', (puoiTrascinare || bloccata) && 'ico')}>
                  <div
                    className={cx('top', !apribile && 'fermo')}
                    {...(apribile
                      ? {
                          role: 'button',
                          tabIndex: 0,
                          'aria-expanded': open,
                          onClick: () => onToggle(item.id),
                          onKeyDown: (e: React.KeyboardEvent) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              onToggle(item.id)
                            }
                          },
                        }
                      : {})}
                  >
                    <div className="tt">
                      <div className="t">
                        {item.title}
                        {scaduta ? <span className="sr-only">{`. ${t('Passata e ancora da fare: aggiorna lo stato.')}`}</span> : null}
                      </div>
                      <div className="m">{metaOf(trip, item)}</div>
                      {meteoDi?.(item) ? <div className="m">{meteoDi(item)}</div> : null}
                      {item.time && item.timeLock ? (
                        <div className="m" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {item.timeLock === 'locked' ? t('Orario vincolato') : t('Orario flessibile')}
                        </div>
                      ) : null}
                    </div>
                    <div className="r">
                      {item.time ? (
                        <span className="time">
                          {ora(item.time)}
                          {apribile ? <G name="g-chev" cls="chv" /> : null}
                        </span>
                      ) : apribile ? (
                        <span className="time">
                          <G name="g-chev" cls="chv" />
                        </span>
                      ) : null}
                      <Pill item={item} f={f} ctx={ctx} slitta={slittabile} />
                    </div>
                  </div>
                  {bloccata ? (
                    <span className="gl" aria-hidden="true">
                      <Sv name="lock" size={20} />
                    </span>
                  ) : puoiTrascinare ? (
                    <button
                      type="button"
                      className="gl grip"
                      aria-label={t('Sposta «{title}» nell\'elenco: trascina, oppure usa le frecce su e giù', { title: item.title })}
                      onPointerDown={(e) => inizia(e, idx)}
                      onKeyDown={(e) => tasto(e, idx)}
                    >
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
                        <circle cx="9" cy="6" r="1.7" />
                        <circle cx="15" cy="6" r="1.7" />
                        <circle cx="9" cy="12" r="1.7" />
                        <circle cx="15" cy="12" r="1.7" />
                        <circle cx="9" cy="18" r="1.7" />
                        <circle cx="15" cy="18" r="1.7" />
                      </svg>
                    </button>
                  ) : null}
                  </div>
                  {slittabile ? (
                    <div className="slt">
                      <span>{presenti(trip.travelers).length > 1 ? t('Siete in ritardo?') : t('Sei in ritardo?')}</span>
                      <Pulsante size="sm" color="secondary-soft" iconLeading="slitta" onPress={() => onSlitta?.(item)}>
                        {t('Slitta')}
                      </Pulsante>
                    </div>
                  ) : null}
                  {aperta && f === 'now' && (exp || tot) ? (
                    <div className="foot">
                      <span className="av">
                        {people.slice(0, 4).map((id) => (
                          <span key={id} style={{ background: `var(--disco-${['corallo', 'glicine', 'cielo', 'menta', 'rosa'][discOf(trip, id) - 1]})`, borderColor: 'var(--tinta-azzurro)' }}>
                            {initials(payer.get(id) ?? '?')}
                          </span>
                        ))}
                      </span>
                      <span className="amt">{exp ? formatMoney(exp.amount, exp.currency) : tot ? formatMoney(tot.amount, tot.currency) : null}</span>
                    </div>
                  ) : null}
                  {aperta ? (
                    <div className="xb">
                      {orario ? <Riga icon="g-clock" main={orario.main} sub={opening && f !== 'done' && f !== 'skip' ? <span style={opening.closed ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>{opening.text}</span> : orario.sub} /> : null}
                      {place || item.note ? (
                        <Riga
                          icon="g-pinout"
                          main={address || item.title}
                          sub={hereText}
                          action={
                            place ? (
                              <a aria-label={t('Apri {name} su Maps', { name: place.name })} className="btn mp" href={mapsLinkFor(place)} target="_blank" rel="noopener noreferrer">
                                <G name="g-pinout" />
                                {t('Maps')}
                              </a>
                            ) : null
                          }
                        />
                      ) : null}
                      {note.map((n) => (
                        <Riga key={n} icon="g-note" main={<span style={{ fontWeight: 400, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}><TestoConLink testo={n} /></span>} />
                      ))}
                      {exp && !(f === 'now') ? (
                        <Riga
                          icon="g-budget"
                          main={formatMoney(exp.amount, exp.currency)}
                          sub={[exp.paidBy ? t('Pagato da {v0}', { v0: payer.get(exp.paidBy) ?? '—' }) : null, people.length > 1 ? t('{v0} a testa', { v0: formatMoney(round2(exp.amount / people.length), exp.currency) }) : null, exp.notes].filter(Boolean).join(' · ')}
                        />
                      ) : spese.length > 1 && !(f === 'now' && tot) ? (
                        <Riga
                          icon="g-budget"
                          main={tot ? formatMoney(tot.amount, tot.currency) : t('{n} spese', { n: spese.length })}
                          sub={spese.map((e) => `${e.label} ${formatMoney(e.amount, e.currency)}`).join(' · ')}
                        />
                      ) : null}
                      {readOnly ? null : (
                        <>
                          <StatoMenu item={item} onPick={(s) => onStatus(item, s)} />
                          <div className="fa-acts">
                            <Pulsante size="sm" color="secondary" iconLeading="pencil" onPress={() => onEdit(item)}>
                              {t('Modifica')}
                            </Pulsante>
                            <Pulsante size="sm" color="secondary" iconLeading="move" onPress={() => onMove(item)}>
                              {t('Sposta')}
                            </Pulsante>
                            <Pulsante size="sm" color="tertiary-destructive" iconLeading="trash" onPress={() => onDelete(item)}>
                              {t('Elimina')}
                            </Pulsante>
                          </div>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              </li>
            </Fragment>
          )
        })}
      </ol>
      {/* condizioni di Google: i tempi dei mezzi pubblici portano il nome della fonte, anche dove non c'è la mappa */}
      {[...segments.values()].some((x) => x.google) ? <p className="fa-fonte">{t('Tempi con i mezzi: Google Maps')}</p> : null}
      <span className="sr-only" role="status" aria-live="polite">
        {annuncio}
      </span>
    </div>
  )
}
