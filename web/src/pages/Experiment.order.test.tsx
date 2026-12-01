import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BASE, RUNNING } from '../test/experimentFixtures'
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

/** True when `a` comes before `b` in reading order. */
const isBefore = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0

describe('Experiment page order', () => {
  it('leads a finished experiment with its results and keeps Delete in a quiet area at the end', async () => {
    mockApi.sweep.mockResolvedValue(BASE)
    renderPage()
    const manage = await screen.findByRole('region', { name: 'Manage this experiment' })
    const runs = await screen.findByRole('region', { name: 'Every negotiation' })
    const remove = within(manage).getByRole('button', { name: 'Delete experiment' })
    expect(remove).not.toHaveClass('button--primary')
    expect(screen.queryByRole('region', { name: 'How far it got' })).toBeNull()
    expect(isBefore(screen.getByRole('region', { name: 'Results' }), manage)).toBe(true)
    expect(isBefore(runs, remove)).toBe(true)
    expect(screen.getAllByRole('button', { name: 'Delete experiment' })).toHaveLength(1)
  })

  it('keeps Resume in the progress card of a stopped experiment and Delete at the end', async () => {
    mockApi.sweep.mockResolvedValue({ ...RUNNING, status: 'stopped' })
    renderPage()
    const progress = await screen.findByRole('region', { name: 'How far it got' })
    expect(within(progress).getByRole('button', { name: 'Resume' })).toBeInTheDocument()
    expect(within(progress).queryByRole('button', { name: 'Delete experiment' })).toBeNull()
    const manage = await screen.findByRole('region', { name: 'Manage this experiment' })
    expect(isBefore(await screen.findByRole('region', { name: 'Results' }), manage)).toBe(true)
  })

  it('offers no Delete while running', async () => {
    mockApi.sweep.mockResolvedValue(RUNNING)
    renderPage()
    expect(await screen.findByRole('region', { name: 'Progress' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete experiment' })).toBeNull()
    expect(screen.queryByRole('region', { name: 'Manage this experiment' })).toBeNull()
  })
})
