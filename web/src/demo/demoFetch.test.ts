import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, createApi } from '../api/client'
import type { RunListItem, SweepMeta } from '../api/types'
import data from './demo-data.json'
import { demoFetch } from './demoFetch'
import { DEMO_WRITE_DETAIL } from './mode'

const ROUTES: Readonly<Record<string, unknown>> = data.routes
const api = createApi(demoFetch)
const sweeps = ROUTES['/sweeps'] as SweepMeta[]
const realFetch = vi.fn()

beforeEach(() => {
  realFetch.mockReset()
  vi.stubGlobal('fetch', realFetch)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('demo fetch: reads', () => {
  it('serves status, models and the experiment list', async () => {
    expect(await api.status()).toEqual(ROUTES['/status'])
    expect(await api.models()).toEqual(ROUTES['/models'])
    expect(await api.listSweeps()).toEqual(sweeps)
    expect(sweeps.length).toBeGreaterThanOrEqual(2)
  })

  it.each(sweeps.map((s) => [s.id]))('serves detail, summary, runs and every replay of %s', async (id) => {
    expect(await api.sweep(id)).toEqual(ROUTES[`/sweeps/${id}`])
    expect(await api.summary(id)).toEqual(ROUTES[`/sweeps/${id}/summary`])
    const runs = await api.runs(id)
    expect(runs).toEqual(ROUTES[`/sweeps/${id}/runs`])
    for (const run of runs as RunListItem[]) {
      expect(await api.run(id, run.run_id)).toEqual(ROUTES[`/sweeps/${id}/runs/${run.run_id}`])
    }
  })

  it('routes run ids that hold "/", "|" and ":" by their decoded path', async () => {
    const id = sweeps[0]!.id
    const runId = (ROUTES[`/sweeps/${id}/runs`] as RunListItem[]).find((r) => r.run_id.includes('/'))!.run_id
    expect(runId).toMatch(/\|.*:/)
    expect((await api.run(id, runId)).run_id).toBe(runId)
  })

  it('answers an unknown experiment or run with a 404, like the server', async () => {
    await expect(api.sweep('ffffffffffff')).rejects.toMatchObject({ status: 404, message: 'experiment not found' })
    await expect(api.run(sweeps[0]!.id, 'nope')).rejects.toMatchObject({ status: 404, message: 'run not found' })
  })

  it('refuses filters it cannot apply instead of returning every run', async () => {
    await expect(api.runs(sweeps[0]!.id, { outcome: 'deal' })).rejects.toBeInstanceOf(ApiError)
  })

  it('never touches the network', async () => {
    await api.status()
    expect(realFetch).not.toHaveBeenCalled()
  })
})

describe('demo fetch: writes', () => {
  const id = sweeps[0]!.id
  const writes: ReadonlyArray<readonly [string, () => Promise<unknown>]> = [
    ['start', () => api.startSweep({ models: [{ provider: 'ollama', model: 'llama3.2:3b' }] } as never)],
    ['stop', () => api.stopSweep(id)],
    ['resume', () => api.resumeSweep(id)],
    ['delete', () => api.deleteSweep(id)],
  ]

  it.each(writes)('%s is refused on the page with a plain reason and never sent', async (_name, write) => {
    await expect(write()).rejects.toMatchObject({ status: 403, message: DEMO_WRITE_DETAIL })
    expect(realFetch).not.toHaveBeenCalled()
  })

  it('leaves the sample data unchanged after a refused delete', async () => {
    await api.deleteSweep(id).catch(() => undefined)
    expect(await api.listSweeps()).toEqual(sweeps)
  })
})
