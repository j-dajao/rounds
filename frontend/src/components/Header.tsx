import { Link } from 'react-router-dom'
import { PulseLogo } from './PulseLogo'
import { ThemeToggle } from './ThemeToggle'
import { AccountControl } from './AccountControl'

export function Header({
  breadcrumb,
  center,
}: {
  breadcrumb?: { label: string; to?: string }[]
  center?: React.ReactNode
}) {
  return (
    <header className="flex items-center justify-between px-8 py-4 border-b" style={{ borderColor: 'var(--color-border)' }}>
      <div className="flex items-center gap-4">
        <Link to="/" className="flex items-center gap-2 font-display text-lg">
          <PulseLogo />
          rounds
        </Link>
        {breadcrumb && (
          <nav className="flex items-center gap-1.5 text-sm" style={{ color: 'var(--color-muted)' }}>
            {breadcrumb.map((b, i) => (
              <span key={i} className="flex items-center gap-1.5">
                {i > 0 && <span>/</span>}
                {b.to ? (
                  <Link to={b.to} className="hover:underline" style={{ color: 'var(--color-muted)' }}>
                    {b.label}
                  </Link>
                ) : (
                  <span style={{ color: 'var(--color-ink)' }}>{b.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
      </div>
      {center}
      <div className="flex items-center gap-3">
        <AccountControl />
        <ThemeToggle />
      </div>
    </header>
  )
}
