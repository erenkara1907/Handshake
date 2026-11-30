import { describe, expect, it } from 'vitest'
import { friendlyModelName } from './providers'

describe('friendlyModelName', () => {
  it.each([
    ['llama3.2:3b', 'Llama 3.2 (3B)'],
    ['qwen3:4b', 'Qwen 3 (4B)'],
    ['gemma3:latest', 'Gemma 3'],
    ['openai/gpt-oss-20b', 'GPT OSS 20B'],
    ['llama-3.3-70b-versatile', 'Llama 3.3 70B Versatile'],
    ['moonshotai/kimi-k2-instruct', 'Kimi K2 Instruct'],
    ['mistral:7b-instruct', 'Mistral (7b-instruct)'],
  ])('%s reads %s', (id, name) => {
    expect(friendlyModelName(id)).toBe(name)
  })

  it('falls back to the raw id when nothing is left to name', () => {
    expect(friendlyModelName('/')).toBe('/')
  })
})
