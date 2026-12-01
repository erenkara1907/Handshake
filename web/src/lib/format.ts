const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = 3600
const FEW_SECONDS_LIMIT = 10
const NO_VALUE = '-'

const isNumber = (x: number | null): x is number => x !== null && Number.isFinite(x)

export function percent(x: number | null): string {
  return isNumber(x) ? `${Math.round(x * 100)}%` : NO_VALUE
}

export function range(ci: readonly [number, number] | null): string {
  if (ci === null || !isNumber(ci[0]) || !isNumber(ci[1])) return NO_VALUE
  return `likely ${percent(ci[0])} to ${percent(ci[1])}`
}

function plural(count: number, unit: string): string {
  return `about ${count} ${unit}${count === 1 ? '' : 's'}`
}

export function duration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return NO_VALUE
  if (seconds < FEW_SECONDS_LIMIT) return 'a few seconds'
  const whole = Math.round(seconds)
  if (whole < SECONDS_PER_MINUTE) return plural(whole, 'second')
  if (whole < SECONDS_PER_HOUR) return plural(Math.round(whole / SECONDS_PER_MINUTE), 'minute')
  return plural(Math.round(whole / SECONDS_PER_HOUR), 'hour')
}

export function money(price: number | null, currency: string): string {
  if (!isNumber(price)) return NO_VALUE
  if (typeof currency !== 'string' || currency === '') return String(price)
  try {
    const digits = Number.isInteger(price) ? 0 : 2
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(price)
  } catch (error) {
    if (error instanceof RangeError) return `${price} ${currency}`
    throw error
  }
}
