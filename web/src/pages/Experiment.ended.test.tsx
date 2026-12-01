import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { BASE, META, RUNNING } from '../test/experimentFixtures'
import { renderPage } from '../test/experimentHarness'
import { RUNS, SUMMARY } from '../test/resultsFixtures'
import { FakeEventSource } from '../test/fakeEventSource'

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
    expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull()
    await waitFor(() => expect(FakeEventSource.instances.some((s) => !s.isClosed)).toBe(true))
  })

  it('does not count failed negotiations as finished once it ended', async () => {
    mockApi.sweep.mockResolvedValue({ ...RUNNING, status: 'stopped' })
    renderPage()
    expect(await screen.findByText('6 of 12 negotiations finished')).toBeInTheDocument()
    expect(screen.getByText('1 could not finish')).toBeInTheDocument()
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
    mockApi.sweep.mockRejectedValue(new ApiError(404, 'experiment not found'))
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
