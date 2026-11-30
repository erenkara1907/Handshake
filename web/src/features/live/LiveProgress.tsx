import { useState } from 'react'
import type { SweepDetail, SweepStatus } from '../../api/types'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Notice } from '../../components/Notice'
import { ProgressBar } from '../../components/ProgressBar'
import { ActivityFeed } from './ActivityFeed'
import { describeCurrent } from './nowPlaying'
import { useSweepActions } from './useSweepActions'
import './live.css'

interface LiveProgressProps {
  detail: SweepDetail
  isStalled: boolean
  onStatus: (status: SweepStatus) => void
  onResumed: () => void
  onDeleted: () => void
}

function sentenceOf(detail: SweepDetail): string {
  const { done, failed, planned } = detail.progress
  const finished = done + failed
  if (detail.status === 'running') return `Negotiation ${finished} of ${planned}`
  return `${finished} of ${planned} negotiations finished`
}

function nowLine(detail: SweepDetail, isStopping: boolean): string {
  if (isStopping) return 'Stopping. This takes a moment.'
  if (detail.current) return `Now playing: ${describeCurrent(detail.current)}.`
  return 'Negotiations are in progress.'
}

export function LiveProgress({ detail, isStalled, onStatus, onResumed, onDeleted }: LiveProgressProps) {
  const [isConfirming, setIsConfirming] = useState(false)
  const actions = useSweepActions(detail.id, { onStatus, onResumed, onDeleted })
  const isRunning = detail.status === 'running'
  const isStopping = isRunning && (actions.isStopRequested || actions.pending === 'stop')
  const canResume = detail.status === 'stopped' || detail.status === 'interrupted'
  const { failed } = detail.progress
  const hasStepError = actions.error !== null && !isConfirming

  return (
    <Card title={isRunning ? 'Progress' : 'How far it got'}>
      <div aria-live="polite" className="live__now">
        <ProgressBar
          value={detail.progress.done + failed}
          max={detail.progress.planned}
          label={sentenceOf(detail)}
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
          <Button isLoading={actions.pending === 'resume'} loadingLabel="Resuming..." onClick={() => void actions.resume()}>
            Resume
          </Button>
        )}
        {!isRunning && (
          <Button variant="secondary" onClick={() => {
              actions.clearError()
              setIsConfirming(true)
            }}>
            Delete experiment
          </Button>
        )}
      </div>
      <h3 className="live__subheading">Activity</h3>
      <ActivityFeed notices={detail.notices} />
      <ConfirmDialog
        isOpen={isConfirming}
        title="Delete this experiment?"
        description="Its settings, results and every negotiation are removed for good. This cannot be undone."
        confirmLabel="Delete experiment"
        cancelLabel="Keep it"
        isBusy={actions.pending === 'delete'}
        busyLabel="Deleting..."
        error={actions.error ?? undefined}
        onConfirm={() => void actions.remove()}
        onCancel={() => {
          actions.clearError()
          setIsConfirming(false)
        }}
      />
    </Card>
  )
}
