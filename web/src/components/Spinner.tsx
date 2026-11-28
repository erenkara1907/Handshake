import { cx } from './cx'
import './Spinner.css'

interface SpinnerProps {
  /** Plain words for what is loading, e.g. "Loading experiments". */
  label?: string
  /** Hide the words visually (they stay available to screen readers). */
  isLabelHidden?: boolean
}

export function Spinner({ label = 'Loading', isLabelHidden = false }: SpinnerProps) {
  return (
    <span className="spinner" role="status">
      <svg className="spinner__ring" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <circle className="spinner__track" cx="12" cy="12" r="9" />
        <circle className="spinner__arc" cx="12" cy="12" r="9" />
      </svg>
      <span className={cx(isLabelHidden ? 'visually-hidden' : 'spinner__label')}>{label}</span>
    </span>
  )
}
