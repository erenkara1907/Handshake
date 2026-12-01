import type { ButtonHTMLAttributes, MouseEvent, Ref } from 'react'
import { buttonClass, type ButtonSize, type ButtonVariant } from './buttonClass'
import './Button.css'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Shows a spinner, sets aria-busy and refuses clicks. */
  isLoading?: boolean
  /** Text shown while loading, e.g. "Starting". Defaults to the children. */
  loadingLabel?: string
  ref?: Ref<HTMLButtonElement>
}

/**
 * Disabled buttons use aria-disabled instead of the native attribute so they
 * stay focusable and a screen reader can still find them and their reason.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  loadingLabel,
  disabled = false,
  type = 'button',
  className,
  children,
  onClick,
  ...rest
}: ButtonProps) {
  const isInert = disabled || isLoading
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (isInert) {
      event.preventDefault()
      return
    }
    onClick?.(event)
  }
  return (
    <button
      {...rest}
      type={type}
      className={buttonClass(variant, size, className)}
      aria-disabled={isInert || undefined}
      aria-busy={isLoading || undefined}
      onClick={handleClick}
    >
      {isLoading && <span className="button__spinner" aria-hidden="true" />}
      <span className="button__label">{isLoading && loadingLabel ? loadingLabel : children}</span>
    </button>
  )
}
