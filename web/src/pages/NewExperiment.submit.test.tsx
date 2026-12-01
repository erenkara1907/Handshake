import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { cont, pickAndContinue, renderStart, STATUS, step, toReview } from '../test/startFlowHarness'

const mockApi = vi.hoisted(() => ({ status: vi.fn(), models: vi.fn(), startSweep: vi.fn() }))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

beforeEach(() => {
  vi.clearAllMocks()
})

describe('NewExperiment: size and review', () => {
  it('size presets change the review estimate', async () => {
    const user = renderStart(mockApi)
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
    const user = renderStart(mockApi)
    await toReview(user, ['gpt-oss-20b'])
    expect(screen.getByText(/requests per minute/i)).toBeInTheDocument()
  })

  it('has no quota warning for local models', async () => {
    const user = renderStart(mockApi)
    await toReview(user)
    expect(screen.queryByText(/requests per minute/i)).toBeNull()
  })

  it('describes reply length in words, never in tokens', async () => {
    const user = renderStart(mockApi)
    await toReview(user)
    const review = screen.getByRole('form', { name: /check the plan/i })
    expect(review).not.toHaveTextContent(/token/i)
    expect(review).toHaveTextContent(/about 300 words/i)
  })

  it('keeps preset estimates sensible while the concurrency field is out of range', async () => {
    const user = renderStart(mockApi)
    await pickAndContinue(user)
    const standard = screen.getByRole('radio', { name: /standard/i }).closest('label')?.textContent
    const field = screen.getByLabelText('Negotiations at the same time')
    await user.clear(field)
    await user.type(field, '9')
    expect(screen.getByRole('radio', { name: /standard/i }).closest('label')?.textContent).toBe(standard)
  })

  it('"More options" shows whether it is open', async () => {
    const user = renderStart(mockApi)
    await pickAndContinue(user)
    const summary = screen.getByText('More options').closest('summary')
    expect(summary?.querySelector('[data-icon="chevron"]')).not.toBeNull()
  })
})

describe('NewExperiment: starting', () => {
  it('posts the config and goes to the experiment page', async () => {
    mockApi.startSweep.mockResolvedValue({ id: 'abcdef012345' })
    const user = renderStart(mockApi)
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
    const user = renderStart(mockApi)
    await toReview(user)
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    const busy = screen.getByRole('button', { name: 'Starting' })
    expect(busy).toHaveAttribute('aria-disabled', 'true')
    await user.click(busy)
    expect(mockApi.startSweep).toHaveBeenCalledTimes(1)
  })

  it('a 409 says an experiment is already running and links to it', async () => {
    mockApi.startSweep.mockRejectedValue(new ApiError(409, 'another experiment is already running'))
    const user = renderStart(mockApi)
    await toReview(user)
    mockApi.status.mockResolvedValue({ ...STATUS, active_sweep_id: 'fedcba987654' })
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('An experiment is already running')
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
    const user = renderStart(mockApi)
    await toReview(user)
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/number of car sales: input should be at most 50/i)
    expect(alert).toHaveTextContent(/longest reply per ai: input should be at least 100/i)
  })

  it('a missing Groq key (422 with text) names the fix', async () => {
    mockApi.startSweep.mockRejectedValue(new ApiError(422, 'groq models need GROQ_API_KEY in .env'))
    const user = renderStart(mockApi)
    await toReview(user)
    await user.click(screen.getByRole('button', { name: 'Start the experiment' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/add GROQ_API_KEY to the \.env file/i)
  })
})
