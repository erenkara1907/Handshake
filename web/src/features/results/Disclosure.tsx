import { useId, useState, type ReactNode } from 'react'
import { Button } from '../../components/Button'

interface DisclosureProps {
  showLabel: string
  hideLabel: string
  children: ReactNode
}

/** A secondary button that reveals extra detail below it; closed content is not rendered at all. */
export function Disclosure({ showLabel, hideLabel, children }: DisclosureProps) {
  const [isOpen, setIsOpen] = useState(false)
  const panelId = useId()
  return (
    <div className="disclosure">
      <Button
        variant="secondary"
        size="sm"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? hideLabel : showLabel}
      </Button>
      <div id={panelId} className="disclosure__panel" hidden={!isOpen}>
        {isOpen && children}
      </div>
    </div>
  )
}
