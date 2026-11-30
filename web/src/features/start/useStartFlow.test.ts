import { describe, expect, it } from 'vitest'
import {
  concurrencyForEstimate,
  INITIAL_START_STATE,
  MAX_MODELS,
  startReducer,
  toConfig,
  type StartState,
} from './useStartFlow'

const llama = { provider: 'ollama', model: 'llama3.2:3b' } as const
const pick = (state: StartState, model: string) =>
  startReducer(state, { type: 'toggleModel', choice: { provider: 'ollama', model } })

describe('startReducer', () => {
  it('cannot continue without at least one model', () => {
    const next = startReducer(INITIAL_START_STATE, { type: 'next' })
    expect(next.step).toBe('models')
    expect(next.stepError).toMatch(/choose at least one ai/i)
  })

  it('continues once a model is chosen and clears the error', () => {
    const blocked = startReducer(INITIAL_START_STATE, { type: 'next' })
    const chosen = startReducer(blocked, { type: 'toggleModel', choice: llama })
    expect(chosen.stepError).toBeNull()
    expect(startReducer(chosen, { type: 'next' }).step).toBe('size')
  })

  it('toggling a chosen model removes it', () => {
    const once = pick(INITIAL_START_STATE, 'a')
    expect(pick(once, 'a').models).toEqual([])
  })

  it(`allows at most ${MAX_MODELS} models`, () => {
    let state = INITIAL_START_STATE
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) state = pick(state, name)
    expect(state.models.map((m) => m.model)).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  })

  it('choosing a size preset updates the config', () => {
    const chosen = pick(INITIAL_START_STATE, 'a')
    expect(toConfig(chosen)).toMatchObject({ scenarios: 12, repeats: 3 })
    const quick = startReducer(chosen, { type: 'choosePreset', preset: 'quick' })
    expect(toConfig(quick)).toMatchObject({ scenarios: 3, repeats: 1 })
    const thorough = startReducer(chosen, { type: 'choosePreset', preset: 'thorough' })
    expect(toConfig(thorough)).toMatchObject({ scenarios: 30, repeats: 3 })
  })

  it('blocks the size step while an advanced option is out of range', () => {
    const atSize = startReducer(pick(INITIAL_START_STATE, 'a'), { type: 'next' })
    const bad = startReducer(atSize, { type: 'setAdvanced', field: 'concurrency', value: '4' })
    const next = startReducer(bad, { type: 'next' })
    expect(next.step).toBe('size')
    expect(next.stepError).not.toBeNull()
  })

  it('back returns to the previous step and never before the first', () => {
    const atSize = startReducer(pick(INITIAL_START_STATE, 'a'), { type: 'next' })
    expect(startReducer(atSize, { type: 'back' }).step).toBe('models')
    expect(startReducer(INITIAL_START_STATE, { type: 'back' }).step).toBe('models')
  })
})

describe('toConfig', () => {
  it('builds the POST /api/sweeps body with the advanced options applied to every model', () => {
    let state = pick(INITIAL_START_STATE, 'a')
    state = startReducer(state, { type: 'toggleModel', choice: { provider: 'groq', model: 'x/y' } })
    state = startReducer(state, { type: 'setAdvanced', field: 'seed', value: '7' })
    state = startReducer(state, { type: 'setAdvanced', field: 'concurrency', value: '2' })
    state = startReducer(state, { type: 'setAdvanced', field: 'maxOutputTokens', value: '800' })
    state = startReducer(state, { type: 'setName', value: '  Friday test  ' })
    expect(toConfig(state)).toEqual({
      name: 'Friday test',
      models: [
        { provider: 'ollama', model: 'a', max_output_tokens: 800 },
        { provider: 'groq', model: 'x/y', max_output_tokens: 800 },
      ],
      scenarios: 12,
      repeats: 3,
      seed: 7,
      concurrency: 2,
    })
  })

  it('sends no name when the name is blank', () => {
    expect(toConfig(pick(INITIAL_START_STATE, 'a')).name).toBeNull()
  })
})

describe('concurrencyForEstimate', () => {
  it.each([
    ['2', 2],
    ['3', 3],
    ['9', 1],
    ['0', 1],
    ['', 1],
    ['abc', 1],
  ])('%j counts as %i in estimates', (value, expected) => {
    expect(concurrencyForEstimate(value)).toBe(expected)
  })
})
