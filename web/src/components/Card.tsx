import { useId, type ReactNode } from 'react'
import { cx } from './cx'
import './Card.css'

interface CardProps {
  title?: string
  headingLevel?: 'h2' | 'h3'
  /** Small line under the title, e.g. "Started 3 minutes ago". */
  meta?: ReactNode
  /** Raised cards float above the page; flat cards sit on it with a rule. */
  tone?: 'raised' | 'flat'
  className?: string
  children: ReactNode
}

export function Card({ title, headingLevel = 'h2', meta, tone = 'raised', className, children }: CardProps) {
  const headingId = useId()
  const Heading = headingLevel
  return (
    <section
      className={cx('card', `card--${tone}`, className)}
      aria-labelledby={title ? headingId : undefined}
    >
      {title && (
        <header className="card__header">
          <Heading id={headingId} className="card__title">{title}</Heading>
          {meta && <p className="card__meta">{meta}</p>}
        </header>
      )}
      <div className="card__body">{children}</div>
    </section>
  )
}
