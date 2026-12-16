import type { AssistantState } from '../lib/feedback'
import robot from '../assistant.png'

export function AssistantAvatar({ state }: { state: AssistantState }) {
  return <span data-expression={state} className="loam-avatar-svg" aria-hidden="true">
    <img src={robot} alt="" draggable={false} />
  </span>
}
