import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../api/client'

export type Resource<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string; isNotFound: boolean }

const NOT_FOUND = 404
const UNKNOWN_FAILURE = 'Something went wrong while loading.'

export function errorText(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) return error.message
  return UNKNOWN_FAILURE
}

/** Loads once per `load` identity; `reload` tries again. Keep `load` stable (module level or useCallback). */
export function useResource<T>(load: () => Promise<T>): { resource: Resource<T>; reload: () => void } {
  const [attempt, setAttempt] = useState(0)
  const [resource, setResource] = useState<Resource<T>>({ status: 'loading' })

  useEffect(() => {
    let isCurrent = true
    load().then(
      (data) => {
        if (isCurrent) setResource({ status: 'ready', data })
      },
      (error: unknown) => {
        if (!isCurrent) return
        const isNotFound = error instanceof ApiError && error.status === NOT_FOUND
        setResource({ status: 'error', message: errorText(error), isNotFound })
      },
    )
    return () => {
      isCurrent = false
    }
  }, [load, attempt])

  const reload = useCallback(() => {
    setResource({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])
  return { resource, reload }
}
