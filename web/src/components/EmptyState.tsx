import type { ReactNode } from 'react'
import { Icon } from './Icon'
import './States.css'

interface EmptyStateProps {
  title: string
  description?: ReactNode
  /** The next step, usually a Button or a button-styled link. */
  action?: ReactNode
  headingLevel?: 'h2' | 'h3'
}

/** An empty screen is an invitation to act: say what goes here and how to get it. */
export function EmptyState({ title, description, action, headingLevel = 'h2' }: EmptyStateProps) {
  const Heading = headingLevel
  return (
    <div className="state state--empty">
      <Icon name="empty" size="lg" className="state__icon" />
      <Heading className="state__title">{title}</Heading>
      {description && <p className="state__text">{description}</p>}
      {action && <div className="state__action">{action}</div>}
    </div>
  )
}
