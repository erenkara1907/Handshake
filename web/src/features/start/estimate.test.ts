import { describe, expect, it } from 'vitest'
import type { Provider } from '../../api/types'
import { estimate, GROQ_REQUESTS_PER_MINUTE, REPLIES_PER_NEGOTIATION, timeRangeText } from './estimate'

const models = (...providers: Provider[]) => providers.map((provider) => ({ provider }))
const STANDARD = { scenarios: 12, repeats: 3 }
const ratio = ([low, high]: readonly [number, number]) => high / low

describe('estimate', () => {
  it('counts every model against every model, as both sides, per car sale and repeat', () => {
    // Must equal the server's SweepConfig.planned (scenarios * models^2 * repeats): 12 * 4 * 3.
    // The task brief's example said 432, which contradicts its own formula and the backend.
    const result = estimate({ ...STANDARD, models: models('ollama', 'ollama'), concurrency: 1 })
    expect(result.negotiations).toBe(144)
    expect(result.providerCalls).toBe(144 * REPLIES_PER_NEGOTIATION)
  })

  it('one model plays itself', () => {
    expect(estimate({ models: models('ollama'), scenarios: 3, repeats: 1, concurrency: 1 }).negotiations).toBe(3)
  })

  it.each([
    ['local', models('ollama', 'ollama')],
    ['mixed', models('ollama', 'groq')],
    ['online', models('groq', 'groq')],
  ])('gives a narrow range around one typical figure (%s)', (_name, chosen) => {
    for (const size of [STANDARD, { scenarios: 30, repeats: 3 }]) {
      const range = estimate({ ...size, models: chosen, concurrency: 1 }).minutesRange
      expect(range[1]).toBeGreaterThan(range[0])
      expect(ratio(range)).toBeLessThanOrEqual(2.2)
    }
  })

  it('more negotiations at the same time never widen the range', () => {
    for (const chosen of [models('ollama'), models('ollama', 'groq'), models('groq', 'groq')]) {
      const one = estimate({ ...STANDARD, models: chosen, concurrency: 1 }).minutesRange
      const three = estimate({ ...STANDARD, models: chosen, concurrency: 3 }).minutesRange
      expect(three[1] - three[0]).toBeLessThanOrEqual(one[1] - one[0])
      expect(three[1]).toBeLessThanOrEqual(one[1])
    }
  })

  it("never promises less than Groq's free-tier request limit allows", () => {
    const plan = estimate({ ...STANDARD, models: models('groq', 'groq'), concurrency: 3 })
    expect(plan.negotiations).toBe(144)
    const floorMinutes = plan.providerCalls / GROQ_REQUESTS_PER_MINUTE
    expect(plan.minutesRange[0]).toBeGreaterThanOrEqual(floorMinutes)
  })

  it('a quick try with two local AIs takes minutes, not hours', () => {
    const plan = estimate({ models: models('ollama', 'ollama'), scenarios: 3, repeats: 1, concurrency: 1 })
    expect(plan.minutesRange[1]).toBeLessThan(60)
    expect(timeRangeText(plan.minutesRange)).toMatch(/minutes$/)
  })

  it('is zero with no models', () => {
    expect(estimate({ models: [], scenarios: 3, repeats: 1, concurrency: 1 })).toEqual({
      negotiations: 0,
      providerCalls: 0,
      minutesRange: [0, 0],
    })
  })
})

describe('timeRangeText', () => {
  it.each([
    [[0, 0], 'no time at all'],
    [[1, 1], 'about 1 minute'],
    [[1, 3], 'about 1 to 3 minutes'],
    [[21, 38], 'about 20 to 40 minutes'],
    [[13, 28], 'about 15 to 30 minutes'],
    [[30, 90], 'about 30 minutes to 2 hours'],
    [[90, 400], 'about 2 to 7 hours'],
    [[120, 120], 'about 2 hours'],
  ] as const)('%j reads %s', (range, text) => {
    expect(timeRangeText(range)).toBe(text)
  })
})
