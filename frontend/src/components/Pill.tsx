import type { Subject } from '../lib/types'

const ACCENT_STYLES: Record<Subject['accent'], { bg: string; text: string }> = {
  gray: { bg: '#ededE6', text: '#5c5f57' },
  amber: { bg: 'var(--color-amber-bg)', text: 'var(--color-amber)' },
  tan: { bg: '#f3e9da', text: '#8a6a3f' },
  rose: { bg: 'var(--color-rose-bg)', text: 'var(--color-rose)' },
  teal: { bg: '#e1efe6', text: '#2f6e52' },
  red: { bg: '#f7e3e6', text: '#a4425a' },
}

export function SubjectPill({ subject }: { subject: Pick<Subject, 'name' | 'accent'> }) {
  const style = ACCENT_STYLES[subject.accent]
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-mono uppercase tracking-wide"
      style={{ background: style.bg, color: style.text }}
    >
      {subject.name}
    </span>
  )
}
