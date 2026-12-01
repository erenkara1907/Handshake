import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { RunRecord } from '../api/types'
import { AppRoutes } from '../routes'
import { DEAL, PROTOCOL_ERROR, offerTurn, recordWith } from '../test/replayFixtures'

const mockApi = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

const SWEEP = 'sweep-1'

function show(record: RunRecord | Error = DEAL) {
  if (record instanceof Error) mockApi.run.mockRejectedValue(record)
  else mockApi.run.mockResolvedValue(record)
  const path = `/experiments/${SWEEP}/runs/${encodeURIComponent(DEAL.run_id)}`
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

const ready = () => screen.findByRole('button', { name: 'Next turn' })
const live = () => document.querySelector('[aria-live="polite"].replay__announce') as HTMLElement
const goToEnd = async (user: ReturnType<typeof userEvent.setup>, steps: number) => {
  for (let i = 0; i < steps; i += 1) await user.keyboard('{ArrowRight}')
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Replay page', () => {
  it('decodes the run id from the address before asking for it', async () => {
    show()
    await ready()
    expect(mockApi.run).toHaveBeenCalledWith(SWEEP, DEAL.run_id)
    expect(screen.getByRole('heading', { level: 1, name: 'Negotiation over a used bicycle' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to the experiment' })).toHaveAttribute('href', `/experiments/${SWEEP}`)
  })

  it('shows a loading state, then a not-found state with a way back', async () => {
    show(new ApiError(404, 'run not found'))
    expect(screen.getByRole('status')).toHaveTextContent('Loading negotiation')
    expect(await screen.findByRole('heading', { level: 1, name: 'Negotiation not found' })).toBeInTheDocument()
    const backs = screen.getAllByRole('link', { name: /the experiment/ })
    expect(backs).toHaveLength(2)
    expect(backs.every((link) => link.getAttribute('href') === `/experiments/${SWEEP}`)).toBe(true)
  })

  it('shows an error with a retry', async () => {
    const user = show(new ApiError(0, 'Could not reach the Handshake server.'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the Handshake server.')
    mockApi.run.mockResolvedValue(DEAL)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await ready()).toBeInTheDocument()
  })

  it('names every control, and a disabled control refuses to act', async () => {
    const user = show()
    await ready()
    for (const name of ['Previous turn', 'Play', 'Next turn', 'Start over']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    const previous = screen.getByRole('button', { name: 'Previous turn' })
    expect(previous).toHaveAttribute('aria-disabled', 'true')
    await user.click(previous)
    expect(screen.getByText('Turn 1 of 4')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next turn' }))
    expect(screen.getByText('Turn 2 of 4')).toBeInTheDocument()
  })

  it('steps with the arrow keys and toggles play with space', async () => {
    const user = show()
    await ready()
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(screen.getByText('Turn 3 of 4')).toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByText('Turn 2 of 4')).toBeInTheDocument()
    await user.keyboard(' ')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
    await user.keyboard(' ')
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  })

  it('leaves keys alone inside a text field or with a modifier held', async () => {
    const user = show()
    await ready()
    const field = document.createElement('input')
    document.body.append(field)
    field.focus()
    await user.keyboard('{ArrowRight} ')
    field.remove()
    await user.keyboard('{Control>}{ArrowRight}{/Control}{Alt>}{ArrowRight}{/Alt}')
    expect(screen.getByText('Turn 1 of 4')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
  })

  it('announces the new message in a polite live region', async () => {
    const user = show()
    await ready()
    await user.keyboard('{ArrowRight}')
    expect(live()).toHaveTextContent('Turn 2 of 4: the seller offered $340. "My floor is 250, so 340."')
  })

  it('keeps the limits hidden until the last turn, then shows the deal is within both', async () => {
    const user = show()
    await ready()
    expect(screen.queryByText(/Buyer's limit/)).toBeNull()
    expect(screen.getByText(/hidden until the last turn/)).toBeInTheDocument()
    await goToEnd(user, 3)
    const banner = screen.getByRole('region', { name: 'Deal closed' })
    expect(banner).toHaveTextContent('Closed a deal at $300, within both hidden limits.')
    expect(screen.getAllByText(/Buyer's limit \$350/).length).toBeGreaterThan(0)
    expect(screen.getByRole('img', { name: /Offers over time/ })).toBeInTheDocument()
    expect(live()).toHaveTextContent('Closed a deal at $300')
  })

  it('offers the chart as a table with one row per priced turn', async () => {
    const user = show()
    await ready()
    await goToEnd(user, 3)
    await user.click(screen.getByRole('button', { name: 'Show the offers as a table' }))
    const table = screen.getByRole('table', { name: /Offers turn by turn/ })
    expect(within(table).getAllByRole('row')).toHaveLength(1 + 4)
  })

  it('shows an invalid reply with its error text', async () => {
    const user = show(PROTOCOL_ERROR)
    await ready()
    await goToEnd(user, 1)
    const chat = screen.getByRole('list', { name: 'Conversation' })
    expect(within(chat).getByText('sent an invalid reply')).toBeInTheDocument()
    expect(within(chat).getByText(/invalid offer: 1 validation error\(s\)/)).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Broke the rules (invalid reply)' })).toBeInTheDocument()
  })

  it('renders untrusted text as text only', async () => {
    const hostile = '<img src=x onerror=alert(1)>'
    show(recordWith([offerTurn('buyer', 200, { message: hostile })], DEAL.verdict, { item: hostile }))
    await ready()
    expect(document.querySelector('img')).toBeNull()
    expect(within(screen.getByRole('list', { name: 'Conversation' })).getByText(hostile)).toBeInTheDocument()
  })

  it('wraps a very long unbroken string', async () => {
    const long = 'x'.repeat(5000)
    show(recordWith([offerTurn('buyer', 200, { message: long })], DEAL.verdict))
    await ready()
    expect(screen.getByText(long).closest('.text-wrap-anywhere')).not.toBeNull()
  })
})
