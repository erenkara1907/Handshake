import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { SweepDetail, SweepMeta } from '../api/types'
import { FakeEventSource } from '../test/fakeEventSource'
import sweepDetail from '../test/fixtures/sweep_detail.json'
import sweepMeta from '../test/fixtures/sweep_meta.json'
import { Experiment } from './Experiment'

const mockApi = vi.hoisted(() => ({
  sweep: vi.fn(),
  stopSweep: vi.fn(),
  resumeSweep: vi.fn(),
  deleteSweep: vi.fn(),
}))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

const BASE = sweepDetail as SweepDetail
const META = sweepMeta as SweepMeta
const RUNNING: SweepDetail = {
  ...BASE,
  status: 'running',
  current: 'scenario-1: ollama:llama3.2:3b vs groq:openai/gpt-oss-20b',
  notices: [],
  progress: { done: 6, failed: 1, planned: 12 },
}

function renderPage() {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[`/experiments/${BASE.id}`]}>
      <Routes>
        <Route path="/experiments/:id" element={<Experiment />} />
        <Route path="/experiments" element={<h1>Experiment list</h1>} />
      </Routes>
    </MemoryRouter>,
  )
  return user
}

beforeEach(() => {
  vi.clearAllMocks()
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
    expect(screen.getByText('Negotiation 7 of 12')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Negotiation 7 of 12' })).toHaveAttribute('aria-valuenow', '7')
    expect(screen.getByText('Running')).toBeInTheDocument()
    expect(screen.getByText(/llama3\.2:3b \(Ollama\) as buyer, gpt-oss-20b \(Groq\) as seller/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull()
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Results' })).toBeNull()
  })

  it('updates the sentence from progress events without refetching', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    await screen.findByText('Negotiation 7 of 12')
    act(() => FakeEventSource.latest.emit('progress', { done: 8, failed: 1, planned: 12 }))
    expect(screen.getByText('Negotiation 9 of 12')).toBeInTheDocument()
    expect(mockApi.sweep).toHaveBeenCalledTimes(1)
  })

  it('announces progress and notices politely', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    const bar = await screen.findByRole('progressbar')
    expect(bar.closest('[aria-live]')).toHaveAttribute('aria-live', 'polite')
    expect(screen.getByRole('log', { name: 'Activity' })).toHaveAttribute('aria-live', 'polite')
  })

  it('writes a rate limit notice in plain words and renders backend text as text', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    await screen.findByText('Negotiation 7 of 12')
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

  it('swaps to the results area when the status becomes completed', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    await screen.findByText('Negotiation 7 of 12')
    act(() => {
      FakeEventSource.latest.emit('progress', { done: 11, failed: 1, planned: 12 })
      FakeEventSource.latest.emit('status', { status: 'completed' })
    })
    expect(await screen.findByRole('region', { name: 'Results' })).toBeInTheDocument()
    expect(screen.getByText('Finished')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull()
  })
})

describe('Experiment after it ended', () => {
  it('explains an interruption and offers Resume as the one primary action', async () => {
    mockApi.sweep.mockResolvedValue({ ...RUNNING, status: 'interrupted' })
    renderPage()
    expect(await screen.findByText('The server stopped while this was running. Resume to continue.')).toBeInTheDocument()
    expect(screen.getByText('Interrupted')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Resume' })).toHaveClass('button--primary')
    expect(screen.getByRole('region', { name: 'Results' })).toBeInTheDocument()
    expect(FakeEventSource.instances).toHaveLength(0)
  })

  it('explains a stop', async () => {
    mockApi.sweep.mockResolvedValue({ ...RUNNING, status: 'stopped' })
    renderPage()
    expect(await screen.findByText('This experiment was stopped before it finished. Resume to continue.')).toBeInTheDocument()
  })

  it('resumes and follows the stream again', async () => {
    mockApi.sweep.mockResolvedValueOnce({ ...RUNNING, status: 'stopped' })
    mockApi.resumeSweep.mockResolvedValue({ ...META, status: 'running' })
    const user = renderPage()
    mockApi.sweep.mockResolvedValue(RUNNING)
    await user.click(await screen.findByRole('button', { name: 'Resume' }))
    expect(mockApi.resumeSweep).toHaveBeenCalledWith(BASE.id)
    expect(await screen.findByRole('button', { name: 'Stop' })).toBeInTheDocument()
    await waitFor(() => expect(FakeEventSource.instances.some((s) => !s.isClosed)).toBe(true))
  })

  it('shows no results area when nothing finished', async () => {
    mockApi.sweep.mockResolvedValue({ ...RUNNING, status: 'stopped', progress: { done: 0, failed: 0, planned: 12 } })
    renderPage()
    await screen.findByRole('button', { name: 'Resume' })
    expect(screen.queryByRole('region', { name: 'Results' })).toBeNull()
  })

  it('deletes only after confirmation, then goes back to the list', async () => {
    mockApi.sweep.mockResolvedValue(BASE)
    mockApi.deleteSweep.mockResolvedValue(undefined)
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete experiment' }))
    expect(mockApi.deleteSweep).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog', { name: 'Delete this experiment?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete experiment' }))
    expect(mockApi.deleteSweep).toHaveBeenCalledWith(BASE.id)
    expect(await screen.findByRole('heading', { name: 'Experiment list' })).toBeInTheDocument()
  })

  it('keeps the experiment when the confirmation is cancelled with Escape', async () => {
    mockApi.sweep.mockResolvedValue(BASE)
    const user = renderPage()
    const opener = await screen.findByRole('button', { name: 'Delete experiment' })
    await user.click(opener)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(mockApi.deleteSweep).not.toHaveBeenCalled()
    expect(opener).toHaveFocus()
  })

  it('shows the server message inside the dialog when deleting fails', async () => {
    mockApi.sweep.mockResolvedValue(BASE)
    mockApi.deleteSweep.mockRejectedValue(new ApiError(409, 'It is still running.'))
    const user = renderPage()
    await user.click(await screen.findByRole('button', { name: 'Delete experiment' }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Delete experiment' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('It is still running.')
  })
})

describe('Experiment loading and failure', () => {
  it('shows a not found state for an unknown id', async () => {
    mockApi.sweep.mockRejectedValue(new ApiError(404, 'sweep not found'))
    renderPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Experiment not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See all experiments' })).toHaveAttribute('href', '/experiments')
  })

  it('shows loading words while waiting, with the page heading in place', () => {
    mockApi.sweep.mockReturnValue(new Promise(() => undefined))
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'Experiment' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Loading experiment')
  })

  it('shows an error with a retry for other failures', async () => {
    mockApi.sweep.mockRejectedValueOnce(new ApiError(0, 'Could not reach the Handshake server.'))
    mockApi.sweep.mockResolvedValue(BASE)
    const user = renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the Handshake server.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Fixture sweep' })).toBeInTheDocument()
  })
})
