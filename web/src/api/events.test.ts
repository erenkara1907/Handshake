import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { subscribeToSweep, type EventSourceLike } from './events'
import type { SweepDetail } from './types'

class FakeEventSource implements EventSourceLike {
  static instances: FakeEventSource[] = []
  listeners = new Map<string, Array<(event: MessageEvent<string>) => void>>()
  onerror: ((event: Event) => void) | null = null
  closed = false

  url: string

  constructor(url: string) {
    this.url = url
    FakeEventSource.instances.push(this)
  }

  addEventListener(name: string, listener: (event: MessageEvent<string>) => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener])
  }

  close() {
    this.closed = true
  }

  emit(name: string, data: unknown) {
    const event = new MessageEvent(name, { data: JSON.stringify(data) })
    this.listeners.get(name)?.forEach((listener) => listener(event))
  }

  fail() {
    this.onerror?.(new Event('error'))
  }
}

const detail = (status: SweepDetail['status']) => ({ id: 'abc', status }) as SweepDetail

function setup(fetchSweep = vi.fn(async () => detail('running'))) {
  const handlers = {
    snapshot: vi.fn(),
    progress: vi.fn(),
    run_started: vi.fn(),
    run_finished: vi.fn(),
    run_failed: vi.fn(),
    notice: vi.fn(),
    status: vi.fn(),
    onError: vi.fn(),
  }
  const stop = subscribeToSweep('abc', handlers, {
    EventSource: FakeEventSource,
    sweep: fetchSweep,
  })
  const source = () => FakeEventSource.instances[0]!
  return { handlers, stop, source, fetchSweep }
}

beforeEach(() => {
  FakeEventSource.instances = []
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('stream frames', () => {
  it('opens the events URL for the sweep', () => {
    setup()
    expect(FakeEventSource.instances[0]?.url).toBe('/api/sweeps/abc/events')
  })

  it.each([
    ['snapshot', detail('running')],
    ['progress', { done: 1, failed: 0, planned: 4 }],
    ['run_started', { run_id: 'r', label: 'scenario-1: a vs b' }],
    ['run_finished', { run_id: 'r', outcome: 'deal' }],
    ['run_failed', { run_id: 'r', message: 'x' }],
    ['notice', { at: 't', kind: 'rate_limit', message: 'wait' }],
    ['status', { status: 'running' }],
  ] as const)('routes %s frames to the matching handler', (name, payload) => {
    const { handlers, source } = setup()
    source().emit(name, payload)
    expect(handlers[name]).toHaveBeenCalledWith(payload)
  })

  it('reports an unparseable frame through onError and keeps listening', () => {
    const { handlers, source } = setup()
    const event = new MessageEvent('progress', { data: '{nope' })
    source().listeners.get('progress')?.forEach((listener) => listener(event))
    expect(handlers.onError).toHaveBeenCalledTimes(1)
    expect(source().closed).toBe(false)
  })
})

describe('terminal states', () => {
  it.each(['completed', 'stopped', 'interrupted'] as const)(
    'closes after a %s status frame',
    (status) => {
      const { handlers, source } = setup()
      source().emit('status', { status })
      expect(handlers.status).toHaveBeenCalledWith({ status })
      expect(source().closed).toBe(true)
    },
  )

  it('closes after a terminal snapshot', () => {
    const { source } = setup()
    source().emit('snapshot', detail('completed'))
    expect(source().closed).toBe(true)
  })

  it('stays open after a running snapshot', () => {
    const { source } = setup()
    source().emit('snapshot', detail('running'))
    expect(source().closed).toBe(false)
  })
})

describe('polling fallback', () => {
  it('lets the browser retry once, then polls after the second error', async () => {
    const { handlers, source, fetchSweep } = setup()
    source().fail()
    expect(source().closed).toBe(false)
    expect(fetchSweep).not.toHaveBeenCalled()
    source().fail()
    expect(source().closed).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)
    expect(fetchSweep).toHaveBeenCalledWith('abc')
    expect(handlers.snapshot).toHaveBeenCalledWith(detail('running'))
    await vi.advanceTimersByTimeAsync(2000)
    expect(fetchSweep).toHaveBeenCalledTimes(2)
  })

  it('counts only consecutive errors', async () => {
    const { source, fetchSweep } = setup()
    source().fail()
    source().emit('progress', { done: 1, failed: 0, planned: 2 })
    source().fail()
    await vi.advanceTimersByTimeAsync(4000)
    expect(source().closed).toBe(false)
    expect(fetchSweep).not.toHaveBeenCalled()
  })

  it('stops polling once the sweep is no longer running', async () => {
    const fetchSweep = vi.fn(async () => detail('completed'))
    const { source } = setup(fetchSweep)
    source().fail()
    source().fail()
    await vi.advanceTimersByTimeAsync(2000)
    await vi.advanceTimersByTimeAsync(6000)
    expect(fetchSweep).toHaveBeenCalledTimes(1)
  })

  it('reports a failed poll through onError and keeps polling', async () => {
    const fetchSweep = vi
      .fn<() => Promise<SweepDetail>>()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValue(detail('running'))
    const { handlers, source } = setup(fetchSweep)
    source().fail()
    source().fail()
    await vi.advanceTimersByTimeAsync(2000)
    expect(handlers.onError).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2000)
    expect(handlers.snapshot).toHaveBeenCalledTimes(1)
  })
})

describe('unsubscribe', () => {
  it('closes the stream', () => {
    const { stop, source } = setup()
    stop()
    expect(source().closed).toBe(true)
  })

  it('stops polling', async () => {
    const { stop, source, fetchSweep } = setup()
    source().fail()
    source().fail()
    stop()
    await vi.advanceTimersByTimeAsync(10000)
    expect(fetchSweep).not.toHaveBeenCalled()
  })

  it('ignores frames that arrive after unsubscribing', () => {
    const { stop, source, handlers } = setup()
    stop()
    source().emit('progress', { done: 1, failed: 0, planned: 2 })
    expect(handlers.progress).not.toHaveBeenCalled()
  })
})

describe('demo build', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('opens no stream: it delivers one snapshot and finishes', async () => {
    vi.stubEnv('MODE', 'demo')
    const fetchSweep = vi.fn(async () => detail('completed'))
    const { handlers } = setup(fetchSweep)
    await vi.runAllTimersAsync()
    expect(FakeEventSource.instances).toHaveLength(0)
    expect(fetchSweep).toHaveBeenCalledTimes(1)
    expect(handlers.snapshot).toHaveBeenCalledTimes(1)
    expect(handlers.snapshot).toHaveBeenCalledWith(detail('completed'))
  })

  it('never polls, even for a sweep that says it is running', async () => {
    vi.stubEnv('MODE', 'demo')
    const { fetchSweep } = setup()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(FakeEventSource.instances).toHaveLength(0)
    expect(fetchSweep).toHaveBeenCalledTimes(1)
  })

  it('reports a failed snapshot through onError', async () => {
    vi.stubEnv('MODE', 'demo')
    const { handlers } = setup(vi.fn(async () => Promise.reject(new Error('gone'))))
    await vi.runAllTimersAsync()
    expect(handlers.onError).toHaveBeenCalledTimes(1)
    expect(handlers.snapshot).not.toHaveBeenCalled()
  })

  it('delivers nothing after unsubscribing', async () => {
    vi.stubEnv('MODE', 'demo')
    const { handlers, stop } = setup(vi.fn(async () => detail('completed')))
    stop()
    await vi.runAllTimersAsync()
    expect(handlers.snapshot).not.toHaveBeenCalled()
  })
})
