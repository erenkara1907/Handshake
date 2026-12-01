import { useId, type ReactNode } from 'react'
import './ProgressBar.css'

interface ProgressBarProps {
  value: number
  max: number
  /** Visible sentence, e.g. "Negotiation 7 of 12". Also the accessible name. */
  label: string
  /** Optional secondary line, e.g. "about 4 minutes left". */
  detail?: ReactNode
  /** Announce the sentence politely when it changes. */
  isLive?: boolean
}

function clamp(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) return 0
  return Math.min(Math.max(value, 0), max)
}

export function ProgressBar({ value, max, label, detail, isLive = false }: ProgressBarProps) {
  const labelId = useId()
  const safeMax = Number.isFinite(max) && max > 0 ? max : 0
  const now = clamp(value, safeMax)
  const fraction = safeMax === 0 ? 0 : now / safeMax
  return (
    <div className="progress">
      <div className="progress__head">
        <span id={labelId} className="progress__label numeric" aria-live={isLive ? 'polite' : undefined}>{label}</span>
        {detail && <span className="progress__detail">{detail}</span>}
      </div>
      <div
        className="progress__track"
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={now}
      >
        <div className="progress__fill" style={{ transform: `scaleX(${fraction})` }} />
      </div>
    </div>
  )
}
