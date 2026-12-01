import { useId } from 'react'
import { Notice } from '../../components/Notice'
import { Stat } from '../../components/Stat'
import { countText, estimate, sizeLine, timeRangeText } from './estimate'
import { friendlyModelName } from './providers'
import { MAX_NAME_LENGTH, presetById, toConfig, type StartState } from './startState'

const LONG_EXPERIMENT = 200
/** A token is about three quarters of an English word; rounded to a friendly figure. */
const WORDS_PER_TOKEN = 0.75
const ROUND_WORDS_TO = 50
const replyWords = (tokens: number) => Math.max(ROUND_WORDS_TO, Math.round((tokens * WORDS_PER_TOKEN) / ROUND_WORDS_TO) * ROUND_WORDS_TO)
const PROVIDER_WORDS = { ollama: 'on this computer', groq: 'online at Groq' } as const

interface ReviewStepProps {
  state: StartState
  onNameChange: (value: string) => void
}

function pairingsText(modelCount: number): string {
  const pairings = modelCount ** 2
  return modelCount === 1 ? '1 pairing (the AI against itself)' : `${pairings} buyer and seller pairings`
}

function NameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">Name (optional)</label>
      <p id={`${id}-help`} className="field__help">Helps you find it later, for example "Small models, first try".</p>
      <input
        id={id}
        className="field__input"
        type="text"
        maxLength={MAX_NAME_LENGTH}
        autoComplete="off"
        value={value}
        aria-describedby={`${id}-help`}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

export function ReviewStep({ state, onNameChange }: ReviewStepProps) {
  const config = toConfig(state)
  const plan = estimate(config)
  const preset = presetById(state.preset)
  const usesGroq = config.models.some((m) => m.provider === 'groq')
  return (
    <div className="start__body">
      <Stat
        value={countText(plan.negotiations)}
        label="Negotiations"
        isHighlighted
        explanation={`${sizeLine(config.scenarios, config.repeats)}, for each of ${pairingsText(config.models.length)}.`}
      />
      <dl className="review-list">
        <div className="review-list__row">
          <dt>AIs</dt>
          <dd>
            <ul className="review-list__models">
              {state.models.map((m) => (
                <li key={`${m.provider}:${m.model}`} className="text-wrap-anywhere">
                  {friendlyModelName(m.model)}, {PROVIDER_WORDS[m.provider]}
                </li>
              ))}
            </ul>
          </dd>
        </div>
        <div className="review-list__row">
          <dt>Size</dt>
          <dd>{preset.label}</dd>
        </div>
        <div className="review-list__row">
          <dt>Rough time</dt>
          <dd>{timeRangeText(plan.minutesRange)}</dd>
        </div>
        <div className="review-list__row">
          <dt>Replies the AIs will write</dt>
          <dd className="numeric">about {countText(plan.providerCalls)}</dd>
        </div>
        <div className="review-list__row">
          <dt>Options</dt>
          <dd>
            Car set {config.seed}, {config.concurrency} at a time, replies of up to about{' '}
            {countText(replyWords(config.models[0]?.max_output_tokens ?? 0))} words
          </dd>
        </div>
      </dl>
      {usesGroq && (
        <Notice tone="warn">
          Groq's free plan allows a limited number of requests per minute. If Groq asks Handshake to wait, the
          experiment pauses and continues automatically, which may add time beyond this.
        </Notice>
      )}
      {plan.negotiations >= LONG_EXPERIMENT && (
        <Notice>This is a long experiment. You can stop it at any time and keep the negotiations that finished.</Notice>
      )}
      <NameField value={state.name} onChange={onNameChange} />
    </div>
  )
}
