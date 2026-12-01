import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { listSourceFiles, readSource } from '../test/sourceFiles'
import { Badge } from './Badge'
import { Button } from './Button'
import { Card } from './Card'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { Layout } from './Layout'
import { Notice } from './Notice'
import { ProgressBar } from './ProgressBar'
import { Spinner } from './Spinner'
import { Stat } from './Stat'

describe('ProgressBar', () => {
  it('exposes progressbar semantics and a visible text label', () => {
    render(<ProgressBar value={7} max={12} label="Negotiation 7 of 12" />)
    const bar = screen.getByRole('progressbar', { name: 'Negotiation 7 of 12' })
    expect(bar).toHaveAttribute('aria-valuenow', '7')
    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '12')
    expect(screen.getByText('Negotiation 7 of 12')).toBeVisible()
  })

  it('clamps the value into range', () => {
    render(<ProgressBar value={15} max={12} label="Done" />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '12')
  })

  it('treats a zero maximum as empty progress without dividing by zero', () => {
    render(<ProgressBar value={0} max={0} label="Nothing planned" />)
    const bar = screen.getByRole('progressbar')
    expect(bar).toHaveAttribute('aria-valuenow', '0')
    const fill = bar.querySelector('.progress__fill')
    expect(fill?.getAttribute('style') ?? '').not.toContain('NaN')
  })
})

describe('Badge', () => {
  it('renders its text and a variant class', () => {
    render(<Badge variant="good">Closed a deal</Badge>)
    const badge = screen.getByText('Closed a deal').closest('.badge')
    expect(badge).toHaveClass('badge', 'badge--good')
  })

  it('carries a shape icon per variant so colour is not the only signal', () => {
    const { container } = render(<Badge variant="bad">No deal</Badge>)
    const icon = container.querySelector('svg')
    expect(icon).not.toBeNull()
    expect(icon).toHaveAttribute('aria-hidden', 'true')
    expect(icon).toHaveAttribute('data-icon', 'cross')
  })
})

describe('ErrorState', () => {
  it('shows the message and a retry button that calls its handler', async () => {
    const onRetry = vi.fn()
    render(<ErrorState message="The server did not answer." onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent('The server did not answer.')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})

describe('EmptyState', () => {
  it('shows the title and the action', () => {
    render(
      <EmptyState
        title="No experiments yet"
        description="Start one to watch two AIs haggle."
        action={<Button>Start an experiment</Button>}
      />,
    )
    expect(screen.getByRole('heading', { name: 'No experiments yet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start an experiment' })).toBeInTheDocument()
  })
})

describe('Button', () => {
  it('applies the variant class and calls its handler', async () => {
    const onClick = vi.fn()
    render(<Button variant="secondary" onClick={onClick}>Show the numbers</Button>)
    const button = screen.getByRole('button', { name: 'Show the numbers' })
    expect(button).toHaveClass('button', 'button--secondary')
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('stays focusable but refuses to act when disabled', async () => {
    const onClick = vi.fn()
    render(<Button disabled onClick={onClick}>Start</Button>)
    const button = screen.getByRole('button', { name: 'Start' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('announces a loading state and refuses to act while loading', async () => {
    const onClick = vi.fn()
    render(<Button isLoading loadingLabel="Starting" onClick={onClick}>Start</Button>)
    const button = screen.getByRole('button', { name: /Starting/ })
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('Card', () => {
  it('renders a titled region with its content', () => {
    render(<Card title="Latest experiment"><p>12 negotiations</p></Card>)
    const region = screen.getByRole('region', { name: 'Latest experiment' })
    expect(within(region).getByText('12 negotiations')).toBeInTheDocument()
  })
})

describe('Stat', () => {
  it('shows the number, its label and a plain explanation', () => {
    render(<Stat value="9 of 12" label="Closed a deal" explanation="When a deal was possible." />)
    expect(screen.getByText('9 of 12')).toHaveClass('stat__value')
    expect(screen.getByText('Closed a deal')).toBeInTheDocument()
    expect(screen.getByText('When a deal was possible.')).toBeInTheDocument()
  })
})

describe('Notice', () => {
  it.each([
    ['info', 'Good to know', 'info'],
    ['warn', 'Heads up', 'warn'],
    ['error', 'Problem', 'error'],
  ] as const)('%s notice has an icon and a visible lead word', (tone, lead, icon) => {
    const { container } = render(<Notice tone={tone}>Groq asked us to wait 3 s.</Notice>)
    expect(screen.getByText(lead)).toBeVisible()
    expect(screen.getByText('Groq asked us to wait 3 s.')).toBeInTheDocument()
    expect(container.querySelector(`svg[data-icon="${icon}"]`)).not.toBeNull()
  })

  it('uses an alert role only for errors', () => {
    render(<Notice tone="error">Could not start.</Notice>)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not start.')
  })
})

describe('Spinner', () => {
  it('has a status role with accessible text', () => {
    render(<Spinner label="Loading experiments" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading experiments')
  })
})

describe('Layout', () => {
  const renderLayout = () =>
    render(
      <MemoryRouter initialEntries={['/experiments']}>
        <Layout><h1>Page</h1></Layout>
      </MemoryRouter>,
    )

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
})

describe('source hygiene', () => {
  const FORBIDDEN = ['dangerously' + 'SetInnerHTML', 'inner' + 'HTML', 'ev' + 'al(']

  it('no file under web/src uses raw HTML injection or eval', () => {
    const files = listSourceFiles()
    expect(files.length).toBeGreaterThan(10)
    const offenders = files.flatMap((file) =>
      FORBIDDEN.filter((needle) => readSource(file).includes(needle)).map((needle) => `${file}: ${needle}`),
    )
    expect(offenders).toEqual([])
  })
})
