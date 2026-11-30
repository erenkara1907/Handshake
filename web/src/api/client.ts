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

const API_PREFIX = '/api'
const CLIENT_HEADER = 'X-Handshake-Client'
const CLIENT_NAME = 'web'
const NETWORK_ERROR_STATUS = 0
const NETWORK_MESSAGE = 'Could not reach the Handshake server. Check that it is still running.'
const UNEXPECTED_MESSAGE = 'The server sent a reply this page could not read.'
const FAILED_MESSAGE = 'The request failed.'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

type FetchImpl = typeof fetch

function validationMessage(items: unknown[]): string {
  const parts = items.map((item) => {
    if (typeof item !== 'object' || item === null) return String(item)
    const { loc, msg } = item as { loc?: unknown; msg?: unknown }
    const field = Array.isArray(loc) ? loc.filter((p) => p !== 'body').join('.') : ''
    const text = typeof msg === 'string' ? msg : FAILED_MESSAGE
    return field ? `${field}: ${text}` : text
  })
  return parts.join('; ')
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    const detail = typeof body === 'object' && body !== null ? (body as { detail?: unknown }).detail : null
    if (typeof detail === 'string' && detail !== '') return detail
    if (Array.isArray(detail) && detail.length > 0) return validationMessage(detail)
  } catch {
    // Not JSON: the generic message below names the status instead.
  }
  return `${FAILED_MESSAGE} (status ${response.status})`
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
    if (!response.ok) throw new ApiError(response.status, await errorMessage(response))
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

export const api: Api = createApi()
