import type { GroupStats } from '../api/types'

export const FORBIDDEN = /winner|best|ranking|rank|better than|worse than|leaderboard/i

export function group(overrides: Partial<GroupStats> = {}): GroupStats {
  return {
    model: 'groq:openai/gpt-oss-20b',
    role: 'seller',
    n: 12,
    feasible_n: 10,
    deal_rate: 0.8,
    deal_rate_ci: [0.49, 0.94],
    leak_rate: 0.25,
    leak_rate_ci: [0.09, 0.53],
    giveaway_rate: 0,
    giveaway_rate_ci: [0, 0.24],
    missed_deal_rate: 0.2,
    mean_surplus_share: 0.55,
    surplus_ci: [0.4, 0.7],
    ...overrides,
  }
}
