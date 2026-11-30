import type { SweepMeta, SweepStatus } from '../../api/types'
import type { BadgeVariant } from '../../components/Badge'

export const STATUS_BADGES: Record<SweepStatus, { variant: BadgeVariant; label: string }> = {
  running: { variant: 'info', label: 'Running' },
  completed: { variant: 'good', label: 'Finished' },
  stopped: { variant: 'neutral', label: 'Stopped' },
  interrupted: { variant: 'warn', label: 'Interrupted' },
}

const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})

/** "27 Nov, 09:00" in the viewer's time zone, or the raw text when it is not a date. */
export function startedAt(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? iso : DATE_FORMAT.format(date)
}

export function sweepTitle(meta: Pick<SweepMeta, 'name' | 'created_at'>): string {
  const name = meta.name?.trim()
  return name ? name : `Experiment of ${startedAt(meta.created_at)}`
}

export function sweepPath(id: string): string {
  return `/experiments/${encodeURIComponent(id)}`
}

/** Newest first, at most `limit`. Returns a new array. */
export function latestFirst(sweeps: readonly SweepMeta[], limit: number): SweepMeta[] {
  return [...sweeps].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit)
}
