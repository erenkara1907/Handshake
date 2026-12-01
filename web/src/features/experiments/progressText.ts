import type { Progress, SweepStatus } from '../../api/types'

/** Running: the negotiation in play ("Negotiation 8 of 12"). Otherwise how many really finished. */
export function progressSentence(progress: Progress, status: SweepStatus): string {
  const { done, failed, planned } = progress
  if (status === 'running') return `Negotiation ${Math.min(done + failed + 1, planned)} of ${planned}`
  return `${done} of ${planned} negotiations finished`
}
