import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ReplayControls } from './ReplayControls'
import type { Replay } from './useReplay'

function replayAt(step: number, last: number, playing = false): Replay {
  return { step, last, playing, next: vi.fn(), prev: vi.fn(), reset: vi.fn(), togglePlay: vi.fn() }
}

describe('ReplayControls', () => {
  it('refuses clicks on disabled controls: the handler is never called', async () => {
    const user = userEvent.setup()
    const atEnd = replayAt(3, 3)
    const { unmount } = render(<ReplayControls replay={atEnd} total={4} />)
    const next = screen.getByRole('button', { name: 'Next turn' })
    expect(next).toHaveAttribute('aria-disabled', 'true')
    await user.click(next)
    expect(atEnd.next).not.toHaveBeenCalled()
    unmount()

    const atStart = replayAt(0, 3)
    render(<ReplayControls replay={atStart} total={4} />)
    await user.click(screen.getByRole('button', { name: 'Previous turn' }))
    await user.click(screen.getByRole('button', { name: 'Start over' }))
    expect(atStart.prev).not.toHaveBeenCalled()
    expect(atStart.reset).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Next turn' }))
    expect(atStart.next).toHaveBeenCalledTimes(1)
  })

  it('cannot play a negotiation with a single turn', async () => {
    const user = userEvent.setup()
    const single = replayAt(0, 0)
    render(<ReplayControls replay={single} total={1} />)
    await user.click(screen.getByRole('button', { name: 'Play' }))
    expect(single.togglePlay).not.toHaveBeenCalled()
  })
})
