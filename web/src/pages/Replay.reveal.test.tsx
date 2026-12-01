import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunRecord } from '../api/types'
import { AppRoutes } from '../routes'
import { DEAL, recordWith } from '../test/replayFixtures'

const mockApi = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

/** Limits that match no offer, tick or listing price, so any "$371" or "$233" on screen is a leak. */
const ODD_LIMITS = recordWith(DEAL.turns, DEAL.verdict, { buyer_max: 371, seller_min: 233 })
/** Offers 200 to 340 and a $400 listing, with limits far outside them. */
const WIDE_LIMITS = recordWith(DEAL.turns, DEAL.verdict, { buyer_max: 600, seller_min: 120 })

function show(record: RunRecord) {
  mockApi.run.mockResolvedValue(record)
  render(
    <MemoryRouter initialEntries={[`/experiments/sweep-1/runs/${encodeURIComponent(record.run_id)}`]}>
      <AppRoutes />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

const ready = () => screen.findByRole('button', { name: 'Next turn' })
const chartName = () => screen.getByRole('img', { name: /Offers over time/ }).getAttribute('aria-label') ?? ''
const ticks = () => [...document.querySelectorAll('.chart__tick')].map((t) => t.textContent)

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Replay keeps the hidden limits hidden until the last turn', () => {
  it('shows no limit anywhere on every step before the last', async () => {
    const user = show(ODD_LIMITS)
    await ready()
    for (let step = 0; step < 3; step += 1) {
      expect(screen.queryByRole('region', { name: 'Deal closed' })).toBeNull()
      expect(document.querySelector('.chart__limit, .chart__limit-tick, .chart__zone')).toBeNull()
      expect(chartName()).not.toMatch(/hidden limit/)
      expect(document.body.textContent).not.toMatch(/\$371|\$233|hidden limit was/)
      await user.keyboard('{ArrowRight}')
    }
    expect(screen.getByRole('region', { name: 'Deal closed' })).toHaveTextContent("The buyer's hidden limit was $371")
    expect(document.querySelectorAll('.price-chart__svg .chart__limit')).toHaveLength(2)
    expect(chartName()).toMatch(/hidden limit was \$371/)
  })

  it('lists only the turns shown so far in the offers table', async () => {
    const user = show(DEAL)
    await ready()
    await user.keyboard('{ArrowRight}')
    await user.click(screen.getByRole('button', { name: 'Show the offers as a table' }))
    const table = screen.getByRole('table', { name: /Offers turn by turn/ })
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 2)
  })

  it('does not size the price axis by the limits before they are revealed', async () => {
    const user = show(WIDE_LIMITS)
    await ready()
    expect(ticks()).not.toContain('$600')
    expect(ticks()).not.toContain('$0')
    for (let step = 0; step < 3; step += 1) await user.keyboard('{ArrowRight}')
    expect(document.querySelectorAll('.price-chart__svg .chart__limit')).toHaveLength(2)
    expect(document.body.textContent).toContain('$600')
  })
})

describe('Replay keyboard on focused controls', () => {
  it('toggles play once when space is pressed on the focused play button', async () => {
    const user = show(DEAL)
    await ready()
    screen.getByRole('button', { name: 'Play' }).focus()
    await user.keyboard(' ')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
  })

  it('opens the table with space without starting playback', async () => {
    const user = show(DEAL)
    await ready()
    screen.getByRole('button', { name: 'Show the offers as a table' }).focus()
    await user.keyboard(' ')
    expect(screen.getByRole('table', { name: /Offers turn by turn/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  })
})
