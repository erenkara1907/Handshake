import type { Notice } from '../../api/types'
import { Icon } from '../../components/Icon'
import { describeNotice } from './describeNotice'

const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

function timeOf(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : TIME_FORMAT.format(date)
}

/** What happened along the way, newest first. A polite log: new lines are read out without interrupting. */
export function ActivityFeed({ notices }: { notices: readonly Notice[] }) {
  const newestFirst = notices.map((notice, index) => ({ notice, index })).reverse()
  return (
    <div role="log" aria-live="polite" aria-label="Activity" className="activity">
      {newestFirst.length === 0 ? (
        <p className="activity__empty">Nothing to report. Waits and problems show up here.</p>
      ) : (
        <ul className="activity__list">
          {newestFirst.map(({ notice, index }) => (
            <li key={`${notice.at}-${index}`} className="activity__item">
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
