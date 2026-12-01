import { useId } from 'react'
import type { Outcome, ScenarioOutcomes } from '../../api/types'
import { Card } from '../../components/Card'
import { Disclosure } from './Disclosure'
import { OutcomePatterns, OutcomeSwatch } from './OutcomePatterns'
import {
  OUTCOME_LABEL,
  OUTCOME_ORDER,
  compareScenarioIds,
  outcomeCountText,
  patternId,
  scenarioLabel,
  scenarioTotal,
} from './resultsText'

const BAR_HEIGHT = 20

interface Segment {
  outcome: Outcome
  count: number
  start: number
}

function segmentsOf(row: ScenarioOutcomes): Segment[] {
  const counted = OUTCOME_ORDER.map((outcome) => ({ outcome, count: row.counts[outcome] ?? 0 })).filter(
    (s) => s.count > 0,
  )
  return counted.map((s, i) => ({ ...s, start: counted.slice(0, i).reduce((sum, p) => sum + p.count, 0) }))
}

const captionOf = (segments: readonly Segment[]) =>
  segments.map((s) => outcomeCountText(s.outcome, s.count)).join(', ')

function ScenarioBar({ row, scale, prefix }: { row: ScenarioOutcomes; scale: number; prefix: string }) {
  const segments = segmentsOf(row)
  const total = scenarioTotal(row)
  const pct = (n: number) => `${(n / scale) * 100}%`
  return (
    <li className="outcome-row">
      <p className="outcome-row__head">
        <span className="outcome-row__name text-wrap-anywhere">{scenarioLabel(row.scenario_id)}</span>
        <span className="outcome-row__total numeric">
          {total} negotiation{total === 1 ? '' : 's'}
        </span>
      </p>
      <svg className="outcome-row__bar" width="100%" height={BAR_HEIGHT} aria-hidden="true" focusable="false">
        {segments.map((s) => (
          <rect
            key={s.outcome}
            className="outcome-row__segment"
            x={pct(s.start)}
            width={pct(s.count)}
            height={BAR_HEIGHT}
            rx="4"
            fill={`url(#${patternId(prefix, s.outcome)})`}
          >
            <title>{`${scenarioLabel(row.scenario_id)}: ${outcomeCountText(s.outcome, s.count)}`}</title>
          </rect>
        ))}
      </svg>
      <p className="outcome-row__caption numeric">{captionOf(segments)}</p>
    </li>
  )
}

function OutcomeTable({ rows, present }: { rows: readonly ScenarioOutcomes[]; present: readonly Outcome[] }) {
  return (
    <div className="table-scroll" tabIndex={0} role="group" aria-label="Outcomes table, scrolls sideways">
      <table className="data-table numeric">
        <caption className="visually-hidden">How each scenario ended, as a table</caption>
        <thead>
          <tr>
            <th scope="col">Scenario</th>
            {present.map((o) => <th scope="col" key={o}>{OUTCOME_LABEL[o]}</th>)}
            <th scope="col">Negotiations</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.scenario_id}>
              <th scope="row" className="text-wrap-anywhere">{scenarioLabel(row.scenario_id)}</th>
              {present.map((o) => <td key={o}>{row.counts[o] ?? 0}</td>)}
              <td>{scenarioTotal(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function OutcomeChart({ outcomes: unordered }: { outcomes: readonly ScenarioOutcomes[] }) {
  const prefix = useId()
  const outcomes = unordered.toSorted((a, b) => compareScenarioIds(a.scenario_id, b.scenario_id))
  const present = OUTCOME_ORDER.filter((o) => outcomes.some((row) => (row.counts[o] ?? 0) > 0))
  const scale = Math.max(1, ...outcomes.map(scenarioTotal))
  return (
    <Card title="How each scenario ended" headingLevel="h3" className="outcome-chart">
      <p className="outcome-chart__intro">
        A scenario is one car with secret limits for both sides. Each bar shows how its negotiations ended.
      </p>
      <OutcomePatterns prefix={prefix} outcomes={present} />
      <ul className="outcome-legend" aria-label="Legend">
        {present.map((o) => (
          <li key={o} className="outcome-legend__item">
            <OutcomeSwatch prefix={prefix} outcome={o} />
            {OUTCOME_LABEL[o]}
          </li>
        ))}
      </ul>
      <ol className="outcome-rows">
        {outcomes.map((row) => <ScenarioBar key={row.scenario_id} row={row} scale={scale} prefix={prefix} />)}
      </ol>
      <Disclosure showLabel="Show as a table" hideLabel="Hide the table">
        <OutcomeTable rows={outcomes} present={present} />
      </Disclosure>
    </Card>
  )
}
