import { useCallback, useEffect, useState } from 'react'
import { ApiError, api } from '../../api/client'
import { subscribeToSweep } from '../../api/events'
import type { Notice, SweepDetail, SweepStatus } from '../../api/types'
import { errorText } from '../../lib/useResource'

const NOT_FOUND = 404
const MAX_NOTICES = 20

export interface SweepError {
  message: string
  isNotFound: boolean
}

interface SweepState {
  detail: SweepDetail | null
  error: SweepError | null
  loading: boolean
  isStalled: boolean
}

const INITIAL: SweepState = { detail: null, error: null, loading: true, isStalled: false }

const toError = (error: unknown): SweepError => ({
  message: errorText(error),
  isNotFound: error instanceof ApiError && error.status === NOT_FOUND,
})

const withNotice = (detail: SweepDetail, notice: Notice): SweepDetail => ({
  ...detail,
  notices: [...detail.notices, notice].slice(-MAX_NOTICES),
})

/**
 * Loads one sweep, then follows its event stream while it runs. The stream is
 * closed on unmount, when the sweep ends and before every reload.
 */
export function useSweep(id: string) {
  const [state, setState] = useState<SweepState>(INITIAL)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let isCurrent = true
    let unsubscribe: (() => void) | undefined
    const change = (update: (detail: SweepDetail) => SweepDetail) => {
      if (!isCurrent) return
      setState((s) => (s.detail ? { ...s, detail: update(s.detail), isStalled: false } : s))
    }

    const follow = () =>
      subscribeToSweep(id, {
        snapshot: (detail) => change(() => detail),
        progress: (progress) => change((d) => ({ ...d, progress, current: null })),
        notice: (notice) => change((d) => withNotice(d, notice)),
        run_failed: ({ message }) =>
          change((d) => withNotice(d, { at: new Date().toISOString(), kind: 'run_failed', message })),
        status: ({ status }) => change((d) => ({ ...d, status })),
        onError: () => isCurrent && setState((s) => ({ ...s, isStalled: true })),
      })

    api.sweep(id).then(
      (detail) => {
        if (!isCurrent) return
        setState({ detail, error: null, loading: false, isStalled: false })
        if (detail.status === 'running') unsubscribe = follow()
      },
      (error: unknown) => {
        if (isCurrent) setState({ detail: null, error: toError(error), loading: false, isStalled: false })
      },
    )
    return () => {
      isCurrent = false
      unsubscribe?.()
    }
  }, [id, attempt])

  /** Loads again and, if it is running, follows the stream again. */
  const refresh = useCallback(() => {
    setState((s) => (s.detail ? s : INITIAL))
    setAttempt((n) => n + 1)
  }, [])

  const applyStatus = useCallback((status: SweepStatus) => {
    setState((s) => (s.detail ? { ...s, detail: { ...s.detail, status } } : s))
  }, [])

  return { ...state, refresh, applyStatus }
}
