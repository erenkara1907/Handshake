import { REPO_URL } from './mode'
import './DemoBanner.css'

/** A quiet line above the header of every page in the demo build. */
export function DemoBanner() {
  return (
    <div className="demo-banner" role="note" aria-label="About this demo">
      <p className="demo-banner__text">
        Demo with sample data. Nothing here runs or spends anything. Run it yourself: see{' '}
        <a className="demo-banner__link" href={REPO_URL} rel="noreferrer">the README</a>
      </p>
    </div>
  )
}
