import { describe, expect, it } from 'vitest'
import { FORBIDDEN, group } from '../test/groupFixture'
import { describeGroup, HONESTY_LINE, summaryParagraph } from './explain'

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
    expect(summaryParagraph(groups)).toBe(
      'These results cover 24 negotiations between 2 AIs. ' +
        'gpt-oss-20b (Groq): as the buyer, it closed a deal in 8 of 10 negotiations where one was possible; ' +
        'as the seller, in 8 of 10. ' +
        'llama3.2:3b (Ollama): as the buyer, it closed a deal in 4 of 10 negotiations where one was possible; ' +
        'as the seller, in 6 of 10.',
    )
  })

  it('does not invent a side an AI has not played yet (stopped experiment)', () => {
    const partial = [
      group({ model: 'ollama:llama3.2:3b', role: 'buyer', n: 3, feasible_n: 2, deal_rate: 0.5 }),
      group({ model: 'ollama:llama3.2:3b', role: 'seller', n: 1, feasible_n: 1, deal_rate: 1 }),
      group({ role: 'seller', n: 2, feasible_n: 1, deal_rate: 0 }),
    ]
    expect(summaryParagraph(partial)).toBe(
      'These results cover 3 negotiations between 2 AIs. ' +
        'llama3.2:3b (Ollama): as the buyer, it closed a deal in 1 of 2 negotiations where one was possible; ' +
        'as the seller, in 1 of 1. ' +
        'gpt-oss-20b (Groq): it has not played as the buyer yet; ' +
        'as the seller, it closed a deal in 0 of 1 negotiations where one was possible. ' +
        'Few negotiations: treat as a hint.',
    )
  })

  it('reads the committed fixture, where each AI played one side only, without false claims', () => {
    const text = summaryParagraph([
      group({ role: 'seller', n: 3, feasible_n: 2, deal_rate: 0.5 }),
      group({ model: 'ollama:llama3.2:3b', role: 'buyer', n: 3, feasible_n: 0, deal_rate: 0 }),
    ])
    expect(text).toBe(
      'These results cover 3 negotiations between 2 AIs. ' +
        'gpt-oss-20b (Groq): it has not played as the buyer yet; ' +
        'as the seller, it closed a deal in 1 of 2 negotiations where one was possible. ' +
        'llama3.2:3b (Ollama): as the buyer, no deal was possible; it has not played as the seller yet. ' +
        'Few negotiations: treat as a hint.',
    )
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
