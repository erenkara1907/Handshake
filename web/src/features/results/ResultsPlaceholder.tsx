import type { SweepDetail } from '../../api/types'
import { Card } from '../../components/Card'

/** Stand-in for the results area; the results build replaces it. */
export function ResultsPlaceholder({ detail }: { detail: SweepDetail }) {
  return (
    <Card title="Results">
      <p>
        {detail.progress.done} negotiations finished. Their results are described here in plain words.
      </p>
    </Card>
  )
}
