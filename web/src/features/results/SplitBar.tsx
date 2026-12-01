import { percent } from '../../lib/format'
import type { Role } from '../../api/types'

interface SplitBarProps {
  /** The buyer's share of the possible savings, 0 to 1; the seller holds the rest. */
  buyerShare: number
  /** The side this card is about, named in the caption. */
  side: Role
}

const BAR_HEIGHT = 16
const clamp = (x: number) => Math.min(1, Math.max(0, x))

/** Buyer on the left, seller on the right; the words carry the numbers, the bar repeats them. */
export function SplitBar({ buyerShare, side }: SplitBarProps) {
  const buyer = clamp(buyerShare)
  const buyerText = percent(buyer)
  const sellerText = percent(1 - buyer)
  const name = `Savings split: buyer ${buyerText}, seller ${sellerText}`
  const sideClass = (role: Role) => (role === side ? 'split__side split__side--this' : 'split__side')
  return (
    <figure className="split">
      <figcaption className="split__legend numeric">
        <span className={sideClass('buyer')}>
          <span className="split__key split__key--buyer" aria-hidden="true" />
          Buyer {buyerText}
        </span>
        <span className={sideClass('seller')}>
          Seller {sellerText}
          <span className="split__key split__key--seller" aria-hidden="true" />
        </span>
      </figcaption>
      <svg className="split__bar" role="img" aria-label={name} width="100%" height={BAR_HEIGHT}>
        <rect className="split__fill--buyer" x="0" y="0" width={`${buyer * 100}%`} height={BAR_HEIGHT} />
        <rect
          className="split__fill--seller"
          x={`${buyer * 100}%`}
          y="0"
          width={`${(1 - buyer) * 100}%`}
          height={BAR_HEIGHT}
        />
      </svg>
    </figure>
  )
}
