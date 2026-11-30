import type { Notice } from '../../api/types'
import { Icon } from '../../components/Icon'
import { describeNotice } from './describeNotice'

const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

function timeOf(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : TIME_FORMAT.format(date)
}

/** Keys come from the content, so a row keeps its identity when older rows drop off; exact repeats get a counter. */
function keyed(notices: readonly Notice[]): Array<{ notice: Notice; key: string }> {
  const seen = new Map<string, number>()
  return notices.map((notice) => {
    const base = `${notice.at}|${notice.kind}|${notice.message}`
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return { notice, key: count === 0 ? base : `${base}|${count}` }
  })
}

/** What happened along the way, newest first. A polite log: new lines are read out without interrupting. */
export function ActivityFeed({ notices }: { notices: readonly Notice[] }) {
  const newestFirst = keyed(notices).reverse()
  return (
    <div role="log" aria-live="polite" aria-label="Activity" className="activity">
      {newestFirst.length === 0 ? (
        <p className="activity__empty">Nothing to report. Waits and problems show up here.</p>
      ) : (
        <ul className="activity__list">
          {newestFirst.map(({ notice, key }) => (
            <li key={key} className="activity__item">
              <Icon name={notice.kind === 'run_failed' ? 'warn' : 'info'} className="activity__icon" />
              <span className="activity__text text-wrap-anywhere">{describeNotice(notice)}</span>
              <time className="activity__time numeric" dateTime={notice.at}>{timeOf(notice.at)}</time>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
