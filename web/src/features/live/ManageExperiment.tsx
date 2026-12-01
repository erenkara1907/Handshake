import { useState } from 'react'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { useSweepActions } from './useSweepActions'

const IGNORE = () => undefined

/** Quiet area at the end of an ended experiment: the destructive action never leads the page. */
export function ManageExperiment({ sweepId, onDeleted }: { sweepId: string; onDeleted: () => void }) {
  const [isConfirming, setIsConfirming] = useState(false)
  const actions = useSweepActions(sweepId, { onStatus: IGNORE, onResumed: IGNORE, onDeleted })
  const close = () => {
    actions.clearError()
    setIsConfirming(false)
  }
  return (
    <Card title="Manage this experiment" tone="flat">
      <p className="live__manage-text">Deleting removes its settings, results and every negotiation from this computer.</p>
      <div className="page__actions">
        <Button variant="secondary" onClick={() => {
            actions.clearError()
            setIsConfirming(true)
          }}>
          Delete experiment
        </Button>
      </div>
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
        onCancel={close}
      />
    </Card>
  )
}
