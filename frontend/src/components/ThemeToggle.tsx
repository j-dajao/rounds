import { useEffect, useState } from 'react'
import { db } from '../lib/storage'

export function ThemeToggle() {
  const [theme, setTheme] = useState<'light' | 'dark'>(db.getTheme())

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    db.setTheme(theme)
  }, [theme])

  return (
    <button
      onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
      className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm"
      style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink)' }}
    >
      <span>{theme === 'light' ? '☀️' : '🌙'}</span>
      {theme === 'light' ? 'Light' : 'Dark'}
    </button>
  )
}
