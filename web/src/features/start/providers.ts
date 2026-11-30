import type { ApiStatus, ModelCatalog, Provider } from '../../api/types'

export interface ProviderGroup {
  provider: Provider
  title: string
  description: string
  /** Short line on every model card of this provider. */
  cardLine: string
  models: readonly string[]
  /** Why nothing can be picked here, with `code` in backticks; null when usable. */
  unavailable: string | null
}

function ollamaGroup(catalog: ModelCatalog): ProviderGroup {
  const { reachable, models } = catalog.ollama
  let unavailable: string | null = null
  if (!reachable) unavailable = 'Ollama is not running. Start Ollama, then reload this page.'
  else if (models.length === 0) {
    unavailable = 'Ollama is running but has no AI models yet. Download one, for example with `ollama pull llama3.2:3b`.'
  }
  return {
    provider: 'ollama',
    title: 'On this computer (Ollama)',
    description: 'Free and private. Speed depends on your computer.',
    cardLine: 'Runs on this computer',
    models,
    unavailable,
  }
}

function groqGroup(status: ApiStatus, catalog: ModelCatalog): ProviderGroup {
  const isConfigured = status.groq_key_configured && catalog.groq.configured
  let unavailable: string | null = null
  if (!isConfigured) unavailable = 'Groq needs an API key. Add `GROQ_API_KEY` to the `.env` file and restart Handshake.'
  else if (catalog.groq.models.length === 0) {
    unavailable = 'Groq did not send its list of AI models. Check the key and the internet connection, then reload.'
  }
  return {
    provider: 'groq',
    title: 'Online (Groq)',
    description: 'Fast. The free plan limits how many requests you can send per minute.',
    cardLine: 'Runs online at Groq',
    models: catalog.groq.models,
    unavailable,
  }
}

export function providerGroups(status: ApiStatus, catalog: ModelCatalog): readonly ProviderGroup[] {
  return [ollamaGroup(catalog), groqGroup(status, catalog)]
}

const FAMILY_NAMES: Readonly<Record<string, string>> = {
  llama: 'Llama', qwen: 'Qwen', gemma: 'Gemma', mistral: 'Mistral', phi: 'Phi',
  deepseek: 'DeepSeek', kimi: 'Kimi', gpt: 'GPT', oss: 'OSS',
}
const SIZE_TAG = /^\d+(\.\d+)?[bm]$/i
const FAMILY_WITH_VERSION = /^([a-z]+)(\d[\d.]*)$/i
const IGNORED_TAG = 'latest'

function wordName(word: string): string {
  if (SIZE_TAG.test(word)) return word.toUpperCase()
  const known = FAMILY_NAMES[word.toLowerCase()]
  if (known) return known
  const versioned = FAMILY_WITH_VERSION.exec(word)
  if (versioned?.[1] && versioned[2] && FAMILY_NAMES[versioned[1].toLowerCase()]) {
    return `${FAMILY_NAMES[versioned[1].toLowerCase()]} ${versioned[2]}`
  }
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/** "llama3.2:3b" -> "Llama 3.2 (3B)", "openai/gpt-oss-20b" -> "GPT OSS 20B". Falls back to the id. */
export function friendlyModelName(model: string): string {
  const { name } = modelParts(model)
  const colon = name.indexOf(':')
  const base = colon < 0 ? name : name.slice(0, colon)
  const tag = colon < 0 ? '' : name.slice(colon + 1)
  const words = base.split('-').filter((w) => w !== '').map(wordName)
  if (words.length === 0) return model
  const suffix = tag === '' || tag === IGNORED_TAG ? '' : ` (${SIZE_TAG.test(tag) ? tag.toUpperCase() : tag})`
  return `${words.join(' ')}${suffix}`
}

/** "openai/gpt-oss-20b" -> name "gpt-oss-20b", maker "openai". */
export function modelParts(model: string): { name: string; maker: string | null } {
  const slash = model.lastIndexOf('/')
  if (slash <= 0 || slash === model.length - 1) return { name: model, maker: null }
  return { name: model.slice(slash + 1), maker: model.slice(0, slash) }
}
