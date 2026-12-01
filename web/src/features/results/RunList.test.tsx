import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { RunListItem } from '../../api/types'
import { RUNS, runWith } from '../../test/resultsFixtures'
import { RunList } from './RunList'

const SWEEP = 'sweep-1'
const text = () => document.body.textContent ?? ''

function show(runs: RunListItem[]) {
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <RunList sweepId={SWEEP} runs={runs} />
    </MemoryRouter>,
  )
  return user
}

describe('Run list', () => {
  it('links each negotiation to its replay with a sentence', async () => {
    show(RUNS)
        const link = screen.getByRole('link', { name: /bike-1: deal at \$300 after 2 rounds/ })
    expect(link).toHaveAttribute('href', `/experiments/${SWEEP}/runs/${encodeURIComponent(RUNS[0]!.run_id)}`)
  })

  it('filters by outcome, scenario and AI and updates the count', async () => {
    const selfPlay = runWith({
      run_id: 'bike-3|llama|llama|0', scenario_id: 'bike-3', seller_model: 'ollama:llama3.2:3b',
      outcome: 'no_deal', price: null,
    })
    const user = show([...RUNS, selfPlay])
        const list = screen.getByRole('region', { name: 'Every negotiation' })
    expect(within(list).getByText('Showing 4 of 4 negotiations')).toBeInTheDocument()
    await user.selectOptions(within(list).getByLabelText('Outcome'), 'no_deal')
    expect(within(list).getAllByRole('link')).toHaveLength(3)
    expect(within(list).getByText('Showing 3 of 4 negotiations')).toBeInTheDocument()
    await user.selectOptions(within(list).getByLabelText('Scenario'), 'bike-3')
    expect(within(list).getAllByRole('link')).toHaveLength(2)
    await user.selectOptions(within(list).getByLabelText('AI'), 'groq:openai/gpt-oss-20b')
    expect(within(list).getAllByRole('link')).toHaveLength(1)
    expect(within(list).getByText('Showing 1 of 4 negotiations')).toBeInTheDocument()
  })

  it('shows 100 negotiations at a time and starts over when a filter changes', async () => {
    const many = Array.from({ length: 250 }, (_, i) =>
      runWith({ run_id: `r${i}`, outcome: i % 2 === 0 ? 'deal' : 'no_deal', price: i % 2 === 0 ? 300 : null }),
    )
    const user = show(many)
        const list = screen.getByRole('region', { name: 'Every negotiation' })
    expect(within(list).getAllByRole('link')).toHaveLength(100)
    expect(within(list).getByText('Showing 100 of 250 negotiations')).toBeInTheDocument()
    await user.click(within(list).getByRole('button', { name: 'Show 100 more' }))
    expect(within(list).getAllByRole('link')).toHaveLength(200)
    expect(within(list).getAllByRole('link')[100]).toHaveFocus()
    await user.click(within(list).getByRole('button', { name: 'Show 50 more' }))
    expect(within(list).getAllByRole('link')).toHaveLength(250)
    expect(within(list).getAllByRole('link')[200]).toHaveFocus()
    expect(within(list).queryByRole('button', { name: /more/ })).toBeNull()
    await user.selectOptions(within(list).getByLabelText('Outcome'), 'deal')
    expect(within(list).getAllByRole('link')).toHaveLength(100)
    expect(within(list).getByText('Showing 100 of 250 negotiations; 125 match the filters')).toBeInTheDocument()
  })

  it('gives every link a distinct name with the AIs in it', async () => {
    show(RUNS)
        expect(
      screen.getByRole('link', { name: 'bike-1: deal at $300 after 2 rounds, llama3.2:3b (Ollama) buying from gpt-oss-20b (Groq)' }),
    ).toBeInTheDocument()
    const names = screen.getAllByRole('link').map((l) => l.textContent)
    expect(new Set(names).size).toBe(names.length)
  })

  it('puts referee notes in plain words and keeps the walk-away side in the sentence', async () => {
    show([
      runWith({ run_id: 'a', outcome: 'protocol_error', price: null, rounds: 2, reason: 'turn 3: invalid offer: 1 validation error(s)' }),
      runWith({ run_id: 'b', outcome: 'no_deal', price: null, reason: 'seller walked away' }),
    ])
        expect(screen.getByText('Turn 3, the buyer: the reply was not a valid offer.')).toBeInTheDocument()
    expect(text()).not.toContain('validation error')
    expect(screen.getByRole('link', { name: /bike-1: the seller walked away after 2 rounds/ })).toBeInTheDocument()
    expect(text()).not.toContain("Referee's note")
  })

})
