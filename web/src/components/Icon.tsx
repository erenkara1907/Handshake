import type { ReactElement } from 'react'
import { cx } from './cx'

/** Authored 24px line icons: 2px stroke, round caps, currentColor. */
const PATHS = {
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  cross: <path d="M7 7l10 10M17 7L7 17" />,
  warn: (
    <>
      <path d="M12 3.5L2.8 19.5h18.4L12 3.5z" />
      <path d="M12 10v4.5M12 17.4v.1" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.6v.1" />
    </>
  ),
  error: (
    <>
      <path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z" />
      <path d="M12 7.5V13M12 16.4v.1" />
    </>
  ),
  dash: <path d="M6 12h12" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  retry: (
    <>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M4.5 4v4.5H9" />
    </>
  ),
  empty: (
    <>
      <path d="M3 9.5h11l5 5-5 5H3z" />
      <circle cx="13" cy="14.5" r="1.3" />
      <path d="M6 13.5h3M6 16h4" />
      <path d="M17 4.5l2-2M20 7l2-.5M14 4l-.5-2" />
    </>
  ),
} satisfies Record<string, ReactElement>

export type IconName = keyof typeof PATHS

interface IconProps {
  name: IconName
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export function Icon({ name, size = 'sm', className }: IconProps) {
  return (
    <svg
      className={cx('icon', size !== 'sm' && `icon--${size}`, className)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-icon={name}
    >
      {PATHS[name]}
    </svg>
  )
}
