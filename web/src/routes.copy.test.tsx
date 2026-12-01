import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AppRoutes } from './routes'
import { BASE, META } from './test/experimentFixtures'
import { FORBIDDEN } from './test/groupFixture'
import { DEAL } from './test/replayFixtures'
import { RUNS, SUMMARY } from './test/resultsFixtures'
import { CATALOG, STATUS } from './test/startFlowHarness'

/** Fixture names are user data; give them a neutral name so the copy checks see only interface text. */
const NAME = 'Fixture'

vi.mock('./api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/client')>()),
  api: {
    status: () => Promise.resolve(STATUS),
    models: () => Promise.resolve(CATALOG),
    listSweeps: () => Promise.resolve([{ ...META, name: NAME, config: { ...META.config, name: NAME } }]),
    sweep: () => Promise.resolve({ ...BASE, name: NAME, config: { ...BASE.config, name: NAME } }),
    summary: () => Promise.resolve(SUMMARY),
    runs: () => Promise.resolve(RUNS),
    run: () => Promise.resolve(DEAL),
  },
}))

/** Interface words the design forbids: ranking language and the engine's word "sweep". */
const SWEEP_WORD = /\bsweeps?\b/i

describe.each([
  ['/', 'Watch two AIs haggle over a used car', 'Latest experiments'],
  ['/new', 'New experiment', 'Pick the AIs'],
  ['/experiments', 'Experiments', NAME],
  [`/experiments/${BASE.id}`, NAME, 'Every negotiation'],
  [`/experiments/${BASE.id}/runs/${encodeURIComponent(RUNS[0]?.run_id ?? '')}`, 'Negotiation replay', 'Buyer'],
  ['/settings', 'Settings', 'Settings'],
  ['/no-such-page', 'This page does not exist', 'This page does not exist'],
])('the whole page at %s', (path, heading, loadedText) => {
  it('never ranks the AIs and never says "sweep", header and footer included', async () => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect((await screen.findAllByText(new RegExp(loadedText))).length).toBeGreaterThan(0)
    const text = document.body.textContent ?? ''
    expect(text).toContain('do not say which AI is stronger')
    expect(text).not.toMatch(FORBIDDEN)
    expect(text).not.toMatch(SWEEP_WORD)
  })
})
