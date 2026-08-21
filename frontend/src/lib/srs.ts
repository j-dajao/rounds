import type { Card } from './types'

// Simple Leitner system: 5 boxes, growing review intervals, no daily card cap.
const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30]
const DAY_MS = 24 * 60 * 60 * 1000

export function isDue(card: Card, now = Date.now()): boolean {
  return card.dueAt <= now
}

export function applyResult(card: Card, wasCorrect: boolean): Pick<Card, 'box' | 'dueAt' | 'correctCount' | 'missedCount' | 'lastResult'> {
  const nextBox = wasCorrect ? Math.min(card.box + 1, 5) : 1
  const intervalDays = BOX_INTERVAL_DAYS[nextBox]
  return {
    box: nextBox,
    dueAt: Date.now() + intervalDays * DAY_MS,
    correctCount: card.correctCount + (wasCorrect ? 1 : 0),
    missedCount: card.missedCount + (wasCorrect ? 0 : 1),
    lastResult: wasCorrect ? 'correct' : 'missed',
  }
}

export function masteryBreakdown(cards: Card[]) {
  let fresh = 0
  let learning = 0
  let mastered = 0
  for (const c of cards) {
    if (c.correctCount === 0 && c.missedCount === 0) fresh++
    else if (c.box >= 4) mastered++
    else learning++
  }
  return { fresh, learning, mastered, total: cards.length }
}

export function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

export function checkAnswer(userAnswer: string, correctAnswer: string): boolean {
  return normalizeAnswer(userAnswer) === normalizeAnswer(correctAnswer)
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Blanks every whole-word occurrence of the term inside the given text, so a
// definition that happens to restate the term (very common in PDF-extracted
// sentences, e.g. "Nucleus is the control center...") doesn't just hand the
// answer back inside the question.
export function maskTerm(text: string, term: string): string {
  if (!text || !term) return text
  const re = new RegExp(`\\b${escapeRegex(term)}\\b`, 'gi')
  return text.replace(re, '____')
}

export function promptFor(card: Card): { question: string; answer: string } {
  if (card.format === 'cloze' && card.clozeSentence) {
    return { question: card.clozeSentence, answer: card.term }
  }
  return { question: maskTerm(card.definition, card.term), answer: card.term }
}
