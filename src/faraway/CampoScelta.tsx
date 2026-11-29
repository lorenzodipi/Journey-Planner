// Scelta da un elenco breve, con l'elenco vero del sistema (<select>): come CampoPaese, ma con le voci date da chi la usa.
import { useId } from 'react'

interface Voce {
  value: string
  label: string
}

export function CampoScelta({ label, value, onChange, options, hint }: { label: string; value: string; onChange: (valore: string) => void; options: readonly Voce[]; hint?: string }) {
  const id = useId()
  return (
    <div className="fa-fld">
      <label htmlFor={id}>{label}</label>
      <span className="fa-in">
        <select id={id} value={value} onChange={(e) => onChange(e.currentTarget.value)} aria-describedby={hint ? `${id}-h` : undefined}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </span>
      {hint ? (
        <span id={`${id}-h`} className="fa-help">
          {hint}
        </span>
      ) : null}
    </div>
  )
}
