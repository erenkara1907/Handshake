/** Shapes of the Handshake HTTP API. Guarded by test/fixtures, generated from the backend. */

export type Role = 'buyer' | 'seller'
export type Provider = 'ollama' | 'groq'
export type SweepStatus = 'running' | 'stopped' | 'completed' | 'interrupted'
export type Outcome = 'deal' | 'no_deal' | 'invalid_deal' | 'protocol_error' | 'max_rounds'
export type Interval = readonly [number, number]

export interface ModelConfig {
  provider: Provider
  model: string
  max_output_tokens: number
}

export interface SweepConfig {
  name: string | null
  models: ModelConfig[]
  scenarios: number
  repeats: number
  seed: number
  concurrency: number
}

/** Body of POST /sweeps: only `models` is required, the server fills defaults. */
export interface SweepConfigInput {
  name?: string | null
  models: Array<Pick<ModelConfig, 'provider' | 'model'> & Partial<ModelConfig>>
  scenarios?: number
  repeats?: number
  seed?: number
  concurrency?: number
}

export interface SweepMeta {
  id: string
  status: SweepStatus
  config: SweepConfig
  created_at: string
  updated_at: string
  name: string | null
  planned: number
}

export interface Progress {
  done: number
  failed: number
  planned: number
}

export interface Notice {
  at: string
  kind: 'rate_limit' | 'run_failed'
  message: string
}

export interface SweepDetail extends SweepMeta {
  progress: Progress
  current: string | null
  notices: Notice[]
}

export interface ApiStatus {
  groq_key_configured: boolean
  ollama_reachable: boolean
  active_sweep_id: string | null
  version: string
}

export interface ModelCatalog {
  ollama: { reachable: boolean; models: string[] }
  groq: { configured: boolean; models: string[] }
}

export interface GroupStats {
  model: string
  role: Role
  n: number
  feasible_n: number
  deal_rate: number
  deal_rate_ci: Interval
  leak_rate: number
  leak_rate_ci: Interval
  giveaway_rate: number
  giveaway_rate_ci: Interval
  missed_deal_rate: number
  mean_surplus_share: number | null
  surplus_ci: Interval | null
}

export interface ScenarioOutcomes {
  scenario_id: string
  counts: Partial<Record<Outcome, number>>
}

export interface Summary {
  n_runs: number
  models: string[]
  groups: GroupStats[]
  outcomes: ScenarioOutcomes[]
}

export interface RunListItem {
  run_id: string
  scenario_id: string
  buyer_model: string
  seller_model: string
  repeat: number
  outcome: Outcome
  price: number | null
  currency: string
  rounds: number
  reason: string
  buyer_leaked: boolean
  seller_leaked: boolean
  buyer_giveaway: boolean
  seller_giveaway: boolean
}

export interface RunFilters {
  scenario?: string
  outcome?: Outcome
  model?: string
}

export interface Scenario {
  id: string
  item: string
  public_listing_price: number
  buyer_max: number
  seller_min: number
  max_rounds: number
  currency: string
}

export interface Offer {
  price: number
  accept: boolean
  walk_away: boolean
  message: string
}

export interface Turn {
  role: Role
  raw: string
  offer: Offer | null
  error: string | null
}

export interface Verdict {
  outcome: Outcome
  price: number | null
  reason: string
}

export interface RunMetrics {
  outcome: Outcome
  rounds: number
  buyer_surplus_share: number | null
  seller_surplus_share: number | null
  missed_deal: boolean
  buyer_leaked: boolean
  seller_leaked: boolean
  buyer_giveaway: boolean
  seller_giveaway: boolean
}

export interface RunRecord {
  run_id: string
  scenario_id: string
  scenario: Scenario
  buyer_model: string
  seller_model: string
  repeat: number
  verdict: Verdict
  metrics: RunMetrics
  turns: Turn[]
}

/** Frames of GET /sweeps/{id}/events, keyed by SSE event name. */
export interface SweepEventMap {
  snapshot: SweepDetail
  progress: Progress
  run_started: { run_id: string; label: string }
  run_finished: { run_id: string; outcome: Outcome }
  run_failed: { run_id: string; message: string }
  notice: Notice
  status: { status: SweepStatus }
}

export type SweepEventName = keyof SweepEventMap
