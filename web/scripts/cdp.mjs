// Minimal Chrome DevTools Protocol client for the screenshot and keyboard checks.
// Needs Node 22+ (global WebSocket and fetch) and a local Chrome or Chromium.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const DEFAULT_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const DEBUG_PORT = 9333
const START_TIMEOUT_MS = 10_000
const POLL_MS = 100

const pause = (ms) => new Promise((done) => setTimeout(done, ms))

async function pageSocketUrl(port) {
  const deadline = Date.now() + START_TIMEOUT_MS
  while (Date.now() < deadline) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      const page = targets.find((target) => target.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch {
      // Chrome is still starting; try again until the deadline.
    }
    await pause(POLL_MS)
  }
  throw new Error(`Chrome did not open a debugging port on ${port}`)
}

/** Starts headless Chrome and returns { send, on, close } bound to its first page. */
export async function launch(chromePath = process.env.CHROME_PATH ?? DEFAULT_CHROME) {
  const profile = mkdtempSync(join(tmpdir(), 'handshake-shots-'))
  const chrome = spawn(chromePath, [
    '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' })
  const socket = new WebSocket(await pageSocketUrl(DEBUG_PORT))
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })
  let nextId = 1
  const pending = new Map()
  const listeners = new Map()
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`))
      else resolve(message.result)
      return
    }
    for (const listener of listeners.get(message.method) ?? []) listener(message.params)
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++
      pending.set(id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params }))
    })
  const on = (method, listener) => listeners.set(method, [...(listeners.get(method) ?? []), listener])
  const close = () => {
    socket.close()
    chrome.kill()
    // Chrome may still be flushing the profile right after kill(); retry instead of failing.
    rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
  return { send, on, close }
}

/** Runs an expression in the page and returns its JSON value. */
export async function evaluate(send, expression) {
  const { result, exceptionDetails } = await send('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true,
  })
  if (exceptionDetails) throw new Error(`Page script failed: ${exceptionDetails.text}`)
  return result.value
}

const KEYS = {
  Tab: { code: 'Tab', keyCode: 9 },
  Enter: { code: 'Enter', keyCode: 13, text: '\r' },
  Space: { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
  ArrowDown: { code: 'ArrowDown', keyCode: 40 },
  ArrowRight: { code: 'ArrowRight', keyCode: 39 },
  Escape: { code: 'Escape', keyCode: 27 },
}
const SHIFT = 8

/** Presses one named key ("Tab", "Shift+Tab", "Enter", "Space", "ArrowDown", ...). */
export async function press(send, name) {
  const isShift = name.startsWith('Shift+')
  const base = isShift ? name.slice('Shift+'.length) : name
  const spec = KEYS[base]
  if (!spec) throw new Error(`Unknown key ${name}`)
  const event = {
    key: spec.key ?? base, code: spec.code, windowsVirtualKeyCode: spec.keyCode,
    modifiers: isShift ? SHIFT : 0,
  }
  await send('Input.dispatchKeyEvent', { ...event, type: spec.text ? 'keyDown' : 'rawKeyDown', text: spec.text })
  await send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' })
}

export { pause }
