import type { ReactNode } from 'react'
import { cx } from './cx'
import './Stat.css'

interface StatProps {
  /** Already formatted, e.g. "9 of 12" or "14,200 EUR". */
  value: string
  label: string
  /** One plain sentence saying what the number means. */
  explanation?: ReactNode
  /** Marks the one number on the screen that matters most. */
  isHighlighted?: boolean
}

export function Stat({ value, label, explanation, isHighlighted = false }: StatProps) {
  return (
    <div className="stat">
      <p className="stat__label">{label}</p>
      <p className={cx('stat__value', 'numeric', isHighlighted && 'stat__value--marked')}>{value}</p>
      {explanation && <p className="stat__explanation">{explanation}</p>}
    </div>
  )
}
