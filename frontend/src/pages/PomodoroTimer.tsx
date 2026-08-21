import { useEffect, useRef, useState } from 'react'
import { Header } from '../components/Header'
import { Card } from '../components/Surfaces'
import { Button } from '../components/Button'
import { db, uid } from '../lib/storage'
import { useLiveData } from '../lib/useLiveData'
import { applyResult, checkAnswer, isDue, promptFor } from '../lib/srs'
import type { Card as CardT } from '../lib/types'

type Phase = 'setup' | 'prep' | 'study' | 'break'

const DURATIONS: Record<Exclude<Phase, 'setup'>, number> = {
  prep: 5 * 60,
  study: 30 * 60,
  break: 5 * 60,
}

const LABELS: Record<Exclude<Phase, 'setup'>, string> = {
  prep: 'Prep',
  study: 'Study block',
  break: 'Short break',
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function PomodoroTimer() {
  useLiveData()
  const subjects = db.getSubjects().filter((s) => !s.archived)
  const [phase, setPhase] = useState<Phase>('setup')
  const [remaining, setRemaining] = useState(DURATIONS.prep)
  const [running, setRunning] = useState(false)
  const [rounds, setRounds] = useState(0)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const audioCtxRef = useRef<AudioContext | null>(null)

  const [studyQueue, setStudyQueue] = useState<CardT[]>([])
  const [studyIndex, setStudyIndex] = useState(0)
  const [typedValue, setTypedValue] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [wasCorrect, setWasCorrect] = useState(false)
  const [studyResults, setStudyResults] = useState<{ subjectId: string; topic: string; correct: boolean }[]>([])
  const [isReview, setIsReview] = useState(false)
  const studyStartRef = useRef(Date.now())
  const [lastSummary, setLastSummary] = useState<{ answered: number; correct: number; modules: number } | null>(null)

  function playChime() {
    try {
      const ctx = audioCtxRef.current ?? new AudioContext()
      audioCtxRef.current = ctx
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.frequency.value = 660
      osc.connect(gain)
      gain.connect(ctx.destination)
      gain.gain.setValueAtTime(0.15, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
      osc.start()
      osc.stop(ctx.currentTime + 0.6)
    } catch {
      // ignore if audio unavailable
    }
  }

  function buildStudyQueue() {
    const due = selectedIds.flatMap((id) => db.cardsForSubject(id).filter((c) => isDue(c)))
    const usingReview = due.length === 0
    const cards = usingReview ? selectedIds.flatMap((id) => db.cardsForSubject(id)) : due
    setIsReview(usingReview)
    setStudyQueue(shuffle(cards))
    setStudyIndex(0)
    setStudyResults([])
    studyStartRef.current = Date.now()
    setRevealed(false)
    setTypedValue('')
  }

  function saveStudyPhaseResults() {
    if (studyResults.length === 0) return
    const bySubject = new Map<string, { correct: number; total: number; topics: Map<string, { total: number; done: number }> }>()
    for (const r of studyResults) {
      const entry = bySubject.get(r.subjectId) ?? { correct: 0, total: 0, topics: new Map() }
      entry.total++
      if (r.correct) entry.correct++
      const t = entry.topics.get(r.topic) ?? { total: 0, done: 0 }
      t.total++
      t.done++
      entry.topics.set(r.topic, t)
      bySubject.set(r.subjectId, entry)
    }
    const durationMs = Date.now() - studyStartRef.current
    let totalModules = 0
    for (const [subjectId, entry] of bySubject) {
      totalModules += entry.topics.size
      db.addSession({
        id: uid('pomodoro'),
        subjectId,
        mode: 'pomodoro',
        cardsSeen: entry.total,
        correct: entry.correct,
        accuracy: (entry.correct / entry.total) * 100,
        durationMs,
        finishedAt: Date.now(),
        topicsCompleted: entry.topics.size,
      })
    }
    setLastSummary({
      answered: studyResults.length,
      correct: studyResults.filter((r) => r.correct).length,
      modules: totalModules,
    })
  }

  function advancePhase(from: Phase) {
    if (from === 'study') saveStudyPhaseResults()
    const next: Phase = from === 'prep' ? 'study' : from === 'study' ? 'break' : 'prep'
    if (from === 'break') setRounds((n) => n + 1)
    if (next === 'study') buildStudyQueue()
    setPhase(next)
    setRemaining(DURATIONS[next])
  }

  useEffect(() => {
    if (!running || phase === 'setup') return
    const id = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          playChime()
          advancePhase(phase)
          return 0
        }
        return r - 1
      })
    }, 1000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, phase, studyResults, selectedIds])

  function begin() {
    if (selectedIds.length === 0) return
    setPhase('prep')
    setRemaining(DURATIONS.prep)
    setRunning(true)
    setLastSummary(null)
  }

  function skip() {
    setRunning(true)
    advancePhase(phase)
  }

  function reset() {
    setRunning(false)
    setPhase('setup')
    setLastSummary(null)
  }

  function toggleSubject(id: string) {
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  }

  const current = studyQueue[studyIndex]
  const studyFinished = phase === 'study' && studyIndex >= studyQueue.length

  function submit() {
    if (!current) return
    const correct = checkAnswer(typedValue, promptFor(current).answer)
    setWasCorrect(correct)
    setRevealed(true)
    setStudyResults((r) => [...r, { subjectId: current.subjectId, topic: current.topic, correct }])
    db.updateCard(current.id, applyResult(current, correct))
  }

  function next() {
    setStudyIndex((i) => i + 1)
    setRevealed(false)
    setTypedValue('')
  }

  if (phase === 'setup') {
    return (
      <div className="min-h-screen">
        <Header breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: 'Pomodoro' }]} />
        <div className="mx-auto max-w-lg px-8 py-16">
          <h1 className="font-display text-2xl mb-1">Pomodoro block</h1>
          <p className="text-sm mb-6" style={{ color: 'var(--color-muted)' }}>
            30m study · 5m short break · 5m prep. Pick which subjects to study during the study phase.
          </p>

          {lastSummary && (
            <Card className="mb-4" style={{ background: 'var(--color-amber-bg)', borderColor: 'var(--color-amber-bg)' }}>
              <div className="text-sm font-semibold">Last block: {lastSummary.correct}/{lastSummary.answered} correct, {lastSummary.modules} module(s) finished</div>
            </Card>
          )}

          <div className="space-y-2 mb-6">
            {subjects.map((s) => {
              const dueCount = db.cardsForSubject(s.id).filter((c) => isDue(c)).length
              return (
                <label
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border px-4 py-3 cursor-pointer"
                  style={{ borderColor: selectedIds.includes(s.id) ? 'var(--color-green)' : 'var(--color-border)' }}
                >
                  <span className="flex items-center gap-3">
                    <input type="checkbox" checked={selectedIds.includes(s.id)} onChange={() => toggleSubject(s.id)} />
                    <span>
                      {s.icon} {s.name}
                    </span>
                  </span>
                  <span className="text-xs font-mono" style={{ color: 'var(--color-muted)' }}>
                    {dueCount} due
                  </span>
                </label>
              )
            })}
            {subjects.length === 0 && (
              <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                Add a subject first from the dashboard.
              </div>
            )}
          </div>

          <Button className="w-full" disabled={selectedIds.length === 0} onClick={begin}>
            Begin block
          </Button>
        </div>
      </div>
    )
  }

  const total = DURATIONS[phase]
  const pct = ((total - remaining) / total) * 100
  const mm = Math.floor(remaining / 60)
  const ss = remaining % 60

  return (
    <div className="min-h-screen">
      <Header breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: 'Pomodoro' }]} />
      <div className="mx-auto max-w-xl px-8 py-10">
        <Card className="text-center mb-6">
          <div className="text-[11px] uppercase tracking-[0.08em] mb-2" style={{ color: 'var(--color-muted)' }}>
            {phase === 'study' && isReview ? 'Review (nothing due)' : LABELS[phase]} · round {rounds + 1}
          </div>
          <div className="font-mono text-5xl mb-4" style={{ color: 'var(--color-green)' }}>
            {mm}:{ss.toString().padStart(2, '0')}
          </div>
          <div className="h-2 w-full rounded-full overflow-hidden mb-4" style={{ background: 'var(--color-border)' }}>
            <div className="h-2" style={{ width: `${pct}%`, background: 'var(--color-green)' }} />
          </div>
          <div className="flex gap-3 justify-center mb-2">
            <Button onClick={() => setRunning((r) => !r)} className="flex-1">
              {running ? 'Pause' : 'Start'}
            </Button>
            <Button variant="secondary" onClick={skip} className="flex-1">
              Skip phase
            </Button>
          </div>
          <button onClick={reset} className="text-xs" style={{ color: 'var(--color-muted)' }}>
            End block
          </button>
        </Card>

        {phase === 'break' && (
          <div className="text-center text-sm" style={{ color: 'var(--color-muted)' }}>
            Take a break — studying resumes automatically next round.
            {lastSummary && (
              <div className="font-mono mt-2" style={{ color: 'var(--color-green)' }}>
                Last round: {lastSummary.correct}/{lastSummary.answered} correct · {lastSummary.modules} module(s) finished
              </div>
            )}
          </div>
        )}

        {phase === 'prep' && (
          <div className="text-center text-sm" style={{ color: 'var(--color-muted)' }}>
            Get set up — studying begins automatically when prep ends.
          </div>
        )}

        {phase === 'study' &&
          (studyFinished || !current ? (
            <div className="text-center text-sm" style={{ color: 'var(--color-muted)' }}>
              {studyQueue.length === 0
                ? 'No cards in the selected subjects yet.'
                : `All ${studyQueue.length} ${isReview ? 'review' : 'due'} cards cleared — nice. Keep the timer running or skip to break.`}
            </div>
          ) : (
            <Card className="text-center">
              <div className="text-[11px] uppercase tracking-[0.08em] mb-3" style={{ color: 'var(--color-muted)' }}>
                {current.topic} · {studyIndex + 1}/{studyQueue.length}
              </div>
              <div className="font-display text-xl mb-4">{promptFor(current).question}</div>
              <input
                autoFocus
                disabled={revealed}
                value={typedValue}
                onChange={(e) => setTypedValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (revealed ? next() : submit())}
                placeholder="Type your answer..."
                className="w-full rounded-lg border px-4 py-3 text-center mb-3"
                style={{ borderColor: 'var(--color-border)' }}
              />
              {!revealed ? (
                <Button className="w-full" onClick={submit} disabled={!typedValue.trim()}>
                  Check Answer
                </Button>
              ) : (
                <div>
                  <div
                    className="rounded-lg px-4 py-2 mb-3 text-sm font-semibold"
                    style={{
                      background: wasCorrect ? 'var(--color-amber-bg)' : 'var(--color-rose-bg)',
                      color: wasCorrect ? 'var(--color-green)' : 'var(--color-rose)',
                    }}
                  >
                    {wasCorrect ? 'Correct!' : `Answer: ${promptFor(current).answer}`}
                  </div>
                  <Button className="w-full" onClick={next}>
                    Next (Enter)
                  </Button>
                </div>
              )}
            </Card>
          ))}
      </div>
    </div>
  )
}
