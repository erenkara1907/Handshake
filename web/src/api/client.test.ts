import { describe, expect, it, vi } from 'vitest'
import { ApiError, createApi } from './client'

const RUN_ID = 'bike-1|ollama:llama3.2:3b|groq:openai/gpt-oss-20b|0'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function setup(response: Response | (() => Response) = jsonResponse({})) {
  const fetchImpl = vi.fn<typeof fetch>(async () =>
    typeof response === 'function' ? response() : response.clone(),
  )
  return { fetchImpl, api: createApi(fetchImpl) }
}

function lastCall(fetchImpl: ReturnType<typeof setup>['fetchImpl']) {
  const [url, init] = fetchImpl.mock.calls.at(-1) ?? []
  return { url: String(url), init: init ?? {}, headers: new Headers(init?.headers) }
}

describe('reads', () => {
  it('gets status and sweeps without write headers', async () => {
    const { api, fetchImpl } = setup(jsonResponse({ groq_key_configured: true }))
    expect(await api.status()).toEqual({ groq_key_configured: true })
    const call = lastCall(fetchImpl)
    expect(call.url).toBe('/api/status')
    expect(call.headers.get('X-Handshake-Client')).toBeNull()
  })

  it.each([
    ['models', (a: ReturnType<typeof createApi>) => a.models(), '/api/models'],
    ['listSweeps', (a: ReturnType<typeof createApi>) => a.listSweeps(), '/api/sweeps'],
    ['sweep', (a: ReturnType<typeof createApi>) => a.sweep('abc'), '/api/sweeps/abc'],
    ['summary', (a: ReturnType<typeof createApi>) => a.summary('abc'), '/api/sweeps/abc/summary'],
  ])('%s requests the right path', async (_name, call, path) => {
    const { api, fetchImpl } = setup(jsonResponse([]))
    await call(api)
    expect(lastCall(fetchImpl).url).toBe(path)
  })

  it('serialises run filters and skips empty ones', async () => {
    const { api, fetchImpl } = setup(jsonResponse([]))
    await api.runs('abc', { scenario: 'bike-1', outcome: 'deal', model: 'groq:x/y' })
    expect(lastCall(fetchImpl).url).toBe(
      '/api/sweeps/abc/runs?scenario=bike-1&outcome=deal&model=groq%3Ax%2Fy',
    )
    await api.runs('abc', { scenario: undefined })
    expect(lastCall(fetchImpl).url).toBe('/api/sweeps/abc/runs')
    await api.runs('abc')
    expect(lastCall(fetchImpl).url).toBe('/api/sweeps/abc/runs')
  })

  it('url-encodes run ids that contain pipes, colons and slashes', async () => {
    const { api, fetchImpl } = setup(jsonResponse({}))
    await api.run('abc', RUN_ID)
    expect(lastCall(fetchImpl).url).toBe(`/api/sweeps/abc/runs/${encodeURIComponent(RUN_ID)}`)
    expect(lastCall(fetchImpl).url).toContain('%7C')
  })
})

describe('writes', () => {
  it('startSweep sends a JSON body with both headers', async () => {
    const { api, fetchImpl } = setup(jsonResponse({ id: 'abc' }, 201))
    const config = { models: [{ provider: 'ollama' as const, model: 'a' }], scenarios: 3 }
    expect(await api.startSweep(config)).toEqual({ id: 'abc' })
    const call = lastCall(fetchImpl)
    expect(call.url).toBe('/api/sweeps')
    expect(call.init.method).toBe('POST')
    expect(call.headers.get('Content-Type')).toBe('application/json')
    expect(call.headers.get('X-Handshake-Client')).toBe('web')
    expect(JSON.parse(String(call.init.body))).toEqual(config)
  })

  it.each([
    ['stopSweep', (a: ReturnType<typeof createApi>) => a.stopSweep('abc'), 'POST', '/stop'],
    ['resumeSweep', (a: ReturnType<typeof createApi>) => a.resumeSweep('abc'), 'POST', '/resume'],
    ['deleteSweep', (a: ReturnType<typeof createApi>) => a.deleteSweep('abc'), 'DELETE', ''],
  ])('%s sends the method and both headers', async (_name, call, method, suffix) => {
    const { api, fetchImpl } = setup(() =>
      method === 'DELETE' ? new Response(null, { status: 204 }) : jsonResponse({}),
    )
    await call(api)
    const last = lastCall(fetchImpl)
    expect(last.url).toBe(`/api/sweeps/abc${suffix}`)
    expect(last.init.method).toBe(method)
    expect(last.headers.get('Content-Type')).toBe('application/json')
    expect(last.headers.get('X-Handshake-Client')).toBe('web')
  })

  it('deleteSweep resolves on 204 with no body', async () => {
    const { api } = setup(() => new Response(null, { status: 204 }))
    await expect(api.deleteSweep('abc')).resolves.toBeUndefined()
  })
})

describe('errors', () => {
  it('turns a non-2xx response into ApiError with status and detail', async () => {
    const { api } = setup(jsonResponse({ detail: 'another experiment is already running' }, 409))
    const error = await api.startSweep({ models: [] }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(409)
    expect((error as ApiError).message).toBe('another experiment is already running')
  })

  it('joins FastAPI validation errors into one message', async () => {
    const detail = [{ loc: ['body', 'scenarios'], msg: 'Input should be at most 50' }]
    const { api } = setup(jsonResponse({ detail }, 422))
    const error = (await api.startSweep({ models: [] }).catch((e: unknown) => e)) as ApiError
    expect(error.status).toBe(422)
    expect(error.message).toContain('scenarios')
    expect(error.message).toContain('at most 50')
  })

  it('keeps FastAPI validation errors as fields', async () => {
    const detail = [
      { loc: ['body', 'scenarios'], msg: 'Input should be at most 50' },
      { loc: ['body'], msg: 'Value error, model labels must be unique' },
    ]
    const { api } = setup(jsonResponse({ detail }, 422))
    const error = (await api.startSweep({ models: [] }).catch((e: unknown) => e)) as ApiError
    expect(error.fields).toEqual([
      { field: 'scenarios', message: 'Input should be at most 50' },
      { field: '', message: 'Value error, model labels must be unique' },
    ])
  })

  it('has no fields when the detail is a plain string', async () => {
    const { api } = setup(jsonResponse({ detail: 'another experiment is already running' }, 409))
    const error = (await api.startSweep({ models: [] }).catch((e: unknown) => e)) as ApiError
    expect(error.fields).toEqual([])
  })

  it('falls back to a generic message when the body has no detail', async () => {
    const { api } = setup(new Response('<html>oops</html>', { status: 500 }))
    const error = (await api.status().catch((e: unknown) => e)) as ApiError
    expect(error.status).toBe(500)
    expect(error.message).not.toBe('')
    expect(error.message).not.toContain('<html>')
  })

  it('maps a network failure to ApiError(0)', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'))
    const error = (await createApi(fetchImpl)
      .status()
      .catch((e: unknown) => e)) as ApiError
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
    expect(error.message).toMatch(/reach/i)
  })

  it('rejects a 2xx response that is not JSON', async () => {
    const { api } = setup(new Response('nope', { status: 200 }))
    const error = (await api.status().catch((e: unknown) => e)) as ApiError
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(200)
  })
})
