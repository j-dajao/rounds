export type CardFormat = 'term-def' | 'cloze'
export type CardStatus = 'active' | 'pending'

export interface Subject {
  id: string
  name: string
  icon: string
  accent: 'gray' | 'amber' | 'tan' | 'rose' | 'teal' | 'red'
  archived?: boolean
}

export interface Card {
  id: string
  subjectId: string
  topic: string
  format: CardFormat
  term: string
  definition: string
  clozeSentence: string
  sourceNote?: string
  status: CardStatus
  box: number // 1-5, Leitner box
  dueAt: number // epoch ms
  correctCount: number
  missedCount: number
  lastResult?: 'correct' | 'missed'
}

export interface SessionRecord {
  id: string
  subjectId: string
  mode: 'rotation' | 'race' | 'pomodoro'
  cardsSeen: number
  correct: number
  accuracy: number
  durationMs: number
  finishedAt: number
  topicsCompleted?: number
}

export interface IntakeLesson {
  index: number
  title: string
  pageStart: number
  pageEnd: number
  included: boolean
  terms: IntakeTerm[]
}

export interface IntakeTerm {
  id: string
  term: string
  definition: string
  clozeSentence: string
  sourcePage: number
  decision: 'pending' | 'accepted' | 'skipped'
  format: CardFormat
}

// 0 = Sunday ... 6 = Saturday
export interface ScheduleEntry {
  id: string
  subjectId: string
  dayOfWeek: number
}

export interface ExamEntry {
  id: string
  subjectId: string
  date: string // YYYY-MM-DD
  label?: string
}
