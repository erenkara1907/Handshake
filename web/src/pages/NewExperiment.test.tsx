import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { ApiStatus, ModelCatalog } from '../api/types'
import { NewExperiment } from './NewExperiment'

const mockApi = vi.hoisted(() => ({ status: vi.fn(), models: vi.fn(), startSweep: vi.fn() }))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

const STATUS: ApiStatus = { groq_key_configured: true, ollama_reachable: true, active_sweep_id: null, version: '1' }
const CATALOG: ModelCatalog = {
  ollama: { reachable: true, models: ['llama3.2:3b', 'qwen3:4b'] },
  groq: { configured: true, models: ['openai/gpt-oss-20b'] },
}

function setup(status: ApiStatus = STATUS, catalog: ModelCatalog = CATALOG) {
  mockApi.status.mockResolvedValue(status)
  mockApi.models.mockResolvedValue(catalog)
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/new']}>
      <Routes>
        <Route path="/new" element={<NewExperiment />} />
        <Route path="/experiments/:id" element={<h1>Experiment page</h1>} />
      </Routes>
    </MemoryRouter>,
  )
  return user
}

const step = (name: RegExp) => screen.findByRole('heading', { level: 2, name })
const cont = () => screen.getByRole('button', { name: 'Continue' })

async function toReview(user: ReturnType<typeof userEvent.setup>, models = ['llama3.2:3b']) {
  await step(/pick the ais/i)
  for (const model of models) await user.click(screen.getByRole('checkbox', { name: new RegExp(model) }))
  await user.click(cont())
  await step(/how many/i)
  await user.click(cont())
  await step(/check the plan/i)
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('NewExperiment: models step', () => {
  it('shows models as selectable cards and needs at least one to continue', async () => {
    const user = setup()
    await step(/pick the ais/i)
    await user.click(cont())
    expect(screen.getByRole('alert')).toHaveTextContent(/choose at least one ai/i)
    expect(screen.getByRole('heading', { level: 2, name: /pick the ais/i })).toBeInTheDocument()
  })

  it('disables a provider that is not available and says why', async () => {
    setup({ ...STATUS, groq_key_configured: false }, { ...CATALOG, groq: { configured: false, models: [] } })
    await step(/pick the ais/i)
    const groq = screen.getByRole('group', { name: /groq/i })
    expect(within(groq).getByText(/GROQ_API_KEY/)).toBeInTheDocument()
    expect(within(groq).queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('says nothing is ready when no provider is available', async () => {
    setup(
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

describe('NewExperiment: size and review', () => {
  it('size presets change the review estimate', async () => {
    const user = setup()
    await step(/pick the ais/i)
    await user.click(screen.getByRole('checkbox', { name: /llama3\.2:3b/ }))
    await user.click(screen.getByRole('checkbox', { name: /qwen3:4b/ }))
    await user.click(cont())
    await step(/how many/i)
    await user.click(screen.getByRole('radio', { name: /standard/i }))
    await user.click(cont())
    await step(/check the plan/i)
    expect(screen.getByText('144')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Back' }))
    await user.click(await screen.findByRole('radio', { name: /quick try/i }))
    await user.click(cont())
    await step(/check the plan/i)
    expect(screen.getByText('12')).toBeInTheDocument()
    expect(screen.getAllByText(/about \d+ (to \d+ )?minutes?/).length).toBeGreaterThan(0)
  })

  it('warns about the Groq free-tier quota only when a Groq model is chosen', async () => {
    const user = setup()
    await toReview(user, ['gpt-oss-20b'])
    expect(screen.getByText(/requests per minute/i)).toBeInTheDocument()
  })

  it('has no quota warning for local models', async () => {
    const user = setup()
    await toReview(user)
    expect(screen.queryByText(/requests per minute/i)).toBeNull()
  })
})

describe('NewExperiment: starting', () => {
  it('posts the config and goes to the experiment page', async () => {
    mockApi.startSweep.mockResolvedValue({ id: 'abcdef012345' })
    const user = setup()
    await toReview(user)
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Experiment page' })).toBeInTheDocument()
    expect(mockApi.startSweep).toHaveBeenCalledWith({
      name: null,
      models: [{ provider: 'ollama', model: 'llama3.2:3b', max_output_tokens: 400 }],
      scenarios: 12,
      repeats: 3,
      seed: 0,
      concurrency: 1,
    })
  })

  it('disables Start while submitting', async () => {
    mockApi.startSweep.mockReturnValue(new Promise(() => {}))
    const user = setup()
    await toReview(user)
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    const busy = screen.getByRole('button', { name: 'Starting' })
    expect(busy).toHaveAttribute('aria-disabled', 'true')
    await user.click(busy)
    expect(mockApi.startSweep).toHaveBeenCalledTimes(1)
  })

  it('a 409 says a sweep is already running and links to it', async () => {
    mockApi.startSweep.mockRejectedValue(new ApiError(409, 'a sweep is already running'))
    const user = setup()
    await toReview(user)
    mockApi.status.mockResolvedValue({ ...STATUS, active_sweep_id: 'fedcba987654' })
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('A sweep is already running')
    expect(await within(alert).findByRole('link', { name: /running experiment/i })).toHaveAttribute(
      'href',
      '/experiments/fedcba987654',
    )
  })

  it('a 422 shows a message per field in plain words', async () => {
    const fields = [
      { field: 'scenarios', message: 'Input should be at most 50' },
      { field: 'models.0.max_output_tokens', message: 'Input should be at least 100' },
    ]
    mockApi.startSweep.mockRejectedValue(new ApiError(422, 'x', fields))
    const user = setup()
    await toReview(user)
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/number of car sales: input should be at most 50/i)
    expect(alert).toHaveTextContent(/longest reply per ai: input should be at least 100/i)
  })

  it('a missing Groq key (422 with text) names the fix', async () => {
    mockApi.startSweep.mockRejectedValue(new ApiError(422, 'groq models need GROQ_API_KEY in .env'))
    const user = setup()
    await toReview(user)
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/add GROQ_API_KEY to the \.env file/i)
  })
})

describe('NewExperiment: accessibility', () => {
  it('every step is reachable with the keyboard alone', async () => {
    mockApi.startSweep.mockResolvedValue({ id: 'abcdef012345' })
    const user = setup()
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
    setup()
    await step(/pick the ais/i)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const steps = screen.getByRole('list', { name: /steps/i })
    expect(within(steps).getByText(/pick the ais/i).closest('li')).toHaveAttribute('aria-current', 'step')
  })
})
