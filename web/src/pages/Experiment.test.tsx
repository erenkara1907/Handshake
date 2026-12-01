import { act, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { FakeEventSource } from '../test/fakeEventSource'
import { BASE, META, RUNNING } from '../test/experimentFixtures'
import { renderPage } from '../test/experimentHarness'
import { RUNS, SUMMARY } from '../test/resultsFixtures'

const mockApi = vi.hoisted(() => ({
  sweep: vi.fn(),
  stopSweep: vi.fn(),
  resumeSweep: vi.fn(),
  deleteSweep: vi.fn(),
  summary: vi.fn(),
  runs: vi.fn(),
}))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

beforeEach(() => {
  vi.clearAllMocks()
  mockApi.summary.mockResolvedValue(SUMMARY)
  mockApi.runs.mockResolvedValue(RUNS)
  FakeEventSource.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Experiment while running', () => {
  it('shows the sentence, the bar, what is happening now and the status in words', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Fixture sweep' })).toBeInTheDocument()
    expect(screen.getByText('Negotiation 8 of 12')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Negotiation 8 of 12' })).toHaveAttribute('aria-valuenow', '7')
    expect(screen.getByText('Running')).toBeInTheDocument()
    expect(screen.getByText(/llama3\.2:3b \(Ollama\) as buyer, gpt-oss-20b \(Groq\) as seller/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull()
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Results' })).toBeNull()
  })

  it('updates the sentence from progress events without refetching', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    await screen.findByText('Negotiation 8 of 12')
    act(() => FakeEventSource.latest.emit('progress', { done: 8, failed: 1, planned: 12 }))
    expect(screen.getByText('Negotiation 10 of 12')).toBeInTheDocument()
    expect(mockApi.sweep).toHaveBeenCalledTimes(1)
  })

  it('announces progress and notices politely', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    const sentence = await screen.findByText('Negotiation 8 of 12')
    expect(sentence).toHaveAttribute('aria-live', 'polite')
    expect(screen.getByText(/Now playing/).closest('[aria-live]')).toBeNull()
    expect(screen.getByRole('log', { name: 'Activity' })).toHaveAttribute('aria-live', 'polite')
  })

  it('writes a rate limit notice in plain words and renders backend text as text', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    await screen.findByText('Negotiation 8 of 12')
    act(() => {
      FakeEventSource.latest.emit('notice', {
        at: '2026-11-27T09:13:00Z',
        kind: 'rate_limit',
        message: 'provider rate limit: waiting 3.0s, then retrying',
      })
      FakeEventSource.latest.emit('run_failed', { run_id: 'r9', message: '<img src=x onerror=alert(1)>' })
    })
    const feed = screen.getByRole('log', { name: 'Activity' })
    expect(within(feed).getByText('The AI provider asked us to wait 3 seconds. Continuing automatically.')).toBeInTheDocument()
    expect(within(feed).getByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument()
    expect(feed.querySelector('img')).toBeNull()
  })

  it('stops: calls stopSweep, shows Stopping... until the status event', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    mockApi.stopSweep.mockResolvedValue({ ...META, status: 'running' })
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(mockApi.stopSweep).toHaveBeenCalledWith(BASE.id)
    expect(await screen.findByRole('button', { name: 'Stopping...' })).toHaveAttribute('aria-busy', 'true')
    act(() => FakeEventSource.latest.emit('status', { status: 'stopped' }))
    expect(screen.queryByRole('button', { name: 'Stopping...' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument()
    expect(screen.getByText('Stopped')).toBeInTheDocument()
  })

  it('shows a problem when stopping fails and lets the person try again', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    mockApi.stopSweep.mockRejectedValue(new ApiError(500, 'The server could not stop it.'))
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not stop it.')
    expect(screen.getByRole('button', { name: 'Stop' })).toBeInTheDocument()
  })

  it('follows the negotiation in play from run_started and keeps it across progress', async () => {
    mockApi.sweep.mockResolvedValue({ ...RUNNING, current: null })
    renderPage()
    await screen.findByText('Negotiation 8 of 12')
    act(() => FakeEventSource.latest.emit('run_started', { run_id: 'r', label: 'scenario-1: groq:a vs groq:b' }))
    expect(screen.getByText('Now playing: a (Groq) as buyer, b (Groq) as seller.')).toBeInTheDocument()
    act(() => FakeEventSource.latest.emit('progress', { done: 7, failed: 1, planned: 12 }))
    expect(screen.getByText(/Now playing/)).toBeInTheDocument()
    act(() => FakeEventSource.latest.emit('run_finished', { run_id: 'r', outcome: 'deal' }))
    expect(screen.queryByText(/Now playing/)).toBeNull()
  })

  it('stops with a reply that already says stopped', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    mockApi.stopSweep.mockResolvedValue({ ...META, status: 'stopped' })
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Stopping/ })).toBeNull()
  })

  it('swaps to the results area when the status becomes completed', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    await screen.findByText('Negotiation 8 of 12')
    act(() => {
      FakeEventSource.latest.emit('progress', { done: 11, failed: 1, planned: 12 })
      FakeEventSource.latest.emit('status', { status: 'completed' })
    })
    expect(await screen.findByRole('region', { name: 'Results' })).toBeInTheDocument()
    expect(screen.getByText('Finished')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  })
})
