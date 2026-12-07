// Spille in pixel art (#45): l'immagine, la griglia del Profilo e la card di «Com'è andata». Regole in src/lib/spille.ts.
import { GRUPPI_SPILLE, nomeMetallo, type Spilla } from '../lib/spille'
import { LATO_SPILLA, pixelSpilla } from './spilleDisegni'
import { Barra } from './base'
import { Affianca } from './shell'
import { t as tt } from '../i18n'

/** L'immagine della spilla: `size` multiplo di 30 perché i pixel restino netti. */
export function ImmagineSpilla({ s, size = 60 }: { s: Spilla; size?: number }) {
  const nascosta = s.segreta && s.livello === 0
  return (
    <svg className="fa-spilla" width={size} height={size} viewBox={`0 0 ${LATO_SPILLA} ${LATO_SPILLA}`} shapeRendering="crispEdges" aria-hidden="true">
      {pixelSpilla(s.id, s.gruppo, s.metallo, nascosta).map(([c, d]) => (
        <path key={c} d={d} fill={c} />
      ))}
    </svg>
  )
}

function stato(s: Spilla): string {
  if (s.livello === 0) return tt('Da prendere')
  if (!s.livelli) return tt('Presa')
  return s.metallo ? nomeMetallo(s.metallo) : ''
}

function Casella({ s }: { s: Spilla }) {
  const nascosta = s.segreta && s.livello === 0
  const titolo = nascosta ? '???' : s.titolo
  return (
    <li className={`fa-spilla-c${s.livello === 0 ? ' da' : ''}`}>
      <ImmagineSpilla s={s} />
      <b>{nascosta ? <span aria-label={tt('Spilla segreta')}>{titolo}</span> : titolo}</b>
      <span className="r">{nascosta ? tt('Spilla segreta') : s.regola}</span>
      {/* da prendere con la barra: la barra e «Ne mancano» bastano */}
      {s.livello > 0 || nascosta || s.need === undefined ? <span className={`st${s.metallo ? ` ${s.metallo}` : ''}`}>{nascosta ? tt('Da scoprire') : stato(s)}</span> : null}
      {!nascosta && s.need !== undefined && s.have !== undefined ? (
        <>
          <Barra value={s.have} max={s.need} label={tt('{titolo}: {have} su {need}', { titolo: s.titolo, have: s.have, need: s.need })} />
          <span className="r">{s.mancano}</span>
        </>
      ) : null}
    </li>
  )
}

/** Tutte le spille, a gruppi, ognuno nella sua card; da 840 px due colonne indipendenti bilanciate sul numero di spille. */
export function GrigliaSpille({ spille }: { spille: Spilla[] }) {
  return (
    <Affianca pesi={GRUPPI_SPILLE.map((g) => spille.filter((s) => s.gruppo === g.id).length)}>
      {GRUPPI_SPILLE.map((g) => {
        const lista = spille.filter((s) => s.gruppo === g.id)
        const prese = lista.filter((s) => s.livello > 0).length
        return (
          <section key={g.id} className="fa-card xl pad fa-spille-g" aria-label={g.nome}>
            <div className="t">
              <h3>{g.nome}</h3>
              <span>{tt('{n} su {tot}', { n: prese, tot: lista.length })}</span>
            </div>
            <ul className="fa-spille">
              {lista.map((s) => (
                <Casella key={s.id} s={s} />
              ))}
            </ul>
          </section>
        )
      })}
    </Affianca>
  )
}

/** «Com'è andata»: le spille prese o salite di livello con questo viaggio. */
export function CardSpille({ spille }: { spille: { spilla: Spilla; nuova: boolean }[] }) {
  if (spille.length === 0) return null
  return (
    <section className="dp-c" aria-label={tt('Spille di questo viaggio')}>
      <div className="dp-t">
        <h2>{tt('Spille di questo viaggio')}</h2>
      </div>
      <ul className="fa-spille">
        {spille.map(({ spilla: s, nuova }) => (
          <li key={s.id} className="fa-spilla-c">
            <ImmagineSpilla s={s} />
            <b>{s.titolo}</b>
            <span className={`st${nuova ? '' : ` ${s.metallo}`}`}>{nuova ? tt('Nuova') : s.metallo ? nomeMetallo(s.metallo) : ''}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
