import { describe, expect, it } from 'vitest'
import { listSourceFiles, readSource } from '../test/sourceFiles'

const TOKEN_FILE = /^styles\/tokens[\w-]*\.css$/
const COLOUR_LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab)\(/gi
const NAMED_COLOUR = /:\s*(?:white|black|red|green|blue|yellow|gray|grey)\b/gi
const MAX_LINES = 250
const EMOJI = /\p{Extended_Pictographic}/u

const isTest = (file: string) => /\.test\.tsx?$/.test(file)

describe('token discipline', () => {
  it('has the token files it expects', () => {
    const tokenFiles = listSourceFiles().filter((file) => TOKEN_FILE.test(file))
    expect(tokenFiles).toEqual(['styles/tokens-color.css', 'styles/tokens.css'])
  })

  it('no colour literal appears outside styles/tokens*.css', () => {
    const offenders = listSourceFiles()
      .filter((file) => !TOKEN_FILE.test(file) && !isTest(file))
      .flatMap((file) => {
        const source = readSource(file)
        const hits = [...(source.match(COLOUR_LITERAL) ?? []), ...(source.match(NAMED_COLOUR) ?? [])]
        return hits.map((hit) => `${file}: ${hit}`)
      })
    expect(offenders).toEqual([])
  })
})

describe('source size and characters', () => {
  it(`every file under web/src stays under ${MAX_LINES} lines`, () => {
    const tooLong = listSourceFiles()
      .map((file) => [file, readSource(file).split('\n').length] as const)
      .filter(([, lines]) => lines >= MAX_LINES)
    expect(tooLong).toEqual([])
  })

  it('no file under web/src contains an emoji', () => {
    const withEmoji = listSourceFiles().filter((file) => EMOJI.test(readSource(file)))
    expect(withEmoji).toEqual([])
  })
})
