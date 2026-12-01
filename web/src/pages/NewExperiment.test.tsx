import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { CATALOG, cont, renderStart, STATUS, step } from '../test/startFlowHarness'
import { DEMO_WRITE_DETAIL } from '../demo/mode'
import { NewExperiment } from './NewExperiment'

const mockApi = vi.hoisted(() => ({ status: vi.fn(), models: vi.fn(), startSweep: vi.fn() }))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

beforeEach(() => {
  vi.clearAllMocks()
})

describe('NewExperiment: models step', () => {
  it('shows models as selectable cards and needs at least one to continue', async () => {
    const user = renderStart(mockApi)
    await step(/pick the ais/i)
    await user.click(cont())
    expect(screen.getByRole('alert')).toHaveTextContent(/choose at least one ai/i)
    expect(screen.getByRole('heading', { level: 2, name: /pick the ais/i })).toBeInTheDocument()
  })

  it('shows a friendly name with the raw id as secondary text', async () => {
    renderStart(mockApi)
    await step(/pick the ais/i)
    const card = screen.getByRole('checkbox', { name: /llama 3\.2 \(3b\)/i }).closest('label')
    expect(card).toHaveTextContent('llama3.2:3b')
  })

  it('greys out the remaining cards once 6 AIs are chosen', async () => {
    const seven = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'].map((m) => `${m}:1b`)
    const user = renderStart(mockApi, STATUS, { ...CATALOG, ollama: { reachable: true, models: seven } })
    await step(/pick the ais/i)
    for (const model of seven.slice(0, 6)) await user.click(screen.getByRole('checkbox', { name: new RegExp(model) }))
    const seventh = screen.getByRole('checkbox', { name: /a7:1b/ })
    expect(seventh).toBeDisabled()
    expect(seventh.closest('label')).toHaveClass('select-card--disabled')
    await user.click(seventh)
    expect(seventh).not.toBeChecked()
    expect(screen.getByText(/the most one experiment can compare/i)).toBeInTheDocument()
  })

  it('disables a provider that is not available and says why', async () => {
    renderStart(mockApi, { ...STATUS, groq_key_configured: false }, { ...CATALOG, groq: { configured: false, models: [] } })
    await step(/pick the ais/i)
    const groq = screen.getByRole('group', { name: /groq/i })
    expect(within(groq).getByText(/GROQ_API_KEY/)).toBeInTheDocument()
    expect(within(groq).queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('says nothing is ready when no provider is available', async () => {
    renderStart(mockApi, 
      { ...STATUS, groq_key_configured: false, ollama_reachable: false },
      { ollama: { reachable: false, models: [] }, groq: { configured: false, models: [] } },
    )
    expect(await screen.findByRole('heading', { name: /no ai is ready/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /settings/i })).toHaveAttribute('href', '/settings')
  })

  it('shows an error with a retry when the catalog cannot load', async () => {
    mockApi.status.mockRejectedValue(new ApiError(0, 'Could not reach the Handshake server.'))
    mockApi.models.mockResolvedValue(CATALOG)
    render(
      <MemoryRouter>
        <NewExperiment />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not reach/i)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('NewExperiment: accessibility', () => {
  it('every step is reachable with the keyboard alone', async () => {
    mockApi.startSweep.mockResolvedValue({ id: 'abcdef012345' })
    const user = renderStart(mockApi)
    await step(/pick the ais/i)
    const card = screen.getByRole('checkbox', { name: /llama3\.2:3b/ })
    card.focus()
    await user.keyboard(' ')
    expect(card).toBeChecked()
    cont().focus()
    await user.keyboard('{Enter}')
    expect(await step(/how many/i)).toHaveFocus()
    cont().focus()
    await user.keyboard('{Enter}')
    expect(await step(/check the plan/i)).toHaveFocus()
    screen.getByRole('button', { name: 'Start the experiment' }).focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('heading', { level: 1, name: 'Experiment page' })).toBeInTheDocument()
  })

  it('has one h1 and shows the current step in a list of steps', async () => {
    renderStart(mockApi)
    await step(/pick the ais/i)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const steps = screen.getByRole('list', { name: /steps/i })
    expect(within(steps).getByText(/pick the ais/i).closest('li')).toHaveAttribute('aria-current', 'step')
  })
})

describe('NewExperiment in the demo build', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('says up front that starting is turned off in the demo', async () => {
    vi.stubEnv('MODE', 'demo')
    renderStart(mockApi)
    await step(/pick the ais/i)
    expect(screen.getByText(/this demo cannot start experiments/i)).toBeInTheDocument()
  })

  it('shows the plain reason when Start is pressed and the demo refuses it', async () => {
    vi.stubEnv('MODE', 'demo')
    mockApi.startSweep.mockRejectedValue(new ApiError(403, DEMO_WRITE_DETAIL))
    const user = renderStart(mockApi)
    await step(/pick the ais/i)
    await user.click(screen.getByRole('checkbox', { name: /llama3\.2:3b/ }))
    await user.click(cont())
    await user.click(cont())
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    expect(await screen.findByText(DEMO_WRITE_DETAIL)).toBeInTheDocument()
  })

  it('shows no demo note in the normal build', async () => {
    renderStart(mockApi)
    await step(/pick the ais/i)
    expect(screen.queryByText(/this demo cannot start experiments/i)).toBeNull()
  })
})
