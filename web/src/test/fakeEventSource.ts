import type { EventSourceLike } from '../api/events'

type Listener = (event: MessageEvent<string>) => void

/** Stands in for the browser EventSource: tests push frames with `emit` and fail it with `fail`. */
export class FakeEventSource implements EventSourceLike {
  static instances: FakeEventSource[] = []

  static reset(): void {
    FakeEventSource.instances = []
  }

  static get latest(): FakeEventSource {
    const last = FakeEventSource.instances.at(-1)
    if (!last) throw new Error('No EventSource was opened')
    return last
  }

  onerror: ((event: Event) => void) | null = null
  isClosed = false
  private readonly listeners = new Map<string, Listener[]>()

  readonly url: string

  constructor(url: string) {
    this.url = url
    FakeEventSource.instances.push(this)
  }

  addEventListener(name: string, listener: Listener): void {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener])
  }

  close(): void {
    this.isClosed = true
  }

  emit(name: string, data: unknown): void {
    const event = { data: JSON.stringify(data) } as MessageEvent<string>
    for (const listener of this.listeners.get(name) ?? []) listener(event)
  }

  fail(): void {
    this.onerror?.(new Event('error'))
  }
}
