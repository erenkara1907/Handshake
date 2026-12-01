import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import type { ApiStatus } from '../api/types'
import { Settings } from './Settings'

const mockApi = vi.hoisted(() => ({ status: vi.fn() }))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: mockApi,
}))

const READY: ApiStatus = { groq_key_configured: true, ollama_reachable: true, active_sweep_id: null, version: '0.3.0' }

function renderWith(status: ApiStatus) {
  mockApi.status.mockResolvedValue(status)
  render(
    <MemoryRouter>
      <Settings />
    </MemoryRouter>,
  )
}

const requirement = (name: RegExp) => screen.findByRole('region', { name })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('Settings', () => {
  it('both requirements fine shows two ready statuses', async () => {
    renderWith(READY)
    expect(within(await requirement(/groq/i)).getByText('Ready')).toBeInTheDocument()
    expect(within(await requirement(/ollama/i)).getByText('Ready')).toBeInTheDocument()
    expect(screen.getAllByText('Ready')).toHaveLength(2)
  })

  it('a missing key shows the .env hint', async () => {
    renderWith({ ...READY, groq_key_configured: false })
    const groq = await requirement(/groq/i)
    expect(within(groq).getByText('Not set up')).toBeInTheDocument()
    expect(groq).toHaveTextContent(/add GROQ_API_KEY to \.env/i)
  })

  it('Ollama down shows the hint to start it', async () => {
    renderWith({ ...READY, ollama_reachable: false })
    const ollama = await requirement(/ollama/i)
    expect(within(ollama).getByText('Not reachable')).toBeInTheDocument()
    expect(ollama).toHaveTextContent(/start ollama/i)
  })

  it('shows an error with a retry when the status cannot load, then recovers', async () => {
    mockApi.status.mockRejectedValueOnce(new ApiError(0, 'Could not reach the Handshake server.'))
    mockApi.status.mockResolvedValue(READY)
    render(
      <MemoryRouter>
        <Settings />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not reach/i)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findAllByText('Ready')).toHaveLength(2)
  })

  it('shows a loading line while checking', () => {
    mockApi.status.mockReturnValue(new Promise(() => {}))
    render(
      <MemoryRouter>
        <Settings />
      </MemoryRouter>,
    )
    expect(screen.getByRole('status')).toHaveTextContent(/checking/i)
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
  })
})

describe('Settings in the demo build', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('explains the demo instead of checking Ollama and Groq', () => {
    vi.stubEnv('MODE', 'demo')
    render(
      <MemoryRouter>
        <Settings />
      </MemoryRouter>,
    )
    expect(mockApi.status).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(document.body).toHaveTextContent(/sample data/i)
    expect(document.body).toHaveTextContent(/nothing here talks to Ollama or Groq/i)
    expect(screen.queryByText('Ready')).toBeNull()
  })
})
