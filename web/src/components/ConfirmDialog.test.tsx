import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './ConfirmDialog'

function Harness({
  onConfirm = vi.fn(),
  error,
  isBusy = false,
}: {
  onConfirm?: () => void
  error?: string
  isBusy?: boolean
}) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <button onClick={() => setIsOpen(true)}>Open it</button>
      <ConfirmDialog
        isOpen={isOpen}
        title="Delete this?"
        description="It cannot be undone."
        confirmLabel="Delete it"
        cancelLabel="Keep it"
        error={error}
        isBusy={isBusy}
        onConfirm={onConfirm}
        onCancel={() => setIsOpen(false)}
      />
    </>
  )
}

describe('ConfirmDialog', () => {
  it('renders nothing while closed', () => {
    render(<Harness />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('opens as a named modal dialog with focus on the safe choice', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'Open it' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete this?' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleDescription('It cannot be undone.')
    expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus()
  })

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open it' }))
    await user.tab()
    expect(screen.getByRole('button', { name: 'Delete it' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus()
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Delete it' })).toHaveFocus()
  })

  it('closes on Escape and returns focus to the opener', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open it' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Open it' })).toHaveFocus()
  })

  it('confirms with the confirm button and shows an error inside', async () => {
    const onConfirm = vi.fn()
    const user = userEvent.setup()
    render(<Harness onConfirm={onConfirm} error="The server said no." />)
    await user.click(screen.getByRole('button', { name: 'Open it' }))
    expect(screen.getByRole('alert')).toHaveTextContent('The server said no.')
    await user.click(screen.getByRole('button', { name: 'Delete it' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('keeps focus in the dialog when its text is clicked, so Tab and Escape still work', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open it' }))
    await user.click(screen.getByText('It cannot be undone.'))
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('makes the page behind it inert while open and restores it after', async () => {
    const user = userEvent.setup()
    const { container } = render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Open it' }))
    expect(container).toHaveAttribute('inert')
    await user.keyboard('{Escape}')
    expect(container).not.toHaveAttribute('inert')
  })

  it('ignores Escape and the Keep button while the action is in flight', async () => {
    const user = userEvent.setup()
    render(<Harness isBusy />)
    await user.click(screen.getByRole('button', { name: 'Open it' }))
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
