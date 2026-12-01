import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SweepDetail } from './api/types'
import { AppRoutes } from './routes'
import { BASE, META, RUNNING } from './test/experimentFixtures'
import { FakeEventSource } from './test/fakeEventSource'
import { FORBIDDEN } from './test/groupFixture'
import { DEAL } from './test/replayFixtures'
import { RUNS, SUMMARY } from './test/resultsFixtures'
import { CATALOG, STATUS } from './test/startFlowHarness'

/** Fixture names are user data; give them a neutral name so the copy checks see only interface text. */
const NAME = 'Fixture'
const named = <T extends { config: SweepDetail['config'] }>(sweep: T): T => ({ ...sweep, name: NAME, config: { ...sweep.config, name: NAME } })

const shown = vi.hoisted(() => ({ sweep: null as unknown }))

vi.mock('./api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/client')>()),
  api: {
    status: () => Promise.resolve(STATUS),
    models: () => Promise.resolve(CATALOG),
    listSweeps: () => Promise.resolve([named(META)]),
    sweep: () => Promise.resolve(shown.sweep),
    summary: () => Promise.resolve(SUMMARY),
    runs: () => Promise.resolve(RUNS),
    run: () => Promise.resolve(DEAL),
  },
}))

beforeEach(() => {
  shown.sweep = named(BASE)
  FakeEventSource.reset()
  vi.stubGlobal('EventSource', FakeEventSource)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/** Interface words the design forbids: ranking language and the engine's word "sweep". */
const SWEEP_WORD = /\bsweeps?\b/i
const DETAIL = `/experiments/${BASE.id}`

interface Screen {
  path: string
  heading: string
  loadedText: string
  sweep?: SweepDetail
  /** How many start-flow steps to move forward (after picking one model). */
  steps?: number
}

const SCREENS: ReadonlyArray<readonly [string, Screen]> = [
  ['home', { path: '/', heading: 'Watch two AIs haggle over a used car', loadedText: 'Latest experiments' }],
  ['new, step 1', { path: '/new', heading: 'New experiment', loadedText: 'Pick the AIs' }],
  ['new, step 2', { path: '/new', heading: 'New experiment', loadedText: 'Choose how many negotiations', steps: 1 }],
  ['new, step 3', { path: '/new', heading: 'New experiment', loadedText: 'Check the plan and start', steps: 2 }],
  ['experiments', { path: '/experiments', heading: 'Experiments', loadedText: NAME }],
  ['finished experiment', { path: DETAIL, heading: NAME, loadedText: 'Every negotiation' }],
  ['running experiment', { path: DETAIL, heading: NAME, loadedText: 'Now playing', sweep: RUNNING }],
  ['stopped experiment', { path: DETAIL, heading: NAME, loadedText: 'Every negotiation', sweep: { ...RUNNING, status: 'stopped' } }],
  ['replay', { path: `${DETAIL}/runs/${encodeURIComponent(RUNS[0]?.run_id ?? '')}`, heading: 'Negotiation replay', loadedText: 'Buyer' }],
  ['settings', { path: '/settings', heading: 'Settings', loadedText: 'Settings' }],
  ['not found', { path: '/no-such-page', heading: 'This page does not exist', loadedText: 'This page does not exist' }],
]

async function show({ path, heading, loadedText, sweep, steps = 0 }: Screen) {
  if (sweep) shown.sweep = named(sweep)
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
  expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  if (steps > 0) await user.click(await screen.findByRole('checkbox', { name: /llama3\.2:3b/ }))
  for (let step = 0; step < steps; step += 1) await user.click(screen.getByRole('button', { name: 'Continue' }))
  expect((await screen.findAllByText(new RegExp(loadedText))).length).toBeGreaterThan(0)
}

describe.each(SCREENS)('the whole page: %s', (_name, screenSpec) => {
  it('never ranks the AIs and never says "sweep", header and footer included', async () => {
    await show(screenSpec)
    const text = document.body.textContent ?? ''
    expect(text).toContain('do not say which AI is stronger')
    expect(text).not.toMatch(FORBIDDEN)
    expect(text).not.toMatch(SWEEP_WORD)
  })

  it('has at most one primary button', async () => {
    await show(screenSpec)
    expect(document.querySelectorAll('.button--primary').length).toBeLessThanOrEqual(1)
  })
})
