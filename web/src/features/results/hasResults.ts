import type { SweepDetail } from '../../api/types'

/** True once at least one negotiation finished and the experiment is no longer running. */
export function hasResults(detail: SweepDetail): boolean {
  return detail.status !== 'running' && detail.progress.done >= 1
}
