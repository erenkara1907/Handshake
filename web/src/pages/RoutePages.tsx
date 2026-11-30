import { Link, useParams } from 'react-router-dom'
import { buttonClass } from '../components/buttonClass'
import { PlaceholderPage } from './PlaceholderPage'

export function ReplayPage() {
  const { runId = '' } = useParams()
  return (
    <PlaceholderPage
      title="Negotiation replay"
      lead={<>Step through negotiation <span className="text-wrap-anywhere">{runId}</span> offer by offer.</>}
    />
  )
}

export function NotFoundPage() {
  return (
    <PlaceholderPage title="This page does not exist" lead="The link may be old, or the address has a typo.">
      <div className="page__actions">
        <Link to="/" className={buttonClass('secondary')}>Go to the home page</Link>
      </div>
    </PlaceholderPage>
  )
}
