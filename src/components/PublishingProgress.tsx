export function PublishingProgress({ count, goal, label }: { count: number; goal: number; label: string }) {
  const fraction = Math.min(1, count / goal)
  return <span className="loam-progress" role="progressbar" aria-label={label}
    aria-valuenow={Math.min(count, goal)} aria-valuemin={0} aria-valuemax={goal} aria-valuetext={count + ' of ' + goal + ' published'}>
    <span style={{ transform: 'scaleX(' + fraction + ')' }} />
  </span>
}
