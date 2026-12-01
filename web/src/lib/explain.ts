import type { GroupStats, Outcome, Role, RunRecord } from '../api/types'
import { money, percent, range } from './format'

const LOW_CONFIDENCE_BELOW = 5
const PROVIDER_NAMES: Record<string, string> = { groq: 'Groq', ollama: 'Ollama' }
export const FEW_NEGOTIATIONS_NOTE = 'Few negotiations: treat as a hint'
const NO_DEAL_HERE = 'no deal was possible'
const NO_DEAL_POSSIBLE = `${NO_DEAL_HERE} in these negotiations`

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

/** "1 of 2 (50%)": the count is rebuilt from the rate, so it never exceeds `total`. */
export function countShare(rate: number, total: number): string {
  return `${countOf(rate, total)} of ${total} (${percent(Number.isFinite(rate) ? rate : null)})`
}

function lineOf(label: string, rate: number, total: number, ci?: readonly [number, number]) {
  if (total === 0) return `${label}: no negotiations to count yet.`
  const spread = ci ? `, ${range(ci)}` : ''
  return `${label}: ${countShare(rate, total)}${spread}.`
}

/** The savings range in words, or a plain reason there is none; '' when it rounds to one value. */
export function savingsSpread(group: GroupStats): string {
  if (countOf(group.deal_rate, group.feasible_n) <= 1) return 'one deal is too few to give a likely range'
  const spread = range(group.surplus_ci)
  const [lo, hi] = group.surplus_ci ?? [0, 0]
  return spread === '-' || percent(lo) === percent(hi) ? '' : spread
}

function savingsLine(group: GroupStats): string {
  if (group.mean_surplus_share === null) {
    return 'No deals were closed, so there are no savings to share.'
  }
  const share = percent(group.mean_surplus_share)
  const spread = savingsSpread(group)
  if (countOf(group.deal_rate, group.feasible_n) <= 1) {
    return `Took about ${share} of the possible savings in the one deal it closed; ${spread}.`
  }
  const tail = spread === '' ? '' : `, ${spread}`
  return `Took about ${share} of the possible savings in the deals it closed${tail}.`
}

export function describeGroup(group: GroupStats): GroupStory {
  const hasFeasible = group.feasible_n > 0
  return {
    title: `${friendlyModelName(group.model)} as the ${roleName(group.role)}`,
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

export const HONESTY_LINE = 'This describes these negotiations only. It does not say which AI is stronger.'

/** "1 of 2" for one side; deal counts are rebuilt from rate times n, so they never exceed n. */
function dealsOf(group: GroupStats | undefined): string | null {
  if (!group || group.feasible_n === 0) return null
  return `${countOf(group.deal_rate, group.feasible_n)} of ${group.feasible_n}`
}

function soloSentence(model: string, groups: readonly GroupStats[]): string {
  const name = friendlyModelName(model)
  // Playing itself, its buyer and seller groups hold the same negotiations: count them once.
  const deals = dealsOf(groups.find((g) => g.role === 'buyer') ?? groups[0])
  if (deals === null) return `${name} played both sides, in negotiations where ${NO_DEAL_POSSIBLE}.`
  return `${name} played both sides and closed a deal in ${deals} negotiations where one was possible.`
}

function sideClause(role: Role, group: GroupStats | undefined, isShort: boolean): string {
  if (!group) return `it has not played as the ${role} yet`
  const deals = dealsOf(group)
  if (deals === null) return `as the ${role}, ${NO_DEAL_HERE}`
  if (isShort) return `as the ${role}, in ${deals}`
  return `as the ${role}, it closed a deal in ${deals} negotiations where one was possible`
}

function modelSentence(model: string, groups: readonly GroupStats[]): string {
  const buyer = groups.find((g) => g.role === 'buyer')
  const seller = groups.find((g) => g.role === 'seller')
  // After a full buyer clause, the seller clause can lean on it ("as the seller, in 5 of 8").
  const isSellerShort = dealsOf(buyer) !== null
  const clauses = [sideClause('buyer', buyer, false), sideClause('seller', seller, isSellerShort)]
  return `${friendlyModelName(model)}: ${clauses.join('; ')}.`
}

export function summaryParagraph(groups: readonly GroupStats[]): string {
  const playedAs = (role: Role) =>
    groups.filter((g) => g.role === role).reduce((sum, g) => sum + g.n, 0)
  const played = Math.max(playedAs('buyer'), playedAs('seller'))
  if (played === 0) return 'No negotiations have finished yet, so there is nothing to describe.'
  const models = [...new Set(groups.map((g) => g.model))]
  const groupsOf = (model: string) => groups.filter((g) => g.model === model)
  const isNoneFeasible = groups.every((g) => g.feasible_n === 0)
  const sentences = isNoneFeasible
    ? [
        `These results cover ${played} negotiations${models.length === 1 ? '' : ` between ${models.length} AIs`}.`,
        `In every one, the buyer's top price was below the seller's lowest, so ${NO_DEAL_POSSIBLE}.`,
      ]
    : models.length === 1
      ? [`These results cover ${played} negotiations.`, soloSentence(models[0] ?? '', groups)]
      : [
          `These results cover ${played} negotiations between ${models.length} AIs.`,
          ...models.map((model) => modelSentence(model, groupsOf(model))),
        ]
  if (groups.some((g) => g.feasible_n < LOW_CONFIDENCE_BELOW)) {
    sentences.push(`${FEW_NEGOTIATIONS_NOTE}.`)
  }
  return sentences.join(' ')
}
