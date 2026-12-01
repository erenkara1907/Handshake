import { useId } from 'react'
import { Icon } from '../../components/Icon'
import { ADVANCED_LIMITS, advancedError, type Advanced, type AdvancedField } from './startState'

interface FieldCopy {
  label: string
  help: string
}

const COPY: Record<AdvancedField, FieldCopy> = {
  seed: {
    label: 'Car set number',
    help: 'The same number always gives the same cars and secret limits, so you can repeat an experiment exactly.',
  },
  concurrency: {
    label: 'Negotiations at the same time',
    help: `From ${ADVANCED_LIMITS.concurrency.min} to ${ADVANCED_LIMITS.concurrency.max}. More can finish sooner, but Groq's free plan may ask Handshake to wait.`,
  },
  maxOutputTokens: {
    label: 'Longest reply per AI',
    help: `In tokens (roughly words), from ${ADVANCED_LIMITS.maxOutputTokens.min} to ${ADVANCED_LIMITS.maxOutputTokens.max}. 400 is plenty for an offer; AIs that think out loud may need more.`,
  },
}

const FIELDS: readonly AdvancedField[] = ['seed', 'concurrency', 'maxOutputTokens']

interface NumberFieldProps {
  field: AdvancedField
  value: string
  onChange: (field: AdvancedField, value: string) => void
}

function NumberField({ field, value, onChange }: NumberFieldProps) {
  const id = useId()
  const error = advancedError(field, value)
  const { label, help } = COPY[field]
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">{label}</label>
      <p id={`${id}-help`} className="field__help">{help}</p>
      <input
        id={id}
        className="field__input field__input--number numeric"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={value}
        aria-invalid={error !== null || undefined}
        aria-describedby={error ? `${id}-help ${id}-error` : `${id}-help`}
        onChange={(event) => onChange(field, event.target.value)}
      />
      {error && (
        <p id={`${id}-error`} className="field__error">{error}</p>
      )}
    </div>
  )
}

interface AdvancedOptionsProps {
  advanced: Advanced
  onChange: (field: AdvancedField, value: string) => void
}

export function AdvancedOptions({ advanced, onChange }: AdvancedOptionsProps) {
  return (
    <details className="advanced">
      <summary className="advanced__summary">
        <Icon name="chevron" className="advanced__chevron" />
        <span>More options</span>
      </summary>
      <div className="advanced__body">
        <p className="advanced__intro">The defaults suit most experiments.</p>
        {FIELDS.map((field) => (
          <NumberField key={field} field={field} value={advanced[field]} onChange={onChange} />
        ))}
      </div>
    </details>
  )
}
