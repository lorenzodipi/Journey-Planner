// Spille in pixel art (#45): l'immagine, la griglia del Profilo e la card di «Com'è andata». Regole in src/lib/spille.ts.
import { useState } from 'react'
import { descrizioneSpilla, GRUPPI_SPILLE, nomeMetallo, type Spilla } from '../lib/spille'
import { LATO_SPILLA, pixelSpilla } from './spilleDisegni'
import { Barra } from './base'
import { Affianca } from './shell'
import { Modale } from './Modale'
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

const PROSSIMO = ['bronzo', 'argento', 'oro'] as const

function stato(s: Spilla): string {
  if (s.livello === 0) return tt('Da prendere')
  if (!s.livelli) return tt('Presa')
  return s.metallo ? nomeMetallo(s.metallo) : ''
}

/** Spilla presa: immagine e nome si toccano e aprono il popup con la spiegazione. */
function Tocca({ s, onApri, children }: { s: Spilla; onApri?: (s: Spilla) => void; children: React.ReactNode }) {
  if (!onApri || s.livello === 0) return <>{children}</>
  return (
    <button type="button" className="fa-spilla-b" aria-haspopup="dialog" onClick={() => onApri(s)}>
      {children}
    </button>
  )
}

function Casella({ s, onApri }: { s: Spilla; onApri: (s: Spilla) => void }) {
  const nascosta = s.segreta && s.livello === 0
  const titolo = nascosta ? '???' : s.titolo
  return (
    <li className={`fa-spilla-c${s.livello === 0 ? ' da' : ''}`}>
      <Tocca s={s} onApri={onApri}>
        <ImmagineSpilla s={s} />
        <b>{nascosta ? <span aria-label={tt('Spilla segreta')}>{titolo}</span> : titolo}</b>
      </Tocca>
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
  const [aperta, setAperta] = useState<Spilla | null>(null)
  return (
    <>
    <PopupSpilla s={aperta} onClose={() => setAperta(null)} />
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
                <Casella key={s.id} s={s} onApri={setAperta} />
              ))}
            </ul>
          </section>
        )
      })}
    </Affianca>
    </>
  )
}

/** «Com'è andata»: le spille prese o salite di livello con questo viaggio. */
export function CardSpille({ spille }: { spille: { spilla: Spilla; nuova: boolean }[] }) {
  const [aperta, setAperta] = useState<Spilla | null>(null)
  if (spille.length === 0) return null
  return (
    <section className="dp-c dp-spille" aria-label={tt('Spille di questo viaggio')}>
      <div className="dp-t">
        <h2>{tt('Spille di questo viaggio')}</h2>
      </div>
      <ul className="fa-spille">
        {spille.map(({ spilla: s, nuova }) => (
          <li key={s.id} className="fa-spilla-c">
            <Tocca s={s} onApri={setAperta}>
              <ImmagineSpilla s={s} />
              <b>{s.titolo}</b>
            </Tocca>
            <span className={`st${nuova ? '' : ` ${s.metallo}`}`}>{nuova ? tt('Nuova') : s.metallo ? nomeMetallo(s.metallo) : ''}</span>
          </li>
        ))}
      </ul>
      <PopupSpilla s={aperta} onClose={() => setAperta(null)} />
    </section>
  )
}

/** Popup al centro con la spilla presa: nome, immagine grande, cosa vuol dire, a che livello sei. Si chiude con la X. */
export function PopupSpilla({ s, onClose }: { s: Spilla | null; onClose: () => void }) {
  return (
    <Modale open={s !== null} chiudi title={s?.titolo ?? ''} onClose={onClose}>
      {s ? (
        <div className="fa-spilla-pop">
          <ImmagineSpilla s={s} size={120} />
          <p>{descrizioneSpilla(s.id)}</p>
          <span className={`st${s.metallo ? ` ${s.metallo}` : ''}`}>{stato(s)}</span>
          {s.livelli ? <span className="r">{s.regola}</span> : null}
          {/* verso il livello dopo: barra e «2 su 10 per il livello argento» */}
          {s.livelli && s.have !== undefined && s.need !== undefined ? (
            <div className="avanti">
              <Barra value={s.have} max={s.need} label={tt('{titolo}: {have} su {need}', { titolo: s.titolo, have: s.have, need: s.need })} />
              <span className="r">{tt('{have} su {need} per il livello {metallo}', { have: s.have, need: s.need, metallo: nomeMetallo(PROSSIMO[Math.min(s.livello, 2) as 0 | 1 | 2]).toLocaleLowerCase() })}</span>
            </div>
          ) : null}
        </div>
      ) : null}
    </Modale>
  )
}
