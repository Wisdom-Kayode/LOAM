export const PADI_INPUT_LIMIT = 4000
export const PADI_REQUEST_SEPARATOR = '\n\nRequest: '

export type PadiRequest = {
  feature: 'brainstorm' | 'script'
  input: string
  context?: string
  linkedIdea?: boolean
  requestKey?: string
}

export function isPadiGreeting(input: string) {
  const trimmed = input.trim()
  if (trimmed.length > 64) return false
  const text = trimmed.replace(/(?:[,.!?…]|\s|👋[🏻-🏿]?)+$/gu, '')
  return /^(?:hi|hey|hello|hiya|howdy|good\s+(?:morning|afternoon|evening))(?:(?:\s*[,!.]\s*|\s+)(?:padi|there))?$/iu.test(text)
}
