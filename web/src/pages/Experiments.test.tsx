import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { SweepDetail, SweepMeta } from '../api/types'
import sweepDetail from '../test/fixtures/sweep_detail.json'
import sweepMeta from '../test/fixtures/sweep_meta.json'
import { Experiments } from './Experiments'

const mockApi = vi.hoisted(() => ({ listSweeps: vi.fn(), sweep: vi.fn() }))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

const META = sweepMeta as SweepMeta

const renderList = () =>
  render(
    <MemoryRouter>
      <Experiments />
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Experiments list', () => {
  it('lists experiments newest first with a text status, size and date', async () => {
    const older = { ...META, id: 'aaaaaaaaaaaa', name: 'Older one', created_at: '2026-11-20T09:00:00Z' }
    const newer = { ...META, id: 'bbbbbbbbbbbb', name: 'Newer one', status: 'stopped' as const }
    mockApi.listSweeps.mockResolvedValue([older, newer])
    renderList()
    const list = await screen.findByRole('list', { name: 'All experiments' })
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByRole('link', { name: 'Newer one' })).toHaveAttribute('href', '/experiments/bbbbbbbbbbbb')
    expect(within(rows[0]!).getByText('Stopped')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('Finished')).toBeInTheDocument()
    expect(within(rows[1]!).getByText(/Started 20 Nov/)).toBeInTheDocument()
    expect(within(rows[1]!).getByText(/12 negotiations/)).toBeInTheDocument()
  })

  it('shows live progress for the running experiment', async () => {
    const running = { ...META, status: 'running' as const }
    mockApi.listSweeps.mockResolvedValue([running])
    mockApi.sweep.mockResolvedValue({
      ...(sweepDetail as SweepDetail),
      status: 'running',
      progress: { done: 4, failed: 0, planned: 12 },
    })
    renderList()
    expect(await screen.findByText(/Negotiation 4 of 12/)).toBeInTheDocument()
    expect(screen.getByText('Running')).toBeInTheDocument()
  })

  it('has one h1 and a loading state that keeps it in place', () => {
    mockApi.listSweeps.mockReturnValue(new Promise(() => undefined))
    renderList()
    expect(screen.getByRole('heading', { level: 1, name: 'Experiments' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Loading experiments')
  })

  it('shows an empty state that offers the next step', async () => {
    mockApi.listSweeps.mockResolvedValue([])
    renderList()
    expect(await screen.findByRole('heading', { name: 'No experiments yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start an experiment' })).toHaveAttribute('href', '/new')
  })

  it('shows an error with a retry', async () => {
    mockApi.listSweeps.mockRejectedValueOnce(new ApiError(0, 'Could not reach the Handshake server.'))
    mockApi.listSweeps.mockResolvedValue([META])
    renderList()
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('link', { name: 'Fixture sweep' })).toBeInTheDocument()
  })
})
