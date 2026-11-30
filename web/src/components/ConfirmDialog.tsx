import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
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

function trapTab(event: KeyboardEvent, container: HTMLElement): void {
  const items = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)]
  const first = items[0]
  const last = items.at(-1)
  if (!first || !last) return
  const active = document.activeElement
  const isOutside = !container.contains(active) || active === container
  if (event.shiftKey && (active === first || isOutside)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && (active === last || isOutside)) {
    event.preventDefault()
    first.focus()
  }
}

/** Makes everything on the page except `keep` unreachable; returns the undo. */
function makeRestInert(keep: HTMLElement): () => void {
  const changed = [...document.body.children].filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el !== keep && !el.hasAttribute('inert'),
  )
  for (const el of changed) el.setAttribute('inert', '')
  return () => {
    for (const el of changed) el.removeAttribute('inert')
  }
}

/**
 * A modal choice for something that cannot be undone. Focus starts on the safe
 * button, Tab stays inside, Escape cancels, the page behind is inert and focus
 * returns to whatever opened it. While `isBusy` it cannot be dismissed.
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { isOpen, title, description, confirmLabel, cancelLabel, error, isBusy = false, busyLabel } = props
  const titleId = useId()
  const descriptionId = useId()
  const scrimRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const latest = useRef({ isBusy, onCancel: props.onCancel })

  useEffect(() => {
    latest.current = { isBusy, onCancel: props.onCancel }
  })

  useEffect(() => {
    if (!isOpen || !scrimRef.current || !dialogRef.current) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const container = dialogRef.current
    const restore = makeRestInert(scrimRef.current)
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !latest.current.isBusy) latest.current.onCancel()
      else if (event.key === 'Tab') trapTab(event, container)
    }
    document.addEventListener('keydown', onKeyDown)
    cancelRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      restore()
      opener?.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  const cancel = () => {
    if (!isBusy) props.onCancel()
  }

  return createPortal(
    <div className="dialog-scrim" ref={scrimRef} onClick={cancel} role="presentation">
      <div
        ref={dialogRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="dialog__title">{title}</h2>
        <p id={descriptionId} className="dialog__text">{description}</p>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="dialog__actions">
          <Button variant="secondary" ref={cancelRef} disabled={isBusy} onClick={cancel}>{cancelLabel}</Button>
          <Button variant="danger" isLoading={isBusy} loadingLabel={busyLabel} onClick={props.onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
