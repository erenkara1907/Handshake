import { render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Layout } from './Layout'

const renderLayout = (path = '/experiments') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Layout><h1>Page</h1></Layout>
    </MemoryRouter>,
  )

describe('Layout', () => {
  it('has a skip link that targets the main landmark', () => {
    renderLayout()
    const skip = screen.getByRole('link', { name: 'Skip to content' })
    const main = screen.getByRole('main')
    expect(main.id).not.toBe('')
    expect(skip).toHaveAttribute('href', `#${main.id}`)
  })

  it('has primary navigation to Home, Experiments, Settings and New experiment', () => {
    renderLayout()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/')
    expect(within(nav).getByRole('link', { name: 'Experiments' })).toHaveAttribute('href', '/experiments')
    expect(within(nav).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings')
    expect(screen.getByRole('link', { name: 'New experiment' })).toHaveAttribute('href', '/new')
  })

  it('keeps the header action secondary so each page owns its one primary button', () => {
    renderLayout()
    const cta = within(screen.getByRole('banner')).getByRole('link', { name: 'New experiment' })
    expect(cta).toHaveClass('button--secondary')
    expect(cta).not.toHaveClass('button--primary')
  })

  it('hides the header action on the new experiment page instead of linking to itself', () => {
    renderLayout('/new')
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: 'New experiment' })).toBeNull()
  })

  it('marks the current page in the navigation', () => {
    renderLayout()
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Experiments' })).toHaveAttribute('aria-current', 'page')
    expect(within(nav).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('shows the honesty note in the footer', () => {
    renderLayout()
    expect(screen.getByRole('contentinfo')).toHaveTextContent(
      'These results describe the negotiations that were run. They do not say which AI is stronger.',
    )
  })

  it('leaves focus alone on first load, also under StrictMode double effects', () => {
    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/experiments']}>
          <Layout><h1>Page</h1></Layout>
        </MemoryRouter>
      </StrictMode>,
    )
    expect(screen.getByRole('main')).not.toHaveFocus()
    expect(document.body).toHaveFocus()
  })
})
