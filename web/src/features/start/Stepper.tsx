import { cx } from '../../components/cx'
import { Icon } from '../../components/Icon'
import { STEP_ORDER, STEP_SHORT, type StepId } from './startState'
import './stepper.css'

/** Where the person is in the flow. Not interactive: Back and Continue move between steps. */
export function Stepper({ current }: { current: StepId }) {
  const currentIndex = STEP_ORDER.indexOf(current)
  return (
    <ol className="stepper" aria-label="Steps">
      {STEP_ORDER.map((id, index) => {
        const isDone = index < currentIndex
        const isCurrent = index === currentIndex
        return (
          <li
            key={id}
            className={cx('stepper__item', isDone && 'stepper__item--done', isCurrent && 'stepper__item--current')}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <span className="stepper__number numeric" aria-hidden="true">
              {isDone ? <Icon name="check" /> : index + 1}
            </span>
            <span className="stepper__label">{STEP_SHORT[id]}</span>
            {isDone && <span className="visually-hidden"> (done)</span>}
          </li>
        )
      })}
    </ol>
  )
}
