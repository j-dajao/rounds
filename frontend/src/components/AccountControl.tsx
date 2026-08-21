import { useState } from 'react'
import { useAuth } from '../lib/auth'

export function AccountControl() {
  const { user, loading, isGuest, firebaseConfigured, rejectedEmail, signInWithGoogle, signOutUser, dismissRejection } = useAuth()
  const [busy, setBusy] = useState(false)

  if (loading) return null

  if (isGuest) {
    return (
      <div className="relative">
        <button
          disabled={busy || !firebaseConfigured}
          onClick={async () => {
            setBusy(true)
            try {
              await signInWithGoogle()
            } finally {
              setBusy(false)
            }
          }}
          className="flex items-center gap-1.5 rounded-full border px-2.5 sm:px-3 py-1.5 text-sm shrink-0 disabled:opacity-50"
          style={{ borderColor: 'var(--color-border)', color: 'var(--color-ink)' }}
          title={firebaseConfigured ? "Guest progress isn't saved — sign in to keep it" : 'Sign-in coming soon'}
        >
          {busy ? 'Signing in…' : firebaseConfigured ? (
            <>
              <span className="sm:hidden">Sign in</span>
              <span className="hidden sm:inline">Sign in with Google</span>
            </>
          ) : (
            'Guest mode'
          )}
        </button>
        {rejectedEmail && (
          <div
            className="absolute right-0 top-full mt-2 w-56 sm:w-64 rounded-xl border p-3 text-xs z-10"
            style={{ background: 'var(--color-rose-bg)', borderColor: 'var(--color-rose-bg)', color: 'var(--color-rose)' }}
          >
            <div className="font-semibold mb-1">Account not approved</div>
            <div className="mb-2">
              {rejectedEmail} isn't on the approved list, so it was signed back out. You're in guest mode — everything still
              works, it just won't sync.
            </div>
            <button onClick={dismissRejection} className="font-semibold underline">
              Dismiss
            </button>
          </div>
        )}
      </div>
    )
  }

  return (
    <button
      onClick={signOutUser}
      className="flex items-center justify-center rounded-full border"
      style={{ borderColor: 'var(--color-border)', width: 32, height: 32 }}
      title={`Sign out${user?.displayName ? ` (${user.displayName})` : ''}`}
    >
      {user?.photoURL ? (
        <img src={user.photoURL} alt="" className="h-full w-full rounded-full" />
      ) : (
        <span className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>
          {(user?.displayName ?? '?').charAt(0).toUpperCase()}
        </span>
      )}
    </button>
  )
}
