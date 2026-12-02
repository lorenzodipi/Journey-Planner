// Mascotte dell'assistente: Valì, il trolley con il manico tirato su, pronto a partire (verde acqua, contorno scuro, occhi a
// puntino, guance rosa, due adesivi presi in viaggio). È un personaggio: i suoi colori sono gli stessi nel tema chiaro e in
// quello scuro. Mock e regole: docs/linee-guida/01-prodotto.md, «Assistente».
import { cx } from './cx'

export type Espressione = 'norm' | 'felice' | 'pensa' | 'dorme'

const LINEA = '#3A2E28'
const CORPO = '#5CC6BA'
const RIGHE = '#3EA79C'

/** Disegno della mascotte (decorativo: chi la usa dà il nome al pulsante). */
export function Mascotte({ espressione = 'norm', braccia = true, className }: { espressione?: Espressione; braccia?: boolean; className?: string }) {
  const s = { stroke: LINEA, strokeWidth: 1.8 }
  const tondo = { strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg className={cx('fa-masc', className)} viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">
      {/* manico tirato su e ruote */}
      <rect x="23" y="6.5" width="18" height="5" rx="2.5" fill={RIGHE} {...s} />
      <path d="M25.5 11.5V20M38.5 11.5V20" fill="none" stroke={LINEA} strokeWidth="2.2" {...tondo} />
      <circle cx="19" cy="58.6" r="3.2" fill="#2E3138" />
      <circle cx="45" cy="58.6" r="3.2" fill="#2E3138" />
      {braccia ? (
        <>
          <ellipse cx="8.5" cy="42" rx="3.4" ry="4.8" fill={CORPO} {...s} transform="rotate(20 8.5 42)" />
          {espressione === 'felice' ? (
            <ellipse cx="56" cy="27.5" rx="3.4" ry="5.2" fill={CORPO} {...s} transform="rotate(-35 56 27.5)" />
          ) : (
            <ellipse cx="55.5" cy="42" rx="3.4" ry="4.8" fill={CORPO} {...s} transform="rotate(-20 55.5 42)" />
          )}
        </>
      ) : null}
      {/* corpo, righe della valigia, adesivi e riflesso */}
      <rect x="11" y="19" width="42" height="37" rx="9" fill={CORPO} stroke={LINEA} strokeWidth="2" />
      <path d="M17 23.5v28.5M47 23.5v28.5" fill="none" stroke={RIGHE} strokeWidth="2.6" {...tondo} />
      <circle cx="43.5" cy="25.5" r="4.4" fill="#FFD166" stroke={LINEA} strokeWidth="1.3" />
      <path d="M43.5 23.2l.7 1.6 1.7.1-1.3 1.1.4 1.7-1.5-.9-1.5.9.4-1.7-1.3-1.1 1.7-.1z" fill="#fff" />
      <rect x="20.5" y="46" width="9" height="6.4" rx="1.4" fill="#FF8FA3" stroke={LINEA} strokeWidth="1.3" transform="rotate(-10 25 49)" />
      <ellipse cx="18" cy="24" rx="3.6" ry="1.8" fill="#fff" opacity=".45" transform="rotate(-20 18 24)" />
      {/* guance */}
      <ellipse cx="21.4" cy="40.4" rx="3" ry="1.8" fill="#FF9EA0" opacity=".85" />
      <ellipse cx="42.6" cy="40.4" rx="3" ry="1.8" fill="#FF9EA0" opacity=".85" />
      {espressione === 'norm' ? (
        <g className="occhi">
          <ellipse cx="25.5" cy="35" rx="2.4" ry="3" fill={LINEA} />
          <ellipse cx="38.5" cy="35" rx="2.4" ry="3" fill={LINEA} />
          <circle cx="26.3" cy="33.9" r=".9" fill="#fff" />
          <circle cx="39.3" cy="33.9" r=".9" fill="#fff" />
        </g>
      ) : espressione === 'pensa' ? (
        <>
          <ellipse cx="27.5" cy="33.5" rx="2.4" ry="3" fill={LINEA} />
          <ellipse cx="40.5" cy="33.5" rx="2.4" ry="3" fill={LINEA} />
          <circle cx="28.3" cy="32.4" r=".9" fill="#fff" />
          <circle cx="41.3" cy="32.4" r=".9" fill="#fff" />
        </>
      ) : (
        <path d={espressione === 'felice' ? 'M22.5 36q3-4.2 6 0M35.5 36q3-4.2 6 0' : 'M22.5 35q3 2.6 6 0M35.5 35q3 2.6 6 0'} fill="none" stroke={LINEA} strokeWidth="2.2" {...tondo} />
      )}
      {espressione === 'norm' ? <path d="M29.5 41q2.5 2.6 5 0" fill="none" stroke={LINEA} strokeWidth="1.9" {...tondo} /> : null}
      {espressione === 'felice' ? <path d="M28.6 40.4q3.4 5 6.8 0z" fill="#C2414A" stroke={LINEA} strokeWidth="1.7" strokeLinejoin="round" /> : null}
      {espressione === 'pensa' ? (
        <>
          <circle cx="35.5" cy="42.2" r="1.5" fill={LINEA} />
          <circle cx="51" cy="15" r="2" fill={LINEA} opacity=".45" />
          <circle cx="56.5" cy="8.5" r="2.7" fill={LINEA} opacity=".45" />
        </>
      ) : null}
      {espressione === 'dorme' ? (
        <>
          <path d="M30 42h4" stroke={LINEA} strokeWidth="2" strokeLinecap="round" />
          <path d="M48 4h6.5L48 11.5h6.5" fill="none" stroke={LINEA} strokeWidth="1.9" {...tondo} opacity=".55" />
        </>
      ) : null}
    </svg>
  )
}
