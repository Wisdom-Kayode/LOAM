import { useId, useState } from 'react'
import { FlutterChart } from './FlutterChart'
import type { monthlyRhythm } from '../lib/monthlyRhythm'

type Comparison = ReturnType<typeof monthlyRhythm>

export function MonthlyChart({ comparison, compact = false }: { comparison: Comparison; compact?: boolean }) {
  const { current, previous } = comparison
  const fill = useId()
  const height = compact ? 20 : 148
  const width = 310
  const days = previous.hasHistory ? Math.max(current.length, previous.length) : current.length
  const end = width - 8
  const floor = height - 4
  const x = (day: number) => 8 + day / days * (end - 8)
  const y = (score: number) => floor - score / 100 * (height - 8)
  const points = (month: Comparison['current']) => month.values.map((score, day) => x(day) + ',' + y(score)).join(' ')
  const last = current.values.length - 1
  const fallback = <svg className="rhythm-chart" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" preserveAspectRatio="none">
    <defs>
      <linearGradient id={fill} gradientUnits="userSpaceOnUse" x1="0" y1="4" x2="0" y2={floor}>
        <stop className="rhythm-chart-fill-start" offset="0%" />
        <stop className="rhythm-chart-fill-end" offset="100%" />
      </linearGradient>
    </defs>
    {!compact && [100, 75, 50, 25, 0].map(score =>
      <path key={score} d={`M8 ${y(score)}H${end}`} className="rhythm-chart-grid" />)}
    {last > 0 && <polygon points={`8,${floor} ${points(current)} ${x(last)},${floor}`} fill={`url(#${fill})`} />}
    {previous.hasHistory && <polyline points={points(previous)} className="rhythm-chart-previous" />}
    <polyline points={points(current)} className="rhythm-chart-current" />
    {!compact && <path d={`M${x(last)} ${y(current.score)}h.01`} className="rhythm-chart-end" />}
  </svg>
  if (import.meta.env.VITE_LOAM_FLUTTER_WEB !== '1') return fallback
  return <FlutterChart plot={{
    current: current.values,
    previous: previous.hasHistory ? previous.values : [],
    days,
    compact,
  }}>{fallback}</FlutterChart>
}

export function MonthlyRhythm({ comparison }: { comparison: Comparison }) {
  const { current, previous } = comparison
  const previousAtThisPoint = previous.values[Math.min(current.values.length - 1, previous.length)]
  const [selectedDay, setSelectedDay] = useState<number>()
  const days = previous.hasHistory ? Math.max(current.length, previous.length) : current.length
  const day = Math.min(days, selectedDay ?? Math.max(1, current.values.length - 1))
  const scores = [
    day > current.length ? '' : `${current.name} ${current.values[day] === undefined ? 'upcoming' : current.values[day] + '/100'}`,
    previous.hasHistory && previous.values[day] !== undefined ? `${previous.name} ${previous.values[day]}/100` : '',
  ].filter(Boolean)
  const daySummary = `Day ${day} · ${scores.join(' · ')}`
  const select = (value: number) => setSelectedDay(Math.max(1, Math.min(days, value)))
  return <section className="loam-tile monthly-rhythm" aria-label="Monthly performance">
    <h2>Monthly performance</h2>
    <div className="monthly-rhythm-legend">
      <span data-series="current"><i aria-hidden="true" />{current.name} <strong>{current.score}/100</strong></span>
      {previous.hasHistory && <span data-series="previous"><i aria-hidden="true" />{previous.name} <strong>{previous.score}/100</strong></span>}
    </div>
    <div className="monthly-rhythm-plot">
      <div className="monthly-rhythm-scale" aria-hidden="true"><span>100</span><span>50</span><span>0</span></div>
      <div className="monthly-rhythm-plot-body" role="slider" tabIndex={0} aria-label="Monthly score by day"
        aria-valuemin={1} aria-valuemax={days} aria-valuenow={day} aria-valuetext={daySummary}
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect()
          select(Math.round((event.clientX - bounds.left - 8) / Math.max(1, bounds.width - 16) * days))
        }}
        onKeyDown={(event) => {
          const keys: Partial<Record<string, number>> = { ArrowRight: day + 1, ArrowUp: day + 1, ArrowLeft: day - 1, ArrowDown: day - 1, Home: 1, End: days }
          const next = keys[event.key]
          if (next === undefined) return
          event.preventDefault()
          select(next)
        }}>
        <MonthlyChart comparison={comparison} />
        {selectedDay !== undefined && <span className="monthly-rhythm-cursor" aria-hidden="true"
          style={{ left: `calc(${day / days * 100}% + ${8 - day / days * 16}px)` }} />}
      </div>
    </div>
    <div className="monthly-rhythm-axis"><span>Day 1</span><span>Day 15</span><span>Month end</span></div>
    <small className="monthly-rhythm-inspect">{selectedDay === undefined ? 'Tap the chart to see a daily score.' : daySummary}</small>
    <small className="loam-muted">{!previous.hasHistory ? 'Your comparison starts next month.'
      : current.score === previousAtThisPoint ? 'On pace with last month'
      : current.score > previousAtThisPoint ? 'Ahead of last month’s pace' : 'Behind last month’s pace'}</small>
    <details>
      <summary>How the score works</summary>
      <p>Weekly publishing goals earn up to 75 points. Idea work earns up to 25 points through consistent activity across the month. Each idea can count once per day, and working on several ideas in one day counts as one active day. Opening an idea, pinning it, or changing its schedule earns no points. Goal changes apply to this score starting next week.</p>
    </details>
  </section>
}
