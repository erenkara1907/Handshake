import { ApiError, type FieldError } from '../../api/client'

const STATUS_CONFLICT = 409
const STATUS_UNPROCESSABLE = 422
const GROQ_KEY_HINT = /GROQ_API_KEY/
const VALUE_ERROR_PREFIX = /^Value error,\s*/

export type SubmitError =
  | { kind: 'busy'; activeId: string | null }
  | { kind: 'invalid'; messages: readonly string[] }
  | { kind: 'other'; message: string }

const FIELD_LABELS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^scenarios$/, 'Number of car sales'],
  [/^repeats$/, 'Times each car sale is played'],
  [/^seed$/, 'Car set number'],
  [/^concurrency$/, 'Negotiations at the same time'],
  [/^models\.\d+\.max_output_tokens$/, 'Longest reply per AI'],
  [/^models/, 'AIs'],
  [/^name$/, 'Name'],
]

function sentence(text: string): string {
  const trimmed = text.replace(VALUE_ERROR_PREFIX, '').trim()
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

export function fieldMessage({ field, message }: FieldError): string {
  const label = FIELD_LABELS.find(([pattern]) => pattern.test(field))?.[1]
  return label ? `${label}: ${sentence(message)}` : sentence(message)
}

function invalidMessages(error: ApiError): readonly string[] {
  if (error.fields.length > 0) return error.fields.map(fieldMessage)
  if (GROQ_KEY_HINT.test(error.message)) {
    return ['Groq needs an API key. Add GROQ_API_KEY to the .env file, restart Handshake, then try again.']
  }
  return [sentence(error.message)]
}

/** Turns a failed start into words; on a 409 it asks the server which experiment is running. */
export async function describeSubmitError(
  error: unknown,
  findActiveId: () => Promise<string | null>,
): Promise<SubmitError> {
  if (!(error instanceof ApiError)) {
    const detail = error instanceof Error ? ` ${error.message}` : ''
    return { kind: 'other', message: `The experiment could not start.${detail}` }
  }
  if (error.status === STATUS_CONFLICT) {
    const activeId = await findActiveId().catch(() => null)
    return { kind: 'busy', activeId }
  }
  if (error.status === STATUS_UNPROCESSABLE) return { kind: 'invalid', messages: invalidMessages(error) }
  return { kind: 'other', message: error.message }
}
