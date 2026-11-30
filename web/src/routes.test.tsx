import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AppRoutes } from './routes'

vi.mock('./api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/client')>()),
  api: {
    status: () => new Promise(() => undefined),
    listSweeps: () => new Promise(() => undefined),
    sweep: () => new Promise(() => undefined),
  },
}))

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )

describe('routes', () => {
  it.each([
    ['/', 'Watch two AIs haggle over a used car'],
    ['/new', 'New experiment'],
    ['/experiments', 'Experiments'],
    ['/experiments/sweep-1', 'Experiment'],
    ['/experiments/sweep-1/runs/run-7', 'Negotiation replay'],
    ['/settings', 'Settings'],
    ['/styleguide', 'Component kit'],
    ['/no-such-page', 'This page does not exist'],
  ])('%s renders its page inside the shell', (path, heading) => {
    renderAt(path)
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
    expect(screen.getByRole('main')).toBeInTheDocument()
  })

  it('renders a route parameter as plain text, never as markup', () => {
    renderAt(`/experiments/${encodeURIComponent('<img src=x onerror=alert(1)>')}`)
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('navigates with the main nav and moves focus to the main region', async () => {
    renderAt('/')
    await userEvent.click(screen.getByRole('link', { name: 'Settings' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('sets the document title per page', () => {
    renderAt('/experiments')
    expect(document.title).toBe('Experiments | Handshake')
  })
})
