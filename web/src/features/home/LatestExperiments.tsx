import { Link } from 'react-router-dom'
import type { SweepMeta } from '../../api/types'
import { Badge } from '../../components/Badge'
import { EmptyState } from '../../components/EmptyState'
import { STATUS_BADGES, latestFirst, startedAt, sweepPath, sweepTitle } from '../experiments/sweepLabels'

const SHOWN = 5
export const LATEST_HEADING_ID = 'latest-experiments'

function SweepRow({ sweep }: { sweep: SweepMeta }) {
  const badge = STATUS_BADGES[sweep.status]
  const aiCount = sweep.config.models.length
  return (
    <li className="sweep-row">
      <div className="sweep-row__main">
        <Link to={sweepPath(sweep.id)} className="sweep-row__link text-wrap-anywhere">{sweepTitle(sweep)}</Link>
        <span className="sweep-row__meta numeric">
          Started {startedAt(sweep.created_at)}, {sweep.planned} negotiations, {aiCount} AI{aiCount === 1 ? '' : 's'}
        </span>
      </div>
      <Badge variant={badge.variant}>{badge.label}</Badge>
    </li>
  )
}

export function LatestExperiments({ sweeps }: { sweeps: readonly SweepMeta[] }) {
  if (sweeps.length === 0) {
    return (
      <EmptyState
        headingLevel="h3"
        title="No experiments yet"
        description="When you start one, it shows up here with its progress and, once it ends, its results."
      />
    )
  }
  return (
    <>
      <ul className="sweep-list" aria-labelledby={LATEST_HEADING_ID}>
        {latestFirst(sweeps, SHOWN).map((sweep) => <SweepRow key={sweep.id} sweep={sweep} />)}
      </ul>
      {sweeps.length > SHOWN && <Link to="/experiments">See all {sweeps.length} experiments</Link>}
    </>
  )
}
