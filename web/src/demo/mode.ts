/** The read-only demo build (`vite build --mode demo`): sample data, no server, nothing runs. */
const DEMO_MODE = 'demo'

export const REPO_URL = 'https://github.com/erenkara1907/Handshake'

export const DEMO_WRITE_DETAIL =
  'This is a read-only demo with sample data, so nothing can be started, stopped, resumed or deleted here. ' +
  'To run experiments, install Handshake on your computer (see the README).'

/** Read at call time so tests can switch modes; Vite replaces MODE at build time. */
export function isDemo(): boolean {
  return import.meta.env.MODE === DEMO_MODE
}
