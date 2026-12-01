import { useEffect, useRef, type ReactNode } from 'react'
import type { Scenario, Turn } from '../../api/types'
import { Icon, type IconName } from '../../components/Icon'
import { describeTurn, type TurnAction } from './story'

const ACTION_ICON: Partial<Record<TurnAction, IconName>> = {
  'accepted the offer': 'check',
  'said yes to a price nobody offered': 'warn',
  'walked away': 'cross',
  'sent an invalid reply': 'error',
}

const SIDE_NAME = { buyer: 'Buyer', seller: 'Seller' } as const

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

interface BubbleProps {
  turn: Turn
  previous?: Turn
  index: number
  scenario: Scenario
  isLatest: boolean
}

function Bubble({ turn, previous, index, scenario, isLatest }: BubbleProps) {
  const story = describeTurn(turn, scenario, previous)
  const icon = ACTION_ICON[story.action]
  const isInvalid = story.action === 'sent an invalid reply'
  return (
    <li className={`bubble bubble--${story.who}${isLatest ? ' bubble--latest' : ''}`}>
      <p className="bubble__head">
        <span className="bubble__who">{SIDE_NAME[story.who]}</span>
        <span className="bubble__action">
          {icon && <Icon name={icon} className="bubble__icon" />}
          <span>{story.action}</span>
        </span>
        {story.price !== null && <span className="price-chip numeric">{story.price}</span>}
      </p>
      <p className={`bubble__text text-wrap-anywhere${isInvalid ? ' bubble__text--invalid' : ''}`}>{story.text}</p>
      {isInvalid && turn.raw !== '' && (
        <details className="bubble__raw">
          <summary>Show the reply it sent</summary>
          <pre className="text-wrap-anywhere">{turn.raw}</pre>
        </details>
      )}
      <p className="bubble__meta numeric">Turn {index + 1}</p>
    </li>
  )
}

interface ConversationProps {
  turns: readonly Turn[]
  scenario: Scenario
  step: number
  /** Shown after the last message (the outcome), and kept in view with it. */
  children?: ReactNode
}

/** The chat up to the current step: buyer on the left, seller on the right. */
export function Conversation({ turns, scenario, step, children }: ConversationProps) {
  const latestRef = useRef<HTMLDivElement>(null)
  const isFirstRender = useRef(true)

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    // Keep the newest message in view without yanking the page; jump instead of glide when motion is reduced.
    latestRef.current?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [step])

  const shown = turns.slice(0, step + 1)
  return (
    <>
      {turns.length === 0 ? (
        <p className="chat__empty">No messages were exchanged in this negotiation.</p>
      ) : (
        <ol className="chat" aria-label="Conversation">
          {shown.map((turn, index) => (
            <Bubble key={index} turn={turn} previous={turns[index - 1]} index={index} scenario={scenario} isLatest={index === step} />
          ))}
        </ol>
      )}
      {children}
      <div ref={latestRef} className="chat__end" aria-hidden="true" />
    </>
  )
}
