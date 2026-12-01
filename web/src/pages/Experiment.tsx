import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge } from '../components/Badge'
import { buttonClass } from '../components/buttonClass'
import { EmptyState } from '../components/EmptyState'
import { ErrorState } from '../components/ErrorState'
import { Notice } from '../components/Notice'
import { Spinner } from '../components/Spinner'
import { STATUS_BADGES, startedAt, sweepTitle } from '../features/experiments/sweepLabels'
import { FinishedActivity } from '../features/live/FinishedActivity'
import { LiveProgress } from '../features/live/LiveProgress'
import { ManageExperiment } from '../features/live/ManageExperiment'
import { useSweep } from '../features/live/useSweep'
import { hasResults } from '../features/results/hasResults'
import { Results } from '../features/results/Results'
import { usePageTitle } from './usePageTitle'
import './pages.css'
import '../features/live/live.css'

const HEADINGS = { loading: 'Experiment', notFound: 'Experiment not found', error: 'Experiment' } as const

function EndedBanner({ status }: { status: 'stopped' | 'interrupted' }) {
  if (status === 'interrupted') {
    return <Notice tone="warn">The server stopped while this was running. Resume to continue.</Notice>
  }
  return <Notice>This experiment was stopped before it finished. Resume to continue.</Notice>
}

export function Experiment() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { detail, error, loading, isStalled, refresh, applyStatus } = useSweep(id)
  const heading = detail
    ? sweepTitle(detail)
    : error?.isNotFound
      ? HEADINGS.notFound
      : HEADINGS.loading
  usePageTitle(heading)
  const badge = detail ? STATUS_BADGES[detail.status] : null

  return (
    <div className="page">
      <header className="page__header">
        <h1 className="text-wrap-anywhere">{heading}</h1>
        {detail && badge && (
          <div className="experiment__badges">
            <Badge variant={badge.variant}>{badge.label}</Badge>
            <span className="page__meta numeric">
              Started {startedAt(detail.created_at)}, {detail.planned} negotiations, {detail.config.models.length} AI
              {detail.config.models.length === 1 ? '' : 's'}
            </span>
          </div>
        )}
      </header>
      {loading && <Spinner label="Loading experiment" />}
      {error?.isNotFound && (
        <EmptyState
          title="This experiment does not exist"
          description="It may have been deleted, or the link has a typo."
          action={<Link to="/experiments" className={buttonClass('secondary')}>See all experiments</Link>}
        />
      )}
      {error && !error.isNotFound && (
        <ErrorState title="This experiment did not load" message={error.message} onRetry={refresh} />
      )}
      {detail && (
        <>
          {(detail.status === 'stopped' || detail.status === 'interrupted') && <EndedBanner status={detail.status} />}
          {detail.status !== 'completed' && (
            <LiveProgress detail={detail} isStalled={isStalled} onStatus={applyStatus} onResumed={refresh} />
          )}
          {hasResults(detail) && (
            // A new key per finished count loads the results again after a resume.
            <Results key={detail.progress.done} sweepId={detail.id} failed={detail.progress.failed} />
          )}
          {detail.status === 'completed' && <FinishedActivity notices={detail.notices} />}
          {detail.status !== 'running' && (
            <ManageExperiment sweepId={detail.id} onDeleted={() => navigate('/experiments')} />
          )}
        </>
      )}
    </div>
  )
}
