import { AdvancedOptions } from './AdvancedOptions'
import { countText, estimate, sizeLine, timeRangeText } from './estimate'
import { concurrencyForEstimate, PRESETS, type Advanced, type AdvancedField, type ModelChoice, type Preset, type PresetId } from './startState'

interface SizeStepProps {
  models: readonly ModelChoice[]
  preset: PresetId
  advanced: Advanced
  onChoosePreset: (preset: PresetId) => void
  onAdvancedChange: (field: AdvancedField, value: string) => void
}

function planLine(preset: Preset, models: readonly ModelChoice[], concurrency: number): string {
  const plan = estimate({ models, scenarios: preset.scenarios, repeats: preset.repeats, concurrency })
  const count = countText(plan.negotiations)
  return `${count} negotiation${plan.negotiations === 1 ? '' : 's'}, ${timeRangeText(plan.minutesRange)}`
}

export function SizeStep({ models, preset, advanced, onChoosePreset, onAdvancedChange }: SizeStepProps) {
  const concurrency = concurrencyForEstimate(advanced.concurrency)
  return (
    <div className="start__body">
      <p className="start__hint">
        More negotiations give a clearer picture but take longer. You can stop an experiment at any time and keep
        what has finished.
      </p>
      <fieldset className="choice-group">
        <legend className="visually-hidden">Size of the experiment</legend>
        <ul className="select-grid">
          {PRESETS.map((option) => (
            <li key={option.id}>
              <label className="select-card">
                <input
                  type="radio"
                  name="experiment-size"
                  className="select-card__input"
                  checked={preset === option.id}
                  onChange={() => onChoosePreset(option.id)}
                />
                <span className="select-card__text">
                  <span className="select-card__title">{option.label}</span>
                  <span className="select-card__figure numeric">{planLine(option, models, concurrency)}</span>
                  <span className="select-card__meta">
                    {sizeLine(option.scenarios, option.repeats)}. {option.description}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <AdvancedOptions advanced={advanced} onChange={onAdvancedChange} />
    </div>
  )
}
