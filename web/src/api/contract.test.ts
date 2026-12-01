import { describe, expect, it } from 'vitest'
import runRecord from '../test/fixtures/run_record.json'
import runs from '../test/fixtures/runs.json'
import summary from '../test/fixtures/summary.json'
import sweepDetail from '../test/fixtures/sweep_detail.json'
import sweepMeta from '../test/fixtures/sweep_meta.json'
import type {
  Interval,
  RunListItem,
  RunRecord,
  Summary,
  SweepDetail,
  SweepMeta,
} from './types'

// JSON imports widen tuples to arrays and literal unions to string; the shape must match exactly.
type Loose<T> = T extends string
  ? string
  : T extends Interval
    ? number[]
  : T extends readonly unknown[]
    ? Array<Loose<T[number]>>
    : T extends object
      ? { [K in keyof T]: Loose<T[K]> }
      : T

const typedMeta: Loose<SweepMeta> = sweepMeta
const typedDetail: Loose<SweepDetail> = sweepDetail
const typedSummary: Loose<Summary> = summary
const typedRuns: Array<Loose<RunListItem>> = runs
const typedRecord: Loose<RunRecord> = runRecord

const sorted = (value: object) => Object.keys(value).sort()

describe('backend contract (fixtures are generated from the real backend)', () => {
  it('sweep detail keys', () => {
    expect(sorted(typedDetail)).toEqual(
      [
        'config', 'created_at', 'current', 'id', 'name', 'notices',
        'planned', 'progress', 'status', 'updated_at',
      ].sort(),
    )
    expect(sorted(typedMeta)).toEqual(sorted(typedDetail).filter((k) => !['current', 'notices', 'progress'].includes(k)))
  })

  it('summary group keys', () => {
    expect(sorted(typedSummary)).toEqual(['groups', 'models', 'n_runs', 'outcomes'])
    expect(sorted(typedSummary.groups[0]!)).toEqual(
      [
        'deal_rate', 'deal_rate_ci', 'feasible_n', 'giveaway_rate', 'giveaway_rate_ci',
        'leak_rate', 'leak_rate_ci', 'mean_surplus_share', 'missed_deal_rate',
        'model', 'n', 'role', 'surplus_ci',
      ].sort(),
    )
  })

  it('run list and record keys', () => {
    expect(sorted(typedRuns[0]!)).toEqual(
      [
        'buyer_giveaway', 'buyer_leaked', 'buyer_model', 'currency', 'outcome', 'price', 'reason',
        'repeat', 'rounds', 'run_id', 'scenario_id', 'seller_giveaway', 'seller_leaked',
        'seller_model',
      ].sort(),
    )
    expect(sorted(typedRecord)).toEqual(
      [
        'buyer_model', 'metrics', 'repeat', 'run_id', 'scenario', 'scenario_id',
        'seller_model', 'turns', 'verdict',
      ].sort(),
    )
    expect(sorted(typedRecord.turns[0]!)).toEqual(['error', 'offer', 'raw', 'role'])
  })
})
