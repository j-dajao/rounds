import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore'
import { db as firestore } from './firebase'
import type { Card, ExamEntry, ScheduleEntry, SessionRecord, Subject } from './types'

// Only ever called from branches gated on `currentUid`, which is only ever
// set once Firebase Auth has actually succeeded — so firestore is guaranteed
// non-null here even though its static type is nullable (Firebase is optional).
function fsDb() {
  if (!firestore) throw new Error('Firestore is not configured')
  return firestore
}

const KEYS = {
  subjects: 'rounds.subjects',
  cards: 'rounds.cards',
  sessions: 'rounds.sessions',
  theme: 'rounds.theme',
  profileName: 'rounds.profileName',
  schedule: 'rounds.schedule',
  exams: 'rounds.exams',
}

function read<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function write<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value))
}

// --- Firestore sync layer (used only when signed in) ---
// Reads stay synchronous against these module-level caches, which are kept
// current both optimistically (on every local write) and by onSnapshot as
// the eventual-consistency backstop. Guest mode never touches any of this.

let currentUid: string | null = null
let fsSubjects: Subject[] = []
let fsCards: Card[] = []
let fsSessions: SessionRecord[] = []
let fsProfileName: string | null = null
let fsSchedule: ScheduleEntry[] = []
let fsExams: ExamEntry[] = []
let subjectsReady = false
let cardsReady = false
let sessionsReady = false
let profileReady = false
let scheduleReady = false
let examsReady = false
let unsubscribers: (() => void)[] = []

export function isSyncReady(): boolean {
  return (
    !currentUid ||
    (subjectsReady && cardsReady && sessionsReady && profileReady && scheduleReady && examsReady)
  )
}
const listeners = new Set<() => void>()

export function onStoreChange(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

function notify() {
  listeners.forEach((cb) => cb())
}

export function setSyncUser(uid: string | null) {
  unsubscribers.forEach((u) => u())
  unsubscribers = []
  currentUid = uid
  fsSubjects = []
  fsCards = []
  fsSessions = []
  fsProfileName = null
  fsSchedule = []
  fsExams = []
  subjectsReady = false
  cardsReady = false
  sessionsReady = false
  profileReady = false
  scheduleReady = false
  examsReady = false

  if (!uid) {
    notify()
    return
  }

  const store = fsDb()
  const subjectsCol = collection(store, 'users', uid, 'subjects')
  const cardsCol = collection(store, 'users', uid, 'cards')
  const sessionsCol = collection(store, 'users', uid, 'sessions')
  const scheduleCol = collection(store, 'users', uid, 'schedule')
  const examsCol = collection(store, 'users', uid, 'exams')
  const profileDoc = doc(store, 'users', uid)

  unsubscribers.push(
    onSnapshot(profileDoc, (snap) => {
      fsProfileName = (snap.data()?.displayName as string | undefined) ?? null
      profileReady = true
      notify()
    })
  )
  unsubscribers.push(
    onSnapshot(subjectsCol, (snap) => {
      fsSubjects = snap.docs.map((d) => d.data() as Subject)
      subjectsReady = true
      notify()
    })
  )
  unsubscribers.push(
    onSnapshot(cardsCol, (snap) => {
      fsCards = snap.docs.map((d) => d.data() as Card)
      cardsReady = true
      notify()
    })
  )
  unsubscribers.push(
    onSnapshot(sessionsCol, (snap) => {
      fsSessions = snap.docs.map((d) => d.data() as SessionRecord)
      sessionsReady = true
      notify()
    })
  )
  unsubscribers.push(
    onSnapshot(scheduleCol, (snap) => {
      fsSchedule = snap.docs.map((d) => d.data() as ScheduleEntry)
      scheduleReady = true
      notify()
    })
  )
  unsubscribers.push(
    onSnapshot(examsCol, (snap) => {
      fsExams = snap.docs.map((d) => d.data() as ExamEntry)
      examsReady = true
      notify()
    })
  )
}

export const db = {
  getSubjects(): Subject[] {
    return currentUid ? fsSubjects : read<Subject[]>(KEYS.subjects, [])
  },
  saveSubjects(subjects: Subject[]) {
    write(KEYS.subjects, subjects)
  },
  addSubject(subject: Subject) {
    if (currentUid) {
      fsSubjects = [...fsSubjects, subject]
      notify()
      setDoc(doc(fsDb(), 'users', currentUid, 'subjects', subject.id), subject)
      return
    }
    const subjects = db.getSubjects()
    subjects.push(subject)
    db.saveSubjects(subjects)
  },
  updateSubject(id: string, patch: Partial<Subject>) {
    if (currentUid) {
      fsSubjects = fsSubjects.map((s) => (s.id === id ? { ...s, ...patch } : s))
      notify()
      updateDoc(doc(fsDb(), 'users', currentUid, 'subjects', id), patch)
      return
    }
    const subjects = db.getSubjects()
    const idx = subjects.findIndex((s) => s.id === id)
    if (idx === -1) return
    subjects[idx] = { ...subjects[idx], ...patch }
    db.saveSubjects(subjects)
  },
  deleteSubject(id: string) {
    if (currentUid) {
      const uid = currentUid
      const cascaded = fsCards.filter((c) => c.subjectId === id)
      fsSubjects = fsSubjects.filter((s) => s.id !== id)
      fsCards = fsCards.filter((c) => c.subjectId !== id)
      notify()
      const store = fsDb()
      const batch = writeBatch(store)
      batch.delete(doc(store, 'users', uid, 'subjects', id))
      for (const c of cascaded) batch.delete(doc(store, 'users', uid, 'cards', c.id))
      batch.commit()
      return
    }
    db.saveSubjects(db.getSubjects().filter((s) => s.id !== id))
    db.saveCards(db.getCards().filter((c) => c.subjectId !== id))
  },

  getCards(): Card[] {
    return currentUid ? fsCards : read<Card[]>(KEYS.cards, [])
  },
  saveCards(cards: Card[]) {
    write(KEYS.cards, cards)
  },
  addCards(newCards: Card[]) {
    if (currentUid) {
      const uid = currentUid
      fsCards = [...fsCards, ...newCards]
      notify()
      const store = fsDb()
      const batch = writeBatch(store)
      for (const c of newCards) batch.set(doc(store, 'users', uid, 'cards', c.id), c)
      batch.commit()
      return
    }
    const cards = db.getCards()
    db.saveCards([...cards, ...newCards])
  },
  updateCard(id: string, patch: Partial<Card>) {
    if (currentUid) {
      fsCards = fsCards.map((c) => (c.id === id ? { ...c, ...patch } : c))
      notify()
      updateDoc(doc(fsDb(), 'users', currentUid, 'cards', id), patch)
      return
    }
    const cards = db.getCards()
    const idx = cards.findIndex((c) => c.id === id)
    if (idx === -1) return
    cards[idx] = { ...cards[idx], ...patch }
    db.saveCards(cards)
  },
  deleteCard(id: string) {
    if (currentUid) {
      fsCards = fsCards.filter((c) => c.id !== id)
      notify()
      deleteDoc(doc(fsDb(), 'users', currentUid, 'cards', id))
      return
    }
    db.saveCards(db.getCards().filter((c) => c.id !== id))
  },
  cardsForSubject(subjectId: string): Card[] {
    return db.getCards().filter((c) => c.subjectId === subjectId && c.status === 'active')
  },
  deleteCardsByTopic(subjectId: string, topic: string) {
    const targets = db.cardsForSubject(subjectId).filter((c) => c.topic === topic)
    if (currentUid) {
      const ids = new Set(targets.map((c) => c.id))
      fsCards = fsCards.filter((c) => !ids.has(c.id))
      notify()
      const store = fsDb()
      const batch = writeBatch(store)
      for (const c of targets) batch.delete(doc(store, 'users', currentUid, 'cards', c.id))
      batch.commit()
      return
    }
    const ids = new Set(targets.map((c) => c.id))
    db.saveCards(db.getCards().filter((c) => !ids.has(c.id)))
  },

  getSessions(): SessionRecord[] {
    return currentUid ? fsSessions : read<SessionRecord[]>(KEYS.sessions, [])
  },
  addSession(session: SessionRecord) {
    if (currentUid) {
      fsSessions = [...fsSessions, session]
      notify()
      setDoc(doc(fsDb(), 'users', currentUid, 'sessions', session.id), session)
      return
    }
    const sessions = db.getSessions()
    sessions.push(session)
    write(KEYS.sessions, sessions)
  },

  getTheme(): 'light' | 'dark' {
    return read<'light' | 'dark'>(KEYS.theme, 'light')
  },
  setTheme(theme: 'light' | 'dark') {
    write(KEYS.theme, theme)
  },

  getProfileName(): string | null {
    return currentUid ? fsProfileName : localStorage.getItem(KEYS.profileName)
  },
  setProfileName(name: string) {
    if (currentUid) {
      fsProfileName = name
      notify()
      setDoc(doc(fsDb(), 'users', currentUid), { displayName: name }, { merge: true })
      return
    }
    localStorage.setItem(KEYS.profileName, name)
    notify()
  },

  getSchedule(): ScheduleEntry[] {
    return currentUid ? fsSchedule : read<ScheduleEntry[]>(KEYS.schedule, [])
  },
  addScheduleEntry(entry: ScheduleEntry) {
    if (currentUid) {
      fsSchedule = [...fsSchedule, entry]
      notify()
      setDoc(doc(fsDb(), 'users', currentUid, 'schedule', entry.id), entry)
      return
    }
    write(KEYS.schedule, [...db.getSchedule(), entry])
    notify()
  },
  deleteScheduleEntry(id: string) {
    if (currentUid) {
      fsSchedule = fsSchedule.filter((s) => s.id !== id)
      notify()
      deleteDoc(doc(fsDb(), 'users', currentUid, 'schedule', id))
      return
    }
    write(KEYS.schedule, db.getSchedule().filter((s) => s.id !== id))
    notify()
  },

  getExams(): ExamEntry[] {
    return currentUid ? fsExams : read<ExamEntry[]>(KEYS.exams, [])
  },
  addExam(entry: ExamEntry) {
    if (currentUid) {
      fsExams = [...fsExams, entry]
      notify()
      setDoc(doc(fsDb(), 'users', currentUid, 'exams', entry.id), entry)
      return
    }
    write(KEYS.exams, [...db.getExams(), entry])
    notify()
  },
  deleteExam(id: string) {
    if (currentUid) {
      fsExams = fsExams.filter((e) => e.id !== id)
      notify()
      deleteDoc(doc(fsDb(), 'users', currentUid, 'exams', id))
      return
    }
    write(KEYS.exams, db.getExams().filter((e) => e.id !== id))
    notify()
  },
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`
}
