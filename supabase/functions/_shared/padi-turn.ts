export const PADI_INPUT_LIMIT = 4000
export const PADI_REQUEST_SEPARATOR = '\n\nRequest: '

export type PadiRequest = {
  feature: 'brainstorm' | 'script'
  input: string
  context?: string
  linkedIdea?: boolean
  hasHistory?: boolean
  replyVariant?: number
  requestKey?: string
}

const replies = {
  clarify: [
    'I’m not sure what you meant. Could you say a little more?',
    'Can you give me a bit more to go on?',
    'Could you tell me what you had in mind?',
  ],
  standalone: [
    'Hey! What’s on your mind?',
    'Hi there! What can I help with?',
    'Hey! What are you working on today?',
  ],
  first: [
    'Hey! What would you like to do with this idea?',
    'Hi there! What part of this idea should we explore?',
    'Hey! How can I help you get started with this idea?',
  ],
  returning: [
    'Hey! Feel like picking this back up, or is something else on your mind?',
    'Hi there! What would you like to work on today?',
    'Hey! Where would you like to take this idea next?',
  ],
}

export const PADI_REPLY_VARIANTS = replies.clarify.length

export function padiQuickTurn(input: string) {
  const trimmed = input.trim()
  if (trimmed.length > 64) return
  const text = trimmed.replace(/(?:[,.!?…]|\s|👋[🏻-🏿]?)+$/gu, '')
  if (/^(?:hi|hey|hello|hiya|howdy|good\s+(?:morning|afternoon|evening))(?:(?:\s*[,!.]\s*|\s+)(?:padi|there))?$/iu.test(text)) {
    return 'greeting'
  }
  // Be conservative about text that could be a name, shorthand or an answer.
  const spacedLetters = /^(?:[a-z]\s+){4,}[a-z]$/i.test(text)
  const keyboardMash = /^(?=[a-z]{7,}$)(?=.*[jqxz])(?=.*[bcdfghjklmnpqrstvwxz]{5})/i.test(text)
  if (/^[a-z]$/i.test(text) || /^[,.!?…]+$/.test(trimmed) || spacedLetters || keyboardMash) return 'clarify'
}

export function padiQuickReply(request: PadiRequest, fallbackVariant = 0) {
  if (request.feature !== 'brainstorm') return
  let { input, context } = request
  // Earlier installed clients sent a single-line composer after a Request label.
  // Only recognize that envelope for those clients and for a short turn we handle here.
  if (!request.requestKey && context === undefined && request.linkedIdea === undefined &&
      /^(?:Idea title: |User: |Assistant: |Request: )/.test(input)) {
    const latest = /(?:^|\n)Request: ([^\r\n]+)$/.exec(input)
    if (latest && padiQuickTurn(latest[1])) {
      context = input.slice(0, latest.index)
      input = latest[1]
    }
  }
  const turn = padiQuickTurn(input)
  if (!turn) return
  const variant = request.replyVariant ?? fallbackVariant
  if (turn === 'clarify') return replies.clarify[variant]

  const previous = context?.trim() ?? ''
  const linked = request.linkedIdea ?? /^Idea title: /.test(previous)
  if (!linked) return replies.standalone[variant]
  // Older clients may have trimmed the start of the first history line.
  const returning = request.hasHistory ?? /\n/.test(previous)
  return (returning ? replies.returning : replies.first)[variant]
}
