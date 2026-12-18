import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'

export function WeeklyGoalStepper({ value, onChange }: {
  value: number
  onChange: (goal: number) => void
}) {
  const label = useId()
  return <div className="loam-weekly-goal" role="group" aria-labelledby={label}>
    <span id={label}>Weekly goal</span>
    <div className="loam-stepper">
      <button type="button" aria-label="Decrease weekly goal" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        <Minus size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <output aria-label="Posts per week">{value}</output>
      <button type="button" aria-label="Increase weekly goal" disabled={value >= 99} onClick={() => onChange(value + 1)}>
        <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  </div>
}
