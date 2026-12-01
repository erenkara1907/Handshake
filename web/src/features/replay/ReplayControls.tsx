import { useEffect, useRef } from 'react'
import { Button } from '../../components/Button'
import { ProgressBar } from '../../components/ProgressBar'
import type { Replay } from './useReplay'

/** Publishes the controls' height to the parent as --replay-controls-height, so the chart can park below them. */
function useHeightVariable() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = ref.current
    const parent = node?.parentElement
    if (!node || !parent || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      parent.style.setProperty('--replay-controls-height', `${node.offsetHeight}px`)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return ref
}

/** Step controls: disabled ones stay focusable (aria-disabled) and refuse clicks. */
export function ReplayControls({ replay, total }: { replay: Replay; total: number }) {
  const { step, last, playing, next, prev, reset, togglePlay } = replay
  const isEmpty = total === 0
  const isFirst = step === 0
  const isLast = step >= last
  const ref = useHeightVariable()
  return (
    <div ref={ref} className="replay-controls">
      <ProgressBar
        value={isEmpty ? 0 : step + 1}
        max={Math.max(total, 1)}
        label={isEmpty ? 'No turns to show' : `Turn ${step + 1} of ${total}`}
      />
      <Button variant="quiet" size="sm" onClick={reset} disabled={isFirst && !playing} className="replay-controls__reset">
        Start over
      </Button>
      <div className="replay-controls__buttons">
        <Button variant="secondary" size="sm" onClick={prev} disabled={isFirst}>Previous <span className="replay-controls__extra">turn</span></Button>
        <Button variant="primary" size="sm" onClick={togglePlay} disabled={last === 0}>
          {playing ? 'Pause' : isLast && !isFirst ? 'Play again' : 'Play'}
        </Button>
        <Button variant="secondary" size="sm" onClick={next} disabled={isLast}>Next <span className="replay-controls__extra">turn</span></Button>
      </div>
      <p className="replay-controls__hint">Keyboard: left and right arrows move one turn, space plays or pauses.</p>
    </div>
  )
}
