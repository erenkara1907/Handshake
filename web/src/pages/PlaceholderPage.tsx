import type { ReactNode } from 'react'
import { usePageTitle } from './usePageTitle'
import './pages.css'

interface PlaceholderPageProps {
  title: string
  lead: ReactNode
  children?: ReactNode
}

/** Stand-in for a page that a later build fills in; keeps navigation testable now. */
export function PlaceholderPage({ title, lead, children }: PlaceholderPageProps) {
  usePageTitle(title)
  return (
    <div className="page">
      <header className="page__header">
        <h1 className="text-wrap-anywhere">{title}</h1>
        <p className="page__lead">{lead}</p>
      </header>
      {children}
    </div>
  )
}
