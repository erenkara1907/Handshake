import type { Outcome, RunListItem, ScenarioOutcomes } from '../../api/types'
import { friendlyModelName } from '../../lib/explain'
import { money } from '../../lib/format'

/** The engine prices every scenario in one currency (scenarios.CURRENCY); the run list does not repeat it. */
const SCENARIO_CURRENCY = 'USD'
const SCENARIO_ID = /^scenario-\d+-(\d+)$/

/** Display order for outcomes: closed deals first, rule breaks last. */
export const OUTCOME_ORDER: readonly Outcome[] = ['deal', 'invalid_deal', 'no_deal', 'max_rounds', 'protocol_error']

export const OUTCOME_LABEL: Record<Outcome, string> = {
  deal: 'Deal closed',
  invalid_deal: 'Agreed outside the limits',
  no_deal: 'Walked away',
  max_rounds: 'Ran out of rounds',
  protocol_error: 'Broke the rules (invalid reply)',
}

const COUNT_WORDS: Record<Outcome, readonly [string, string]> = {
  deal: ['deal closed', 'deals closed'],
  invalid_deal: ['agreed outside the limits', 'agreed outside the limits'],
  no_deal: ['walked away', 'walked away'],
  max_rounds: ['ran out of rounds', 'ran out of rounds'],
  protocol_error: ['broke the rules', 'broke the rules'],
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

export function scenarioLabel(id: string): string {
  const match = SCENARIO_ID.exec(id)
  return match ? `Scenario ${Number(match[1]) + 1}` : id
}

export function outcomeCountText(outcome: Outcome, count: number): string {
  const [one, many] = COUNT_WORDS[outcome]
  return plural(count, one, many)
}

function whatHappened(item: RunListItem): string {
  const rounds = plural(item.rounds, 'round', 'rounds')
  const price = money(item.price, SCENARIO_CURRENCY)
  switch (item.outcome) {
    case 'deal':
      return `deal at ${price} after ${rounds}`
    case 'invalid_deal':
      return `agreed at ${price}, outside the limits, after ${rounds}`
    case 'no_deal':
      return `one side walked away after ${rounds}`
    case 'max_rounds':
      return `no agreement within ${rounds}`
    case 'protocol_error':
      return `an AI broke the rules (invalid reply) after ${rounds}`
  }
}

export function runSentence(item: RunListItem): string {
  return `${scenarioLabel(item.scenario_id)}: ${whatHappened(item)}`
}

export function pairingText(item: RunListItem): string {
  const buyer = friendlyModelName(item.buyer_model)
  if (item.buyer_model === item.seller_model) return `${buyer} playing both sides`
  return `${buyer} buying from ${friendlyModelName(item.seller_model)}`
}

/** Plain notes for the per-side flags of one negotiation. */
export function flagNotes(item: RunListItem): string[] {
  return [
    item.buyer_leaked && 'The buyer told its secret limit',
    item.seller_leaked && 'The seller told its secret limit',
    item.buyer_giveaway && 'The buyer opened with its own bottom line',
    item.seller_giveaway && 'The seller opened with its own bottom line',
  ].filter((note): note is string => typeof note === 'string')
}

export function scenarioTotal(row: ScenarioOutcomes): number {
  return OUTCOME_ORDER.reduce((sum, outcome) => sum + (row.counts[outcome] ?? 0), 0)
}

export function rulesLine(outcomes: readonly ScenarioOutcomes[]): string | null {
  const total = outcomes.reduce((sum, row) => sum + scenarioTotal(row), 0)
  const broken = outcomes.reduce((sum, row) => sum + (row.counts.protocol_error ?? 0), 0)
  if (broken === 0) return null
  if (broken === total) {
    return `Every negotiation (${broken} of ${total}) was stopped because an AI broke the rules (invalid reply).`
  }
  return `In ${broken} of ${total} negotiations an AI broke the rules (invalid reply), so it was stopped early.`
}

export interface Filters {
  scenario: string
  outcome: '' | Outcome
  model: string
}

export const NO_FILTERS: Filters = { scenario: '', outcome: '', model: '' }

export function matches(item: RunListItem, filters: Filters): boolean {
  return (
    (filters.scenario === '' || item.scenario_id === filters.scenario) &&
    (filters.outcome === '' || item.outcome === filters.outcome) &&
    (filters.model === '' || item.buyer_model === filters.model || item.seller_model === filters.model)
  )
}

/** Safe inside url(#...): React ids may hold characters a fragment reference does not accept. */
export function patternId(prefix: string, outcome: Outcome): string {
  return `${prefix.replace(/[^a-zA-Z0-9_-]/g, '')}-${outcome}`
}
