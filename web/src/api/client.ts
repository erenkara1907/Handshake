import type {
  ApiStatus,
  ModelCatalog,
  RunFilters,
  RunListItem,
  RunRecord,
  Summary,
  SweepConfigInput,
  SweepDetail,
  SweepMeta,
} from './types'
import { demoFetch } from '../demo/demoFetch'

const API_PREFIX = '/api'
const CLIENT_HEADER = 'X-Handshake-Client'
const CLIENT_NAME = 'web'
const NETWORK_ERROR_STATUS = 0
const NETWORK_MESSAGE = 'Could not reach the Handshake server. Check that it is still running.'
const UNEXPECTED_MESSAGE = 'The server sent a reply this page could not read.'
const FAILED_MESSAGE = 'The request failed.'

/** One FastAPI validation item: `field` is the dotted path without "body" ('' for the whole body). */
export interface FieldError {
  field: string
  message: string
}

export class ApiError extends Error {
  readonly status: number
  readonly fields: readonly FieldError[]

  constructor(status: number, message: string, fields: readonly FieldError[] = []) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

type FetchImpl = typeof fetch

function fieldErrors(items: unknown[]): FieldError[] {
  return items.map((item) => {
    if (typeof item !== 'object' || item === null) return { field: '', message: String(item) }
    const { loc, msg } = item as { loc?: unknown; msg?: unknown }
    const field = Array.isArray(loc) ? loc.filter((p) => p !== 'body').join('.') : ''
    return { field, message: typeof msg === 'string' ? msg : FAILED_MESSAGE }
  })
}

const joinFields = (fields: readonly FieldError[]) =>
  fields.map(({ field, message }) => (field ? `${field}: ${message}` : message)).join('; ')

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const body: unknown = await response.json()
    const detail = typeof body === 'object' && body !== null ? (body as { detail?: unknown }).detail : null
    if (typeof detail === 'string' && detail !== '') return new ApiError(response.status, detail)
    if (Array.isArray(detail) && detail.length > 0) {
      const fields = fieldErrors(detail)
      return new ApiError(response.status, joinFields(fields), fields)
    }
  } catch {
    // Not JSON: the generic message below names the status instead.
  }
  return new ApiError(response.status, `${FAILED_MESSAGE} (status ${response.status})`)
}

function writeInit(method: 'POST' | 'DELETE', body?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', [CLIENT_HEADER]: CLIENT_NAME },
    body: body === undefined ? undefined : JSON.stringify(body),
  }
}

function queryString(filters: RunFilters): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, value)
  }
  const text = params.toString()
  return text === '' ? '' : `?${text}`
}

export function createApi(fetchImpl: FetchImpl = (...args) => fetch(...args)) {
  async function send(path: string, init?: RequestInit): Promise<Response> {
    let response: Response
    try {
      response = await fetchImpl(`${API_PREFIX}${path}`, init)
    } catch {
      throw new ApiError(NETWORK_ERROR_STATUS, NETWORK_MESSAGE)
    }
    if (!response.ok) throw await toApiError(response)
    return response
  }

  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await send(path, init)
    try {
      return (await response.json()) as T
    } catch {
      throw new ApiError(response.status, UNEXPECTED_MESSAGE)
    }
  }

  const sweepPath = (id: string) => `/sweeps/${encodeURIComponent(id)}`

  return {
    status: () => request<ApiStatus>('/status'),
    models: () => request<ModelCatalog>('/models'),
    listSweeps: () => request<SweepMeta[]>('/sweeps'),
    sweep: (id: string) => request<SweepDetail>(sweepPath(id)),
    startSweep: (config: SweepConfigInput) =>
      request<SweepMeta>('/sweeps', writeInit('POST', config)),
    stopSweep: (id: string) => request<SweepMeta>(`${sweepPath(id)}/stop`, writeInit('POST')),
    resumeSweep: (id: string) => request<SweepMeta>(`${sweepPath(id)}/resume`, writeInit('POST')),
    deleteSweep: async (id: string): Promise<void> => {
      await send(sweepPath(id), writeInit('DELETE'))
    },
    summary: (id: string) => request<Summary>(`${sweepPath(id)}/summary`),
    runs: (id: string, filters: RunFilters = {}) =>
      request<RunListItem[]>(`${sweepPath(id)}/runs${queryString(filters)}`),
    run: (id: string, runId: string) =>
      request<RunRecord>(`${sweepPath(id)}/runs/${encodeURIComponent(runId)}`),
  }
}

export type Api = ReturnType<typeof createApi>

/**
 * The demo build answers from recorded sample replies and never reaches a server. MODE is
 * compared inline (not via isDemo) so the normal build folds it and drops the sample data.
 */
export const api: Api = createApi(import.meta.env.MODE === 'demo' ? demoFetch : undefined)
