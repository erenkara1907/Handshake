import { describe, expect, it } from 'vitest'
import type { Provider } from '../../api/types'
import { estimate, timeRangeText } from './estimate'

const models = (...providers: Provider[]) => providers.map((provider) => ({ provider }))

describe('estimate', () => {
  it('counts every model against every model, as both sides, per car sale and repeat', () => {
    // Must equal the server's SweepConfig.planned (scenarios * models^2 * repeats): 12 * 4 * 3.
    // The task brief's example said 432, which contradicts its own formula and the backend.
    const result = estimate({ models: models('ollama', 'ollama'), scenarios: 12, repeats: 3, concurrency: 1 })
    expect(result.negotiations).toBe(144)
    expect(result.providerCalls).toBe(144 * 2 * 6)
  })

  it('one model plays itself', () => {
    expect(estimate({ models: models('ollama'), scenarios: 3, repeats: 1, concurrency: 1 }).negotiations).toBe(3)
  })

  it('gives a range with the low end below the high end', () => {
    const [low, high] = estimate({ models: models('ollama'), scenarios: 3, repeats: 1, concurrency: 1 }).minutesRange
    expect(low).toBeGreaterThanOrEqual(1)
    expect(high).toBeGreaterThan(low)
  })

  it('widens the range when any model runs on Groq (free-tier waits)', () => {
    const base = { scenarios: 12, repeats: 3, concurrency: 1 }
    const local = estimate({ ...base, models: models('ollama', 'ollama') }).minutesRange
    const mixed = estimate({ ...base, models: models('ollama', 'groq') }).minutesRange
    expect(mixed[1] - mixed[0]).toBeGreaterThan(local[1] - local[0])
    expect(mixed[1]).toBeGreaterThan(local[1])
  })

  it('more negotiations at the same time can only shorten the low end', () => {
    const base = { scenarios: 12, repeats: 3, models: models('ollama') }
    const one = estimate({ ...base, concurrency: 1 }).minutesRange
    const three = estimate({ ...base, concurrency: 3 }).minutesRange
    expect(three[0]).toBeLessThan(one[0])
    expect(three[1]).toBe(one[1])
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
    [[30, 90], 'about 30 minutes to 2 hours'],
    [[90, 400], 'about 2 to 7 hours'],
    [[120, 120], 'about 2 hours'],
  ] as const)('%j reads %s', (range, text) => {
    expect(timeRangeText(range)).toBe(text)
  })
})
