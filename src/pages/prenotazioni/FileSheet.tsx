// I file di una prenotazione in un foglio, come il «Codice» dei voli: si vede il primo file; con più file si scorre di lato
// per vedere il successivo. Toccando il file si apre come faceva il pulsante «File» (anteprima del telefono o scheda nuova).
import { useEffect, useRef, useState } from 'react'
import { describeError } from '../../lib/db'
import { imageUrl, nomeDalPercorso, openBookingFile } from '../../lib/bookingFiles'
import { showToast } from '../../state/toast'
import { Pulsante } from '../../faraway/base'
import { cx } from '../../faraway/cx'
import { Foglio } from '../../faraway/Foglio'
import { Sv } from '../../faraway/icons'
import { useInCorso } from '../../faraway/Attesa'
import { t } from '../../i18n'

const eImmagine = (p: string) => /\.(png|jpe?g|webp|gif|heic|heif)$/i.test(p)

function Anteprima({ path }: { path: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    if (!eImmagine(path)) return
    let url: string | null = null
    let stop = false
    imageUrl(path).then(
      (u) => (stop ? u.startsWith('blob:') && URL.revokeObjectURL(u) : ((url = u), setSrc(u))),
      () => undefined, // senza rete resta l'icona del file
    )
    return () => {
      stop = true
      if (url?.startsWith('blob:')) URL.revokeObjectURL(url)
    }
  }, [path])
  return src ? <img src={src} alt="" /> : <Sv name="file" size={48} />
}

export function FileSheet({ title, files, open, onClose }: { title: string; files: string[]; open: boolean; onClose: () => void }) {
  const [i, setI] = useState(0)
  const lista = useRef<HTMLUListElement>(null)
  const [occ, faiOcc] = useInCorso()

  // il numero del file mostrato segue lo scorrimento
  const onScroll = () => {
    const el = lista.current
    if (!el || !el.clientWidth) return
    setI(Math.min(files.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))))
  }
  const vai = (n: number) => {
    const el = lista.current
    if (!el) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: n * el.clientWidth, behavior: calm ? 'auto' : 'smooth' })
  }
  async function apri(path: string) {
    try {
      await openBookingFile(path)
    } catch (e) {
      showToast(e ? describeError(e) : t('Non riesco ad aprire il file.'))
    }
  }

  return (
    <Foglio open={open} title={t('File della prenotazione')} onClose={onClose} footer={<Pulsante onPress={onClose}>{t('Chiudi')}</Pulsante>}>
      <div className="fa-filesheet">
        <div style={{ textAlign: 'center' }}>
          <h2 className="fa-h3" style={{ margin: 0 }}>{title}</h2>
          {files.length > 1 ? <p className="fa-m" style={{ margin: '2px 0 0' }} aria-live="polite">{t('File {n} di {tot}', { n: i + 1, tot: files.length })}</p> : null}
        </div>
        <div className="vi">
        {files.length > 1 ? (
          <button type="button" className="fr" aria-label={t('File precedente')} disabled={i === 0} onClick={() => vai(i - 1)}>
            <Sv name="back" size={28} />
          </button>
        ) : null}
        <ul ref={lista} className="sl" onScroll={onScroll} aria-label={t('File della prenotazione')}>
          {files.map((p) => (
            <li key={p}>
              <button type="button" className="fl" onClick={() => void faiOcc(p, () => apri(p))} aria-label={t('Apri {nome}', { nome: nomeDalPercorso(p) })} aria-busy={occ === p || undefined}>
                <span className="pv"><Anteprima path={p} /></span>
                <b>{nomeDalPercorso(p)}</b>
                <span className="fa-m">{occ === p ? t('Sto aprendo il file…') : t('Tocca per aprire')}</span>
              </button>
            </li>
          ))}
        </ul>
        {files.length > 1 ? (
          <button type="button" className="fr" aria-label={t('File successivo')} disabled={i === files.length - 1} onClick={() => vai(i + 1)}>
            <Sv name="chevr" size={28} />
          </button>
        ) : null}
        </div>
        {files.length > 1 ? (
          <div className="pt" role="group" aria-label={t('Scegli il file')}>
            {files.map((p, n) => (
              <button key={p} type="button" className={cx(n === i && 'on')} aria-label={t('File {n} di {tot}', { n: n + 1, tot: files.length })} aria-current={n === i || undefined} onClick={() => vai(n)} />
            ))}
          </div>
        ) : null}
      </div>
    </Foglio>
  )
}
