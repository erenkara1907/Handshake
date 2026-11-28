import { Link, useParams } from 'react-router-dom'
import { buttonClass } from '../components/buttonClass'
import { EmptyState } from '../components/EmptyState'
import { PlaceholderPage } from './PlaceholderPage'

export function NewExperimentPage() {
  return (
    <PlaceholderPage
      title="New experiment"
      lead="Pick the AIs, choose how many negotiations to run, check the plan, then start."
    />
  )
}

export function ExperimentsPage() {
  return (
    <PlaceholderPage title="Experiments" lead="Every experiment you have started, newest first.">
      <EmptyState
        title="No experiments yet"
        description="Start one to watch two AIs bargain over a used car."
        action={<Link to="/new" className={buttonClass('primary')}>Start an experiment</Link>}
      />
    </PlaceholderPage>
  )
}

export function ExperimentPage() {
  const { id = '' } = useParams()
  return <PlaceholderPage title={`Experiment ${id}`} lead="Progress while it runs, then the results in plain words." />
}

export function ReplayPage() {
  const { runId = '' } = useParams()
  return (
    <PlaceholderPage
      title="Negotiation replay"
      lead={<>Step through negotiation <span className="text-wrap-anywhere">{runId}</span> offer by offer.</>}
    />
  )
}

export function SettingsPage() {
  return (
    <PlaceholderPage
      title="Settings"
      lead="Check that Handshake can reach the AI providers, and how to fix it when it cannot."
    />
  )
}

export function NotFoundPage() {
  return (
    <PlaceholderPage title="This page does not exist" lead="The link may be old, or the address has a typo.">
      <div className="page__actions">
        <Link to="/" className={buttonClass('secondary')}>Go to the home page</Link>
      </div>
    </PlaceholderPage>
  )
}
