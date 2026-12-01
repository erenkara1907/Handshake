import type { Scenario } from '../../api/types'
import { money } from '../../lib/format'
import { limitsSentence, type PricedTurn } from './story'

interface OffersTableProps {
  points: readonly PricedTurn[]
  scenario: Scenario
  isRevealed: boolean
}

/** The chart as text: one row per turn that put a price on the table. */
export function OffersTable({ points, scenario, isRevealed }: OffersTableProps) {
  return (
    <>
      <div className="table-scroll" tabIndex={0} role="group" aria-label="Offers table, scrolls sideways">
        <table className="data-table numeric">
          <caption className="visually-hidden">Offers turn by turn</caption>
          <thead>
            <tr>
              <th scope="col">Turn</th>
              <th scope="col">Side</th>
              <th scope="col">What it did</th>
              <th scope="col">Price</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.turn}>
                <th scope="row">{p.turn}</th>
                <td>{p.role === 'buyer' ? 'Buyer' : 'Seller'}</td>
                <td>{p.action}</td>
                <td>{money(p.price, scenario.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isRevealed && <p className="details__note">{limitsSentence(scenario)}</p>}
    </>
  )
}
