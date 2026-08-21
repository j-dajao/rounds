export function SegmentedProgressBar({
  segments,
}: {
  segments: { value: number; color: string }[]
}) {
  const total = segments.reduce((s, seg) => s + seg.value, 0) || 1
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--color-border)' }}>
      {segments.map((seg, i) =>
        seg.value > 0 ? (
          <div key={i} style={{ width: `${(seg.value / total) * 100}%`, background: seg.color }} />
        ) : null
      )}
    </div>
  )
}

export function DotRow({
  items,
}: {
  items: { state: 'correct' | 'missed' | 'upcoming' | 'current' }[]
}) {
  const color = (s: string) =>
    s === 'correct'
      ? 'var(--color-green)'
      : s === 'missed'
        ? 'var(--color-amber)'
        : s === 'current'
          ? 'var(--color-amber)'
          : 'transparent'

  return (
    <div className="flex items-center gap-1.5 flex-wrap justify-center">
      {items.map((it, i) => (
        <span
          key={i}
          className="h-2 w-2 rounded-full border"
          style={{
            background: color(it.state),
            borderColor: it.state === 'upcoming' ? 'var(--color-border)' : color(it.state),
          }}
        />
      ))}
    </div>
  )
}
