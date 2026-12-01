import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunListItem, SweepMeta } from '../api/types'
import { AppRoutes } from '../routes'
import { FakeEventSource } from '../test/fakeEventSource'
import { FORBIDDEN } from '../test/groupFixture'
import data from './demo-data.json'
import { DEMO_WRITE_DETAIL } from './mode'

/** The whole app over the committed sample data, as the demo build serves it. */
vi.mock('../api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../api/client')>()
  const { demoFetch } = await import('./demoFetch')
  return { ...real, api: real.createApi(demoFetch) }
})

const ROUTES: Readonly<Record<string, unknown>> = data.routes
const SWEEPS = ROUTES['/sweeps'] as SweepMeta[]
const completed = SWEEPS.find((s) => s.status === 'completed')!
const stopped = SWEEPS.find((s) => s.status === 'stopped')!
const runsOf = (id: string) => ROUTES[`/sweeps/${id}/runs`] as RunListItem[]
const replayOf = (id: string, outcome: string) =>
  `/experiments/${id}/runs/${encodeURIComponent(runsOf(id).find((r) => r.outcome === outcome)!.run_id)}`

const SWEEP_WORD = /\bsweeps?\b/i
const SCREENS: ReadonlyArray<readonly [string, string, string]> = [
  ['home', '/', 'Latest experiments'],
  ['new', '/new', 'Pick the AIs'],
  ['experiments', '/experiments', completed.config.name ?? ''],
  ['completed experiment', `/experiments/${completed.id}`, 'Every negotiation'],
  ['stopped experiment', `/experiments/${stopped.id}`, 'Every negotiation'],
  ['replay, deal', replayOf(completed.id, 'deal'), 'What they said'],
  ['replay, protocol error', replayOf(completed.id, 'protocol_error'), 'What they said'],
  ['settings', '/settings', 'This is a demo'],
  ['not found', '/no-such-page', 'This page does not exist'],
]

beforeEach(() => {
  vi.stubEnv('MODE', 'demo')
  FakeEventSource.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

async function show(path: string, loadedText: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
  expect((await screen.findAllByText(loadedText, { exact: false })).length).toBeGreaterThan(0)
}

describe.each(SCREENS)('demo build, %s', (_name, path, loadedText) => {
  it('shows the banner, keeps the copy rules and one primary button, opens no stream', async () => {
    await show(path, loadedText)
    const text = document.body.textContent ?? ''
    expect(screen.getByRole('note', { name: 'About this demo' })).toBeInTheDocument()
    expect(text).toContain('do not say which AI is stronger')
    expect(text).not.toMatch(FORBIDDEN)
    expect(text).not.toMatch(SWEEP_WORD)
    expect(document.querySelectorAll('.button--primary').length).toBeLessThanOrEqual(1)
    expect(FakeEventSource.instances).toHaveLength(0)
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('demo build, writes', () => {
  it('resume on a stopped experiment shows the plain reason and changes nothing', async () => {
    const user = userEvent.setup()
    await show(`/experiments/${stopped.id}`, 'Every negotiation')
    await user.click(screen.getByRole('button', { name: /resume/i }))
    expect(await screen.findByText(DEMO_WRITE_DETAIL)).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })
})
