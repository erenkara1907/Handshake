import type { Provider, SweepConfig } from '../../api/types'

/** Typical replies per negotiation (both sides together). Many close before the 6-round limit. */
export const REPLIES_PER_NEGOTIATION = 8
/** Groq's free tier allows roughly this many requests per minute, whatever we do in parallel. */
export const GROQ_REQUESTS_PER_MINUTE = 30
const SECONDS_PER_REPLY: Record<Provider, number> = { ollama: 3, groq: 1 }
const LOW_FACTOR = 0.7
const HIGH_FACTOR = 1.5
const SECONDS_PER_MINUTE = 60
const MINUTES_PER_HOUR = 60
const ROUND_TO_MINUTES = 5
const ROUND_FROM_MINUTES = 10

export interface EstimateInput extends Pick<SweepConfig, 'scenarios' | 'repeats' | 'concurrency'> {
  models: ReadonlyArray<{ provider: Provider }>
}

export interface Estimate {
  negotiations: number
  providerCalls: number
  minutesRange: readonly [number, number]
}

/**
 * Every model meets every model (itself included) as buyer and seller, so each model writes an
 * equal share of the replies. One typical duration, shown as roughly 0.7x to 1.5x, never below
 * what Groq's request limit allows.
 */
export function estimate(config: EstimateInput): Estimate {
  const modelCount = config.models.length
  const negotiations = config.scenarios * modelCount ** 2 * config.repeats
  const providerCalls = negotiations * REPLIES_PER_NEGOTIATION
  if (providerCalls === 0) return { negotiations: 0, providerCalls: 0, minutesRange: [0, 0] }
  const callsPerModel = providerCalls / modelCount
  const seconds = config.models.reduce((sum, m) => sum + callsPerModel * SECONDS_PER_REPLY[m.provider], 0)
  const parallel = Math.max(1, config.concurrency)
  const groqCalls = callsPerModel * config.models.filter((m) => m.provider === 'groq').length
  const groqFloor = groqCalls / GROQ_REQUESTS_PER_MINUTE
  const typical = Math.max(seconds / parallel / SECONDS_PER_MINUTE, groqFloor)
  const low = Math.max(1, Math.round(typical * LOW_FACTOR), Math.ceil(groqFloor))
  const high = Math.max(low, Math.round(typical * HIGH_FACTOR))
  return { negotiations, providerCalls, minutesRange: [low, high] }
}

const unit = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
const toHours = (minutes: number) => Math.max(1, Math.round(minutes / MINUTES_PER_HOUR))
const friendlyMinutes = (minutes: number) =>
  minutes < ROUND_FROM_MINUTES ? minutes : Math.round(minutes / ROUND_TO_MINUTES) * ROUND_TO_MINUTES

/** "about 3 to 10 minutes", "about 20 to 40 minutes", "about 30 minutes to 2 hours", "about 2 to 7 hours". */
export function timeRangeText([rawLow, rawHigh]: readonly [number, number]): string {
  if (rawHigh <= 0) return 'no time at all'
  const [low, high] = [friendlyMinutes(rawLow), friendlyMinutes(rawHigh)]
  if (high < MINUTES_PER_HOUR) {
    return low === high ? `about ${unit(high, 'minute')}` : `about ${low} to ${unit(high, 'minute')}`
  }
  if (low < MINUTES_PER_HOUR) return `about ${unit(low, 'minute')} to ${unit(toHours(high), 'hour')}`
  const [lowHours, highHours] = [toHours(low), toHours(high)]
  return lowHours === highHours ? `about ${unit(highHours, 'hour')}` : `about ${lowHours} to ${unit(highHours, 'hour')}`
}

const COUNT_FORMAT = new Intl.NumberFormat('en-US')
export const countText = (n: number) => COUNT_FORMAT.format(n)

/** "3 car sales, each played once" / "12 car sales, each played 3 times". */
export function sizeLine(scenarios: number, repeats: number): string {
  const times = repeats === 1 ? 'once' : `${repeats} times`
  return `${scenarios} car sale${scenarios === 1 ? '' : 's'}, each played ${times}`
}
