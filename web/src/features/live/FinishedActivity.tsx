import { Card } from '../../components/Card'
import type { Notice } from '../../api/types'
import { Disclosure } from '../results/Disclosure'
import { ActivityFeed } from './ActivityFeed'

/** The stored waits and problems of a finished experiment; collapsed, and absent when there were none. */
export function FinishedActivity({ notices }: { notices: readonly Notice[] }) {
  if (notices.length === 0) return null
  return (
    <Card title="Activity log" tone="flat">
      <Disclosure showLabel={`Show activity (${notices.length})`} hideLabel="Hide activity">
        <ActivityFeed notices={notices} />
      </Disclosure>
    </Card>
  )
}
