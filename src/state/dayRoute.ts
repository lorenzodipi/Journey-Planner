import { useEffect, useMemo, useState } from 'react'
import {
  dayStops,
  dayTransportLines,
  localRouteStore,
  planLegs,
  resolveWalkLegs,
  walkLegs,
  type DayStop,
  type Leg,
  type TransportLine,
  type WalkRoute,
} from '../lib/dayRoute'
import { impostazioniViaggio, scegliMezzo, sceltoPer } from '../lib/spostamenti'
import { oraPartenza, partenza, PUBBLICI, trattoMezzi, type TrattoMezzi } from '../lib/mezziGoogle'
import type { DayMapEnd, DayMapLine } from '../ui/MapView'
import { MODE_LABEL } from '../lib/mezzi'
import { usePremium } from '../lib/premium'
import type { Day, Trip } from '../types'
import { t as tt } from '../i18n'

export const STOP_COLOR = '#3d86ff'
export const TRANSPORT_COLOR = '#ffa23a'

export interface DayRoute {
  stops: DayStop[]
  /** tappe di un luogo senza posizione */
  missing: number
  legs: Leg[]
  /** i tratti a piedi da calcolare e disegnare (anche da/verso le stazioni dei trasporti) */
  walks: Leg[]
  /** percorso a piedi per tratto: `undefined` = in calcolo, `null` = non disponibile */
  routes: Record<string, WalkRoute | null>
  /** tempi veri con i mezzi pubblici (Google) per i tratti «con i mezzi»: solo in memoria, `null` = Google non ne ha */
  mezzi: Record<string, TrattoMezzi | null>
  transports: TransportLine[]
  lines: DayMapLine[]
  ends: DayMapEnd[]
}

/** Tappe, tratti e trasporti di un giorno; i percorsi a piedi si calcolano (o si rileggono dalla cache) uno alla volta. */
export function useDayRoute(trip: Pick<Trip, 'places' | 'transports' | 'moveMode' | 'walkMaxMin' | 'timezone'>, day: Day): DayRoute {
  const [routes, setRoutes] = useState<Record<string, WalkRoute | null>>({})
  const [mezzi, setMezzi] = useState<Record<string, TrattoMezzi | null>>({})
  const { stops, missing } = useMemo(() => dayStops(day, trip.places), [day, trip.places])
  const transports = useMemo(() => dayTransportLines(day, trip.transports), [day, trip.transports])
  const imp = useMemo(() => impostazioniViaggio(trip), [trip.moveMode, trip.walkMaxMin]) // eslint-disable-line react-hooks/exhaustive-deps
  const scelti = useMemo(() => new Map(day.items.map((i) => [i.id, sceltoPer(i)])), [day.items])
  const legs = useMemo(
    () => planLegs(stops, transports, (_from, to, straightM, via) => scegliMezzo(straightM, { scelto: scelti.get(to.id), via: via?.mode, imp }).mezzo),
    [stops, transports, scelti, imp],
  )
  const walks = useMemo(() => walkLegs(legs), [legs])
  const legsSig = walks.map((l) => l.key).join('|')

  useEffect(() => {
    setRoutes({})
    if (walks.length === 0) return
    const ctrl = new AbortController()
    void resolveWalkLegs(walks, {
      store: localRouteStore(),
      signal: ctrl.signal,
      onRoute: (key, route) => !ctrl.signal.aborted && setRoutes((prev) => ({ ...prev, [key]: route })),
    })
    return () => ctrl.abort()
    // legsSig descrive i tratti: si rifà il calcolo solo se cambiano
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legsSig])

  // con i mezzi pubblici: i tempi veri di Google, uno alla volta, solo per chi ha il premium (costano a ogni calcolo);
  // senza premium, senza rete o in demo resta la stima dalla distanza e la linea d'aria sulla mappa
  const premium = usePremium()
  const pubblici = useMemo(() => legs.filter((l) => l.kind === 'line' && !l.via && l.mezzo && PUBBLICI.has(l.mezzo)), [legs])
  const orari = useMemo(() => new Map(day.items.map((i) => [i.id, oraPartenza(i)])), [day.items])
  const pubbliciSig = pubblici.map((l) => `${l.key}@${orari.get(l.fromId ?? '') ?? ''}`).join('|')
  useEffect(() => {
    setMezzi({})
    if (!premium || pubblici.length === 0 || !day.date || !trip.timezone) return
    let vivo = true
    void (async () => {
      for (const leg of pubblici) {
        if (!vivo) return
        const quando = partenza(day.date, orari.get(leg.fromId ?? '') ?? '10:00', trip.timezone, new Date())
        const t = await trattoMezzi(leg.from, leg.to, quando)
        if (vivo) setMezzi((prev) => ({ ...prev, [leg.key]: t }))
      }
    })()
    return () => {
      vivo = false
    }
    // pubbliciSig descrive i tratti e le ore di partenza
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pubbliciSig, day.date, trip.timezone, premium])

  const lines: DayMapLine[] = useMemo(() => {
    const straight = (leg: Leg): [number, number][] => [[leg.from.lng, leg.from.lat], [leg.to.lng, leg.to.lat]]
    // a piedi lungo le strade; la linea d'aria solo se il percorso non è (ancora) disponibile o il tratto è troppo lungo
    const out: DayMapLine[] = walks.map((leg) => {
      const route = routes[leg.key]
      return route
        ? { id: leg.key, coords: route.coords, dashed: false, color: STOP_COLOR }
        : { id: leg.key, coords: straight(leg), dashed: true, color: STOP_COLOR }
    })
    for (const leg of legs) {
      // con i mezzi: il percorso di Google se c'è (tratteggiato, come ogni tratto con un mezzo), altrimenti la linea d'aria
      const m = mezzi[leg.key]
      if (leg.kind === 'line' && !leg.via) out.push({ id: leg.key, coords: m && m.coords.length > 1 ? m.coords : straight(leg), dashed: true, color: STOP_COLOR })
    }
    for (const t of transports) {
      out.push({ id: t.id, coords: [[t.from.lng, t.from.lat], [t.to.lng, t.to.lat]], dashed: true, color: TRANSPORT_COLOR })
    }
    return out
  }, [legs, walks, routes, transports, mezzi])

  const ends: DayMapEnd[] = useMemo(
    () =>
      transports.flatMap((t) => [
        { id: `${t.id}-a`, name: tt('{v0}: partenza {fromName}', { v0: MODE_LABEL[t.mode], fromName: t.fromName }), ...t.from },
        { id: `${t.id}-b`, name: tt('{v0}: arrivo {toName}', { v0: MODE_LABEL[t.mode], toName: t.toName }), ...t.to },
      ]),
    [transports],
  )

  return { stops, missing, legs, walks, routes, mezzi, transports, lines, ends }
}
