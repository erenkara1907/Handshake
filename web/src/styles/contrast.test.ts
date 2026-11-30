import { describe, expect, it } from 'vitest'
import { contrastRatio, parseThemes, resolveToken } from '../test/cssTokens'
import { readSource } from '../test/sourceFiles'

const TEXT = 4.5
const UI = 3

/** Every foreground/background pair the components use. Keep in sync with DESIGN.md. */
const PAIRS: ReadonlyArray<readonly [fg: string, bg: string, min: number]> = [
  ['color-ink', 'color-surface', TEXT],
  ['color-ink', 'color-surface-raised', TEXT],
  ['color-ink', 'color-surface-sunken', TEXT],
  ['color-muted', 'color-surface', TEXT],
  ['color-muted', 'color-surface-raised', TEXT],
  ['color-muted', 'color-surface-sunken', TEXT],
  ['color-accent', 'color-surface', TEXT],
  ['color-accent', 'color-surface-raised', TEXT],
  ['color-accent-ink', 'color-accent', TEXT],
  ['color-accent-ink', 'color-accent-hover', TEXT],
  ['color-accent', 'color-accent-soft', TEXT],
  ['color-ink', 'color-accent-soft', TEXT],
  ['color-muted', 'color-accent-soft', TEXT],
  ['color-ink', 'color-mark', TEXT],
  ['color-good', 'color-surface-raised', TEXT],
  ['color-good', 'color-good-soft', TEXT],
  ['color-bad', 'color-surface-raised', TEXT],
  ['color-bad', 'color-bad-soft', TEXT],
  ['color-bad-ink', 'color-bad', TEXT],
  ['color-warn', 'color-surface-raised', TEXT],
  ['color-warn', 'color-warn-soft', TEXT],
  ['color-info', 'color-surface-raised', TEXT],
  ['color-info', 'color-info-soft', TEXT],
  ['color-ink', 'color-good-soft', TEXT],
  ['color-ink', 'color-bad-soft', TEXT],
  ['color-ink', 'color-warn-soft', TEXT],
  ['color-ink', 'color-info-soft', TEXT],
  ['color-buyer', 'color-surface', TEXT],
  ['color-buyer', 'color-surface-raised', TEXT],
  ['color-seller', 'color-surface', TEXT],
  ['color-seller', 'color-surface-raised', TEXT],
  ['color-ink', 'color-buyer-soft', TEXT],
  ['color-ink', 'color-seller-soft', TEXT],
  ['color-muted', 'color-buyer-soft', TEXT],
  ['color-muted', 'color-seller-soft', TEXT],
  ['color-line-strong', 'color-surface', UI],
  ['color-line-strong', 'color-surface-raised', UI],
  ['color-focus', 'color-surface', UI],
  ['color-focus', 'color-surface-raised', UI],
  ['color-accent', 'color-surface-sunken', UI],
  ['color-buyer', 'color-surface-sunken', UI],
  ['color-seller', 'color-surface-sunken', UI],
]

const themes = parseThemes(readSource('styles/tokens-color.css'))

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
