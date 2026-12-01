import { useEffect, useRef, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Notice } from '../../components/Notice'
import { ModelStep } from './ModelStep'
import type { ProviderGroup } from './providers'
import { ReviewStep } from './ReviewStep'
import { SizeStep } from './SizeStep'
import { Stepper } from './Stepper'
import type { SubmitError } from './submitError'
import { STEP_HEADINGS, useStartFlow, type StartFlow as Flow, type StepId } from './useStartFlow'
import './start.css'
import './fields.css'

const BUSY_LEAD = 'An experiment is already running.'
const NOT_STARTED = 'The experiment could not start'

/** Moves focus to the step heading whenever the step changes (not on first render, StrictMode-safe). */
function useStepFocus(step: StepId) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const shownStep = useRef(step)
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    headingRef.current?.focus()
  }, [step])
  return headingRef
}

function SubmitErrorNotice({ error }: { error: SubmitError }) {
  if (error.kind === 'busy') {
    const href = error.activeId ? `/experiments/${encodeURIComponent(error.activeId)}` : '/experiments'
    return (
      <Notice tone="error" title={BUSY_LEAD}>
        Only one experiment can run at a time. Watch or stop it, then start this one.{' '}
        <Link to={href}>Open the running experiment</Link>
      </Notice>
    )
  }
  if (error.kind === 'invalid') {
    return (
      <Notice tone="error" title={NOT_STARTED}>
        <ul className="start__errors">
          {error.messages.map((message) => <li key={message}>{message}</li>)}
        </ul>
      </Notice>
    )
  }
  return <Notice tone="error" title={NOT_STARTED}>{error.message}</Notice>
}

function StepBody({ flow, groups }: { flow: Flow; groups: readonly ProviderGroup[] }) {
  const { state, dispatch } = flow
  if (state.step === 'models') {
    return <ModelStep groups={groups} chosen={state.models} onToggle={(choice) => dispatch({ type: 'toggleModel', choice })} />
  }
  if (state.step === 'size') {
    return (
      <SizeStep
        models={state.models}
        preset={state.preset}
        advanced={state.advanced}
        onChoosePreset={(preset) => dispatch({ type: 'choosePreset', preset })}
        onAdvancedChange={(field, value) => dispatch({ type: 'setAdvanced', field, value })}
      />
    )
  }
  return <ReviewStep state={state} onNameChange={(value) => dispatch({ type: 'setName', value })} />
}

export function StartFlow({ groups }: { groups: readonly ProviderGroup[] }) {
  const flow = useStartFlow()
  const { state, dispatch } = flow
  const headingRef = useStepFocus(state.step)
  const isReview = state.step === 'review'

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isReview) void flow.start()
    else dispatch({ type: 'next' })
  }

  return (
    <div className="start">
      <Stepper current={state.step} />
      <form className="start__step" aria-labelledby="start-step-heading" onSubmit={handleSubmit} noValidate>
        <h2 id="start-step-heading" ref={headingRef} tabIndex={-1} className="start__heading">
          {STEP_HEADINGS[state.step]}
        </h2>
        <StepBody flow={flow} groups={groups} />
        {state.stepError && <Notice tone="error">{state.stepError}</Notice>}
        {flow.submitError && <SubmitErrorNotice error={flow.submitError} />}
        <div className="start__actions">
          {state.step !== 'models' && (
            <Button variant="secondary" onClick={() => dispatch({ type: 'back' })} disabled={flow.isSubmitting}>
              Back
            </Button>
          )}
          <Button type="submit" isLoading={flow.isSubmitting} loadingLabel="Starting">
            {isReview ? 'Start the experiment' : 'Continue'}
          </Button>
        </div>
      </form>
    </div>
  )
}
