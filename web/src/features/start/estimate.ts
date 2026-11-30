import type { Provider, SweepConfig } from '../../api/types'

const SIDES = 2
const TURNS_PER_SIDE = 6
const SECONDS_PER_CALL_LOW = 1
const SECONDS_PER_CALL_HIGH = 5
/** Groq's free tier asks callers to wait between requests, so the slow end stretches. */
const SECONDS_PER_CALL_HIGH_GROQ = 12
const SECONDS_PER_MINUTE = 60
const MINUTES_PER_HOUR = 60

export interface EstimateInput extends Pick<SweepConfig, 'scenarios' | 'repeats' | 'concurrency'> {
  models: ReadonlyArray<{ provider: Provider }>
}

export interface Estimate {
  negotiations: number
  providerCalls: number
  minutesRange: readonly [number, number]
}

/** Rough plan: every model meets every model (itself included) as buyer and seller. */
export function estimate(config: EstimateInput): Estimate {
  const negotiations = config.scenarios * config.models.length ** 2 * config.repeats
  const providerCalls = negotiations * SIDES * TURNS_PER_SIDE
  if (providerCalls === 0) return { negotiations: 0, providerCalls: 0, minutesRange: [0, 0] }
  const usesGroq = config.models.some((m) => m.provider === 'groq')
  const slowest = usesGroq ? SECONDS_PER_CALL_HIGH_GROQ : SECONDS_PER_CALL_HIGH
  const parallel = Math.max(1, config.concurrency)
  const low = Math.max(1, Math.round((providerCalls * SECONDS_PER_CALL_LOW) / parallel / SECONDS_PER_MINUTE))
  const high = Math.max(low, Math.ceil((providerCalls * slowest) / SECONDS_PER_MINUTE))
  return { negotiations, providerCalls, minutesRange: [low, high] }
}

const unit = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
const toHours = (minutes: number) => Math.max(1, Math.round(minutes / MINUTES_PER_HOUR))

/** "about 3 to 10 minutes", "about 30 minutes to 2 hours", "about 2 to 7 hours". */
export function timeRangeText([low, high]: readonly [number, number]): string {
  if (high <= 0) return 'no time at all'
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
