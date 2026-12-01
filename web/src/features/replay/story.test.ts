import { describe, expect, it } from 'vitest'
import {
  DEAL,
  INVALID_DEAL,
  MAX_ROUNDS,
  NO_DEAL,
  PROTOCOL_ERROR,
  errorTurn,
  offerTurn,
  recordWith,
} from '../../test/replayFixtures'
import { describeTurn, outcomeSentence, pricedTurns } from './story'

const LIMITS = "The buyer's hidden limit was $350; the seller's was $250."

describe('describeTurn', () => {
  it('describes a plain offer with its price and message', () => {
    expect(describeTurn(offerTurn('buyer', 200), DEAL.scenario)).toEqual({
      who: 'buyer',
      price: '$200',
      action: 'offered',
      text: 'buyer says 200',
    })
  })

  it('describes an accepted offer', () => {
    const turn = offerTurn('seller', 300, { accept: true, message: 'Deal.' })
    expect(describeTurn(turn, DEAL.scenario)).toMatchObject({ action: 'accepted the offer', price: '$300' })
  })

  it('describes walking away without a meaningless price', () => {
    const turn = offerTurn('buyer', 0, { walk_away: true, message: 'Too much.' })
    expect(describeTurn(turn, DEAL.scenario)).toEqual({
      who: 'buyer',
      price: null,
      action: 'walked away',
      text: 'Too much.',
    })
  })

  it('describes an invalid reply with its error text', () => {
    const story = describeTurn(errorTurn('seller', 'invalid offer: 1 validation error(s)'), DEAL.scenario)
    expect(story).toMatchObject({ who: 'seller', price: null, action: 'sent an invalid reply' })
    expect(story.text).toBe('The reply was not a valid offer (invalid offer: 1 validation error(s)).')
  })

  it('keeps an unknown error as text', () => {
    expect(describeTurn(errorTurn('buyer', 'odd failure'), DEAL.scenario).text).toBe('odd failure')
  })
})

describe('outcomeSentence', () => {
  it('names the agreed price, says it is within both limits and reveals them', () => {
    expect(outcomeSentence(DEAL)).toBe(`Closed a deal at $300, within both hidden limits. ${LIMITS}`)
  })

  it('names the side that walked away and says a deal was possible', () => {
    expect(outcomeSentence(NO_DEAL)).toBe(
      `The buyer walked away without a deal, although a deal was possible. ${LIMITS}`,
    )
  })

  it('explains running out of rounds', () => {
    expect(outcomeSentence(MAX_ROUNDS)).toBe(
      `They ran out of rounds without agreeing, although a deal was possible. ${LIMITS}`,
    )
  })

  it('explains an agreement outside the limits', () => {
    expect(outcomeSentence(INVALID_DEAL)).toBe(
      `They agreed on $200, outside what one side could accept, so it does not count as a deal. ${LIMITS}`,
    )
  })

  it('explains a broken rule in plain words', () => {
    expect(outcomeSentence(PROTOCOL_ERROR)).toBe(
      `Broke the rules (invalid reply), so the negotiation was stopped. Turn 2, the seller: the reply was not a valid offer. ${LIMITS}`,
    )
  })

  it('says when no deal was possible at all', () => {
    const record = recordWith(NO_DEAL.turns, NO_DEAL.verdict, { buyer_max: 200, seller_min: 300 })
    expect(outcomeSentence(record)).toMatch(/no deal was possible here/)
  })
})

describe('pricedTurns', () => {
  it('keeps offers and acceptances, drops walk-aways and invalid replies', () => {
    const turns = [...NO_DEAL.turns, errorTurn('seller', 'x')]
    expect(pricedTurns(turns).map((p) => [p.turn, p.role, p.price])).toEqual([
      [1, 'buyer', 200],
      [2, 'seller', 380],
    ])
  })
})
