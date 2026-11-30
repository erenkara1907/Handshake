import { useState } from 'react'
import { api } from '../../api/client'
import type { SweepStatus } from '../../api/types'
import { errorText } from '../../lib/useResource'

interface Handlers {
  onStatus: (status: SweepStatus) => void
  onResumed: () => void
  onDeleted: () => void
}

type Pending = 'stop' | 'resume' | 'delete' | null

/** Stop, resume and delete for one sweep, with the pending step and the last failure. */
export function useSweepActions(id: string, { onStatus, onResumed, onDeleted }: Handlers) {
  const [pending, setPending] = useState<Pending>(null)
  const [error, setError] = useState<string | null>(null)
  const [isStopRequested, setIsStopRequested] = useState(false)

  const run = async (step: Exclude<Pending, null>, action: () => Promise<void>) => {
    setPending(step)
    setError(null)
    try {
      await action()
    } catch (failure) {
      setError(errorText(failure))
    } finally {
      setPending((current) => (current === step ? null : current))
    }
  }

  const stop = () =>
    run('stop', async () => {
      const meta = await api.stopSweep(id)
      setIsStopRequested(true)
      // The status event normally ends "Stopping..."; a reply that already says so is final.
      if (meta.status !== 'running') onStatus(meta.status)
    })

  const resume = () =>
    run('resume', async () => {
      const meta = await api.resumeSweep(id)
      onStatus(meta.status)
      setIsStopRequested(false)
      onResumed()
    })

  const remove = () =>
    run('delete', async () => {
      await api.deleteSweep(id)
      onDeleted()
    })

  const clearError = () => setError(null)

  return { pending, isStopRequested, error, stop, resume, remove, clearError }
}
