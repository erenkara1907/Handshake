import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { buttonClass } from '../components/buttonClass'
import { EmptyState } from '../components/EmptyState'
import { ErrorState } from '../components/ErrorState'
import { Notice } from '../components/Notice'
import { Spinner } from '../components/Spinner'
import { isDemo } from '../demo/mode'
import { providerGroups } from '../features/start/providers'
import { StartFlow } from '../features/start/StartFlow'
import { useResource } from '../lib/useResource'
import { usePageTitle } from './usePageTitle'
import './pages.css'

const loadCatalog = async () => {
  const [status, catalog] = await Promise.all([api.status(), api.models()])
  return providerGroups(status, catalog)
}

function CatalogBody() {
  const { resource, reload } = useResource(loadCatalog)
  if (resource.status === 'loading') return <Spinner label="Looking for the AIs you can use" />
  if (resource.status === 'error') {
    return <ErrorState title="The list of AIs did not load" message={resource.message} onRetry={reload} />
  }
  const groups = resource.data
  if (groups.every((group) => group.unavailable !== null)) {
    return (
      <EmptyState
        title="No AI is ready yet"
        description="Handshake needs Ollama running on this computer, or a Groq API key. Settings shows what is missing and how to fix it."
        action={<Link to="/settings" className={buttonClass('primary')}>Open settings</Link>}
      />
    )
  }
  return <StartFlow groups={groups} />
}

export function NewExperiment() {
  usePageTitle('New experiment')
  return (
    <div className="page">
      <header className="page__header">
        <h1>New experiment</h1>
        <p className="page__lead">Pick the AIs, choose how many negotiations to run, check the plan, then start.</p>
      </header>
      {isDemo() && (
        <Notice title="Demo">
          This demo cannot start experiments. You can walk through the steps; to run one, install Handshake on your
          computer.
        </Notice>
      )}
      <CatalogBody />
    </div>
  )
}
