import { friendlyModelName } from '../../lib/explain'

const SCENARIO_SEPARATOR = ': '
const SIDES_SEPARATOR = ' vs '

/** "scenario-1: groq:a vs ollama:b" becomes "a (Groq) as buyer, b (Ollama) as seller". Falls back to the raw text. */
export function describeCurrent(current: string): string {
  const start = current.indexOf(SCENARIO_SEPARATOR)
  const sides = (start < 0 ? current : current.slice(start + SCENARIO_SEPARATOR.length)).split(SIDES_SEPARATOR)
  const [buyer, seller] = sides
  if (sides.length !== 2 || !buyer || !seller) return current
  return `${friendlyModelName(buyer)} as buyer, ${friendlyModelName(seller)} as seller`
}
