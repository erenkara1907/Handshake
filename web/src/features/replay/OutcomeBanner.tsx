import { useId } from 'react'
import type { RunRecord } from '../../api/types'
import { Icon } from '../../components/Icon'
import { OUTCOME_ICON, OUTCOME_LABEL } from '../results/resultsText'
import { outcomeSentence } from './story'

/** How the negotiation ended: icon, words and tone together, never colour alone. */
export function OutcomeBanner({ record }: { record: RunRecord }) {
  const headingId = useId()
  const { outcome } = record.verdict
  return (
    <section className={`outcome-banner outcome-banner--${outcome}`} aria-labelledby={headingId}>
      <Icon name={OUTCOME_ICON[outcome]} size="md" className="outcome-banner__icon" />
      <div className="outcome-banner__body">
        <h3 id={headingId} className="outcome-banner__title">{OUTCOME_LABEL[outcome]}</h3>
        <p className="outcome-banner__text text-wrap-anywhere">{outcomeSentence(record)}</p>
      </div>
    </section>
  )
}
