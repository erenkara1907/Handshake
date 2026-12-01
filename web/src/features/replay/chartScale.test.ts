import { describe, expect, it } from 'vitest'
import { priceTicks, xScale, yScale, type Box } from './chartScale'

const BOX: Box = { width: 400, height: 200, top: 0, right: 0, bottom: 0, left: 0 }

describe('chart scale', () => {
  it('picks round ticks that cover every value with some air', () => {
    const ticks = priceTicks([200, 340, 350, 250])
    expect(ticks[0]).toBeLessThan(200)
    expect(ticks.at(-1)).toBeGreaterThan(350)
    expect(ticks.every((t) => t % 50 === 0)).toBe(true)
  })

  it('maps the lowest tick to the bottom and the first turn to the left', () => {
    const ticks = [0, 100]
    expect(yScale(ticks, BOX)(0)).toBe(200)
    expect(yScale(ticks, BOX)(100)).toBe(0)
    expect(xScale(3, BOX)(1)).toBe(0)
    expect(xScale(3, BOX)(3)).toBe(400)
    expect(xScale(1, BOX)(1)).toBe(200)
  })
})
