import type { AssistantState } from '../lib/feedback'

export function AssistantAvatar({ state }: { state: AssistantState }) {
  const eyes = state === 'offline' ? 'M47 83h21m24 0h21' : state === 'thinking' ? 'M47 78h21m24 9h21' : state === 'error' ? 'M47 81l21-6m24 0l21 6' : 'M47 83q10-24 21 0m24 0q10-24 21 0'
  return <svg className="loam-avatar-svg" viewBox="0 0 160 160" aria-hidden="true">
    <circle cx="80" cy="78" r="66" fill="#956542" />
    <rect x="18" y="43" width="124" height="86" rx="40" fill="#f3e6cc" />
    <rect x="31" y="53" width="98" height="61" rx="26" fill="#101e18" />
    <path className="loam-avatar-eyes" d={eyes} fill="none" stroke={state === 'error' ? '#ffce92' : '#8fff95'} strokeWidth="7" strokeLinecap="round" />
    <g className="loam-avatar-headset" fill="#88dc83"><rect x="13" y="62" width="14" height="37" rx="7" /><rect x="133" y="62" width="14" height="37" rx="7" /></g>
    <path d="M139 93q-2 24-31 22" fill="none" stroke="#66472d" strokeWidth="7" /><rect x="98" y="109" width="20" height="9" rx="4" fill="#293e2f" />
    <path d="M37 126q29 15 79 5-33 34-63 5" fill="#35b94c" /><path d="M63 143q26-19 53-12-17 21-53 12" fill="#35a7df" />
  </svg>
}
