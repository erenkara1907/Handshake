import { Link } from 'react-router-dom'
import { api } from '../api/client'
import { buttonClass } from '../components/buttonClass'
import { Card } from '../components/Card'
import { ErrorState } from '../components/ErrorState'
import { Spinner } from '../components/Spinner'
import { ActiveSweep } from '../features/home/ActiveSweep'
import { LATEST_HEADING_ID, LatestExperiments } from '../features/home/LatestExperiments'
import { useResource } from '../lib/useResource'
import { usePageTitle } from './usePageTitle'
import './pages.css'

const STEPS = [
  { title: 'Pick the AIs', text: 'Choose one model to play both sides, or several to see how they differ.' },
  { title: 'Choose how many', text: 'A quick try takes a few minutes. More negotiations give a clearer picture.' },
  { title: 'Watch, then read', text: 'Follow each offer live, then read what happened in plain words.' },
] as const

const loadHome = async () => {
  const [status, sweeps] = await Promise.all([api.status(), api.listSweeps()])
  return { activeId: status.active_sweep_id, sweeps }
}

function StartCard({ isSecondary }: { isSecondary: boolean }) {
  return (
    <Card title="Run your own experiment" className="home-start">
      <ol className="steps">
        {STEPS.map((step) => (
          <li key={step.title} className="steps__item">
            <span className="steps__title">{step.title}</span>
            <span className="steps__text">{step.text}</span>
          </li>
        ))}
      </ol>
      <div>
        <Link to="/new" className={buttonClass(isSecondary ? 'secondary' : 'primary')}>Start an experiment</Link>
      </div>
    </Card>
  )
}

export function Home() {
  usePageTitle('Home')
  const { resource, reload } = useResource(loadHome)
  const activeId = resource.status === 'ready' ? resource.data.activeId : null
  return (
    <div className="page">
      <header className="page__header">
        <h1 className="home-hero__title">Watch two AIs haggle over a used car</h1>
        <p className="page__lead">
          A buyer and a seller, each played by an AI, bargain over the price. Each side has a secret limit.
          Handshake shows whether they closed a deal, who gave ground, and what they gave away.
        </p>
      </header>
      <div className="home-grid">
        {activeId && <ActiveSweep id={activeId} />}
        <StartCard isSecondary={activeId !== null} />
      </div>
      <section className="page__section" aria-labelledby={LATEST_HEADING_ID}>
        <h2 id={LATEST_HEADING_ID}>Latest experiments</h2>
        {resource.status === 'loading' && <Spinner label="Loading experiments" />}
        {resource.status === 'error' && (
          <ErrorState headingLevel="h3" title="Experiments did not load" message={resource.message} onRetry={reload} />
        )}
        {resource.status === 'ready' && <LatestExperiments sweeps={resource.data.sweeps} />}
      </section>
    </div>
  )
}
