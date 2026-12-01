import { useId } from 'react'
import { EmptyState } from '../../components/EmptyState'
import { ErrorState } from '../../components/ErrorState'
import { Notice } from '../../components/Notice'
import { Spinner } from '../../components/Spinner'
import { HONESTY_LINE, summaryParagraph } from '../../lib/explain'
import { DetailsTable } from './DetailsTable'
import { ModelCard } from './ModelCard'
import { OutcomeChart } from './OutcomeChart'
import { rulesLine } from './resultsText'
import { RunList } from './RunList'
import { useResults, type ResultsData } from './useResults'
import '../start/fields.css'
import './results.css'
import './results-chart.css'

interface ResultsProps {
  sweepId: string
  /** Negotiations that could not finish; they are not in the results. */
  failed: number
}

function failedLine(failed: number): string | null {
  if (failed === 0) return null
  return failed === 1
    ? '1 negotiation could not finish and is not counted here.'
    : `${failed} negotiations could not finish and are not counted here.`
}

function ResultsBody({ sweepId, failed, data }: { sweepId: string; failed: number; data: ResultsData }) {
  const { summary, runs } = data
  if (summary.n_runs === 0) {
    return (
      <EmptyState
        headingLevel="h3"
        title="No finished negotiations yet"
        description="Results appear here once at least one negotiation has ended."
      />
    )
  }
  const rules = rulesLine(summary.outcomes)
  // One row per AI at desktop width: its buyer card, then its seller card.
  const groups = summary.groups.toSorted(
    (a, b) => a.model.localeCompare(b.model) || a.role.localeCompare(b.role),
  )
  return (
    <>
      <div className="results__lead">
        <p className="results__summary">{summaryParagraph(summary.groups)}</p>
        {rules && <Notice tone="warn">{rules}</Notice>}
        {failedLine(failed) && <p>{failedLine(failed)}</p>}
        <p className="results__honesty">{HONESTY_LINE}</p>
      </div>
      <div className="results__cards">
        {groups.map((g) => <ModelCard key={`${g.model}|${g.role}`} group={g} />)}
      </div>
      <OutcomeChart outcomes={summary.outcomes} />
      <DetailsTable groups={summary.groups} />
      <RunList sweepId={sweepId} runs={runs} />
    </>
  )
}

export function Results({ sweepId, failed }: ResultsProps) {
  const headingId = useId()
  const { resource, reload } = useResults(sweepId)
  return (
    <section className="results" aria-labelledby={headingId}>
      <h2 id={headingId}>Results</h2>
      {resource.status === 'loading' && <Spinner label="Loading results" />}
      {resource.status === 'error' && (
        <ErrorState headingLevel="h3" title="The results did not load" message={resource.message} onRetry={reload} />
      )}
      {resource.status === 'ready' && <ResultsBody sweepId={sweepId} failed={failed} data={resource.data} />}
    </section>
  )
}
