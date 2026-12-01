/**
 * Tiny parser for the colour token file: light values live in top-level `:root`
 * rules, dark overrides inside `@media (prefers-color-scheme: dark)`.
 */

export type TokenMap = Readonly<Record<string, string>>

const DARK_MEDIA = '@media (prefers-color-scheme: dark)'
const DECLARATION = /--([\w-]+)\s*:\s*([^;]+);/g
const VAR_REF = /^var\(--([\w-]+)\)$/
const MAX_VAR_DEPTH = 10

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

function blockAfter(css: string, start: number): { body: string; end: number } {
  const open = css.indexOf('{', start)
  let depth = 0
  for (let i = open; i < css.length; i += 1) {
    if (css[i] === '{') depth += 1
    if (css[i] === '}') depth -= 1
    if (depth === 0) return { body: css.slice(open + 1, i), end: i + 1 }
  }
  throw new Error('Unbalanced braces in token CSS')
}

function declarations(css: string): Record<string, string> {
  return Object.fromEntries([...css.matchAll(DECLARATION)].map((m) => [m[1], (m[2] ?? '').trim()]))
}

export function parseThemes(rawCss: string): { light: TokenMap; dark: TokenMap } {
  const css = stripComments(rawCss)
  const mediaAt = css.indexOf(DARK_MEDIA)
  if (mediaAt < 0) throw new Error('No dark theme media block found')
  const { body, end } = blockAfter(css, mediaAt)
  const light = declarations(css.slice(0, mediaAt) + css.slice(end))
  return { light, dark: { ...light, ...declarations(body) } }
}

export function resolveToken(tokens: TokenMap, name: string, depth = 0): string {
  const value = tokens[name]
  if (value === undefined) throw new Error(`Unknown token --${name}`)
  const ref = VAR_REF.exec(value)
  if (!ref) return value
  if (depth >= MAX_VAR_DEPTH) throw new Error(`Token --${name} nests too deeply`)
  return resolveToken(tokens, ref[1] ?? '', depth + 1)
}

function channels(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex)
  if (!match) throw new Error(`Not an opaque hex colour: ${hex}`)
  const raw = match[1] ?? ''
  const digits = raw.length === 3 ? [...raw].map((d) => d + d).join('') : raw
  return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16) / 255) as [number, number, number]
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
}

/** WCAG 2.x contrast ratio between two opaque hex colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05)
}
