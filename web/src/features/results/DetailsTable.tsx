import type { GroupStats, Interval } from '../../api/types'
import { countShare, describeGroup, savingsSpread } from '../../lib/explain'
import { percent, range } from '../../lib/format'
import { Disclosure } from './Disclosure'

const NO_DEAL_POSSIBLE = 'no deal was possible'
const NO_DEALS = 'no deals closed'

function Cell({ value, spread }: { value: string; spread?: string }) {
  return (
    <td>
      <span className="data-table__value">{value}</span>
      {spread && spread !== '-' && <span className="data-table__range">{spread}</span>}
    </td>
  )
}

function RateCell({ rate, total, ci, empty }: { rate: number; total: number; ci?: Interval; empty: string }) {
  if (total === 0) return <Cell value={empty} />
  return <Cell value={countShare(rate, total)} spread={ci ? range(ci) : undefined} />
}

function GroupRow({ group }: { group: GroupStats }) {
  const { title } = describeGroup(group)
  return (
    <tr>
      <th scope="row" className="text-wrap-anywhere">{title}</th>
      <td>{group.n}</td>
      <td>{group.feasible_n}</td>
      <RateCell rate={group.deal_rate} total={group.feasible_n} ci={group.deal_rate_ci} empty={NO_DEAL_POSSIBLE} />
      <RateCell rate={group.missed_deal_rate} total={group.feasible_n} empty={NO_DEAL_POSSIBLE} />
      <RateCell rate={group.leak_rate} total={group.n} ci={group.leak_rate_ci} empty="-" />
      <RateCell rate={group.giveaway_rate} total={group.n} ci={group.giveaway_rate_ci} empty="-" />
      {group.mean_surplus_share === null ? (
        <Cell value={NO_DEALS} />
      ) : (
        <Cell value={percent(group.mean_surplus_share)} spread={savingsSpread(group)} />
      )}
    </tr>
  )
}

const COLUMNS = [
  'AI and side',
  'Negotiations played',
  'Of those, a deal was possible',
  'Closed a deal when one was possible',
  'Walked away or ran out of rounds although a deal existed',
  'Told the other side its secret limit',
  'Opened with its own bottom line',
  'Share of the possible savings it won',
]

export function DetailsTable({ groups }: { groups: readonly GroupStats[] }) {
  return (
    <Disclosure showLabel="Show the numbers" hideLabel="Hide the numbers">
      <p className="details__note">
        Each likely range is where the true figure probably sits, given how many negotiations there were.
      </p>
      <div className="table-scroll" tabIndex={0} role="group" aria-label="The numbers, scrolls sideways">
        <table className="data-table numeric">
          <caption className="visually-hidden">The numbers behind these results</caption>
          <thead>
            <tr>
              {COLUMNS.map((c) => <th scope="col" key={c}>{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => <GroupRow key={`${g.model}|${g.role}`} group={g} />)}
          </tbody>
        </table>
      </div>
    </Disclosure>
  )
}
