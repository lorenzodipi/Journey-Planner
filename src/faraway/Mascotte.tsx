// Mascotte dell'assistente: una pallina tonda con il cappello di paglia, in stile mascotte giapponese (contorno scuro, occhi a
// puntino, guance rosa, braccini corti). È un personaggio: i suoi colori sono gli stessi nel tema chiaro e in quello scuro.
// Mock e regole: docs/linee-guida/01-prodotto.md, «Assistente».
import { cx } from './cx'

export type Espressione = 'norm' | 'felice' | 'pensa' | 'dorme'

const LINEA = '#3A2E28'
const CORPO = '#E4F6E8'
const FONDO = '#C9EAD1'

/** Disegno della mascotte (decorativo: chi la usa dà il nome al pulsante). */
export function Mascotte({ espressione = 'norm', braccia = true, className }: { espressione?: Espressione; braccia?: boolean; className?: string }) {
  const s = { stroke: LINEA, strokeWidth: 1.8 }
  return (
    <svg className={cx('fa-masc', className)} viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">
      {braccia ? (
        espressione === 'felice' ? (
          <>
            <ellipse cx="9.5" cy="43" rx="3.6" ry="5" fill={CORPO} {...s} transform="rotate(20 9.5 43)" />
            <ellipse cx="55.5" cy="29" rx="3.6" ry="5.4" fill={CORPO} {...s} transform="rotate(-35 55.5 29)" />
          </>
        ) : (
          <>
            <ellipse cx="9.5" cy="43" rx="3.6" ry="5" fill={CORPO} {...s} transform="rotate(20 9.5 43)" />
            <ellipse cx="54.5" cy="43" rx="3.6" ry="5" fill={CORPO} {...s} transform="rotate(-20 54.5 43)" />
          </>
        )
      ) : null}
      <circle cx="32" cy="37" r="24" fill={CORPO} />
      <path d="M9.2 44A24 24 0 0 0 54.8 44Q32 54 9.2 44Z" fill={FONDO} />
      <circle cx="32" cy="37" r="24" fill="none" stroke={LINEA} strokeWidth="2" />
      <ellipse cx="23" cy="24" rx="6" ry="3.4" fill="#fff" opacity=".8" transform="rotate(-28 23 24)" />
      <ellipse cx="18.5" cy="41" rx="4.2" ry="2.5" fill="#FF9EA0" opacity=".85" />
      <ellipse cx="45.5" cy="41" rx="4.2" ry="2.5" fill="#FF9EA0" opacity=".85" />
      {espressione === 'norm' ? (
        <g className="occhi">
          <ellipse cx="24.5" cy="35" rx="2.5" ry="3.1" fill={LINEA} />
          <ellipse cx="39.5" cy="35" rx="2.5" ry="3.1" fill={LINEA} />
        </g>
      ) : espressione === 'pensa' ? (
        <>
          <ellipse cx="26.5" cy="33.5" rx="2.5" ry="3.1" fill={LINEA} />
          <ellipse cx="41.5" cy="33.5" rx="2.5" ry="3.1" fill={LINEA} />
        </>
      ) : (
        <path d={espressione === 'felice' ? 'M21.5 36q3-4.2 6 0M36.5 36q3-4.2 6 0' : 'M21.5 35q3 2.6 6 0M36.5 35q3 2.6 6 0'} fill="none" stroke={LINEA} strokeWidth="2.2" strokeLinecap="round" />
      )}
      {espressione === 'norm' ? <path d="M29.5 40.5q2.5 2.6 5 0" fill="none" stroke={LINEA} strokeWidth="2" strokeLinecap="round" /> : null}
      {espressione === 'felice' ? <path d="M28.6 39.8q3.4 5 6.8 0z" fill="#C2414A" stroke={LINEA} strokeWidth="1.8" strokeLinejoin="round" /> : null}
      {espressione === 'pensa' ? <circle cx="35.5" cy="41.5" r="1.5" fill={LINEA} /> : null}
      {espressione === 'dorme' ? <path d="M30 41.5h4" stroke={LINEA} strokeWidth="2" strokeLinecap="round" /> : null}
      {/* cappello di paglia */}
      <path d="M23 15q0-10 9-10t9 10z" fill="#F0CF7E" stroke={LINEA} strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M23.3 11.4h17.4v3.2H23.3z" fill="#FF7C80" />
      <ellipse cx="32" cy="15" rx="16" ry="3.6" fill="#E8C26A" stroke={LINEA} strokeWidth="1.8" />
      {espressione === 'pensa' ? (
        <>
          <circle cx="51" cy="17" r="2" fill={LINEA} opacity=".45" />
          <circle cx="56.5" cy="10.5" r="2.7" fill={LINEA} opacity=".45" />
        </>
      ) : null}
      {espressione === 'dorme' ? <path d="M48 9h6.5l-6.5 7.5h6.5" fill="none" stroke={LINEA} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" opacity=".55" /> : null}
    </svg>
  )
}
