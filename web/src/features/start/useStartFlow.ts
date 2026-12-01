import { useCallback, useReducer, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'
import { INITIAL_START_STATE, startReducer, toConfig, type StartAction, type StartState } from './startState'
import { describeSubmitError, type SubmitError } from './submitError'

export * from './startState'

interface SubmitState {
  isSubmitting: boolean
  error: SubmitError | null
}

const IDLE: SubmitState = { isSubmitting: false, error: null }
const findActiveId = async () => (await api.status()).active_sweep_id

export interface StartFlow {
  state: StartState
  dispatch: (action: StartAction) => void
  isSubmitting: boolean
  submitError: SubmitError | null
  start: () => Promise<void>
}

/** The three-step start flow: state, validation and the POST that starts the experiment. */
export function useStartFlow(): StartFlow {
  const [state, rawDispatch] = useReducer(startReducer, INITIAL_START_STATE)
  const [submit, setSubmit] = useState<SubmitState>(IDLE)
  const isSubmittingRef = useRef(false)
  const navigate = useNavigate()

  const dispatch = useCallback((action: StartAction) => {
    setSubmit((current) => (current.error === null ? current : { ...current, error: null }))
    rawDispatch(action)
  }, [])

  const start = useCallback(async () => {
    if (isSubmittingRef.current) return
    isSubmittingRef.current = true
    setSubmit({ isSubmitting: true, error: null })
    try {
      const meta = await api.startSweep(toConfig(state))
      navigate(`/experiments/${encodeURIComponent(meta.id)}`)
    } catch (error) {
      isSubmittingRef.current = false
      setSubmit({ isSubmitting: false, error: await describeSubmitError(error, findActiveId) })
    }
  }, [state, navigate])

  return { state, dispatch, isSubmitting: submit.isSubmitting, submitError: submit.error, start }
}
