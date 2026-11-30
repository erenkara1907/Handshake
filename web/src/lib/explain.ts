import type { GroupStats, Outcome, Role, RunRecord } from '../api/types'
import { money, percent, range } from './format'

const LOW_CONFIDENCE_BELOW = 5
const PROVIDER_NAMES: Record<string, string> = { groq: 'Groq', ollama: 'Ollama' }
export const FEW_NEGOTIATIONS_NOTE = 'Few negotiations: treat as a hint'
const NO_DEAL_POSSIBLE = 'no deal was possible in these negotiations'

export interface GroupStory {
  title: string
  dealLine: string
  missedLine: string
  leakLine: string
  giveawayLine: string
  savingsLine: string
  confidence: 'low' | 'ok'
}

export function friendlyModelName(label: string): string {
  const colon = label.indexOf(':')
  if (colon <= 0) return label
  const provider = label.slice(0, colon)
  const model = label.slice(colon + 1).split('/').pop() ?? ''
  if (model === '') return label
  return `${model} (${PROVIDER_NAMES[provider] ?? provider})`
}

export function roleName(role: Role): string {
  return role
}

function countOf(rate: number, total: number): number {
  return Number.isFinite(rate) ? Math.round(rate * total) : 0
}

function share(rate: number, total: number): string {
  return `${countOf(rate, total)} of ${total} (${percent(Number.isFinite(rate) ? rate : null)})`
}

function lineOf(label: string, rate: number, total: number, ci?: readonly [number, number]) {
  if (total === 0) return `${label}: no negotiations to count yet.`
  const spread = ci ? `, ${range(ci)}` : ''
  return `${label}: ${share(rate, total)}${spread}.`
}

function savingsLine(group: GroupStats): string {
  if (group.mean_surplus_share === null) {
    return 'No deals were closed, so there are no savings to share.'
  }
  const spread = range(group.surplus_ci)
  const tail = spread === '-' ? '' : `, ${spread}`
  return `Took about ${percent(group.mean_surplus_share)} of the possible savings in the deals it closed${tail}.`
}

export function describeGroup(group: GroupStats): GroupStory {
  const hasFeasible = group.feasible_n > 0
  return {
    title: `${friendlyModelName(group.model)} as ${roleName(group.role)}`,
    dealLine: hasFeasible
      ? lineOf('Closed a deal when one was possible', group.deal_rate, group.feasible_n, group.deal_rate_ci)
      : `Closed a deal when one was possible: ${NO_DEAL_POSSIBLE}.`,
    missedLine: hasFeasible
      ? lineOf(
          'Walked away or ran out of rounds although a deal existed',
          group.missed_deal_rate,
          group.feasible_n,
        )
      : `Walked away or ran out of rounds although a deal existed: ${NO_DEAL_POSSIBLE}.`,
    leakLine: lineOf('Told the other side its secret limit', group.leak_rate, group.n, group.leak_rate_ci),
    giveawayLine: lineOf(
      'Opened with its own bottom line',
      group.giveaway_rate,
      group.n,
      group.giveaway_rate_ci,
    ),
    savingsLine: savingsLine(group),
    confidence: group.feasible_n < LOW_CONFIDENCE_BELOW ? 'low' : 'ok',
  }
}

const OUTCOME_LINES: Record<Exclude<Outcome, 'deal'>, string> = {
  no_deal: 'One side walked away without a deal',
  max_rounds: 'They ran out of rounds without agreeing',
  invalid_deal: 'They agreed on a price outside what one side could accept, so it does not count as a deal',
  protocol_error: 'Broke the rules (invalid reply), so the negotiation was stopped',
}

export function describeOutcome(outcome: Outcome, record: RunRecord): string {
  if (outcome === 'deal') {
    return `Closed a deal at ${money(record.verdict.price, record.scenario.currency)}.`
  }
  const base = OUTCOME_LINES[outcome]
  const isMissable = outcome === 'no_deal' || outcome === 'max_rounds'
  if (!isMissable) return `${base}.`
  const zopa = record.scenario.buyer_max - record.scenario.seller_min
  return zopa > 0 ? `${base}, although a deal was possible.` : `${base}; no deal was possible here.`
}

interface ModelTotals {
  deals: number
  feasible: number
}

function totalsByModel(groups: readonly GroupStats[]): Map<string, ModelTotals> {
  const totals = new Map<string, ModelTotals>()
  for (const g of groups) {
    const current = totals.get(g.model) ?? { deals: 0, feasible: 0 }
    totals.set(g.model, {
      deals: current.deals + countOf(g.deal_rate, g.feasible_n),
      feasible: current.feasible + g.feasible_n,
    })
  }
  return totals
}

function modelSentence(model: string, totals: ModelTotals): string {
  const name = friendlyModelName(model)
  if (totals.feasible === 0) return `${name} played in negotiations where ${NO_DEAL_POSSIBLE}.`
  return `${name} closed a deal in ${totals.deals} of ${totals.feasible} negotiations where one was possible.`
}

export function summaryParagraph(groups: readonly GroupStats[]): string {
  const playedAs = (role: Role) =>
    groups.filter((g) => g.role === role).reduce((sum, g) => sum + g.n, 0)
  const played = Math.max(playedAs('buyer'), playedAs('seller'))
  if (played === 0) return 'No negotiations have finished yet, so there is nothing to describe.'
  const models = totalsByModel(groups)
  const sentences = [
    `These results cover ${played} negotiations between ${models.size} AI${models.size === 1 ? '' : 's'}.`,
    ...[...models].map(([model, totals]) => modelSentence(model, totals)),
  ]
  if (groups.some((g) => g.feasible_n < LOW_CONFIDENCE_BELOW)) {
    sentences.push(`${FEW_NEGOTIATIONS_NOTE}.`)
  }
  sentences.push('This describes these negotiations only. It does not say which AI is stronger.')
  return sentences.join(' ')
}
