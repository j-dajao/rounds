import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { auth, firebaseConfigured } from './firebase'
import { setSyncUser } from './storage'
import { isAllowedEmail } from './allowlist'

interface AuthState {
  user: User | null
  loading: boolean
  isGuest: boolean
  firebaseConfigured: boolean
  rejectedEmail: string | null
  signInWithGoogle: () => Promise<void>
  signOutUser: () => Promise<void>
  dismissRejection: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(firebaseConfigured)
  const [rejectedEmail, setRejectedEmail] = useState<string | null>(null)

  useEffect(() => {
    if (!auth) return
    const authInstance = auth
    const unsub = onAuthStateChanged(authInstance, (u) => {
      if (u && !isAllowedEmail(u.email)) {
        setRejectedEmail(u.email)
        signOut(authInstance)
        return
      }
      setUser(u)
      setLoading(false)
      setSyncUser(u ? u.uid : null)
    })
    return unsub
  }, [])

  async function signInWithGoogle() {
    if (!auth) {
      console.warn('Sign-in unavailable: Firebase is not configured yet.')
      return
    }
    setRejectedEmail(null)
    await signInWithPopup(auth, new GoogleAuthProvider())
  }

  async function signOutUser() {
    if (!auth) return
    await signOut(auth)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isGuest: !user,
        firebaseConfigured,
        rejectedEmail,
        signInWithGoogle,
        signOutUser,
        dismissRejection: () => setRejectedEmail(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
