import { useCallback } from 'react'
import { api } from '../../api/client'
import type { RunListItem, Summary } from '../../api/types'
import { useResource } from '../../lib/useResource'

export interface ResultsData {
  summary: Summary
  runs: RunListItem[]
}

/** Loads the summary and every finished negotiation once per sweep (the page remounts it to reload). */
export function useResults(sweepId: string) {
  const load = useCallback(async (): Promise<ResultsData> => {
    const [summary, runs] = await Promise.all([api.summary(sweepId), api.runs(sweepId)])
    return { summary, runs }
  }, [sweepId])
  return useResource(load)
}
