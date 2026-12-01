import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Layout } from '../components/Layout'
import { REPO_URL } from './mode'

const BANNER = /Demo with sample data\. Nothing here runs or spends anything\./

const renderLayout = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Layout><h1>Page</h1></Layout>
    </MemoryRouter>,
  )

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('demo banner', () => {
  it('is not shown in the normal build', () => {
    renderLayout()
    expect(screen.queryByText(BANNER)).toBeNull()
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Runs on this computer only.')
  })

  it('is shown on every page of the demo build, with a link to the repository', () => {
    vi.stubEnv('MODE', 'demo')
    renderLayout()
    const note = screen.getByRole('note', { name: 'About this demo' })
    expect(note).toHaveTextContent(BANNER)
    expect(note).toHaveTextContent('Run it yourself: see the README')
    expect(screen.getByRole('link', { name: 'the README' })).toHaveAttribute('href', REPO_URL)
  })

  it('drops the "runs on this computer" footer line in the demo, which would not be true', () => {
    vi.stubEnv('MODE', 'demo')
    renderLayout()
    expect(screen.getByRole('contentinfo')).not.toHaveTextContent('Runs on this computer only.')
    expect(screen.getByRole('contentinfo')).toHaveTextContent('do not say which AI is stronger')
  })
})
