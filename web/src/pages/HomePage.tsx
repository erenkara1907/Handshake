import { Link } from 'react-router-dom'
import { buttonClass } from '../components/buttonClass'
import { usePageTitle } from './usePageTitle'
import './pages.css'

const STEPS = [
  { title: 'Pick the AIs', text: 'Choose one model to play both sides, or two to see how they differ.' },
  { title: 'Choose how many', text: 'A quick try takes a few minutes. More negotiations give a clearer picture.' },
  { title: 'Watch, then read', text: 'Follow each offer live, then read what happened in plain words.' },
] as const

export function HomePage() {
  usePageTitle('Home')
  return (
    <div className="page">
      <header className="page__header">
        <h1 className="home-hero__title">Watch two AIs haggle over a used car</h1>
        <p className="page__lead">
          A buyer and a seller, each played by an AI, bargain over the price. Each side has a secret limit.
          Handshake shows whether they closed a deal, who gave ground, and what they gave away.
        </p>
        <div className="page__actions">
          <Link to="/new" className={buttonClass('primary')}>Start an experiment</Link>
          <Link to="/experiments" className={buttonClass('quiet')}>See past experiments</Link>
        </div>
      </header>
      <section className="page__section" aria-labelledby="how-it-works">
        <h2 id="how-it-works">How it works</h2>
        <ol className="steps">
          {STEPS.map((step) => (
            <li key={step.title} className="steps__item">
              <span className="steps__title">{step.title}</span>
              <span className="steps__text">{step.text}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  )
}
