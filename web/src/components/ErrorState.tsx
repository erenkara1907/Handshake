import { Button } from './Button'
import { Icon } from './Icon'
import './States.css'

interface ErrorStateProps {
  /** What failed, in plain words. */
  title?: string
  /** What happened and, when known, how to fix it. */
  message: string
  onRetry: () => void
  retryLabel?: string
  headingLevel?: 'h2' | 'h3'
}

export function ErrorState({
  title = 'This did not load',
  message,
  onRetry,
  retryLabel = 'Try again',
  headingLevel = 'h2',
}: ErrorStateProps) {
  const Heading = headingLevel
  return (
    <div className="state state--error">
      <div className="state__alert" role="alert">
        <Icon name="error" size="lg" className="state__icon" />
        <Heading className="state__title">{title}</Heading>
        <p className="state__text text-wrap-anywhere">{message}</p>
      </div>
      <div className="state__action">
        <Button variant="secondary" onClick={onRetry}>{retryLabel}</Button>
      </div>
    </div>
  )
}
