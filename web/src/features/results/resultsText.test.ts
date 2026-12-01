import { describe, expect, it } from 'vitest'
import { runWith } from '../../test/resultsFixtures'
import { outcomeCountText, pairingText, rulesLine, runSentence, scenarioLabel } from './resultsText'

describe('scenarioLabel', () => {
  it.each([
    ['scenario-42-0', 'Scenario 1'],
    ['scenario-42-11', 'Scenario 12'],
    ['bike-1', 'bike-1'],
  ])('%s reads as %s', (id, expected) => {
    expect(scenarioLabel(id)).toBe(expected)
  })
})

describe('runSentence', () => {
  it('reads a deal like a sentence with the price and rounds', () => {
    expect(runSentence(runWith({ scenario_id: 'scenario-7-2', price: 15000, rounds: 2 }))).toBe(
      'Scenario 3: deal at $15,000 after 2 rounds',
    )
  })

  it.each([
    ['no_deal', 1, 'one side walked away after 1 round'],
    ['max_rounds', 6, 'no agreement within 6 rounds'],
    ['protocol_error', 1, 'an AI broke the rules (invalid reply) after 1 round'],
  ] as const)('%s', (outcome, rounds, tail) => {
    expect(runSentence(runWith({ outcome, rounds, price: null }))).toBe(`bike-1: ${tail}`)
  })

  it('says an agreement outside the limits does not count', () => {
    expect(runSentence(runWith({ outcome: 'invalid_deal', price: 250 }))).toMatch(/outside the limits/)
  })
})

describe('pairingText and outcomeCountText', () => {
  it('names both sides, or one AI playing both', () => {
    expect(pairingText(runWith({}))).toBe('llama3.2:3b (Ollama) buying from gpt-oss-20b (Groq)')
    expect(pairingText(runWith({ seller_model: 'ollama:llama3.2:3b' }))).toBe(
      'llama3.2:3b (Ollama) playing both sides',
    )
  })

  it('counts outcomes in words', () => {
    expect(outcomeCountText('deal', 1)).toBe('1 deal closed')
    expect(outcomeCountText('deal', 2)).toBe('2 deals closed')
    expect(outcomeCountText('protocol_error', 3)).toBe('3 broke the rules')
  })
})

describe('rulesLine', () => {
  it('is silent when nobody broke the rules', () => {
    expect(rulesLine([{ scenario_id: 'a', counts: { deal: 2 } }])).toBeNull()
  })

  it('says every negotiation broke the rules when that is all there is', () => {
    expect(rulesLine([{ scenario_id: 'a', counts: { protocol_error: 3 } }])).toBe(
      'Every negotiation (3 of 3) was stopped because an AI broke the rules (invalid reply).',
    )
  })

  it('counts the share otherwise', () => {
    expect(
      rulesLine([
        { scenario_id: 'a', counts: { deal: 2, protocol_error: 1 } },
        { scenario_id: 'b', counts: { no_deal: 1 } },
      ]),
    ).toBe('In 1 of 4 negotiations an AI broke the rules (invalid reply), so it was stopped early.')
  })
})
