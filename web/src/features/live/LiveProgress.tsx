import type { SweepDetail, SweepStatus } from '../../api/types'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { Notice } from '../../components/Notice'
import { ProgressBar } from '../../components/ProgressBar'
import { ActivityFeed } from './ActivityFeed'
import { progressSentence } from '../experiments/progressText'
import { describeCurrent } from './nowPlaying'
import { useSweepActions } from './useSweepActions'
import './live.css'

interface LiveProgressProps {
  detail: SweepDetail
  isStalled: boolean
  onStatus: (status: SweepStatus) => void
  onResumed: () => void
}

function nowLine(detail: SweepDetail, isStopping: boolean): string {
  if (isStopping) return 'Stopping. This takes a moment.'
  if (detail.current) return `Now playing: ${describeCurrent(detail.current)}.`
  return 'Negotiations are in progress.'
}

/** Progress while running, or how far a stopped or interrupted experiment got (with Resume). */
export function LiveProgress({ detail, isStalled, onStatus, onResumed }: LiveProgressProps) {
  const actions = useSweepActions(detail.id, { onStatus, onResumed, onDeleted: () => undefined })
  const isRunning = detail.status === 'running'
  const isStopping = isRunning && (actions.isStopRequested || actions.pending === 'stop')
  const canResume = detail.status === 'stopped' || detail.status === 'interrupted'
  const { failed } = detail.progress
  const hasStepError = actions.error !== null

  return (
    <Card title={isRunning ? 'Progress' : 'How far it got'}>
      <div className="live__now">
        <ProgressBar
          value={detail.progress.done + failed}
          max={detail.progress.planned}
          label={progressSentence(detail.progress, detail.status)}
          isLive
          detail={failed > 0 ? `${failed} could not finish` : undefined}
        />
        {isRunning && <p className="live__current text-wrap-anywhere">{nowLine(detail, isStopping)}</p>}
      </div>
      {isStalled && isRunning && (
        <Notice tone="warn">Live updates are having trouble. This page keeps trying.</Notice>
      )}
      {hasStepError && <Notice tone="error">{actions.error}</Notice>}
      <div className="page__actions">
        {isRunning && (
          <Button
            variant="secondary"
            isLoading={isStopping}
            loadingLabel="Stopping..."
            onClick={() => void actions.stop()}
          >
            Stop
          </Button>
        )}
        {canResume && (
          <Button variant="primary" isLoading={actions.pending === 'resume'} loadingLabel="Resuming..." onClick={() => void actions.resume()}>
            Resume
          </Button>
        )}
      </div>
      <h3 className="live__subheading">Activity</h3>
      <ActivityFeed notices={detail.notices} />
    </Card>
  )
}
