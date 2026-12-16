import {
  House, ChartNoAxesColumnIncreasing, Menu, Settings, ArrowLeft, ArrowRight, AudioLines, CalendarDays, Circle, Flame, Globe, Lightbulb,
  MessageCircle, Mic, Moon, NotebookPen, Pin, Plus, Settings2, Snowflake,
  Sparkles, Square, Sun, Trash2, X,
} from 'lucide-react'

const icons = {
  ac_unit: Snowflake,
  add: Plus,
  arrow_back: ArrowLeft,
  arrow_forward: ArrowRight,
  auto_awesome: Sparkles,
  calendar_month: CalendarDays,
  chat: MessageCircle,
  chat_bubble: MessageCircle,
  close: X,
  dark_mode: Moon,
  delete: Trash2,
  delete_outline: Trash2,
  edit_note: NotebookPen,
  fiber_manual_record: Circle,
  graphic_eq: AudioLines,
  light_mode: Sun,
  lightbulb: Lightbulb,
  local_fire_department: Flame,
  mic: Mic,
  public: Globe,
  push_pin: Pin,
  stop: Square,
  today: House,
  rhythm: ChartNoAxesColumnIncreasing,
  menu: Menu,
  settings: Settings,
  tune: Settings2,
} as const

export function Icon({ name, className }: { name: keyof typeof icons; className?: string }) {
  const Glyph = icons[name]
  return <Glyph className={'loam-icon' + (className ? ' ' + className : '') + (name === 'local_fire_department' ? ' loam-fire' : '')} size="1.25em" aria-hidden="true" />
}
