import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import { Button } from './Button'
import { Notice } from './Notice'
import './ConfirmDialog.css'

interface ConfirmDialogProps {
  isOpen: boolean
  title: string
  description: string
  confirmLabel: string
  cancelLabel: string
  /** Shown inside the dialog when the confirmed action failed. */
  error?: string
  isBusy?: boolean
  busyLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

function trapTab(event: KeyboardEvent<HTMLElement>): void {
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)]
  const first = items[0]
  const last = items.at(-1)
  if (!first || !last) return
  const active = document.activeElement
  if (event.shiftKey && active === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}

/**
 * A modal choice for something that cannot be undone. Focus starts on the safe
 * button, Tab stays inside, Escape cancels and focus returns to whatever opened it.
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { isOpen, title, description, confirmLabel, cancelLabel, error, isBusy = false, busyLabel } = props
  const titleId = useId()
  const descriptionId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    cancelRef.current?.focus()
    return () => opener?.focus()
  }, [isOpen])

  if (!isOpen) return null

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      props.onCancel()
    } else if (event.key === 'Tab') {
      trapTab(event)
    }
  }

  return (
    <div className="dialog-scrim" onClick={props.onCancel} role="presentation">
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <h2 id={titleId} className="dialog__title">{title}</h2>
        <p id={descriptionId} className="dialog__text">{description}</p>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="dialog__actions">
          <Button variant="secondary" ref={cancelRef} onClick={props.onCancel}>{cancelLabel}</Button>
          <Button variant="danger" isLoading={isBusy} loadingLabel={busyLabel} onClick={props.onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
