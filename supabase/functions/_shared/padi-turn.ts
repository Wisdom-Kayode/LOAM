export const PADI_INPUT_LIMIT = 4000
export const PADI_REQUEST_SEPARATOR = '\n\nRequest: '

export type PadiRequest = {
  feature: 'brainstorm' | 'script'
  input: string
  context?: string
  linkedIdea?: boolean
  hasHistory?: boolean
  requestKey?: string
}

export function isPadiGreeting(input: string) {
  const trimmed = input.trim()
  if (trimmed.length > 64) return false
  const text = trimmed.replace(/(?:[,.!?…]|\s|👋[🏻-🏿]?)+$/gu, '')
  // A lone "I" is an incomplete opener, including when dictation drops the H in "hi".
  if (/^i$/i.test(text)) return true
  return /^(?:hi|hey|hello|hiya|howdy|good\s+(?:morning|afternoon|evening))(?:(?:\s*[,!.]\s*|\s+)(?:padi|there))?$/iu.test(text)
}

export function padiGreetingReply(request: PadiRequest) {
  if (request.feature !== 'brainstorm') return
  let { input, context } = request
  // Earlier installed clients sent a single-line composer after a Request label.
  // Only recognize that envelope for those clients and only for a clear opener.
  if (!request.requestKey && context === undefined && request.linkedIdea === undefined &&
      /^(?:Idea title: |User: |Assistant: |Request: )/.test(input)) {
    const latest = /(?:^|\n)Request: ([^\r\n]+)$/.exec(input)
    if (latest && isPadiGreeting(latest[1])) {
      context = input.slice(0, latest.index)
      input = latest[1]
    }
  }
  if (!isPadiGreeting(input)) return

  const previous = context?.trim() ?? ''
  const linked = request.linkedIdea ?? /^Idea title: /.test(previous)
  if (!linked) return 'Hi! What can I help you with?'
  // Older clients may have trimmed the start of the first history line.
  const returning = request.hasHistory ?? /\n/.test(previous)
  return returning
    ? 'Hi! Want to pick up where we left off, or work on something new?'
    : 'Hi! How can I help with this idea?'
}
