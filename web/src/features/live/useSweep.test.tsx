import { act, renderHook, waitFor } from '@testing-library/react'
import { StrictMode, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import type { SweepDetail } from '../../api/types'
import { FakeEventSource } from '../../test/fakeEventSource'
import sweepDetail from '../../test/fixtures/sweep_detail.json'
import { useSweep } from './useSweep'

const mockApi = vi.hoisted(() => ({ sweep: vi.fn() }))
vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: mockApi,
}))

const RUNNING: SweepDetail = {
  ...(sweepDetail as SweepDetail),
  status: 'running',
  current: 'scenario-1: ollama:llama3.2:3b vs groq:openai/gpt-oss-20b',
  notices: [],
  progress: { done: 2, failed: 0, planned: 12 },
}

beforeEach(() => {
  vi.clearAllMocks()
  FakeEventSource.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useSweep', () => {
  it('loads the sweep, then follows its stream without refetching', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    const { result } = renderHook(() => useSweep(RUNNING.id))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.detail?.progress.done).toBe(2))
    expect(FakeEventSource.latest.url).toBe(`/api/sweeps/${RUNNING.id}/events`)

    act(() => FakeEventSource.latest.emit('progress', { done: 3, failed: 1, planned: 12 }))
    expect(result.current.detail?.progress).toEqual({ done: 3, failed: 1, planned: 12 })
    expect(mockApi.sweep).toHaveBeenCalledTimes(1)
  })

  it('adds notices and failed negotiations to the activity list', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    const { result } = renderHook(() => useSweep(RUNNING.id))
    await waitFor(() => expect(result.current.detail).not.toBeNull())
    act(() => {
      FakeEventSource.latest.emit('notice', { at: '2026-11-27T09:13:00Z', kind: 'rate_limit', message: 'x' })
      FakeEventSource.latest.emit('run_failed', { run_id: 'r1', message: 'boom' })
    })
    expect(result.current.detail?.notices.map((n) => n.kind)).toEqual(['rate_limit', 'run_failed'])
  })

  it('follows run_started for the current label and keeps it across progress', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    const { result } = renderHook(() => useSweep(RUNNING.id))
    await waitFor(() => expect(result.current.detail?.current).not.toBeNull())
    act(() => FakeEventSource.latest.emit('run_started', { run_id: 'r2', label: 'scenario-2: a vs b' }))
    expect(result.current.detail?.current).toBe('scenario-2: a vs b')
    act(() => FakeEventSource.latest.emit('progress', { done: 3, failed: 0, planned: 12 }))
    expect(result.current.detail?.current).toBe('scenario-2: a vs b')
  })

  it('clears the current label when the run finishes, fails or the sweep ends', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    const { result } = renderHook(() => useSweep(RUNNING.id))
    await waitFor(() => expect(result.current.detail?.current).not.toBeNull())
    act(() => FakeEventSource.latest.emit('run_finished', { run_id: 'r', outcome: 'deal' }))
    expect(result.current.detail?.current).toBeNull()
    act(() => FakeEventSource.latest.emit('run_started', { run_id: 'r3', label: 'x: a vs b' }))
    act(() => FakeEventSource.latest.emit('run_failed', { run_id: 'r3', message: 'boom' }))
    expect(result.current.detail?.current).toBeNull()
    act(() => FakeEventSource.latest.emit('run_started', { run_id: 'r4', label: 'x: a vs b' }))
    act(() => FakeEventSource.latest.emit('status', { status: 'completed' }))
    expect(result.current.detail).toMatchObject({ status: 'completed', current: null })
  })

  it('drops the previous sweep when the id changes', async () => {
    mockApi.sweep.mockResolvedValueOnce(RUNNING)
    mockApi.sweep.mockReturnValueOnce(new Promise(() => undefined))
    const { result, rerender } = renderHook(({ id }) => useSweep(id), { initialProps: { id: 'one' } })
    await waitFor(() => expect(result.current.detail).not.toBeNull())
    rerender({ id: 'two' })
    expect(result.current.detail).toBeNull()
    expect(result.current.loading).toBe(true)
  })

  it('does not open a stream for a sweep that already ended', async () => {
    mockApi.sweep.mockResolvedValue(sweepDetail)
    const { result } = renderHook(() => useSweep(RUNNING.id))
    await waitFor(() => expect(result.current.detail).not.toBeNull())
    expect(FakeEventSource.instances).toHaveLength(0)
  })

  it('reports a missing sweep as not found', async () => {
    mockApi.sweep.mockRejectedValue(new ApiError(404, 'experiment not found'))
    const { result } = renderHook(() => useSweep('nope'))
    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.error?.isNotFound).toBe(true)
    expect(result.current.loading).toBe(false)
  })

  it('keeps the message of other failures and can retry', async () => {
    mockApi.sweep.mockRejectedValueOnce(new ApiError(0, 'Could not reach the server.'))
    mockApi.sweep.mockResolvedValue(RUNNING)
    const { result } = renderHook(() => useSweep(RUNNING.id))
    await waitFor(() => expect(result.current.error?.message).toBe('Could not reach the server.'))
    expect(result.current.error?.isNotFound).toBe(false)
    act(() => result.current.refresh())
    await waitFor(() => expect(result.current.detail).not.toBeNull())
    expect(result.current.error).toBeNull()
  })

  it('falls back to polling after the stream fails twice', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    const { result } = renderHook(() => useSweep(RUNNING.id))
    await waitFor(() => expect(result.current.detail).not.toBeNull())
    vi.useFakeTimers()
    mockApi.sweep.mockResolvedValue({ ...RUNNING, progress: { done: 5, failed: 0, planned: 12 } })
    act(() => {
      FakeEventSource.latest.fail()
      FakeEventSource.latest.fail()
    })
    await act(() => vi.advanceTimersByTimeAsync(2100))
    expect(result.current.detail?.progress.done).toBe(5)
  })

  it('closes the stream on unmount, also under StrictMode', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    const wrapper = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>
    const { result, unmount } = renderHook(() => useSweep(RUNNING.id), { wrapper })
    await waitFor(() => expect(result.current.detail).not.toBeNull())
    const open = FakeEventSource.instances.filter((s) => !s.isClosed)
    expect(open).toHaveLength(1)
    unmount()
    expect(FakeEventSource.instances.every((s) => s.isClosed)).toBe(true)
  })

  it('applyStatus sets the status the server confirmed', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    const { result } = renderHook(() => useSweep(RUNNING.id))
    await waitFor(() => expect(result.current.detail).not.toBeNull())
    act(() => result.current.applyStatus('stopped'))
    expect(result.current.detail?.status).toBe('stopped')
  })
})
