import type { GroupStats, RunListItem, Summary } from '../api/types'
import runs from './fixtures/runs.json'
import summary from './fixtures/summary.json'

export const SUMMARY = summary as unknown as Summary
export const RUNS = runs as RunListItem[]

export function groupWith(overrides: Partial<GroupStats>): GroupStats {
  return { ...(SUMMARY.groups[0] as GroupStats), ...overrides }
}

export function summaryWith(overrides: Partial<Summary>): Summary {
  return { ...SUMMARY, ...overrides }
}

export function runWith(overrides: Partial<RunListItem>): RunListItem {
  return { ...(RUNS[0] as RunListItem), ...overrides }
}
