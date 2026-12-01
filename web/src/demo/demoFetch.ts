import { DEMO_WRITE_DETAIL } from './mode'

type Routes = Readonly<Record<string, unknown>>

const API_PREFIX = '/api'
const READ_METHOD = 'GET'
const URL_BASE = 'http://demo.invalid'
const STATUS_OK = 200
const STATUS_BAD_REQUEST = 400
const STATUS_FORBIDDEN = 403
const STATUS_NOT_FOUND = 404
const RUN_PATH = /^\/sweeps\/[^/]+\/runs\/./
const FILTERS_DETAIL = 'Filters are not available in this demo.'

function reply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function decodedPath(pathname: string): string | null {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return null
  }
}

/**
 * Replies recorded from the real server by web/scripts/export_demo.py, keyed by decoded path.
 * Loaded lazily (the browser caches the module) so the normal build never bundles them.
 */
async function loadRoutes(): Promise<Routes> {
  const { default: data } = await import('./demo-data.json')
  return data.routes
}

function read(url: URL, routes: Routes): Response {
  if (url.search !== '') return reply(STATUS_BAD_REQUEST, { detail: FILTERS_DETAIL })
  const path = decodedPath(url.pathname)
  const route = path?.startsWith(`${API_PREFIX}/`) ? path.slice(API_PREFIX.length) : null
  if (route !== null && Object.hasOwn(routes, route)) return reply(STATUS_OK, routes[route])
  const detail = route !== null && RUN_PATH.test(route) ? 'run not found' : 'experiment not found'
  return reply(STATUS_NOT_FOUND, { detail })
}

/**
 * Stands in for `fetch` in the demo build: answers reads from the recorded replies and
 * refuses every write on the page, so nothing ever leaves the browser.
 */
export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? READ_METHOD).toUpperCase()
  if (method !== READ_METHOD) return reply(STATUS_FORBIDDEN, { detail: DEMO_WRITE_DETAIL })
  const href = input instanceof Request ? input.url : String(input)
  return read(new URL(href, URL_BASE), await loadRoutes())
}
