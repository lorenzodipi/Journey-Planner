// Mascotte dell'assistente: Rondò, il logo di Faraway che prende vita. L'anello di pallini (dal blu al viola, anello
// corallo in cima) con corde e cestino, e la faccia grande in un tondo al centro che si sovrappone a ogni pallino per
// circa un terzo, così i pallini fanno da criniera: i sette cerchi del logo stanno sullo stesso giro (raggio 28.8
// attorno a 64,46 nel disegno da 128), la faccia ha raggio 24.6 (28.8 - 12.24 + un terzo del diametro dei pallini).
// I colori del personaggio sono quelli del logo; in scuro corde e cestino diventano azzurri, come nel logo scuro
// (`--masc-corda` in faraway.css). Mock e regole: docs/linee-guida/01-prodotto.md, «Assistente».
import { cx } from './cx'

export type Espressione = 'norm' | 'felice' | 'pensa' | 'dorme'

const NOTTE = '#064775'
const CORDA = 'var(--masc-corda, #064775)'
const PALLINI: [number, number, string][] = [
  [86.51, 28.04, '#0084D2'],
  [92.08, 52.41, '#0A7BDA'],
  [76.5, 71.95, '#4A72DE'],
  [51.5, 71.95, '#6A69DB'],
  [35.92, 52.41, '#8460D2'],
  [41.49, 28.04, '#9B56C2'],
]
/** Centro della faccia nel disegno da 64 e scala di occhi e bocca, in proporzione al tondo. */
const CX = 32
const CY = 24.26
const S = 1.36

/** Disegno della mascotte (decorativo: chi la usa dà il nome al pulsante). */
export function Mascotte({ espressione = 'norm', className }: { espressione?: Espressione; className?: string }) {
  const tondo = { strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg className={cx('fa-masc', className)} viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true" focusable="false">
      {/* il logo: corde, cestino, anello corallo, sei pallini e il tondo della faccia, nel disegno da 128 */}
      <g transform="translate(-3.84 -1.5) scale(.56)">
        <path d="M51.5 83.9L55.6 100M76.5 83.9L72.4 100" stroke={CORDA} strokeWidth="2.4" strokeLinecap="round" />
        <rect x="53" y="100" width="22" height="15" rx="4.5" fill={CORDA} />
        <path
          d="M51.76 17.2a12.24 12.24 0 1 0 24.48 0a12.24 12.24 0 1 0 -24.48 0ZM60.08 17.2a3.92 3.92 0 1 0 7.83 0a3.92 3.92 0 1 0 -7.83 0Z"
          fill="#F04C55"
          fillRule="evenodd"
          stroke={NOTTE}
          strokeWidth="2.4"
        />
        {PALLINI.map(([x, y, c]) => (
          <circle key={c} cx={x} cy={y} r="12.24" fill={c} stroke={NOTTE} strokeWidth="2.4" />
        ))}
        <circle cx="64" cy="46" r="24.6" fill="#FFF8F2" stroke={NOTTE} strokeWidth="2.4" />
      </g>
      {/* occhi, guance e bocca, scalati attorno al centro del tondo */}
      <g transform={`translate(${CX} ${CY}) scale(${S}) translate(${-CX} ${-CY})`}>
        <ellipse cx="25.4" cy="27.36" rx="1.9" ry="1.2" fill="#FF9EA0" opacity=".85" />
        <ellipse cx="38.6" cy="27.36" rx="1.9" ry="1.2" fill="#FF9EA0" opacity=".85" />
        {espressione === 'norm' ? (
          <g className="occhi">
            <ellipse cx="28.1" cy="23.36" rx="2.4" ry="3" fill={NOTTE} />
            <ellipse cx="35.9" cy="23.36" rx="2.4" ry="3" fill={NOTTE} />
            <circle cx="28.9" cy="22.26" r=".9" fill="#fff" />
            <circle cx="36.7" cy="22.26" r=".9" fill="#fff" />
          </g>
        ) : espressione === 'pensa' ? (
          <>
            <ellipse cx="30.1" cy="21.86" rx="2.4" ry="3" fill={NOTTE} />
            <ellipse cx="37.9" cy="21.86" rx="2.4" ry="3" fill={NOTTE} />
            <circle cx="30.9" cy="20.76" r=".9" fill="#fff" />
            <circle cx="38.7" cy="20.76" r=".9" fill="#fff" />
          </>
        ) : (
          <path
            d={espressione === 'felice' ? 'M25.1 24.36q3-4.2 6 0M32.9 24.36q3-4.2 6 0' : 'M25.1 23.36q3 2.6 6 0M32.9 23.36q3 2.6 6 0'}
            fill="none"
            stroke={NOTTE}
            strokeWidth="2.2"
            {...tondo}
          />
        )}
        {espressione === 'norm' ? <path d="M29.5 27.86q2.5 2.6 5 0" fill="none" stroke={NOTTE} strokeWidth="1.9" {...tondo} /> : null}
        {espressione === 'felice' ? <path d="M28.6 27.26q3.4 5 6.8 0z" fill="#C2414A" stroke={NOTTE} strokeWidth="1.7" strokeLinejoin="round" /> : null}
        {espressione === 'pensa' ? <circle cx="35.5" cy="29.06" r="1.5" fill={NOTTE} /> : null}
        {espressione === 'dorme' ? <path d="M30 28.86h4" stroke={NOTTE} strokeWidth="2" strokeLinecap="round" /> : null}
      </g>
      {espressione === 'pensa' ? (
        <>
          <circle cx="53" cy="5" r="1.3" fill={CORDA} opacity=".6" />
          <circle cx="58" cy="1.8" r="1.8" fill={CORDA} opacity=".6" />
        </>
      ) : null}
      {espressione === 'dorme' ? <path d="M50 1.4h4.3l-4.3 5h4.3" fill="none" stroke={CORDA} strokeWidth="1.25" {...tondo} opacity=".6" /> : null}
    </svg>
  )
}
