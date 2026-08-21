import { useState } from 'react'
import { db } from '../lib/storage'
import { useAuth } from '../lib/auth'
import { useLiveData, useSyncReady } from '../lib/useLiveData'
import { Button } from './Button'

export function NamePrompt() {
  useLiveData()
  const { loading } = useAuth()
  const ready = useSyncReady()
  const [name, setName] = useState('')

  if (loading || !ready) return null
  if (db.getProfileName()) return null

  function submit() {
    if (!name.trim()) return
    db.setProfileName(name.trim())
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" style={{ background: 'rgba(0,0,0,0.45)' }}>
      <div className="w-full max-w-sm rounded-2xl border p-6" style={{ background: 'var(--color-surface)', borderColor: 'var(--color-border)' }}>
        <div className="font-display text-xl mb-1">What should we call you?</div>
        <div className="text-sm mb-4" style={{ color: 'var(--color-muted)' }}>
          Shows up in your dashboard greeting.
        </div>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="Your name"
          className="w-full rounded-lg border px-3 py-2 mb-4"
          style={{ borderColor: 'var(--color-border)' }}
        />
        <Button className="w-full" onClick={submit} disabled={!name.trim()}>
          Continue
        </Button>
      </div>
    </div>
  )
}
