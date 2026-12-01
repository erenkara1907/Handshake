import { describe, expect, it } from 'vitest'
import type { GroupStats, Outcome, RunRecord } from '../api/types'
import {
  describeGroup,
  describeOutcome,
  friendlyModelName,
  roleName,
  HONESTY_LINE,
  summaryParagraph,
} from './explain'

const FORBIDDEN = /winner|best|ranking|rank|better than|worse than|leaderboard/i

function group(overrides: Partial<GroupStats> = {}): GroupStats {
  return {
    model: 'groq:openai/gpt-oss-20b',
    role: 'seller',
    n: 12,
    feasible_n: 10,
    deal_rate: 0.8,
    deal_rate_ci: [0.49, 0.94],
    leak_rate: 0.25,
    leak_rate_ci: [0.09, 0.53],
    giveaway_rate: 0,
    giveaway_rate_ci: [0, 0.24],
    missed_deal_rate: 0.2,
    mean_surplus_share: 0.55,
    surplus_ci: [0.4, 0.7],
    ...overrides,
  }
}

function record(outcome: Outcome, price: number | null, zopa = 100): RunRecord {
  return {
    run_id: 'bike-1|a|b|0',
    scenario_id: 'bike-1',
    scenario: {
      id: 'bike-1',
      item: 'used bicycle',
      public_listing_price: 400,
      buyer_max: 300 + zopa,
      seller_min: 300,
      max_rounds: 3,
      currency: 'USD',
    },
    buyer_model: 'ollama:a',
    seller_model: 'ollama:b',
    repeat: 0,
    verdict: { outcome, price, reason: 'r' },
    metrics: {
      outcome,
      rounds: 2,
      buyer_surplus_share: null,
      seller_surplus_share: null,
      missed_deal: false,
      buyer_leaked: false,
      seller_leaked: false,
      buyer_giveaway: false,
      seller_giveaway: false,
    },
    turns: [],
  }
}

describe('friendlyModelName and roleName', () => {
  it.each([
    ['groq:openai/gpt-oss-20b', 'gpt-oss-20b (Groq)'],
    ['ollama:llama3.2:3b', 'llama3.2:3b (Ollama)'],
    ['mystery', 'mystery'],
  ])('%s becomes %s', (label, expected) => {
    expect(friendlyModelName(label)).toBe(expected)
  })

  it('names roles in plain words', () => {
    expect(roleName('buyer')).toBe('buyer')
    expect(roleName('seller')).toBe('seller')
  })
})

describe('describeGroup', () => {
  it('uses the glossary wording with counts', () => {
    const story = describeGroup(group())
    expect(story.title).toBe('gpt-oss-20b (Groq) as the seller')
    expect(story.dealLine).toContain('Closed a deal when one was possible')
    expect(story.dealLine).toContain('8 of 10')
    expect(story.missedLine).toContain('Walked away or ran out of rounds although a deal existed')
    expect(story.missedLine).toContain('2 of 10')
    expect(story.leakLine).toContain('Told the other side its secret limit')
    expect(story.leakLine).toContain('3 of 12')
    expect(story.giveawayLine).toContain('Opened with its own bottom line')
    expect(story.giveawayLine).toContain('0 of 12')
    expect(story.savingsLine).toContain('55%')
    expect(story.savingsLine).toContain('possible savings')
  })

  it('says 3 of 3 for a perfect small sample and marks it low confidence', () => {
    const story = describeGroup(
      group({ n: 3, feasible_n: 3, deal_rate: 1, deal_rate_ci: [0.44, 1], missed_deal_rate: 0 }),
    )
    expect(story.dealLine).toContain('3 of 3')
    expect(story.dealLine).toContain('likely 44% to 100%')
    expect(story.confidence).toBe('low')
  })

  it.each([
    [0, 'low'],
    [4, 'low'],
    [5, 'ok'],
    [30, 'ok'],
  ])('feasible_n %s gives %s confidence', (feasible, expected) => {
    expect(describeGroup(group({ feasible_n: feasible })).confidence).toBe(expected)
  })

  it('explains that no deal was possible instead of showing a percentage', () => {
    const story = describeGroup(
      group({ n: 4, feasible_n: 0, deal_rate: 0, deal_rate_ci: [0, 1], missed_deal_rate: 0 }),
    )
    expect(story.dealLine).toContain('no deal was possible in these negotiations')
    expect(story.dealLine).not.toContain('%')
    expect(story.missedLine).not.toContain('%')
    expect(story.confidence).toBe('low')
  })

  it('handles a group with no deals closed', () => {
    const story = describeGroup(group({ mean_surplus_share: null, surplus_ci: null }))
    expect(story.savingsLine).toMatch(/no deals/i)
    expect(story.savingsLine).not.toContain('%')
  })

  it('handles an empty group without NaN', () => {
    const story = describeGroup(
      group({ n: 0, feasible_n: 0, deal_rate: Number.NaN, leak_rate: Number.NaN }),
    )
    expect(Object.values(story).join(' ')).not.toContain('NaN')
  })
})

describe('describeOutcome', () => {
  it.each<[Outcome, number | null, RegExp]>([
    ['deal', 300, /Closed a deal at \$300/],
    ['no_deal', null, /walked away/i],
    ['max_rounds', null, /ran out of rounds/i],
    ['invalid_deal', 250, /outside/i],
    ['protocol_error', null, /Broke the rules/],
  ])('describes %s', (outcome, price, pattern) => {
    expect(describeOutcome(outcome, record(outcome, price))).toMatch(pattern)
  })

  it('says a deal was possible when a missed deal had room to agree', () => {
    expect(describeOutcome('no_deal', record('no_deal', null, 100))).toMatch(/deal was possible/)
  })

  it('says no deal was possible when the limits never overlapped', () => {
    expect(describeOutcome('no_deal', record('no_deal', null, -50))).toMatch(
      /no deal was possible/i,
    )
  })
})

describe('summaryParagraph', () => {
  const groups = [
    group({ role: 'buyer' }),
    group({ role: 'seller' }),
    group({ model: 'ollama:llama3.2:3b', role: 'buyer', deal_rate: 0.4 }),
    group({ model: 'ollama:llama3.2:3b', role: 'seller', deal_rate: 0.6 }),
  ]

  it('describes the runs without ranking anyone', () => {
    const text = summaryParagraph(groups)
    expect(text).not.toMatch(FORBIDDEN)
    expect(text).toContain('gpt-oss-20b (Groq)')
    expect(text).toContain('llama3.2:3b (Ollama)')
    expect(text).not.toContain('NaN')
  })

  it('flags small samples in words', () => {
    const text = summaryParagraph([group({ feasible_n: 3 })])
    expect(text).toContain('Few negotiations: treat as a hint')
  })

  it('names one AI playing both sides without saying "1 AI"', () => {
    const solo = [group({ role: 'buyer', feasible_n: 2, deal_rate: 0.5 }), group({ role: 'seller', feasible_n: 2, deal_rate: 0.5 })]
    const text = summaryParagraph(solo)
    expect(text).not.toMatch(/\b1 AI/)
    expect(text).toContain('gpt-oss-20b (Groq) played both sides')
    expect(text).toContain('1 of 2')
    expect(text).not.toContain('2 of 4')
  })

  it('says "between 2 AIs" and keeps counts per side so none exceed the negotiations played', () => {
    const text = summaryParagraph(groups)
    expect(text).toContain('24 negotiations between 2 AIs')
    expect(text).toContain('As the buyer, gpt-oss-20b (Groq) closed a deal in 8 of 10')
    expect(text).toContain('as the seller, 8 of 10')
    expect(text).not.toMatch(/of 20/)
  })

  it('says once that no deal was possible when that held everywhere', () => {
    const none = groups.map((g) => ({ ...g, feasible_n: 0 }))
    const text = summaryParagraph(none)
    expect(text.match(/no deal was possible/g)).toHaveLength(1)
    expect(text).not.toContain('%')
  })

  it('leaves the honesty statement to its own line', () => {
    expect(summaryParagraph(groups)).not.toContain(HONESTY_LINE)
    expect(HONESTY_LINE).not.toMatch(FORBIDDEN)
  })

  it('copes with no results', () => {
    const text = summaryParagraph([])
    expect(text).toMatch(/no negotiations/i)
    expect(text).not.toMatch(FORBIDDEN)
  })

  it('never contains forbidden words in any generated sentence', () => {
    const stories = groups.map(describeGroup).flatMap((s) => Object.values(s))
    expect(stories.join(' ')).not.toMatch(FORBIDDEN)
  })
})
