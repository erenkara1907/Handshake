import { describe, expect, it } from 'vitest'
import { duration, money, percent, range } from './format'

describe('percent', () => {
  it.each([
    [null, '-'],
    [Number.NaN, '-'],
    [Number.POSITIVE_INFINITY, '-'],
    [0, '0%'],
    [1, '100%'],
    [0.438, '44%'],
    [0.5, '50%'],
  ])('percent(%s) is %s', (value, expected) => {
    expect(percent(value)).toBe(expected)
  })
})

describe('range', () => {
  it('describes a likely range', () => {
    expect(range([0.438, 1])).toBe('likely 44% to 100%')
  })

  it('has a dash for a missing interval', () => {
    expect(range(null)).toBe('-')
  })

  it('never prints NaN', () => {
    expect(range([Number.NaN, 1])).not.toContain('NaN')
  })
})

describe('duration', () => {
  it.each([
    [0, 'a few seconds'],
    [4, 'a few seconds'],
    [30, 'about 30 seconds'],
    [59.6, 'about 1 minute'],
    [60, 'about 1 minute'],
    [95, 'about 2 minutes'],
    [3600, 'about 1 hour'],
    [7300, 'about 2 hours'],
    [-5, '-'],
    [Number.NaN, '-'],
  ])('duration(%s) is %s', (seconds, expected) => {
    expect(duration(seconds)).toBe(expected)
  })
})

describe('money', () => {
  it('formats whole prices with the currency', () => {
    expect(money(300, 'USD')).toBe('$300')
  })

  it('keeps cents when present', () => {
    expect(money(300.5, 'USD')).toBe('$300.50')
  })

  it('has a dash for no price', () => {
    expect(money(null, 'USD')).toBe('-')
  })

  it('falls back to the code for an unknown currency', () => {
    expect(money(300, 'not-a-currency')).toBe('300 not-a-currency')
  })

  it('shows the bare number when an older server sends no currency', () => {
    expect(money(300, undefined as unknown as string)).toBe('300')
    expect(money(300, '')).toBe('300')
  })
})
