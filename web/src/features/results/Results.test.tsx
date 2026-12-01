import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import type { RunListItem, Summary } from '../../api/types'
import { readSource } from '../../test/sourceFiles'
import { RUNS, SUMMARY, groupWith, runWith, summaryWith } from '../../test/resultsFixtures'
import { Results } from './Results'

const mockApi = vi.hoisted(() => ({ summary: vi.fn(), runs: vi.fn() }))
vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: mockApi,
}))

const FORBIDDEN = /winner|best|ranking|rank|better than|worse than|leaderboard/i
const SWEEP = 'sweep-1'

function show(summary: Summary = SUMMARY, runs: RunListItem[] = RUNS) {
  mockApi.summary.mockResolvedValue(summary)
  mockApi.runs.mockResolvedValue(runs)
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <Results sweepId={SWEEP} failed={0} />
    </MemoryRouter>,
  )
  return user
}

const ready = () => screen.findByRole('heading', { name: 'Every negotiation' })
const text = () => document.body.textContent ?? ''

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Results in plain words', () => {
  it('puts the summary first, then one card per AI and side, with an honesty line', async () => {
    show()
    await ready()
    expect(screen.getByText(/These results cover 3 negotiations between 2 AIs/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'llama3.2:3b (Ollama) as the buyer' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'gpt-oss-20b (Groq) as the seller' })).toBeInTheDocument()
    expect(screen.getByText(/does not say which AI is stronger/)).toBeInTheDocument()
    expect(text()).not.toMatch(FORBIDDEN)
  })

  it('draws the savings split of each card the right way round', async () => {
    const groups = [
      groupWith({ model: 'ollama:llama3.2:3b', role: 'buyer', mean_surplus_share: 0.6 }),
      groupWith({ role: 'seller', mean_surplus_share: 0.7 }),
    ]
    show(summaryWith({ groups }))
    await ready()
    const seller = screen.getByRole('region', { name: 'gpt-oss-20b (Groq) as the seller' })
    expect(within(seller).getByRole('img', { name: 'Savings split: buyer 30%, seller 70%' })).toBeInTheDocument()
    const buyer = screen.getByRole('region', { name: 'llama3.2:3b (Ollama) as the buyer' })
    expect(within(buyer).getByRole('img', { name: 'Savings split: buyer 60%, seller 40%' })).toBeInTheDocument()
  })

  it('says no deal was possible when no negotiation could end in a deal, without % or NaN', async () => {
    const groups = SUMMARY.groups.map((g) =>
      ({ ...g, feasible_n: 0, deal_rate: 0, missed_deal_rate: 0, mean_surplus_share: null, surplus_ci: null }),
    )
    show(summaryWith({ groups }))
    await ready()
    expect(screen.getAllByText(/no deal was possible in these negotiations/).length).toBeGreaterThan(0)
    expect(text()).not.toContain('NaN')
    expect(text()).not.toMatch(FORBIDDEN)
    for (const card of screen.getAllByRole('region', { name: / as the / })) {
      const dealPart = within(card).getAllByText(/deal/i).map((el) => el.textContent).join(' ')
      expect(dealPart).not.toContain('%')
    }
    expect(screen.getByText(/These results cover/).textContent).not.toContain('%')
    expect(screen.queryByRole('img', { name: /Savings split/ })).toBeNull()
  })

  it('marks a single negotiation as a hint', async () => {
    const one = { ...groupWith({ n: 1, feasible_n: 1, deal_rate: 1 }) }
    show(summaryWith({ n_runs: 1, groups: [one] }), [RUNS[0] as RunListItem])
    await ready()
    expect(screen.getAllByText('Few negotiations: treat as a hint').length).toBeGreaterThan(0)
  })

  it('says the AIs broke the rules when that is all that happened', async () => {
    const outcomes = [{ scenario_id: 'bike-1', counts: { protocol_error: 3 } }]
    const runs = RUNS.map((r) => ({ ...r, outcome: 'protocol_error' as const, price: null }))
    show(summaryWith({ outcomes }), runs)
    await ready()
    expect(screen.getByText(/Every negotiation \(3 of 3\) was stopped because an AI broke the rules/)).toBeInTheDocument()
    expect(text()).not.toMatch(FORBIDDEN)
  })

  it('writes every chart number as text outside the drawing', async () => {
    show()
    await ready()
    const chart = screen.getByRole('region', { name: 'How each scenario ended' })
    const words = chart.cloneNode(true) as HTMLElement
    words.querySelectorAll('svg').forEach((svg) => svg.remove())
    const visible = words.textContent ?? ''
    expect(visible).toContain('1 deal closed')
    expect(visible.match(/1 walked away/g)).toHaveLength(2)
  })

  it('hides the numbers table until asked, then shows likely ranges', async () => {
    const user = show()
    await ready()
    expect(screen.queryByRole('table', { name: 'The numbers behind these results' })).toBeNull()
    const toggle = screen.getByRole('button', { name: 'Show the numbers' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    const table = screen.getByRole('table', { name: 'The numbers behind these results' })
    expect(within(table).getAllByText('likely 9% to 91%')).toHaveLength(2)
    expect(within(table).getAllByText('1 of 2 (50%)').length).toBeGreaterThan(0)
    expect(table.textContent).not.toContain('likely 50% to 50%')
    expect(within(table).getAllByText('one deal is too few to give a likely range')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Hide the numbers' })).toHaveAttribute('aria-expanded', 'true')
  })
})

describe('Scenario order', () => {
  it('orders scenarios by their number in the chart and the filter', async () => {
    const ids = ['scenario-7-10', 'scenario-7-2', 'scenario-7-0']
    const outcomes = ids.map((scenario_id) => ({ scenario_id, counts: { deal: 1 } }))
    show(summaryWith({ outcomes }), ids.map((scenario_id, i) => runWith({ run_id: `r${i}`, scenario_id })))
    await ready()
    const chart = screen.getByRole('region', { name: 'How each scenario ended' })
    const rows = within(chart).getAllByText(/^Scenario \d+$/).map((el) => el.textContent)
    expect(rows).toEqual(['Scenario 1', 'Scenario 3', 'Scenario 11'])
    const options = within(screen.getByLabelText('Scenario')).getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['All scenarios', 'Scenario 1', 'Scenario 3', 'Scenario 11'])
  })

  it('renders untrusted text as text only', async () => {
    const hostile = '<img src=x onerror=alert(1)>'
    show(SUMMARY, [runWith({ outcome: 'no_deal', price: null, reason: hostile })])
    await ready()
    const list = screen.getByRole('region', { name: 'Every negotiation' })
    expect(within(list).queryByRole('img')).toBeNull()
    expect(document.querySelector('img')).toBeNull()
    expect(within(list).getByText(hostile, { exact: false })).toBeInTheDocument()
  })

  it('wraps a very long unbroken string', async () => {
    const long = 'x'.repeat(5000)
    show(SUMMARY, [runWith({ outcome: 'no_deal', price: null, reason: long })])
    await ready()
    const holder = screen.getByText(long, { exact: false })
    expect(holder.closest('.text-wrap-anywhere')).not.toBeNull()
    expect(readSource('styles/base.css')).toMatch(/\.text-wrap-anywhere\s*\{[^}]*overflow-wrap:\s*anywhere/)
  })
})

describe('Results states', () => {
  it('mentions negotiations that could not finish', async () => {
    mockApi.summary.mockResolvedValue(SUMMARY)
    mockApi.runs.mockResolvedValue(RUNS)
    render(<MemoryRouter><Results sweepId={SWEEP} failed={2} /></MemoryRouter>)
    expect(await screen.findByText('2 negotiations could not finish and are not counted here.')).toBeInTheDocument()
  })

  it('shows loading words with the heading in place', () => {
    mockApi.summary.mockReturnValue(new Promise(() => undefined))
    mockApi.runs.mockReturnValue(new Promise(() => undefined))
    render(<MemoryRouter><Results sweepId={SWEEP} failed={0} /></MemoryRouter>)
    expect(screen.getByRole('heading', { name: 'Results' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Loading results')
  })

  it('shows an error with a retry that loads again', async () => {
    mockApi.summary.mockRejectedValueOnce(new ApiError(500, 'The results file could not be read.'))
    mockApi.summary.mockResolvedValue(SUMMARY)
    mockApi.runs.mockResolvedValue(RUNS)
    const user = userEvent.setup()
    render(<MemoryRouter><Results sweepId={SWEEP} failed={0} /></MemoryRouter>)
    expect(await screen.findByRole('alert')).toHaveTextContent('The results file could not be read.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await ready()).toBeInTheDocument()
  })

  it('says there is nothing to describe when no negotiation finished', async () => {
    show(summaryWith({ n_runs: 0, groups: [], outcomes: [] }), [])
    expect(await screen.findByRole('heading', { name: 'No finished negotiations yet' })).toBeInTheDocument()
  })
})
