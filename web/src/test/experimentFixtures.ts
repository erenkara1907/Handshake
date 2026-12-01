import type { SweepDetail, SweepMeta } from '../api/types'
import sweepDetail from './fixtures/sweep_detail.json'
import sweepMeta from './fixtures/sweep_meta.json'

export const BASE = sweepDetail as SweepDetail
export const META = sweepMeta as SweepMeta
export const RUNNING: SweepDetail = {
  ...BASE,
  status: 'running',
  current: 'scenario-1: ollama:llama3.2:3b vs groq:openai/gpt-oss-20b',
  notices: [],
  progress: { done: 6, failed: 1, planned: 12 },
}
