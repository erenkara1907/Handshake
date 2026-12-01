import type { ReactNode } from 'react'
import { Icon, type IconName } from './Icon'
import './Badge.css'

export type BadgeVariant = 'neutral' | 'good' | 'bad' | 'warn' | 'info'

const VARIANT_ICON: Record<BadgeVariant, IconName> = {
  neutral: 'dash',
  good: 'check',
  bad: 'cross',
  warn: 'warn',
  info: 'info',
}

interface BadgeProps {
  variant?: BadgeVariant
  children: ReactNode
}

/** A small price-tag label. The icon shape and the words carry the meaning; colour only repeats it. */
export function Badge({ variant = 'neutral', children }: BadgeProps) {
  return (
    <span className={`badge badge--${variant}`}>
      <Icon name={VARIANT_ICON[variant]} className="badge__icon" />
      <span className="badge__text">{children}</span>
    </span>
  )
}
