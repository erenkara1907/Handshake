import { describe, expect, it } from 'vitest'
import { contrastRatio, parseThemes, resolveToken } from '../test/cssTokens'
import { readSource } from '../test/sourceFiles'

const TEXT = 4.5
const UI = 3

type Pair = readonly [fg: string, bg: string, min: number]

const themes = parseThemes(readSource('styles/tokens-color.css'))
const COLOR_TOKENS = Object.keys(themes.light).filter((name) => name.startsWith('color-'))

/**
 * Pairs are derived from the token names, so a new token joins the checks by its name:
 * text colours on every paper; `X` on `X-soft`; ink and muted on every `-soft`;
 * `X-ink` on `X` and `X-hover`; ink on the highlighter; control edges and focus on paper.
 */
const TEXT_COLORS = ['ink', 'muted', 'accent', 'good', 'bad', 'warn', 'info', 'buyer', 'seller']
const PAPERS = ['surface', 'surface-raised', 'surface-sunken']
const UI_EDGES = ['line-strong', 'focus']
/** Never carries meaning on its own (DESIGN.md): decorative dividers and the overlay scrim. */
const DECORATIVE = ['line', 'scrim']

const token = (name: string) => `color-${name}`
const bare = (name: string) => name.replace(/^color-/, '')
const softs = COLOR_TOKENS.map(bare).filter((name) => name.endsWith('-soft'))
const inks = COLOR_TOKENS.map(bare).filter((name) => name.endsWith('-ink'))
const exists = (name: string) => COLOR_TOKENS.includes(token(name))

function derivePairs(): Pair[] {
  const pairs: Array<[string, string, number]> = []
  for (const fg of TEXT_COLORS) for (const bg of PAPERS) pairs.push([fg, bg, TEXT])
  for (const soft of softs) {
    const base = soft.slice(0, -'-soft'.length)
    for (const fg of new Set([base, 'ink', 'muted'])) pairs.push([fg, soft, TEXT])
  }
  for (const ink of inks) {
    const base = ink.slice(0, -'-ink'.length)
    for (const bg of [base, `${base}-hover`].filter(exists)) pairs.push([ink, bg, TEXT])
  }
  pairs.push(['ink', 'mark', TEXT])
  for (const edge of UI_EDGES) for (const bg of PAPERS) pairs.push([edge, bg, UI])
  return pairs.map(([fg, bg, min]) => [token(fg), token(bg), min] as const)
}

const PAIRS = derivePairs()

describe('pair derivation', () => {
  it('classifies every colour token, so none escapes the contrast checks', () => {
    const used = new Set(PAIRS.flatMap(([fg, bg]) => [fg, bg]))
    const unchecked = COLOR_TOKENS.filter((name) => !used.has(name) && !DECORATIVE.includes(bare(name)))
    expect(unchecked).toEqual([])
  })
})

describe.each([
  ['light', themes.light],
  ['dark', themes.dark],
] as const)('WCAG AA contrast in the %s theme', (_theme, tokens) => {
  it.each(PAIRS)('%s on %s meets %s:1', (fg, bg, min) => {
    const ratio = contrastRatio(resolveToken(tokens, fg), resolveToken(tokens, bg))
    expect(Number(ratio.toFixed(2))).toBeGreaterThanOrEqual(min)
  })
})

describe('token parser', () => {
  it('reads light values and dark overrides, resolving var() aliases', () => {
    const css = `:root { --a: #ffffff; --b: var(--a); }
      @media (prefers-color-scheme: dark) { :root { --a: #000; } }`
    const parsed = parseThemes(css)
    expect(resolveToken(parsed.light, 'b')).toBe('#ffffff')
    expect(resolveToken(parsed.dark, 'b')).toBe('#000')
  })

  it('computes known WCAG ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })

  it('fails loudly on an unknown token', () => {
    expect(() => resolveToken({}, 'missing')).toThrow('Unknown token --missing')
  })
})
