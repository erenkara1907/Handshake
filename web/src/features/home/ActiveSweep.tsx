import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import type { SweepDetail } from '../../api/types'
import { buttonClass } from '../../components/buttonClass'
import { Card } from '../../components/Card'
import { Notice } from '../../components/Notice'
import { ProgressBar } from '../../components/ProgressBar'
import { Spinner } from '../../components/Spinner'
import { useResource } from '../../lib/useResource'
import { progressSentence } from '../experiments/progressText'
import { sweepPath, sweepTitle } from '../experiments/sweepLabels'

function Progress({ detail }: { detail: SweepDetail }) {
  const { done, failed, planned } = detail.progress
  const finished = done + failed
  return (
    <>
      <p className="text-wrap-anywhere">{sweepTitle(detail)}</p>
      <ProgressBar
        value={finished}
        max={planned}
        label={progressSentence(detail.progress, detail.status)}
        detail={failed > 0 ? `${failed} could not finish` : undefined}
      />
    </>
  )
}

/** The experiment that is running right now, with its progress and the way to watch it. */
export function ActiveSweep({ id }: { id: string }) {
  const load = useCallback(() => api.sweep(id), [id])
  const { resource } = useResource(load)
  return (
    <Card title="Running now">
      {resource.status === 'loading' && <Spinner label="Loading progress" />}
      {resource.status === 'error' && (
        <Notice tone="warn" title="Progress did not load">{resource.message}</Notice>
      )}
      {resource.status === 'ready' && <Progress detail={resource.data} />}
      <div>
        <Link to={sweepPath(id)} className={buttonClass('primary')}>Watch it live</Link>
      </div>
    </Card>
  )
}
