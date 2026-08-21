import { useEffect, useRef, useState } from 'react'
import { isSyncReady, onStoreChange } from './storage'

// Forces the calling page to re-render when Firestore pushes new data
// (cross-tab changes, or the server confirming an optimistic write).
// No-op for guests, since localStorage reads are already always-fresh.
export function useLiveData() {
  const [, setTick] = useState(0)
  useEffect(() => onStoreChange(() => setTick((t) => t + 1)), [])
}

// True for guests immediately; for signed-in users, true only once the
// first Firestore snapshot has arrived for every collection.
export function useSyncReady(): boolean {
  const [ready, setReady] = useState(isSyncReady())
  useEffect(() => onStoreChange(() => setReady(isSyncReady())), [])
  return ready
}

// Builds a value once — but only once sync is ready, and rebuilds if it
// wasn't ready yet at the first attempt. Use for anything (like a shuffled
// study queue) that must be captured once per page visit, not on every
// Firestore push, while still not missing the logged-in user's real data.
export function useReadyOnce<T>(build: () => T): T | null {
  const ready = useSyncReady()
  const captured = useRef<T | null>(null)
  const capturedWhenReady = useRef(false)
  if (ready && !capturedWhenReady.current) {
    captured.current = build()
    capturedWhenReady.current = true
  }
  return captured.current
}
