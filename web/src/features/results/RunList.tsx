import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Outcome, RunListItem } from '../../api/types'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { Icon, type IconName } from '../../components/Icon'
import { flagNotes, matches, NO_FILTERS, pairingText, runSentence, type Filters } from './resultsText'
import { RunFilters } from './RunFilters'

const OUTCOME_ICON: Record<Outcome, IconName> = {
  deal: 'check',
  invalid_deal: 'warn',
  no_deal: 'cross',
  max_rounds: 'dash',
  protocol_error: 'error',
}

function RunRow({ sweepId, item, showTry }: { sweepId: string; item: RunListItem; showTry: boolean }) {
  const flags = flagNotes(item)
  const meta = showTry ? `${pairingText(item)}, try ${item.repeat + 1}` : pairingText(item)
  return (
    <li className={`run-row run-row--${item.outcome}`}>
      <Icon name={OUTCOME_ICON[item.outcome]} size="md" className="run-row__icon" />
      <div className="run-row__body">
        <Link
          className="run-row__link text-wrap-anywhere"
          to={`/experiments/${encodeURIComponent(sweepId)}/runs/${encodeURIComponent(item.run_id)}`}
        >
          {runSentence(item)}
        </Link>
        <p className="run-row__meta text-wrap-anywhere">{meta}</p>
        {flags.length > 0 && <p className="run-row__meta">{flags.join('. ')}.</p>}
        {item.outcome !== 'deal' && item.reason !== '' && (
          <p className="run-row__meta text-wrap-anywhere">Referee's note: {item.reason}</p>
        )}
      </div>
    </li>
  )
}

export function RunList({ sweepId, runs }: { sweepId: string; runs: readonly RunListItem[] }) {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const shown = runs.filter((item) => matches(item, filters))
  const showTry = runs.some((item) => item.repeat > 0)
  return (
    <Card title="Every negotiation" headingLevel="h3" className="run-list">
      <p className="run-list__intro">Open any negotiation to replay it turn by turn.</p>
      <RunFilters runs={runs} filters={filters} onChange={setFilters} />
      <p className="run-list__count numeric" role="status">
        Showing {shown.length} of {runs.length} negotiation{runs.length === 1 ? '' : 's'}
      </p>
      {shown.length === 0 ? (
        <div className="run-list__none">
          <p>No negotiation matches these filters.</p>
          <Button variant="quiet" size="sm" onClick={() => setFilters(NO_FILTERS)}>Clear filters</Button>
        </div>
      ) : (
        <ul className="run-list__rows">
          {shown.map((item) => <RunRow key={item.run_id} sweepId={sweepId} item={item} showTry={showTry} />)}
        </ul>
      )}
    </Card>
  )
}
