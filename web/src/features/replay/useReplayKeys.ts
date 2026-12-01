import { useEffect } from 'react'
import type { Replay } from './useReplay'

/** Places where the arrows or space already mean something: never steal keys from them. */
const OWNS_KEYS = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], .table-scroll, [role="dialog"]'
/** Space presses these natively; handling it again would toggle twice. */
const OWNS_SPACE = 'button, a[href], summary'

function isTaken(event: KeyboardEvent, selector: string): boolean {
  return event.target instanceof Element && event.target.closest(selector) !== null
}

/** Left and right arrows step, space plays or pauses. Ignored with a modifier held or inside a field. */
export function useReplayKeys({ prev, next, togglePlay }: Pick<Replay, 'prev' | 'next' | 'togglePlay'>): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (isTaken(event, OWNS_KEYS)) return
      if (event.key === 'ArrowRight') next()
      else if (event.key === 'ArrowLeft') prev()
      else if (event.key === ' ' && !isTaken(event, OWNS_SPACE)) togglePlay()
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [prev, next, togglePlay])
}
