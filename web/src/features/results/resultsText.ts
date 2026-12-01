import type { Outcome, RunListItem, ScenarioOutcomes } from '../../api/types'
import type { IconName } from '../../components/Icon'
import { friendlyModelName } from '../../lib/explain'
import { money } from '../../lib/format'

const SCENARIO_ID = /^scenario-\d+-(\d+)$/

/** Display order for outcomes: closed deals first, rule breaks last. */
export const OUTCOME_ORDER: readonly Outcome[] = ['deal', 'invalid_deal', 'no_deal', 'max_rounds', 'protocol_error']

export const OUTCOME_ICON: Record<Outcome, IconName> = {
  deal: 'check',
  invalid_deal: 'warn',
  no_deal: 'cross',
  max_rounds: 'dash',
  protocol_error: 'error',
}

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

/** Scenario ids in their natural order ("scenario-7-2" before "scenario-7-10"). */
export function compareScenarioIds(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true })
}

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
  const price = money(item.price, item.currency)
  switch (item.outcome) {
    case 'deal':
      return `deal at ${price} after ${rounds}`
    case 'invalid_deal':
      return `agreed at ${price}, outside the limits, after ${rounds}`
    case 'no_deal':
      return `${walkedAwaySide(item) ?? 'one side'} walked away after ${rounds}`
    case 'max_rounds':
      return `no agreement within ${rounds}`
    case 'protocol_error':
      return `an AI broke the rules (invalid reply) after ${rounds}`
  }
}

const WALKED_AWAY = /^(buyer|seller) walked away$/
const TURN_NOTE = /^turn (\d+): (.*)$/s
const RULE_BREAKS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(invalid offer|no valid offer)/, 'the reply was not a valid offer'],
  [/^timeout after/, 'no reply came in time'],
  [/^unexpected role/, 'the wrong side replied'],
  [/^accept with nothing to accept/, 'it accepted before any offer was made'],
  [/^accepted /, 'it accepted a price that was not on the table'],
]

export function walkedAwaySide(item: Pick<RunListItem, 'reason'>): string | null {
  const match = WALKED_AWAY.exec(item.reason)
  return match ? `the ${match[1]}` : null
}

/** A referee or turn error in plain words ("the reply was not a valid offer"), or null when unknown. */
export function ruleBreakText(note: string): string | null {
  return RULE_BREAKS.find(([pattern]) => pattern.test(note))?.[1] ?? null
}

/** The referee's reason in plain words, or null when the sentence already says it. Unknown text stays as text. */
export function refereeNote(item: Pick<RunListItem, 'outcome' | 'reason'>): string | null {
  const raw = item.reason === '' ? null : `Referee's note: ${item.reason}`
  if (item.outcome === 'no_deal') return walkedAwaySide(item) === null ? raw : null
  if (item.outcome !== 'protocol_error') return null
  const turn = TURN_NOTE.exec(item.reason)
  const plain = turn && ruleBreakText(turn[2] ?? '')
  if (!turn || !plain) return raw
  // Turns alternate and the buyer opens, so odd turns are the buyer's.
  const side = Number(turn[1]) % 2 === 1 ? 'buyer' : 'seller'
  return `Turn ${turn[1]}, the ${side}: ${plain}.`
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
