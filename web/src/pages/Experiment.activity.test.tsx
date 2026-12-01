import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BASE } from '../test/experimentFixtures'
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

const isBefore = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
const NOTICE = { at: '2026-11-27T09:00:05Z', kind: 'run_failed', message: '<b>boom</b> happened' } as const

describe('Activity log on a finished experiment', () => {
  it('is hidden when nothing was reported', async () => {
    mockApi.sweep.mockResolvedValue({ ...BASE, notices: [] })
    renderPage()
    await screen.findByRole('region', { name: 'Manage this experiment' })
    expect(screen.queryByRole('region', { name: 'Activity log' })).toBeNull()
  })

  it('sits collapsed between the negotiations and Manage, and shows notices as text', async () => {
    mockApi.sweep.mockResolvedValue({ ...BASE, notices: [NOTICE] })
    renderPage()
    const log = await screen.findByRole('region', { name: 'Activity log' })
    const runs = await screen.findByRole('region', { name: 'Every negotiation' })
    const manage = await screen.findByRole('region', { name: 'Manage this experiment' })
    expect(isBefore(runs, log)).toBe(true)
    expect(isBefore(log, manage)).toBe(true)
    expect(within(log).queryByText(/boom/)).toBeNull()
    await userEvent.click(within(log).getByRole('button', { name: /show/i }))
    expect(within(log).getByText(/<b>boom<\/b> happened/)).toBeInTheDocument()
    expect(log.querySelector('b')).toBeNull()
  })
})

describe('Activity log on experiments that have not completed', () => {
  it.each(['running', 'stopped', 'interrupted'] as const)('is not shown while %s', async (status) => {
    mockApi.sweep.mockResolvedValue({ ...BASE, status, notices: [NOTICE] })
    renderPage()
    await screen.findByRole('heading', { level: 1 })
    await screen.findByText(new RegExp(status === 'running' ? 'Running' : status === 'stopped' ? 'Stopped' : 'Interrupted'))
    expect(screen.queryByRole('region', { name: 'Activity log' })).toBeNull()
  })
})
