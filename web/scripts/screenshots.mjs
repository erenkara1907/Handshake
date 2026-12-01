// Captures every route of a running Handshake web app in light, dark and 375px wide,
// and checks horizontal overflow, console errors, failed requests and keyboard focus.
//
//   node scripts/screenshots.mjs <config.json> <out dir>
//
// config.json: { "base": "http://127.0.0.1:8770",
//   "routes": [{ "name": "home", "path": "/", "actions": [{ "clickText": "Continue" }] }],
//   "walks":  [{ "name": "start", "path": "/new", "keys": ["Tab", "Space", "Enter"] }] }
// A route may list expected error statuses, e.g. "allowHttp": [404] for a not-found page.
// Actions: { "click": css } | { "clickText": visible text } | { "key": name } | { "wait": ms }.
// Writes <out>/<route>-<variant>.png and <out>/report.json. Exits 1 when a check fails.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { evaluate, launch, pause, press } from './cdp.mjs'

const VARIANTS = [
  { id: 'light', width: 1280, height: 900, scheme: 'light' },
  { id: 'dark', width: 1280, height: 900, scheme: 'dark' },
  { id: '375', width: 375, height: 812, scheme: 'light' },
]
const NARROW = 375
const READY_TIMEOUT_MS = 6000
const SETTLE_MS = 300
const KEY_SETTLE_MS = 120
const HTTP_ERROR = 400

const IS_LOADING = `[...document.querySelectorAll('.spinner')].some((s) => /^Loading/.test(s.textContent ?? ''))`

async function waitUntilReady(send) {
  const deadline = Date.now() + READY_TIMEOUT_MS
  while (Date.now() < deadline) {
    const isReady = await evaluate(send, `document.readyState === 'complete' && !(${IS_LOADING})`)
    if (isReady) break
    await pause(100)
  }
  await pause(SETTLE_MS)
}

async function open(page, base, path, variant) {
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: variant.width, height: variant.height, deviceScaleFactor: 1, mobile: variant.width <= NARROW,
  })
  await page.send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: variant.scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }],
  })
  const loaded = new Promise((done) => page.on('Page.loadEventFired', done))
  await page.send('Page.navigate', { url: `${base}${path}` })
  await loaded
  await waitUntilReady(page.send)
}

function actionScript(action) {
  if (action.click) return `document.querySelector(${JSON.stringify(action.click)})?.click()`
  const text = JSON.stringify(action.clickText)
  return `[...document.querySelectorAll('button, a, label')].find((el) => el.textContent.trim() === ${text})?.click()`
}

async function runActions(page, actions = []) {
  for (const action of actions) {
    if (action.wait) await pause(action.wait)
    else if (action.key) await press(page.send, action.key)
    else await evaluate(page.send, actionScript(action))
    await pause(KEY_SETTLE_MS)
  }
  await waitUntilReady(page.send)
}

async function capture(page, file) {
  const { cssContentSize } = await page.send('Page.getLayoutMetrics')
  const clip = { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height, scale: 1 }
  const { data } = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip })
  writeFileSync(file, Buffer.from(data, 'base64'))
}

function watchProblems(page) {
  let route = ''
  let allowed = []
  const problems = []
  const add = (kind, text) => problems.push({ route, kind, text })
  const isAllowed = (text) => allowed.some((status) => text.includes(`status of ${status}`))
  page.on('Runtime.consoleAPICalled', ({ type, args }) => {
    if (type === 'error' || type === 'warning') add(`console.${type}`, args.map((a) => a.value ?? a.description).join(' '))
  })
  page.on('Runtime.exceptionThrown', ({ exceptionDetails }) =>
    add('exception', exceptionDetails.exception?.description ?? exceptionDetails.text))
  page.on('Log.entryAdded', ({ entry }) => {
    if (entry.level === 'error' && !isAllowed(entry.text)) add(`log.${entry.source}`, `${entry.text} ${entry.url ?? ''}`.trim())
  })
  page.on('Network.loadingFailed', ({ errorText, canceled }) => {
    if (!canceled) add('request failed', errorText)
  })
  page.on('Network.responseReceived', ({ response }) => {
    if (response.status >= HTTP_ERROR && !allowed.includes(response.status)) add(`http ${response.status}`, response.url)
  })
  const setRoute = (name, allowedStatuses = []) => {
    route = name
    allowed = allowedStatuses
  }
  return { problems, setRoute }
}

const FOCUS_SCRIPT = `(() => {
  const el = document.activeElement
  if (!el || el === document.body) return { element: 'body', isVisible: false }
  const hasRing = (node) => {
    const style = getComputedStyle(node)
    return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2
  }
  const ringed = [el, el.parentElement, el.parentElement?.parentElement].filter(Boolean).find(hasRing)
  const name = (el.getAttribute('aria-label') ?? el.labels?.[0]?.textContent ?? el.textContent ?? '').trim().replace(/\\s+/g, ' ').slice(0, 70)
  const tag = el.tagName.toLowerCase() + (el.type ? '[' + el.type + ']' : '')
  return { element: tag, name, isVisible: el.matches(':focus-visible') && ringed !== undefined, ringOn: ringed === el ? 'self' : 'ancestor' }
})()`

async function walk(page, base, spec) {
  await open(page, base, spec.path, VARIANTS[0])
  await runActions(page, spec.actions)
  const steps = []
  for (const key of spec.keys) {
    await press(page.send, key)
    await pause(KEY_SETTLE_MS)
    steps.push({ key, ...(await evaluate(page.send, FOCUS_SCRIPT)) })
  }
  return steps
}

async function main() {
  const [configPath, outDir] = process.argv.slice(2)
  if (!configPath || !outDir) throw new Error('usage: node scripts/screenshots.mjs <config.json> <out dir>')
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  mkdirSync(outDir, { recursive: true })
  const page = await launch()
  const report = { overflow: [], problems: [], walks: {} }
  try {
    await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable', 'Network.enable'].map((m) => page.send(m)))
    const watcher = watchProblems(page)
    report.problems = watcher.problems
    for (const route of config.routes) {
      for (const variant of VARIANTS) {
        watcher.setRoute(`${route.name}-${variant.id}`, route.allowHttp)
        await open(page, config.base, route.path, variant)
        await runActions(page, route.actions)
        await capture(page, join(outDir, `${route.name}-${variant.id}.png`))
        if (variant.width !== NARROW) continue
        const size = await evaluate(page.send, '({ scrollWidth: document.documentElement.scrollWidth, innerWidth })')
        report.overflow.push({ route: route.name, ...size, isOk: size.scrollWidth <= size.innerWidth })
      }
    }
    for (const spec of config.walks ?? []) {
      watcher.setRoute(`walk:${spec.name}`)
      report.walks[spec.name] = await walk(page, config.base, spec)
    }
  } finally {
    page.close()
  }
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2))
  const failed = report.overflow.filter((o) => !o.isOk).length + report.problems.length
  console.log(`routes ${config.routes.length}, overflow failures ${report.overflow.filter((o) => !o.isOk).length}, problems ${report.problems.length}`)
  process.exitCode = failed > 0 ? 1 : 0
}

await main()
