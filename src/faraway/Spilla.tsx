// Spille in pixel art (#45): l'immagine, la griglia del Profilo e la card di «Com'è andata». Regole in src/lib/spille.ts.
import { useEffect, useRef, useState } from 'react'
import { descrizioneSpilla, GRUPPI_SPILLE, nomeMetallo, type Spilla } from '../lib/spille'
import { LATO_SPILLA, pixelSpilla } from './spilleDisegni'
import { Barra } from './base'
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

/** Immagine e nome si toccano e aprono il popup con la spiegazione, anche per una spilla non ancora presa. */
function Tocca({ s, onApri, children }: { s: Spilla; onApri?: (s: Spilla) => void; children: React.ReactNode }) {
  if (!onApri) return <>{children}</>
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
      {/* in fondo alla casella, a un'altezza fissa: nella stessa riga barre e stati sono tutti allineati. Le spille a livelli mostrano solo la barra (il metallo si vede dall'immagine), le altre niente */}
      <div className="fa-spilla-f">
        {nascosta || !s.livelli ? null : s.need !== undefined && s.have !== undefined ? (
          <Barra value={s.have} max={s.need} label={tt('{titolo}: {have} su {need}', { titolo: s.titolo, have: s.have, need: s.need })} />
        ) : null}
      </div>
    </li>
  )
}

/** Tutte le spille, a gruppi senza card: titolo del gruppo, sotto le spille; cambiando gruppo si va a capo con un titolo nuovo. */
export function GrigliaSpille({ spille }: { spille: Spilla[] }) {
  const [aperta, setAperta] = useState<Spilla | null>(null)
  return (
    <>
      <PopupSpilla s={aperta} onClose={() => setAperta(null)} />
      <div className="fa-spille-tutte">
        {GRUPPI_SPILLE.map((g) => {
          const lista = spille.filter((s) => s.gruppo === g.id)
          const prese = lista.filter((s) => s.livello > 0).length
          return (
            <section key={g.id} className="fa-spille-g" aria-label={g.nome}>
              <div className="t">
                <h2>{g.nome}</h2>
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
      </div>
    </>
  )
}

const LARGHEZZA_PICCOLA = 76
const SPAZIO_PICCOLA = 8

/** Quante spille piccole ci stanno in una riga della larghezza data. */
export function colonneSpille(larghezza: number): number {
  return Math.max(2, Math.floor((larghezza + SPAZIO_PICCOLA) / (LARGHEZZA_PICCOLA + SPAZIO_PICCOLA)))
}

/**
 * Anteprima per il Profilo: al massimo due righe di spille piccole (immagine e nome), prima quelle già prese, senza card.
 * Sotto, un link discreto che porta alla pagina con tutte.
 */
export function AnteprimaSpille({ spille, onTutte }: { spille: Spilla[]; onTutte: () => void }) {
  const [aperta, setAperta] = useState<Spilla | null>(null)
  const [colonne, setColonne] = useState(4)
  const ref = useRef<HTMLUListElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const misura = () => setColonne(colonneSpille(el.clientWidth))
    misura()
    const ro = new ResizeObserver(misura)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // prime le spille prese (dal livello più alto), poi le altre nell'ordine di sempre
  const ordine = [...spille].sort((a, b) => b.livello - a.livello)
  const viste = ordine.slice(0, colonne * 2)
  return (
    <div className="fa-spille-anteprima">
      <PopupSpilla s={aperta} onClose={() => setAperta(null)} />
      <ul className="fa-spille piccole" ref={ref} style={{ gridTemplateColumns: `repeat(${colonne}, minmax(0, 1fr))` }}>
        {viste.map((s) => {
          const nascosta = s.segreta && s.livello === 0
          return (
            <li key={s.id} className={`fa-spilla-c${s.livello === 0 ? ' da' : ''}`}>
              <Tocca s={s} onApri={setAperta}>
                <ImmagineSpilla s={s} size={60} />
                <b>{nascosta ? <span aria-label={tt('Spilla segreta')}>???</span> : s.titolo}</b>
              </Tocca>
            </li>
          )
        })}
      </ul>
      <button type="button" className="fa-lnk" style={{ justifySelf: 'end', display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: 0 }} onClick={onTutte}>
        {tt('Vedi tutte le spille')}
      </button>
    </div>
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

/** Le spille prese con un viaggio, dentro il foglio del Profilo: immagine, nome e livello. Toccandone una si apre il popup (`onApri`). */
export function ElencoSpille({ spille, onApri }: { spille: Spilla[]; onApri: (s: Spilla) => void }) {
  return (
    <ul className="fa-spille">
      {spille.map((s) => (
        <li key={s.id} className="fa-spilla-c">
          <Tocca s={s} onApri={onApri}>
            <ImmagineSpilla s={s} />
            <b>{s.titolo}</b>
          </Tocca>
          <span className={`st${s.metallo ? ` ${s.metallo}` : ''}`}>{stato(s)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Popup al centro con la spilla presa: nome, immagine grande, cosa vuol dire, a che livello sei. Si chiude con la X. */
export function PopupSpilla({ s, onClose }: { s: Spilla | null; onClose: () => void }) {
  return (
    <Modale open={s !== null} chiudi title={s && s.segreta && s.livello === 0 ? '???' : (s?.titolo ?? '')} onClose={onClose}>
      {s && s.segreta && s.livello === 0 ? (
        // una spilla segreta non svela niente finché non si prende
        <div className="fa-spilla-pop">
          <ImmagineSpilla s={s} size={120} />
          <p>{tt('Spilla segreta: si scopre da sola, quando la prendi.')}</p>
          <span className="st">{tt('Da scoprire')}</span>
        </div>
      ) : s ? (
        <div className="fa-spilla-pop">
          <ImmagineSpilla s={s} size={120} />
          <p>{descrizioneSpilla(s.id)}</p>
          <span className={`st${s.metallo ? ` ${s.metallo}` : ''}`}>{stato(s)}</span>
          {s.livelli || s.livello === 0 ? <span className="r">{s.regola}</span> : null}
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
