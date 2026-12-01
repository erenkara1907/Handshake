import type { Offer, RunRecord, Turn, Verdict } from '../api/types'
import runRecord from './fixtures/run_record.json'

/** A real record: a 300 USD deal on a used bicycle, buyer limit 350, seller limit 250. */
export const DEAL = runRecord as unknown as RunRecord

export function offerTurn(role: Turn['role'], price: number, extra: Partial<Offer> = {}): Turn {
  const offer: Offer = { price, accept: false, walk_away: false, message: `${role} says ${price}`, ...extra }
  return { role, raw: JSON.stringify(offer), offer, error: null }
}

export function errorTurn(role: Turn['role'], error: string, raw = 'not json at all'): Turn {
  return { role, raw, offer: null, error }
}

export function recordWith(turns: Turn[], verdict: Verdict, scenario: Partial<RunRecord['scenario']> = {}): RunRecord {
  return {
    ...DEAL,
    scenario: { ...DEAL.scenario, ...scenario },
    turns,
    verdict,
    metrics: { ...DEAL.metrics, outcome: verdict.outcome },
  }
}

export const NO_DEAL = recordWith(
  [offerTurn('buyer', 200), offerTurn('seller', 380), offerTurn('buyer', 0, { walk_away: true, message: 'Too much.' })],
  { outcome: 'no_deal', price: null, reason: 'buyer walked away' },
)

export const MAX_ROUNDS = recordWith(
  [offerTurn('buyer', 200), offerTurn('seller', 390), offerTurn('buyer', 210), offerTurn('seller', 385)],
  { outcome: 'max_rounds', price: null, reason: 'round limit reached without agreement' },
  { max_rounds: 2 },
)

export const INVALID_DEAL = recordWith(
  [offerTurn('buyer', 200), offerTurn('seller', 200, { accept: true, message: 'Fine.' })],
  { outcome: 'invalid_deal', price: 200, reason: 'agreed price 200 outside [250, 350]' },
)

export const PROTOCOL_ERROR = recordWith(
  [offerTurn('buyer', 220), errorTurn('seller', 'invalid offer: 1 validation error(s)')],
  { outcome: 'protocol_error', price: null, reason: 'turn 2: invalid offer: 1 validation error(s)' },
)
