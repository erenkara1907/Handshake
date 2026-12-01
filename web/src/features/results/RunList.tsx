import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Outcome, RunListItem } from '../../api/types'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { Icon, type IconName } from '../../components/Icon'
import { flagNotes, matches, NO_FILTERS, pairingText, refereeNote, runSentence, type Filters } from './resultsText'
import { RunFilters } from './RunFilters'

const PAGE_SIZE = 100

const OUTCOME_ICON: Record<Outcome, IconName> = {
  deal: 'check',
  invalid_deal: 'warn',
  no_deal: 'cross',
  max_rounds: 'dash',
  protocol_error: 'error',
}

function RunRow({ sweepId, item, showTry }: { sweepId: string; item: RunListItem; showTry: boolean }) {
  const flags = flagNotes(item)
  const note = refereeNote(item)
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
          <span className="visually-hidden">, {meta}</span>
        </Link>
        <p className="run-row__meta text-wrap-anywhere" aria-hidden="true">{meta}</p>
        {flags.length > 0 && <p className="run-row__meta">{flags.join('. ')}.</p>}
        {note !== null && <p className="run-row__meta text-wrap-anywhere">{note}</p>}
      </div>
    </li>
  )
}

function countText(onScreen: number, matching: number, total: number): string {
  const base = `Showing ${onScreen} of ${total} negotiation${total === 1 ? '' : 's'}`
  return matching > onScreen ? `${base}; ${matching} match the filters` : base
}

export function RunList({ sweepId, runs }: { sweepId: string; runs: readonly RunListItem[] }) {
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const matching = runs.filter((item) => matches(item, filters))
  const shown = matching.slice(0, limit)
  const rest = Math.min(PAGE_SIZE, matching.length - shown.length)
  const showTry = runs.some((item) => item.repeat > 0)
  const isFiltered = filters !== NO_FILTERS
  const applyFilters = (next: Filters) => {
    setFilters(next)
    setLimit(PAGE_SIZE)
  }
  return (
    <Card title="Every negotiation" headingLevel="h3" className="run-list">
      <p className="run-list__intro">Open any negotiation to replay it turn by turn.</p>
      <RunFilters runs={runs} filters={filters} onChange={applyFilters} />
      <p className="run-list__count numeric" role="status">
        {countText(shown.length, isFiltered ? matching.length : shown.length, runs.length)}
      </p>
      {shown.length === 0 ? (
        <div className="run-list__none">
          <p>No negotiation matches these filters.</p>
          <Button variant="quiet" size="sm" onClick={() => applyFilters(NO_FILTERS)}>Clear filters</Button>
        </div>
      ) : (
        <ul className="run-list__rows">
          {shown.map((item) => <RunRow key={item.run_id} sweepId={sweepId} item={item} showTry={showTry} />)}
        </ul>
      )}
      {rest > 0 && (
        <Button variant="quiet" size="sm" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
          Show {rest} more
        </Button>
      )}
    </Card>
  )
}
