import { useId } from 'react'
import type { Outcome, RunListItem } from '../../api/types'
import { friendlyModelName } from '../../lib/explain'
import { compareScenarioIds, OUTCOME_LABEL, OUTCOME_ORDER, scenarioLabel, type Filters } from './resultsText'

interface Option {
  value: string
  label: string
}

interface SelectProps {
  label: string
  value: string
  options: readonly Option[]
  onChange: (value: string) => void
}

function Select({ label, value, options, onChange }: SelectProps) {
  const id = useId()
  return (
    <div className="field run-filters__field">
      <label htmlFor={id} className="field__label">{label}</label>
      <select id={id} className="field__input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}

const unique = (values: readonly string[]) => [...new Set(values)].sort()

interface RunFiltersProps {
  runs: readonly RunListItem[]
  filters: Filters
  onChange: (filters: Filters) => void
}

export function RunFilters({ runs, filters, onChange }: RunFiltersProps) {
  const scenarios = unique(runs.map((r) => r.scenario_id))
    .toSorted(compareScenarioIds)
    .map((id) => ({ value: id, label: scenarioLabel(id) }))
  const outcomes = OUTCOME_ORDER.filter((o) => runs.some((r) => r.outcome === o)).map((o) => ({
    value: o,
    label: OUTCOME_LABEL[o],
  }))
  const models = unique(runs.flatMap((r) => [r.buyer_model, r.seller_model])).map((m) => ({
    value: m,
    label: friendlyModelName(m),
  }))
  const isOutcome = (value: string): value is Outcome => OUTCOME_ORDER.some((o) => o === value)
  return (
    <div className="run-filters">
      <Select
        label="Scenario"
        value={filters.scenario}
        options={[{ value: '', label: 'All scenarios' }, ...scenarios]}
        onChange={(scenario) => onChange({ ...filters, scenario })}
      />
      <Select
        label="Outcome"
        value={filters.outcome}
        options={[{ value: '', label: 'All outcomes' }, ...outcomes]}
        onChange={(outcome) => onChange({ ...filters, outcome: isOutcome(outcome) ? outcome : '' })}
      />
      <Select
        label="AI"
        value={filters.model}
        options={[{ value: '', label: 'All AIs' }, ...models]}
        onChange={(model) => onChange({ ...filters, model })}
      />
    </div>
  )
}
