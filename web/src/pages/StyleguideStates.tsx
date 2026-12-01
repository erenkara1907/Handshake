import { Button } from '../components/Button'
import { Card } from '../components/Card'
import { EmptyState } from '../components/EmptyState'
import { ErrorState } from '../components/ErrorState'
import { Notice } from '../components/Notice'
import { ProgressBar } from '../components/ProgressBar'
import { Spinner } from '../components/Spinner'
import { Stat } from '../components/Stat'

const UNBROKEN = 'x'.repeat(240)

const noop = () => undefined

export function StyleguideStates() {
  return (
    <>
      <section className="page__section" aria-labelledby="sg-progress">
        <h2 id="sg-progress">Progress and loading</h2>
        <ProgressBar value={7} max={12} label="Negotiation 7 of 12" detail="about 4 minutes left" />
        <ProgressBar value={0} max={12} label="Waiting to start" />
        <ProgressBar value={12} max={12} label="All 12 negotiations finished" />
        <Spinner label="Loading experiments" />
      </section>

      <section className="page__section" aria-labelledby="sg-stats">
        <h2 id="sg-stats">Cards and numbers</h2>
        <div className="page__grid">
          <Card title="gpt-oss-20b as the buyer" meta="12 negotiations">
            <Stat value="9 of 12" label="Closed a deal" explanation="When a deal was possible." isHighlighted />
          </Card>
          <Card title="llama3.2 as the seller" meta="12 negotiations">
            <Stat value="14,200 EUR" label="Typical agreed price" explanation="Half the deals landed above this, half below." />
          </Card>
          <Card title="Flat card" tone="flat">
            <p>Sits on the page without a shadow, for secondary groups.</p>
          </Card>
        </div>
      </section>

      <section className="page__section" aria-labelledby="sg-notices">
        <h2 id="sg-notices">Notices</h2>
        <Notice tone="info">Results are ready for 9 of 12 negotiations; the rest are still running.</Notice>
        <Notice tone="warn">Groq asked us to wait 3 s. Continuing automatically.</Notice>
        <Notice tone="error">The experiment could not start because another one is still running.</Notice>
        <Notice tone="warn" title="Long text">{UNBROKEN}</Notice>
      </section>

      <section className="page__section" aria-labelledby="sg-states">
        <h2 id="sg-states">Empty and error states</h2>
        <EmptyState
          headingLevel="h3"
          title="No experiments yet"
          description="Start one to watch two AIs bargain over a used car."
          action={<Button>Start an experiment</Button>}
        />
        <ErrorState
          headingLevel="h3"
          message="The Handshake server did not answer. Check that it is still running, then try again."
          onRetry={noop}
        />
      </section>
    </>
  )
}
