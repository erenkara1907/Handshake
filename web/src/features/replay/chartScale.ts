/** Pure geometry for the price chart: a linear scale with round tick values. */

const NICE_STEPS = [1, 2, 2.5, 5, 10]
const TARGET_TICKS = 4
const DOMAIN_PAD = 0.08

export interface Box {
  width: number
  height: number
  top: number
  right: number
  bottom: number
  left: number
}

function niceStep(span: number): number {
  const raw = span / TARGET_TICKS
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const nice = NICE_STEPS.find((s) => s * magnitude >= raw) ?? 10
  return nice * magnitude
}

/** Round ticks covering every value, with a little air above and below. */
export function priceTicks(values: readonly number[]): number[] {
  const finite = values.filter(Number.isFinite)
  if (finite.length === 0) return [0, 1]
  const lo = Math.min(...finite)
  const hi = Math.max(...finite)
  const pad = Math.max((hi - lo) * DOMAIN_PAD, Math.abs(hi) * 0.05, 1)
  const step = niceStep(hi - lo + 2 * pad)
  const start = Math.floor((lo - pad) / step) * step
  const end = Math.ceil((hi + pad) / step) * step
  const count = Math.round((end - start) / step)
  return Array.from({ length: count + 1 }, (_, i) => start + i * step)
}

export function yScale(ticks: readonly number[], box: Box): (price: number) => number {
  const lo = ticks[0] ?? 0
  const hi = ticks[ticks.length - 1] ?? 1
  const plot = box.height - box.top - box.bottom
  return (price) => box.top + plot - ((price - lo) / (hi - lo || 1)) * plot
}

/** Turn numbers are 1-based; with one turn the point sits in the middle. */
export function xScale(turnCount: number, box: Box): (turn: number) => number {
  const plot = box.width - box.left - box.right
  if (turnCount <= 1) return () => box.left + plot / 2
  return (turn) => box.left + ((turn - 1) / (turnCount - 1)) * plot
}

/** Below this many pixels between neighbouring turn labels they start to touch. */
const MIN_LABEL_GAP = 22

/** Turn numbers to label on the x-axis: all when they fit, otherwise every nth plus the first and last. */
export function turnLabels(turnCount: number, plotWidth: number): number[] {
  if (turnCount <= 1) return [1]
  const gap = plotWidth / (turnCount - 1)
  const every = Math.max(1, Math.ceil(MIN_LABEL_GAP / gap))
  const turns: number[] = []
  for (let turn = 1; turn <= turnCount; turn += every) turns.push(turn)
  const lastShown = turns.at(-1) ?? 1
  if (lastShown === turnCount) return turns
  const isCrowded = (turnCount - lastShown) * gap < MIN_LABEL_GAP
  return [...(isCrowded && turns.length > 1 ? turns.slice(0, -1) : turns), turnCount]
}
