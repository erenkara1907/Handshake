import { isDemo } from '../demo/mode'
import { api } from './client'
import type { SweepDetail, SweepEventMap, SweepEventName, SweepStatus } from './types'

const POLL_INTERVAL_MS = 2000
const MAX_CONSECUTIVE_ERRORS = 2
const EVENT_NAMES: readonly SweepEventName[] = [
  'snapshot',
  'progress',
  'run_started',
  'run_finished',
  'run_failed',
  'notice',
  'status',
]

export interface EventSourceLike {
  onerror: ((event: Event) => void) | null
  addEventListener(name: string, listener: (event: MessageEvent<string>) => void): void
  close(): void
}

export type SweepHandlers = {
  [K in SweepEventName]?: (data: SweepEventMap[K]) => void
} & { onError?: (error: unknown) => void }

export interface SubscribeDeps {
  EventSource?: new (url: string) => EventSourceLike
  sweep?: (id: string) => Promise<SweepDetail>
}

function isRunning(status: SweepStatus): boolean {
  return status === 'running'
}

/** Demo build: no stream and no polling, just the one recorded snapshot. */
function snapshotOnce(id: string, handlers: SweepHandlers, fetchSweep: (id: string) => Promise<SweepDetail>) {
  let isStopped = false
  fetchSweep(id).then(
    (detail) => !isStopped && handlers.snapshot?.(detail),
    (error: unknown) => !isStopped && handlers.onError?.(error),
  )
  return () => {
    isStopped = true
  }
}

/**
 * Streams a sweep's events. Closes itself when the sweep ends, and falls back to
 * polling `sweep(id)` after two stream errors in a row. Returns the unsubscribe.
 */
export function subscribeToSweep(
  id: string,
  handlers: SweepHandlers,
  deps: SubscribeDeps = {},
): () => void {
  const fetchSweep = deps.sweep ?? api.sweep
  if (isDemo()) return snapshotOnce(id, handlers, fetchSweep)
  const Source = deps.EventSource ?? EventSource
  const source = new Source(`/api/sweeps/${encodeURIComponent(id)}/events`)
  let isStopped = false
  let errorCount = 0
  let pollTimer: ReturnType<typeof setTimeout> | undefined

  const stop = () => {
    isStopped = true
    source.close()
    if (pollTimer !== undefined) clearTimeout(pollTimer)
  }

  const deliver = <K extends SweepEventName>(name: K, data: SweepEventMap[K]) => {
    if (isStopped) return
    handlers[name]?.(data as never)
    const isEnd =
      (name === 'snapshot' && !isRunning((data as SweepDetail).status)) ||
      (name === 'status' && !isRunning((data as SweepEventMap['status']).status))
    if (isEnd) stop()
  }

  const poll = async () => {
    try {
      deliver('snapshot', await fetchSweep(id))
    } catch (error) {
      handlers.onError?.(error)
    }
    if (!isStopped) pollTimer = setTimeout(() => void poll(), POLL_INTERVAL_MS)
  }

  for (const name of EVENT_NAMES) {
    source.addEventListener(name, (event) => {
      if (isStopped) return
      errorCount = 0
      try {
        deliver(name, JSON.parse(event.data) as never)
      } catch (error) {
        handlers.onError?.(error)
      }
    })
  }

  source.onerror = () => {
    if (isStopped) return
    errorCount += 1
    if (errorCount < MAX_CONSECUTIVE_ERRORS) return
    source.close()
    pollTimer = setTimeout(() => void poll(), POLL_INTERVAL_MS)
  }

  return stop
}
