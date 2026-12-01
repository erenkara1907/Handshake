import { Link } from 'react-router-dom'
import { buttonClass } from '../components/buttonClass'
import { PlaceholderPage } from './PlaceholderPage'

export function NotFoundPage() {
  return (
    <PlaceholderPage title="This page does not exist" lead="The link may be old, or the address has a typo.">
      <div className="page__actions">
        <Link to="/" className={buttonClass('secondary')}>Go to the home page</Link>
      </div>
    </PlaceholderPage>
  )
}
