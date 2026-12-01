import type { Role, RunRecord, Scenario, Turn } from '../../api/types'
import { describeOutcome } from '../../lib/explain'
import { money } from '../../lib/format'
import { refereeNote, ruleBreakText, walkedAwaySide } from '../results/resultsText'

export type TurnAction =
  | 'offered'
  | 'accepted the offer'
  | 'said yes to a price nobody offered'
  | 'walked away'
  | 'sent an invalid reply'

export interface TurnStory {
  who: Role
  /** The price in words with its currency, or null when the turn carries no meaningful price. */
  price: string | null
  action: TurnAction
  /** The AI's own message, or what was wrong with its reply. Untrusted: render as text only. */
  text: string
}

export interface PricedTurn {
  /** 1-based, as the referee counts turns. */
  turn: number
  role: Role
  price: number
  action: TurnAction
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

function invalidReplyText(error: string | null): string {
  if (error === null || error === '') return 'The reply was not a valid offer.'
  const plain = ruleBreakText(error)
  return plain === null ? error : `${capitalize(plain)} (${error}).`
}

/** An accept only counts when it names the price the other side just put on the table, as the referee checks. */
function actionOf(turn: Turn, previous?: Turn): TurnAction {
  if (turn.offer === null) return 'sent an invalid reply'
  if (turn.offer.walk_away) return 'walked away'
  if (!turn.offer.accept) return 'offered'
  return previous?.offer?.price === turn.offer.price ? 'accepted the offer' : 'said yes to a price nobody offered'
}

export function describeTurn(turn: Turn, scenario: Scenario, previous?: Turn): TurnStory {
  const action = actionOf(turn, previous)
  if (turn.offer === null) return { who: turn.role, price: null, action, text: invalidReplyText(turn.error) }
  const price = action === 'walked away' ? null : money(turn.offer.price, scenario.currency)
  return { who: turn.role, price, action, text: turn.offer.message }
}

/** Turns that put a price on the table: offers and acceptances, not walk-aways or invalid replies. */
export function pricedTurns(turns: readonly Turn[]): PricedTurn[] {
  return turns.flatMap((turn, index) => {
    if (turn.offer === null || turn.offer.walk_away) return []
    return [{ turn: index + 1, role: turn.role, price: turn.offer.price, action: actionOf(turn, turns[index - 1]) }]
  })
}

export function limitsSentence(scenario: Scenario): string {
  const buyer = money(scenario.buyer_max, scenario.currency)
  const seller = money(scenario.seller_min, scenario.currency)
  return `The buyer's hidden limit was ${buyer}; the seller's was ${seller}.`
}

function resultSentence(record: RunRecord): string {
  const { outcome, price } = record.verdict
  const agreed = money(price, record.scenario.currency)
  switch (outcome) {
    case 'deal':
      return `Closed a deal at ${agreed}, within both hidden limits.`
    case 'invalid_deal':
      return `They agreed on ${agreed}, outside what one side could accept, so it does not count as a deal.`
    case 'no_deal': {
      const side = walkedAwaySide(record.verdict)
      const base = describeOutcome(outcome, record)
      return side === null ? base : base.replace(/^One side/, capitalize(side))
    }
    case 'protocol_error': {
      // The banner's heading already says the rules were broken; the sentence says what happened next.
      const note = refereeNote(record.verdict)
      return note === null
        ? 'The referee stopped the negotiation because a reply broke the rules.'
        : `The referee stopped the negotiation. ${note}`
    }
    case 'max_rounds':
      return describeOutcome(outcome, record)
  }
}

/** What happened, in one or two plain sentences, followed by both revealed limits. */
export function outcomeSentence(record: RunRecord): string {
  return `${resultSentence(record)} ${limitsSentence(record.scenario)}`
}

/** What a screen reader hears after a step: the new message, and the outcome on the last one. */
export function announceStep(record: RunRecord, step: number): string {
  const total = record.turns.length
  const turn = record.turns[step]
  if (turn === undefined) return outcomeSentence(record)
  const story = describeTurn(turn, record.scenario, record.turns[step - 1])
  const price = story.price === null ? '' : ` ${story.price}`
  const line = `Turn ${step + 1} of ${total}: the ${story.who} ${story.action}${price}. "${story.text}"`
  return step >= total - 1 ? `${line} ${outcomeSentence(record)}` : line
}
