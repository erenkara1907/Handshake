import type { ReactNode } from 'react'
import type { Outcome } from '../../api/types'
import { patternId } from './resultsText'

/** Every outcome gets its own texture as well as its colour, so it reads in grey, print and forced colours. */
const TILE = 8
const SWATCH = 14

const TEXTURES: Record<Outcome, ReactNode> = {
  deal: null,
  invalid_deal: <circle className="outcome-texture" cx={TILE / 2} cy={TILE / 2} r="1.5" />,
  no_deal: (
    <path
      className="outcome-texture outcome-texture--line"
      d={`M0 ${TILE}L${TILE} 0M-2 2L2 -2M${TILE - 2} ${TILE + 2}L${TILE + 2} ${TILE - 2}`}
    />
  ),
  max_rounds: <path className="outcome-texture outcome-texture--line" d={`M0 ${TILE / 2}H${TILE}`} />,
  protocol_error: (
    <path className="outcome-texture outcome-texture--line" d={`M0 0L${TILE} ${TILE}M${TILE} 0L0 ${TILE}`} />
  ),
}

export function OutcomePatterns({ prefix, outcomes }: { prefix: string; outcomes: readonly Outcome[] }) {
  return (
    <svg className="outcome-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        {outcomes.map((outcome) => (
          <pattern
            key={outcome}
            id={patternId(prefix, outcome)}
            width={TILE}
            height={TILE}
            patternUnits="userSpaceOnUse"
          >
            <rect className={`outcome-fill--${outcome}`} width={TILE} height={TILE} />
            {TEXTURES[outcome]}
          </pattern>
        ))}
      </defs>
    </svg>
  )
}

/** A small square in the outcome's colour and texture, placed next to its words. */
export function OutcomeSwatch({ prefix, outcome }: { prefix: string; outcome: Outcome }) {
  return (
    <svg className="outcome-swatch" width={SWATCH} height={SWATCH} aria-hidden="true" focusable="false">
      <rect width={SWATCH} height={SWATCH} rx="3" fill={`url(#${patternId(prefix, outcome)})`} />
    </svg>
  )
}
