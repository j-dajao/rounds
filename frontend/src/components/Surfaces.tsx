import type { HTMLAttributes } from 'react'

export function Card({ className = '', style, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={`rounded-2xl border p-6 ${className}`}
      style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)', ...style }}
    />
  )
}

export function Panel({ className = '', style, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={`rounded-2xl p-6 text-white ${className}`}
      style={{ background: 'var(--color-panel)', ...style }}
    />
  )
}

export function Eyebrow({ className = '', ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      {...props}
      className={`text-[11px] uppercase tracking-[0.08em] ${className}`}
      style={{ color: 'var(--color-muted)', ...props.style }}
    />
  )
}
