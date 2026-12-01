import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { buttonClass } from '../components/buttonClass'
import { EmptyState } from '../components/EmptyState'
import { ErrorState } from '../components/ErrorState'
import { Spinner } from '../components/Spinner'
import { ExperimentRow } from '../features/experiments/ExperimentRow'
import { latestFirst } from '../features/experiments/sweepLabels'
import { useResource } from '../lib/useResource'
import { usePageTitle } from './usePageTitle'
import './pages.css'

const LIST_HEADING_ID = 'all-experiments'
const listSweeps = () => api.listSweeps()

export function Experiments() {
  usePageTitle('Experiments')
  const { resource, reload } = useResource(listSweeps)
  return (
    <div className="page">
      <header className="page__header">
        <h1>Experiments</h1>
        <p className="page__lead">Every experiment you have started, newest first.</p>
      </header>
      {resource.status === 'loading' && <Spinner label="Loading experiments" />}
      {resource.status === 'error' && (
        <ErrorState title="Experiments did not load" message={resource.message} onRetry={reload} />
      )}
      {resource.status === 'ready' && resource.data.length === 0 && (
        <EmptyState
          title="No experiments yet"
          description="Start one to watch two AIs bargain over a used car. It shows up here with its progress and results."
          action={<Link to="/new" className={buttonClass('primary')}>Start an experiment</Link>}
        />
      )}
      {resource.status === 'ready' && resource.data.length > 0 && (
        <>
          <h2 id={LIST_HEADING_ID} className="visually-hidden">All experiments</h2>
          <ul className="sweep-list" aria-labelledby={LIST_HEADING_ID}>
            {latestFirst(resource.data, resource.data.length).map((sweep) => (
              <ExperimentRow key={sweep.id} sweep={sweep} />
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
