import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Experiment } from '../pages/Experiment'
import { BASE } from './experimentFixtures'

/** Shared setup for the experiment page tests. Each test file mocks `api` itself (vi.mock is per file). */
export function renderPage() {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[`/experiments/${BASE.id}`]}>
      <Routes>
        <Route path="/experiments/:id" element={<Experiment />} />
        <Route path="/experiments" element={<h1>Experiment list</h1>} />
      </Routes>
    </MemoryRouter>,
  )
  return user
}

