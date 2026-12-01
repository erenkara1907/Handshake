import { useCallback, useEffect, useState } from 'react'
import type { RunRecord } from '../../api/types'

/** Time each turn stays on screen while playing: long enough to read a short message. */
export const PLAY_INTERVAL_MS = 1600

export interface Replay {
  /** Index of the latest turn on screen (0-based); every turn up to it is shown. */
  step: number
  last: number
  playing: boolean
  next: () => void
  prev: () => void
  reset: () => void
  togglePlay: () => void
}

/**
 * Steps through a negotiation one turn at a time. Playback is a single timeout per step, so pausing,
 * resetting, reaching the last turn or unmounting leaves no timer behind. Reduced motion is handled in
 * CSS: the steps still advance, only the transitions go.
 */
export function useReplay(record: RunRecord): Replay {
  const last = Math.max(0, record.turns.length - 1)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      const following = Math.min(step + 1, last)
      setStep(following)
      if (following >= last) setPlaying(false)
    }, PLAY_INTERVAL_MS)
    return () => clearTimeout(timer)
  }, [playing, step, last])

  const next = useCallback(() => {
    setPlaying(false)
    setStep((s) => Math.min(s + 1, last))
  }, [last])

  const prev = useCallback(() => {
    setPlaying(false)
    setStep((s) => Math.max(s - 1, 0))
  }, [])

  const reset = useCallback(() => {
    setPlaying(false)
    setStep(0)
  }, [])

  const togglePlay = useCallback(() => {
    if (playing || last === 0) {
      setPlaying(false)
      return
    }
    if (step >= last) setStep(0)
    setPlaying(true)
  }, [playing, step, last])

  return { step: Math.min(step, last), last, playing, next, prev, reset, togglePlay }
}
