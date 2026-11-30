import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import type { SweepMeta } from '../../api/types'
import { Badge } from '../../components/Badge'
import { useResource } from '../../lib/useResource'
import { progressSentence } from './progressText'
import { STATUS_BADGES, startedAt, sweepPath, sweepTitle } from './sweepLabels'

/** The one running experiment shows how far it is; the sentence falls back to its size if that cannot load. */
function RunningCount({ sweep }: { sweep: SweepMeta }) {
  const load = useCallback(() => api.sweep(sweep.id), [sweep.id])
  const { resource } = useResource(load)
  if (resource.status !== 'ready') return <>{sweep.planned} negotiations</>
  return <>{progressSentence(resource.data.progress, resource.data.status)}</>
}

export function ExperimentRow({ sweep }: { sweep: SweepMeta }) {
  const badge = STATUS_BADGES[sweep.status]
  const aiCount = sweep.config.models.length
  return (
    <li className="sweep-row">
      <div className="sweep-row__main">
        <Link to={sweepPath(sweep.id)} className="sweep-row__link text-wrap-anywhere">{sweepTitle(sweep)}</Link>
        <span className="sweep-row__meta numeric">
          Started {startedAt(sweep.created_at)}
          {', '}
          {sweep.status === 'running' ? <RunningCount sweep={sweep} /> : <>{sweep.planned} negotiations</>}
          {', '}
          {aiCount} AI{aiCount === 1 ? '' : 's'}
        </span>
      </div>
      <Badge variant={badge.variant}>{badge.label}</Badge>
    </li>
  )
}
