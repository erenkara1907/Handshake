import { useCallback } from 'react'
import { api } from '../../api/client'
import type { RunListItem, Summary } from '../../api/types'
import { useResource } from '../../lib/useResource'

export interface ResultsData {
  summary: Summary
  runs: RunListItem[]
}

/** Loads the summary and every finished negotiation; loads again when `finished` changes. */
export function useResults(sweepId: string, finished: number) {
  const load = useCallback(async (): Promise<ResultsData> => {
    // `finished` is read so a newly finished negotiation gives a new loader identity.
    void finished
    const [summary, runs] = await Promise.all([api.summary(sweepId), api.runs(sweepId)])
    return { summary, runs }
  }, [sweepId, finished])
  return useResource(load)
}
