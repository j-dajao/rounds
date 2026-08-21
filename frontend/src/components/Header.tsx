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
    <header
      className="flex flex-wrap items-center justify-between gap-y-2 px-4 sm:px-8 py-3 sm:py-4 border-b"
      style={{ borderColor: 'var(--color-border)' }}
    >
      <div className="flex items-center gap-2 sm:gap-4 min-w-0">
        <Link to="/" className="flex items-center gap-2 font-display text-lg shrink-0">
          <PulseLogo />
          rounds
        </Link>
        {breadcrumb && (
          <nav className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0 overflow-hidden" style={{ color: 'var(--color-muted)' }}>
            {breadcrumb.map((b, i) => (
              <span key={i} className="flex items-center gap-1.5 truncate">
                {i > 0 && <span>/</span>}
                {b.to ? (
                  <Link to={b.to} className="hover:underline truncate" style={{ color: 'var(--color-muted)' }}>
                    {b.label}
                  </Link>
                ) : (
                  <span className="truncate" style={{ color: 'var(--color-ink)' }}>
                    {b.label}
                  </span>
                )}
              </span>
            ))}
          </nav>
        )}
      </div>
      {center && <div className="order-3 w-full flex justify-center sm:order-none sm:w-auto">{center}</div>}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <AccountControl />
        <ThemeToggle />
      </div>
    </header>
  )
}
