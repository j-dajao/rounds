import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { Card } from '../components/Surfaces'
import { Button } from '../components/Button'
import { db } from '../lib/storage'
import { useLiveData, useReadyOnce } from '../lib/useLiveData'
import { applyResult, checkAnswer, promptFor } from '../lib/srs'

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function RaceMode() {
  useLiveData()
  const { subjectId } = useParams()
  const navigate = useNavigate()

  if (!subjectId) {
    const subjects = db.getSubjects().filter((s) => !s.archived && db.cardsForSubject(s.id).length > 0)
    return (
      <div className="min-h-screen">
        <Header breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: 'Race Mode' }]} />
        <div className="mx-auto max-w-lg px-8 py-16">
          <h1 className="font-display text-2xl mb-6">Pick a deck to race</h1>
          <div className="space-y-3">
            {subjects.map((s) => (
              <Card key={s.id} className="flex items-center justify-between">
                <span className="font-semibold">
                  {s.icon} {s.name}
                </span>
                <Button className="!px-3 !py-1.5 text-xs" onClick={() => navigate(`/race/${s.id}`)}>
                  Start
                </Button>
              </Card>
            ))}
            {subjects.length === 0 && (
              <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                Add some cards first.
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return <RaceRunner subjectId={subjectId} />
}

function RaceRunner({ subjectId }: { subjectId: string }) {
  const subject = db.getSubjects().find((s) => s.id === subjectId)
  const queue = useReadyOnce(() => shuffle(db.cardsForSubject(subjectId)))
  const [index, setIndex] = useState(0)
  const [typedValue, setTypedValue] = useState('')
  const [correctCount, setCorrectCount] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [ended, setEnded] = useState(false)
  const startRef = useRef(Date.now())
  const savedRef = useRef(false)

  const finished = queue !== null && (index >= queue.length || ended)
  const cardsSeen = queue !== null ? (ended ? index : queue.length) : 0

  useEffect(() => {
    if (finished) return
    const id = setInterval(() => setElapsedMs(Date.now() - startRef.current), 100)
    return () => clearInterval(id)
  }, [finished])

  if (queue === null) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: 'var(--color-muted)' }}>
        Loading…
      </div>
    )
  }

  if (!subject) return <div className="p-8">Subject not found.</div>

  if (queue.length === 0) {
    return (
      <div className="min-h-screen">
        <Header breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: 'Race Mode' }]} />
        <div className="p-8 text-center">No cards in this deck yet.</div>
      </div>
    )
  }

  if (finished) {
    const accuracy = cardsSeen > 0 ? (correctCount / cardsSeen) * 100 : 0
    if (!savedRef.current) {
      savedRef.current = true
      db.addSession({
        id: `race_${startRef.current}`,
        subjectId,
        mode: 'race',
        cardsSeen,
        correct: correctCount,
        accuracy,
        durationMs: elapsedMs,
        finishedAt: Date.now(),
      })
    }
    return (
      <div className="min-h-screen">
        <Header breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: 'Race Mode' }]} />
        <div className="mx-auto max-w-lg px-8 py-24 text-center">
          <div className="text-3xl mb-3">🏁</div>
          <div className="font-display text-2xl mb-2">{formatDuration(elapsedMs)}</div>
          <div className="font-mono" style={{ color: 'var(--color-green)' }}>
            {correctCount}/{cardsSeen} · {Math.round(accuracy)}% accurate
            {ended && cardsSeen < queue.length && (
              <div className="text-xs mt-1" style={{ color: 'var(--color-muted)' }}>
                Ended early · {queue.length - cardsSeen} cards not seen
              </div>
            )}
          </div>
          <div className="flex gap-3 justify-center mt-6">
            <Link to={`/deck/${subjectId}`}>
              <Button variant="secondary">Back to deck</Button>
            </Link>
            <Button onClick={() => window.location.reload()}>Race again</Button>
          </div>
        </div>
      </div>
    )
  }

  const current = queue[index]
  const { question, answer } = promptFor(current)

  function submit() {
    const correct = checkAnswer(typedValue, answer)
    if (correct) setCorrectCount((c) => c + 1)
    const patch = applyResult(current, correct)
    db.updateCard(current.id, patch)
    setTypedValue('')
    setIndex((i) => i + 1)
  }

  return (
    <div className="min-h-screen">
      <Header breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: 'Race Mode' }]} />
      <div className="flex items-center justify-between px-8 py-3">
        <span className="font-mono text-2xl" style={{ color: 'var(--color-green)' }}>
          {formatDuration(elapsedMs)}
        </span>
        <span className="font-mono text-sm" style={{ color: 'var(--color-muted)' }}>
          {index + 1} / {queue.length}
        </span>
        <button
          onClick={() => setEnded(true)}
          className="text-xs font-semibold"
          style={{ color: 'var(--color-rose)' }}
        >
          End race
        </button>
      </div>
      <div className="flex items-center justify-center px-8" style={{ minHeight: '50vh' }}>
        <Card className="w-full max-w-xl text-center">
          <div className="text-[11px] uppercase tracking-[0.08em] mb-4" style={{ color: 'var(--color-muted)' }}>
            {current.topic}
          </div>
          <div className="font-display text-xl mb-6">{question}</div>
          <input
            autoFocus
            value={typedValue}
            onChange={(e) => setTypedValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder="Type your answer..."
            className="w-full rounded-lg border px-4 py-3 text-center mb-4"
            style={{ borderColor: 'var(--color-border)' }}
          />
          <Button className="w-full" onClick={submit} disabled={!typedValue.trim()}>
            Next
          </Button>
        </Card>
      </div>
    </div>
  )
}

function formatDuration(ms: number) {
  const totalSeconds = Math.floor(ms / 1000)
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}
