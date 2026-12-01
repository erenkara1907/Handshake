import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import './Notice.css'

export type NoticeTone = 'info' | 'warn' | 'error'

const TONES: Record<NoticeTone, { lead: string; icon: IconName }> = {
  info: { lead: 'Good to know', icon: 'info' },
  warn: { lead: 'Heads up', icon: 'warn' },
  error: { lead: 'Problem', icon: 'error' },
}

interface NoticeProps {
  tone?: NoticeTone
  /** Replaces the default lead word ("Good to know", "Heads up", "Problem"). */
  title?: string
  children: ReactNode
}

/** An inline message with an icon and a lead word, so the tone never relies on colour. */
export function Notice({ tone = 'info', title, children }: NoticeProps) {
  const { lead, icon } = TONES[tone]
  return (
    <div className={`notice notice--${tone}`} role={tone === 'error' ? 'alert' : undefined}>
      <Icon name={icon} size="md" className="notice__icon" />
      <div className="notice__body">
        <strong className="notice__lead">{title ?? lead}</strong>
        <div className="notice__text text-wrap-anywhere">{children}</div>
      </div>
    </div>
  )
}
