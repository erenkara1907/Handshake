import type { Provider, SweepConfig } from '../../api/types'

/** Server caps (src/handshake/web/models.py). */
export const MAX_MODELS = 6
export const MAX_NAME_LENGTH = 80

export type StepId = 'models' | 'size' | 'review'
export const STEP_ORDER: readonly StepId[] = ['models', 'size', 'review']
export const STEP_HEADINGS: Record<StepId, string> = {
  models: 'Pick the AIs',
  size: 'Choose how many negotiations',
  review: 'Check the plan and start',
}
export const STEP_SHORT: Record<StepId, string> = {
  models: 'Pick the AIs',
  size: 'Choose the size',
  review: 'Check and start',
}

export type PresetId = 'quick' | 'standard' | 'thorough'
export interface Preset {
  id: PresetId
  label: string
  scenarios: number
  repeats: number
  description: string
}
export const PRESETS: readonly Preset[] = [
  { id: 'quick', label: 'Quick try', scenarios: 3, repeats: 1, description: 'A first look, and a check that everything works.' },
  { id: 'standard', label: 'Standard', scenarios: 12, repeats: 3, description: 'A fair picture of how the AIs bargain.' },
  { id: 'thorough', label: 'Thorough', scenarios: 30, repeats: 3, description: 'The clearest picture. Takes the longest.' },
]
export const presetById = (id: PresetId): Preset => PRESETS.find((p) => p.id === id) ?? PRESETS[1]!

export interface ModelChoice {
  provider: Provider
  model: string
}

export type AdvancedField = 'seed' | 'concurrency' | 'maxOutputTokens'
export type Advanced = Readonly<Record<AdvancedField, string>>
interface Limit {
  min: number
  max: number
}
export const ADVANCED_LIMITS: Record<AdvancedField, Limit> = {
  seed: { min: 0, max: Number.MAX_SAFE_INTEGER },
  concurrency: { min: 1, max: 3 },
  maxOutputTokens: { min: 100, max: 8000 },
}

export interface StartState {
  step: StepId
  models: readonly ModelChoice[]
  preset: PresetId
  advanced: Advanced
  name: string
  stepError: string | null
}

export type StartAction =
  | { type: 'toggleModel'; choice: ModelChoice }
  | { type: 'choosePreset'; preset: PresetId }
  | { type: 'setAdvanced'; field: AdvancedField; value: string }
  | { type: 'setName'; value: string }
  | { type: 'next' }
  | { type: 'back' }

export const INITIAL_START_STATE: StartState = {
  step: 'models',
  models: [],
  preset: 'standard',
  advanced: { seed: '0', concurrency: '1', maxOutputTokens: '400' },
  name: '',
  stepError: null,
}

const NEED_A_MODEL = 'Choose at least one AI to continue.'
const FIX_OPTIONS = 'One of the options under "More options" needs a fix before you can continue.'
const WHOLE_NUMBER = /^\d+$/

/** Plain message for an out-of-range advanced option, or null when it is fine. */
export function advancedError(field: AdvancedField, value: string): string | null {
  const { min, max } = ADVANCED_LIMITS[field]
  const text = value.trim()
  const number = Number(text)
  if (!WHOLE_NUMBER.test(text) || !Number.isSafeInteger(number)) return 'Enter a whole number.'
  if (field === 'seed') return null
  if (number < min || number > max) return `Use a whole number from ${min} to ${max}.`
  return null
}

/** Concurrency for estimates only: an invalid entry counts as the default until it is fixed. */
export function concurrencyForEstimate(value: string): number {
  const fallback = Number(INITIAL_START_STATE.advanced.concurrency)
  return advancedError('concurrency', value) === null ? Number(value.trim()) : fallback
}

const hasAdvancedError =(advanced: Advanced) =>
  (Object.keys(advanced) as AdvancedField[]).some((field) => advancedError(field, advanced[field]) !== null)

const sameChoice = (a: ModelChoice, b: ModelChoice) => a.provider === b.provider && a.model === b.model
export const isChosen = (models: readonly ModelChoice[], choice: ModelChoice) => models.some((m) => sameChoice(m, choice))

function toggle(models: readonly ModelChoice[], choice: ModelChoice): readonly ModelChoice[] {
  if (isChosen(models, choice)) return models.filter((m) => !sameChoice(m, choice))
  return models.length >= MAX_MODELS ? models : [...models, choice]
}

function stepBy(step: StepId, delta: 1 | -1): StepId {
  const index = Math.min(Math.max(STEP_ORDER.indexOf(step) + delta, 0), STEP_ORDER.length - 1)
  return STEP_ORDER[index] ?? step
}

function next(state: StartState): StartState {
  if (state.step === 'models' && state.models.length === 0) return { ...state, stepError: NEED_A_MODEL }
  if (state.step === 'size' && hasAdvancedError(state.advanced)) return { ...state, stepError: FIX_OPTIONS }
  return { ...state, step: stepBy(state.step, 1), stepError: null }
}

export function startReducer(state: StartState, action: StartAction): StartState {
  switch (action.type) {
    case 'toggleModel':
      return { ...state, models: toggle(state.models, action.choice), stepError: null }
    case 'choosePreset':
      return { ...state, preset: action.preset }
    case 'setAdvanced':
      return { ...state, advanced: { ...state.advanced, [action.field]: action.value }, stepError: null }
    case 'setName':
      return { ...state, name: action.value.slice(0, MAX_NAME_LENGTH) }
    case 'next':
      return next(state)
    case 'back':
      return { ...state, step: stepBy(state.step, -1), stepError: null }
  }
}

/** The body for POST /api/sweeps. Call it only once the size step has validated the options. */
export function toConfig(state: StartState): SweepConfig {
  const preset = presetById(state.preset)
  const maxOutputTokens = Number(state.advanced.maxOutputTokens)
  const name = state.name.trim()
  return {
    name: name === '' ? null : name,
    models: state.models.map((m) => ({ provider: m.provider, model: m.model, max_output_tokens: maxOutputTokens })),
    scenarios: preset.scenarios,
    repeats: preset.repeats,
    seed: Number(state.advanced.seed),
    concurrency: Number(state.advanced.concurrency),
  }
}
