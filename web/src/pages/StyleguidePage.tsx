import { Badge, type BadgeVariant } from '../components/Badge'
import { Button } from '../components/Button'
import { PlaceholderPage } from './PlaceholderPage'
import { StyleguideStates } from './StyleguideStates'
import './styleguide.css'

const SWATCHES = [
  'surface', 'surface-raised', 'surface-sunken', 'ink', 'muted', 'line', 'line-strong',
  'accent', 'accent-soft', 'mark', 'good', 'good-soft', 'bad', 'bad-soft',
  'warn', 'warn-soft', 'info', 'info-soft', 'buyer', 'buyer-soft', 'seller', 'seller-soft',
] as const

const TYPE_STEPS = [
  ['3xl', '14,200 EUR'],
  ['2xl', 'Closed a deal'],
  ['xl', 'Page title'],
  ['lg', 'Section heading'],
  ['md', 'Card title and lead text'],
  ['base', 'Body text for reading at a comfortable size.'],
  ['sm', 'Secondary line, labels and help text.'],
] as const

const BADGES: ReadonlyArray<readonly [BadgeVariant, string]> = [
  ['good', 'Closed a deal'],
  ['bad', 'No deal'],
  ['warn', 'Few negotiations: treat as a hint'],
  ['info', 'Running'],
  ['neutral', 'Stopped'],
]

function Swatches() {
  return (
    <section className="page__section" aria-labelledby="sg-colour">
      <h2 id="sg-colour">Colour roles</h2>
      <ul className="swatches">
        {SWATCHES.map((name) => (
          <li key={name} className="swatch">
            <span className="swatch__chip" style={{ background: `var(--color-${name})` }} />
            <code>{name}</code>
          </li>
        ))}
      </ul>
    </section>
  )
}

function TypeScale() {
  return (
    <section className="page__section" aria-labelledby="sg-type">
      <h2 id="sg-type">Type scale</h2>
      <ul className="type-scale">
        {TYPE_STEPS.map(([step, sample]) => (
          <li key={step} className="type-scale__row">
            <code>{step}</code>
            <span className="type-scale__sample numeric" style={{ fontSize: `var(--text-${step})` }}>{sample}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Controls() {
  return (
    <section className="page__section" aria-labelledby="sg-controls">
      <h2 id="sg-controls">Buttons and badges</h2>
      <div className="page__actions">
        <Button>Start an experiment</Button>
        <Button variant="secondary">Show the numbers</Button>
        <Button variant="quiet">Cancel</Button>
        <Button variant="danger">Delete experiment</Button>
      </div>
      <div className="page__actions">
        <Button size="sm">Small action</Button>
        <Button disabled>Start (choose a model first)</Button>
        <Button isLoading loadingLabel="Starting">Start</Button>
        <Button variant="secondary" isLoading loadingLabel="Stopping">Stop</Button>
      </div>
      <div className="page__actions">
        {BADGES.map(([variant, text]) => <Badge key={variant} variant={variant}>{text}</Badge>)}
      </div>
    </section>
  )
}

export function StyleguidePage() {
  return (
    <PlaceholderPage title="Component kit" lead="Every building block in its states, in the current colour theme.">
      <Controls />
      <StyleguideStates />
      <TypeScale />
      <Swatches />
    </PlaceholderPage>
  )
}
