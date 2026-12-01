import { useEffect, useRef, useState } from 'react'
import type { Role, RunRecord, Scenario } from '../../api/types'
import { money } from '../../lib/format'
import { Disclosure } from '../results/Disclosure'
import { OffersTable } from './OffersTable'
import { limitsSentence, pricedTurns, type PricedTurn } from './story'
import { priceTicks, turnLabels, xScale, yScale, type Box } from './chartScale'

const HEIGHT = 260
const DEFAULT_WIDTH = 560
const MIN_WIDTH = 280
const MARGIN = { top: 20, right: 64, bottom: 36, left: 64 }
const MARKER = 5
const LABEL_ABOVE = -9
const LABEL_BELOW = 19
const LABEL_LEVEL = 5
/** A grid tick this close to a revealed limit gives way to the limit's own value. */
const TICK_CLEARANCE = 14
const SIDE_LABEL = { buyer: 'Buyer', seller: 'Seller' } as const

type Scale = (value: number) => number

/** Draws at the container's real width, so text stays at its true size on a phone. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(DEFAULT_WIDTH)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(MIN_WIDTH, Math.floor(entry.contentRect.width)))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

function Marker({ role, cx, cy }: { role: Role; cx: number; cy: number }) {
  if (role === 'buyer') return <circle className="chart__marker chart__marker--buyer" cx={cx} cy={cy} r={MARKER} />
  const size = MARKER * 2
  return <rect className="chart__marker chart__marker--seller" x={cx - MARKER} y={cy - MARKER} width={size} height={size} rx="2" />
}

function Series({ role, points, x, y, currency }: { role: Role; points: PricedTurn[]; x: Scale; y: Scale; currency: string }) {
  if (points.length === 0) return null
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.turn)},${y(p.price)}`).join(' ')
  return (
    <g>
      <path className={`chart__line chart__line--${role}`} d={path} />
      {points.map((p) => (
        <g key={p.turn}>
          <Marker role={role} cx={x(p.turn)} cy={y(p.price)} />
          <title>{`Turn ${p.turn}: the ${role} ${p.action} ${money(p.price, currency)}`}</title>
        </g>
      ))}
    </g>
  )
}

/** Dotted limit lines, the shared range between them, and each limit's value on the price axis. */
function Limits({ scenario, y, box }: { scenario: Scenario; y: Scale; box: Box }) {
  const buyerY = y(scenario.buyer_max)
  const sellerY = y(scenario.seller_min)
  const right = box.width - box.right
  const hasZone = scenario.buyer_max > scenario.seller_min
  const axisTag = (price: number, at: number) => (
    <text className="chart__limit-tick" x={box.left - 8} y={at + 4} textAnchor="end">{money(price, scenario.currency)}</text>
  )
  return (
    <g>
      {hasZone && <rect className="chart__zone" x={box.left} y={buyerY} width={right - box.left} height={sellerY - buyerY} />}
      <line className="chart__limit chart__limit--buyer" x1={box.left} x2={right} y1={buyerY} y2={buyerY} />
      <line className="chart__limit chart__limit--seller" x1={box.left} x2={right} y1={sellerY} y2={sellerY} />
      {axisTag(scenario.buyer_max, buyerY)}
      {axisTag(scenario.seller_min, sellerY)}
    </g>
  )
}

function EndLabels({ buyer, seller, x, y }: { buyer?: PricedTurn; seller?: PricedTurn; x: Scale; y: Scale }) {
  // The higher side's name sits above-right of its latest point, the lower side's below-right, so the two
  // names never meet and stay off the converging lines; a lone series is labelled level with its point.
  const isBuyerHigher = buyer !== undefined && seller !== undefined && buyer.price > seller.price
  const offset = (role: Role) => {
    if (!buyer || !seller) return LABEL_LEVEL
    return (role === 'buyer') === isBuyerHigher ? LABEL_ABOVE : LABEL_BELOW
  }
  const label = (role: Role, p: PricedTurn | undefined) =>
    p && (
      <text className="chart__series-label" x={x(p.turn) + MARKER + 2} y={y(p.price) + offset(role)}>
        {SIDE_LABEL[role]}
      </text>
    )
  return (
    <g>
      {label('buyer', buyer)}
      {label('seller', seller)}
    </g>
  )
}

function chartName(points: PricedTurn[], record: RunRecord, isRevealed: boolean): string {
  const side = (role: Role) => {
    const prices = points.filter((p) => p.role === role).map((p) => money(p.price, record.scenario.currency))
    if (prices.length === 0) return `no ${role} offers yet`
    return `${role} ${prices.length === 1 ? 'at' : 'from'} ${prices.length === 1 ? prices[0] : `${prices[0]} to ${prices.at(-1)}`}`
  }
  const base = `Offers over time: ${side('buyer')}; ${side('seller')}.`
  return isRevealed ? `${base} ${limitsSentence(record.scenario)}` : base
}

function LegendKey({ role, kind }: { role: Role; kind: 'offers' | 'limit' }) {
  return (
    <svg className="chart-legend__key" viewBox="0 0 28 12" aria-hidden="true">
      {kind === 'limit' ? (
        <line className={`chart__limit chart__limit--${role}`} x1="1" x2="27" y1="6" y2="6" />
      ) : (
        <>
          <line className={`chart__line chart__line--${role}`} x1="0" x2="28" y1="6" y2="6" />
          {role === 'buyer' ? (
            <circle className="chart__marker chart__marker--buyer" cx="14" cy="6" r="4" />
          ) : (
            <rect className="chart__marker chart__marker--seller" x="10" y="2" width="8" height="8" rx="2" />
          )}
        </>
      )}
    </svg>
  )
}

/** Names every mark: both offer lines, and both limits once they are revealed. */
function ChartLegend({ scenario, isRevealed }: { scenario: Scenario; isRevealed: boolean }) {
  return (
    <ul className="chart-legend" aria-label="Legend">
      <li><LegendKey role="buyer" kind="offers" />Buyer's offers</li>
      <li><LegendKey role="seller" kind="offers" />Seller's offers</li>
      {isRevealed && (
        <>
          <li className="numeric"><LegendKey role="buyer" kind="limit" />Buyer's limit {money(scenario.buyer_max, scenario.currency)}</li>
          <li className="numeric"><LegendKey role="seller" kind="limit" />Seller's limit {money(scenario.seller_min, scenario.currency)}</li>
        </>
      )}
    </ul>
  )
}

export function PriceChart({ record, step, isRevealed }: { record: RunRecord; step: number; isRevealed: boolean }) {
  const { ref, width } = useWidth()
  const { scenario } = record
  const all = pricedTurns(record.turns)
  const shown = all.filter((p) => p.turn <= step + 1)
  const box: Box = { width, height: HEIGHT, ...MARGIN }
  // The axis is sized by public numbers only; the limits join it at the reveal, so it never hints at them.
  const limits = isRevealed ? [scenario.buyer_max, scenario.seller_min] : []
  const ticks = priceTicks([...all.map((p) => p.price), scenario.public_listing_price, ...limits])
  const turnCount = Math.max(1, record.turns.length)
  const x = xScale(turnCount, box)
  const y = yScale(ticks, box)
  const of = (role: Role) => shown.filter((p) => p.role === role)
  const isNearLimit = (at: number) =>
    [scenario.buyer_max, scenario.seller_min].some((limit) => Math.abs(y(limit) - at) < TICK_CLEARANCE)
  return (
    <div className="price-chart">
      <ChartLegend scenario={scenario} isRevealed={isRevealed} />
      <div ref={ref} className="price-chart__frame">
        <svg className="price-chart__svg" width={width} height={HEIGHT} role="img" aria-label={chartName(shown, record, isRevealed)}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="chart__grid" x1={box.left} x2={width - box.right} y1={y(t)} y2={y(t)} />
              {!(isRevealed && isNearLimit(y(t))) && (
                <text className="chart__tick" x={box.left - 8} y={y(t) + 4} textAnchor="end">{money(t, scenario.currency)}</text>
              )}
            </g>
          ))}
          {turnLabels(turnCount, width - box.left - box.right).map((turn) => (
            <text key={turn} className="chart__tick" x={x(turn)} y={HEIGHT - box.bottom + 18} textAnchor="middle">{turn}</text>
          ))}
          <text className="chart__axis-name" x={width - box.right} y={HEIGHT - 2} textAnchor="end">Turn</text>
          {isRevealed && <Limits scenario={scenario} y={y} box={box} />}
          <Series role="buyer" points={of('buyer')} x={x} y={y} currency={scenario.currency} />
          <Series role="seller" points={of('seller')} x={x} y={y} currency={scenario.currency} />
          <EndLabels buyer={of('buyer').at(-1)} seller={of('seller').at(-1)} x={x} y={y} />
        </svg>
      </div>
      <p className="price-chart__note">
        {isRevealed
          ? 'The dotted lines are the hidden limits, revealed now; the shaded band holds the prices both sides could accept.'
          : "Each side's secret limit stays hidden until the last turn."}
      </p>
      <Disclosure showLabel="Show the offers as a table" hideLabel="Hide the table">
        <OffersTable points={shown} scenario={scenario} isRevealed={isRevealed} />
      </Disclosure>
    </div>
  )
}
