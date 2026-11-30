import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { ApiStatus, SweepDetail, SweepMeta } from '../api/types'
import sweepDetail from '../test/fixtures/sweep_detail.json'
import sweepMeta from '../test/fixtures/sweep_meta.json'
import { Home } from './Home'

const mockApi = vi.hoisted(() => ({ status: vi.fn(), listSweeps: vi.fn(), sweep: vi.fn() }))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

const STATUS: ApiStatus = { groq_key_configured: true, ollama_reachable: true, active_sweep_id: null, version: '1' }
const META = sweepMeta as SweepMeta
const RUNNING = { ...(sweepDetail as SweepDetail), status: 'running' } satisfies SweepDetail

function renderHome() {
  render(
    <MemoryRouter>
      <Home />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Home', () => {
  it('offers to start an experiment as the main action', async () => {
    mockApi.status.mockResolvedValue(STATUS)
    mockApi.listSweeps.mockResolvedValue([])
    renderHome()
    expect(screen.getByRole('heading', { level: 1, name: 'Watch two AIs haggle over a used car' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start an experiment' })).toHaveAttribute('href', '/new')
    await screen.findByRole('heading', { name: 'No experiments yet' })
  })

  it('shows the empty state when there are no experiments', async () => {
    mockApi.status.mockResolvedValue(STATUS)
    mockApi.listSweeps.mockResolvedValue([])
    renderHome()
    expect(await screen.findByRole('heading', { name: 'No experiments yet' })).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('with an active sweep shows its progress and a link to watch it', async () => {
    mockApi.status.mockResolvedValue({ ...STATUS, active_sweep_id: RUNNING.id })
    mockApi.listSweeps.mockResolvedValue([{ ...META, status: 'running' }])
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderHome()
    const running = await screen.findByRole('region', { name: /running now/i })
    expect(await within(running).findByRole('progressbar')).toHaveAttribute('aria-valuenow', '4')
    expect(within(running).getByText('Negotiation 5 of 12')).toBeInTheDocument()
    expect(within(running).getByRole('link', { name: /watch it live/i })).toHaveAttribute(
      'href',
      `/experiments/${RUNNING.id}`,
    )
  })

  it('lists the latest experiments, newest first, with plain status words', async () => {
    const older = { ...META, id: 'aaaaaaaaaaaa', name: 'Older one', created_at: '2026-11-20T09:00:00Z' }
    const newer = { ...META, id: 'bbbbbbbbbbbb', name: 'Newer one', status: 'stopped' as const }
    mockApi.status.mockResolvedValue(STATUS)
    mockApi.listSweeps.mockResolvedValue([older, newer])
    renderHome()
    const list = await screen.findByRole('list', { name: /latest experiments/i })
    const links = within(list).getAllByRole('link')
    expect(links.map((l) => l.textContent)).toEqual([
      expect.stringContaining('Newer one'),
      expect.stringContaining('Older one'),
    ])
    expect(links[0]).toHaveAttribute('href', '/experiments/bbbbbbbbbbbb')
    expect(within(list).getByText('Stopped')).toBeInTheDocument()
    expect(within(list).getByText('Finished')).toBeInTheDocument()
  })

  it('shows an error with a retry when experiments cannot load', async () => {
    mockApi.status.mockResolvedValue(STATUS)
    mockApi.listSweeps.mockRejectedValue(new ApiError(0, 'Could not reach the Handshake server.'))
    renderHome()
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not reach/i)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
