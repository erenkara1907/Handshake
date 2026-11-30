import { useId } from 'react'
import { Link } from 'react-router-dom'
import { CodeText } from '../../components/CodeText'
import { cx } from '../../components/cx'
import { Icon } from '../../components/Icon'
import { friendlyModelName, modelParts, type ProviderGroup } from './providers'
import { isChosen, MAX_MODELS, type ModelChoice } from './startState'

interface ModelStepProps {
  groups: readonly ProviderGroup[]
  chosen: readonly ModelChoice[]
  onToggle: (choice: ModelChoice) => void
}

function selectionHint(count: number): string {
  if (count === 0) return `Choose one AI to play both sides, or up to ${MAX_MODELS} to compare them.`
  if (count === 1) return '1 AI chosen. It will play both the buyer and the seller.'
  if (count >= MAX_MODELS) return `${count} AIs chosen, the most one experiment can compare.`
  return `${count} AIs chosen. Each one bargains with every chosen AI, itself included, as buyer and as seller.`
}

interface ModelCardProps {
  choice: ModelChoice
  cardLine: string
  isSelected: boolean
  isDisabled: boolean
  onToggle: (choice: ModelChoice) => void
}

function ModelCard({ choice, cardLine, isSelected, isDisabled, onToggle }: ModelCardProps) {
  const { maker } = modelParts(choice.model)
  return (
    <label className={cx('select-card', isDisabled && 'select-card--disabled')}>
      <input
        type="checkbox"
        className="select-card__input"
        checked={isSelected}
        disabled={isDisabled}
        onChange={() => onToggle(choice)}
      />
      <span className="select-card__text">
        <span className="select-card__title text-wrap-anywhere">{friendlyModelName(choice.model)}</span>
        <span className="select-card__meta text-wrap-anywhere">
          {maker ? `Made by ${maker}. ${cardLine}` : cardLine}
        </span>
        <span className="select-card__id text-wrap-anywhere">{choice.model}</span>
      </span>
    </label>
  )
}

interface ProviderFieldsetProps extends Omit<ModelStepProps, 'groups'> {
  group: ProviderGroup
}

function ProviderFieldset({ group, chosen, onToggle }: ProviderFieldsetProps) {
  const descriptionId = useId()
  const isFull = chosen.length >= MAX_MODELS
  return (
    <fieldset
      className={cx('provider', group.unavailable !== null && 'provider--unavailable')}
      aria-describedby={descriptionId}
    >
      <legend className="provider__title">{group.title}</legend>
      <p id={descriptionId} className="provider__text">{group.description}</p>
      {group.unavailable !== null ? (
        <p className="provider__reason">
          <Icon name="warn" className="provider__reason-icon" />
          <span>
            <CodeText text={group.unavailable} /> <Link to="/settings">Open settings</Link>
          </span>
        </p>
      ) : (
        <ul className="select-grid">
          {group.models.map((model) => {
            const choice = { provider: group.provider, model }
            const isSelected = isChosen(chosen, choice)
            return (
              <li key={model}>
                <ModelCard
                  choice={choice}
                  cardLine={group.cardLine}
                  isSelected={isSelected}
                  isDisabled={isFull && !isSelected}
                  onToggle={onToggle}
                />
              </li>
            )
          })}
        </ul>
      )}
    </fieldset>
  )
}

export function ModelStep({ groups, chosen, onToggle }: ModelStepProps) {
  return (
    <div className="start__body">
      <p className="start__hint" aria-live="polite">{selectionHint(chosen.length)}</p>
      {groups.map((group) => (
        <ProviderFieldset key={group.provider} group={group} chosen={chosen} onToggle={onToggle} />
      ))}
    </div>
  )
}
