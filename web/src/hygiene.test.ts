import { describe, expect, it } from 'vitest'
import { listSourceFiles, readSource } from './test/sourceFiles'

/** Raw-HTML and dynamic-code sinks. Split so this file does not match itself. */
const SINKS = [
  'dangerously' + 'SetInnerHTML',
  'inner' + 'HTML',
  'outer' + 'HTML',
  'insertAdjacent' + 'HTML',
  'document.' + 'write',
  'new ' + 'Function',
  'ev' + 'al(',
]

/** web/index.html, relative to web/src. */
const PAGE_SHELL = '../index.html'

describe('source hygiene', () => {
  it('scans every script, stylesheet and page under web/src', () => {
    const files = listSourceFiles()
    expect(files.length).toBeGreaterThan(10)
    expect(files.some((file) => file.endsWith('.tsx'))).toBe(true)
    expect(files.some((file) => file.endsWith('.css'))).toBe(true)
  })

  it('no file under web/src (nor the page shell) uses raw HTML injection or dynamic code', () => {
    const offenders = [...listSourceFiles(), PAGE_SHELL].flatMap((file) =>
      SINKS.filter((needle) => readSource(file).includes(needle)).map((needle) => `${file}: ${needle}`),
    )
    expect(offenders).toEqual([])
  })
})
