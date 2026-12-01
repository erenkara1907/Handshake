import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEAL } from '../../test/replayFixtures'
import { PLAY_INTERVAL_MS, useReplay } from './useReplay'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

/** One act per interval: each step's timeout is scheduled by the render that follows the previous one. */
const tick = (times = 1) => {
  for (let i = 0; i < times; i += 1) {
    act(() => {
      vi.advanceTimersByTime(PLAY_INTERVAL_MS)
    })
  }
}

describe('useReplay', () => {
  it('starts on the first turn, paused, with the last step known', () => {
    const { result } = renderHook(() => useReplay(DEAL))
    expect(result.current).toMatchObject({ step: 0, last: 3, playing: false })
  })

  it('play advances one step per interval', () => {
    const { result } = renderHook(() => useReplay(DEAL))
    act(() => result.current.togglePlay())
    expect(result.current.playing).toBe(true)
    tick()
    expect(result.current.step).toBe(1)
    tick()
    expect(result.current.step).toBe(2)
  })

  it('pause stops the timer', () => {
    const { result } = renderHook(() => useReplay(DEAL))
    act(() => result.current.togglePlay())
    tick()
    act(() => result.current.togglePlay())
    tick(3)
    expect(result.current).toMatchObject({ step: 1, playing: false })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stops on the last step', () => {
    const { result } = renderHook(() => useReplay(DEAL))
    act(() => result.current.togglePlay())
    tick(10)
    expect(result.current).toMatchObject({ step: 3, playing: false })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('play on the last step starts again from the first turn', () => {
    const { result } = renderHook(() => useReplay(DEAL))
    act(() => result.current.togglePlay())
    tick(10)
    act(() => result.current.togglePlay())
    expect(result.current).toMatchObject({ step: 0, playing: true })
  })

  it('reset returns to the first step and stops playing', () => {
    const { result } = renderHook(() => useReplay(DEAL))
    act(() => result.current.togglePlay())
    tick(2)
    act(() => result.current.reset())
    expect(result.current).toMatchObject({ step: 0, playing: false })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('clears the timer on unmount', () => {
    const { result, unmount } = renderHook(() => useReplay(DEAL))
    act(() => result.current.togglePlay())
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('prev and next clamp at the ends', () => {
    const { result } = renderHook(() => useReplay(DEAL))
    act(() => result.current.prev())
    expect(result.current.step).toBe(0)
    act(() => {
      for (let i = 0; i < 10; i += 1) result.current.next()
    })
    expect(result.current.step).toBe(3)
  })

  it('a manual step pauses playback', () => {
    const { result } = renderHook(() => useReplay(DEAL))
    act(() => result.current.togglePlay())
    act(() => result.current.next())
    expect(result.current).toMatchObject({ step: 1, playing: false })
  })

  it('handles a negotiation with no turns', () => {
    const { result } = renderHook(() => useReplay({ ...DEAL, turns: [] }))
    expect(result.current).toMatchObject({ step: 0, last: 0 })
    act(() => result.current.togglePlay())
    tick()
    expect(result.current.step).toBe(0)
  })
})
