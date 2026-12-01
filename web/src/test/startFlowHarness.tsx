import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { Mock } from 'vitest'
import type { ApiStatus, ModelCatalog } from '../api/types'
import { NewExperiment } from '../pages/NewExperiment'

/** Shared setup for the start-flow page tests. Each test file mocks `api` itself (vi.mock is per file). */
export interface StartApiMock {
  status: Mock
  models: Mock
  startSweep: Mock
}

export const STATUS: ApiStatus = { groq_key_configured: true, ollama_reachable: true, active_sweep_id: null, version: '1' }
export const CATALOG: ModelCatalog = {
  ollama: { reachable: true, models: ['llama3.2:3b', 'qwen3:4b'] },
  groq: { configured: true, models: ['openai/gpt-oss-20b'] },
}

export type User = ReturnType<typeof userEvent.setup>

export function renderStart(mockApi: StartApiMock, status: ApiStatus = STATUS, catalog: ModelCatalog = CATALOG): User {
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

export const step = (name: RegExp) => screen.findByRole('heading', { level: 2, name })
export const cont = () => screen.getByRole('button', { name: 'Continue' })

export async function pickAndContinue(user: User, models: readonly string[] = ['llama3.2:3b']) {
  await step(/pick the ais/i)
  for (const model of models) await user.click(screen.getByRole('checkbox', { name: new RegExp(model) }))
  await user.click(cont())
  await step(/how many/i)
}

export async function toReview(user: User, models: readonly string[] = ['llama3.2:3b']) {
  await pickAndContinue(user, models)
  await user.click(cont())
  await step(/check the plan/i)
}
