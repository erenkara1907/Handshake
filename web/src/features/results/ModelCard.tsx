import type { GroupStats } from '../../api/types'
import { Badge } from '../../components/Badge'
import { Card } from '../../components/Card'
import { describeGroup, FEW_NEGOTIATIONS_NOTE } from '../../lib/explain'
import { SplitBar } from './SplitBar'

/** "Label: value." becomes a label and its value; lines without a label stay whole. */
function splitLine(line: string): [string, string] {
  const at = line.indexOf(': ')
  return at < 0 ? ['', line] : [line.slice(0, at), line.slice(at + 2)]
}

function buyerShareOf(group: GroupStats): number | null {
  if (group.mean_surplus_share === null) return null
  return group.role === 'buyer' ? group.mean_surplus_share : 1 - group.mean_surplus_share
}

export function ModelCard({ group }: { group: GroupStats }) {
  const story = describeGroup(group)
  const lines = [story.dealLine, story.missedLine, story.leakLine, story.giveawayLine].map(splitLine)
  const buyerShare = buyerShareOf(group)
  return (
    <Card
      title={story.title}
      headingLevel="h3"
      className="model-card"
      meta={
        <span className="model-card__meta numeric">
          {group.n} negotiation{group.n === 1 ? '' : 's'} played
          {story.confidence === 'low' && <Badge variant="warn">{FEW_NEGOTIATIONS_NOTE}</Badge>}
        </span>
      }
    >
      <dl className="model-card__lines">
        {lines.map(([label, value]) => (
          <div className="model-card__line" key={label}>
            <dt>{label}</dt>
            <dd className="numeric">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="model-card__savings">
        <p>{story.savingsLine}</p>
        {buyerShare !== null && <SplitBar buyerShare={buyerShare} side={group.role} />}
      </div>
    </Card>
  )
}
