import type { Notice } from '../../api/types'

const RATE_LIMIT_SECONDS = /waiting\s+(\d+(?:\.\d+)?)\s*s/i

function plainSeconds(text: string): string {
  const seconds = Number(RATE_LIMIT_SECONDS.exec(text)?.[1])
  if (!Number.isFinite(seconds)) return 'a moment'
  const rounded = Math.max(1, Math.round(seconds))
  return `${rounded} second${rounded === 1 ? '' : 's'}`
}

/** Backend text is untrusted: only its wait time is read; failures are shown as plain text. */
export function describeNotice(notice: Notice): string {
  if (notice.kind === 'rate_limit') {
    return `The AI provider asked us to wait ${plainSeconds(notice.message)}. Continuing automatically.`
  }
  return `One negotiation could not finish: ${notice.message}`
}
