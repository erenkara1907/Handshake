import { useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api/client'
import type { RunRecord } from '../api/types'
import { buttonClass } from '../components/buttonClass'
import { EmptyState } from '../components/EmptyState'
import { ErrorState } from '../components/ErrorState'
import { Spinner } from '../components/Spinner'
import { Conversation } from '../features/replay/Conversation'
import { OutcomeBanner } from '../features/replay/OutcomeBanner'
import { PriceChart } from '../features/replay/PriceChart'
import { ReplayControls } from '../features/replay/ReplayControls'
import { announceStep } from '../features/replay/story'
import { useReplay } from '../features/replay/useReplay'
import { useReplayKeys } from '../features/replay/useReplayKeys'
import { friendlyModelName } from '../lib/explain'
import { money } from '../lib/format'
import { useResource, type Resource } from '../lib/useResource'
import { usePageTitle } from './usePageTitle'
import './pages.css'
import '../features/results/results-chart.css'
import '../features/replay/replay.css'
import '../features/replay/replay-chat.css'
import '../features/replay/replay-chart.css'

function ReplayView({ record }: { record: RunRecord }) {
  const replay = useReplay(record)
  useReplayKeys(replay)
  const isRevealed = replay.step === replay.last
  return (
    <div className="replay">
      <div className="replay__panel">
        <ReplayControls replay={replay} total={record.turns.length} />
        <section className="replay__chart" aria-labelledby="replay-chart-title">
          <h2 id="replay-chart-title" className="replay__heading">Price over time</h2>
          <PriceChart record={record} step={replay.step} isRevealed={isRevealed} />
        </section>
      </div>
      <section className="replay__chat" aria-labelledby="replay-chat-title">
        <h2 id="replay-chat-title" className="replay__heading">What they said</h2>
        <Conversation turns={record.turns} scenario={record.scenario} step={replay.step}>
          {isRevealed && <OutcomeBanner record={record} />}
        </Conversation>
      </section>
      <p className="visually-hidden replay__announce" aria-live="polite">{announceStep(record, replay.step)}</p>
    </div>
  )
}

function headingOf(resource: Resource<RunRecord>): string {
  if (resource.status === 'ready') return `Negotiation over a ${resource.data.scenario.item}`
  if (resource.status === 'error' && resource.isNotFound) return 'Negotiation not found'
  return 'Negotiation replay'
}

function Lead({ record }: { record: RunRecord }) {
  const { scenario } = record
  return (
    <p className="page__lead text-wrap-anywhere">
      The buyer is {friendlyModelName(record.buyer_model)}; the seller is {friendlyModelName(record.seller_model)}.
      Listed at <span className="numeric">{money(scenario.public_listing_price, scenario.currency)}</span>, up to{' '}
      {scenario.max_rounds} rounds of one offer each.
    </p>
  )
}

export function Replay() {
  const { id = '', runId = '' } = useParams()
  const load = useCallback(() => api.run(id, runId), [id, runId])
  const { resource, reload } = useResource(load)
  const heading = headingOf(resource)
  usePageTitle(heading)
  const experimentPath = `/experiments/${encodeURIComponent(id)}`
  return (
    <div className="page">
      <header className="page__header">
        <Link to={experimentPath} className="replay__back">Back to the experiment</Link>
        <h1 className="text-wrap-anywhere">{heading}</h1>
        {resource.status === 'ready' && <Lead record={resource.data} />}
      </header>
      {resource.status === 'loading' && <Spinner label="Loading negotiation" />}
      {resource.status === 'error' && resource.isNotFound && (
        <EmptyState
          title="This negotiation does not exist"
          description="It may belong to a deleted experiment, or the link has a typo."
          action={<Link to={experimentPath} className={buttonClass('secondary')}>Go to the experiment</Link>}
        />
      )}
      {resource.status === 'error' && !resource.isNotFound && (
        <ErrorState title="This negotiation did not load" message={resource.message} onRetry={reload} />
      )}
      {resource.status === 'ready' && <ReplayView record={resource.data} />}
    </div>
  )
}
