import { FlutterChart } from './FlutterChart'
import type { monthlyRhythm } from '../lib/monthlyRhythm'

type Comparison = ReturnType<typeof monthlyRhythm>

export function MonthlyChart({ comparison, compact = false }: { comparison: Comparison; compact?: boolean }) {
  const { current, previous } = comparison
  const height = compact ? 44 : 132
  const width = 310
  function points(month: Comparison['current']) {
    return month.values.map((score, day) =>
      `${4 + day / Math.max(current.length, previous.length) * (width - 8)},${height - 4 - score / 100 * (height - 8)}`).join(' ')
  }
  const fallback = <svg className="rhythm-chart" viewBox={`0 0 ${width} ${height}`} aria-hidden="true" preserveAspectRatio="none">
    {!compact && [4, height / 2, height - 4].map(y =>
      <path key={y} d={`M4 ${y}H${width - 4}`} className="rhythm-chart-grid" />)}
    {previous.hasHistory && <polyline points={points(previous)} className="rhythm-chart-previous" />}
    <polyline points={points(current)} className="rhythm-chart-current" />
  </svg>
  if (import.meta.env.VITE_LOAM_FLUTTER_WEB !== '1') return fallback
  return <FlutterChart plot={{
    current: current.values,
    previous: previous.hasHistory ? previous.values : [],
    days: Math.max(current.length, previous.length),
    compact,
  }}>{fallback}</FlutterChart>
}

export function MonthlyRhythm({ comparison }: { comparison: Comparison }) {
  const { current, previous } = comparison
  const previousAtThisPoint = previous.values[Math.min(current.values.length - 1, previous.length)]
  return <section className="loam-tile monthly-rhythm" aria-label="Monthly performance">
    <h2>Monthly performance</h2>
    <div className="monthly-rhythm-legend">
      <strong>{current.name} · {current.score}/100</strong>
      {previous.hasHistory && <span>{previous.name} · {previous.score}/100</span>}
    </div>
    <MonthlyChart comparison={comparison} />
    <div className="monthly-rhythm-axis"><span>Day 1</span><span>Day 15</span><span>Month end</span></div>
    <small className="loam-muted">{!previous.hasHistory ? 'Your comparison starts next month.'
      : current.score === previousAtThisPoint ? 'On pace with last month'
      : current.score > previousAtThisPoint ? 'Ahead of last month’s pace' : 'Behind last month’s pace'}</small>
    <details>
      <summary>How the score works</summary>
      <p>Weekly posting goals earn up to 75 points. Idea work earns up to 25 points through consistent activity across the month. Each idea can count once per day, and working on several ideas in one day counts as one active day. Opening an idea, pinning it, or changing its schedule earns no points. Goal changes apply to this score starting next week.</p>
    </details>
  </section>
}
