import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { Card } from '../components/Surfaces'
import { Button } from '../components/Button'
import { db } from '../lib/storage'
import { useLiveData, useReadyOnce } from '../lib/useLiveData'
import { applyResult, checkAnswer, isDue, promptFor } from '../lib/srs'
import type { Card as CardT } from '../lib/types'

type Mode = 'typed' | 'multiple'
type Answered = { given: string; correct: boolean }

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const CARD_HEIGHT = 440

export function StudySession() {
  useLiveData()
  const { subjectId = '' } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isPractice = searchParams.get('mode') === 'practice'
  const subject = db.getSubjects().find((s) => s.id === subjectId)

  const queue = useReadyOnce(() =>
    shuffle(isPractice ? db.cardsForSubject(subjectId) : db.cardsForSubject(subjectId).filter((c) => isDue(c)))
  )
  const allTerms = db.cardsForSubject(subjectId).map((c) => c.term)

  const [index, setIndex] = useState(0)
  const [mode, setMode] = useState<Mode>('typed')
  const [typedValue, setTypedValue] = useState('')
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [wasCorrect, setWasCorrect] = useState(false)
  const [answered, setAnswered] = useState<Answered[]>([])
  const [correctCount, setCorrectCount] = useState(0)
  const [startedAt] = useState(Date.now())
  const [choices, setChoices] = useState<string[]>([])
  const [reviewIndex, setReviewIndex] = useState<number | null>(null)
  const [editingLive, setEditingLive] = useState(false)
  const [editTerm, setEditTerm] = useState('')
  const [editDef, setEditDef] = useState('')
  const [deleted, setDeleted] = useState(false)

  const current = queue ? queue[index] : undefined

  function setupChoices(card: CardT) {
    const wrong = shuffle(allTerms.filter((t) => t !== card.term)).slice(0, 3)
    setChoices(shuffle([card.term, ...wrong]))
  }

  if (current && choices.length === 0 && !revealed) {
    setupChoices(current)
  }

  const finished = queue !== null && index >= queue.length

  // Keyboard shortcuts, scoped to multiple-choice mode only.
  useEffect(() => {
    if (mode !== 'multiple' || finished || reviewIndex !== null || editingLive || !current) return
    function onKey(e: KeyboardEvent) {
      if (!current) return
      if (!revealed) {
        if (['1', '2', '3', '4'].includes(e.key)) {
          const i = Number(e.key) - 1
          if (choices[i]) setSelectedChoice(choices[i])
        } else if (e.key === 'Enter' && selectedChoice) {
          finishCard(selectedChoice === promptFor(current).answer)
        }
      } else if (e.key === 'Enter') {
        next()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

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
        <Header breadcrumb={[{ label: 'Dashboard', to: '/' }]} center={<span className="font-display">{subject.name}</span>} />
        <div className="mx-auto max-w-lg px-8 py-24 text-center">
          <div className="text-3xl mb-3">✅</div>
          <div className="font-display text-2xl mb-2">{isPractice ? 'No cards yet' : 'All caught up'}</div>
          <div className="text-sm mb-6" style={{ color: 'var(--color-muted)' }}>
            {isPractice ? `Add some cards to ${subject.name} first.` : `No cards due in ${subject.name} right now.`}
          </div>
          <Button onClick={() => navigate(`/deck/${subjectId}`)}>Back to deck</Button>
        </div>
      </div>
    )
  }

  if (finished) {
    const accuracy = (correctCount / queue.length) * 100
    if (!isPractice && !db.getSessions().find((s) => s.id === `sess_${startedAt}`)) {
      db.addSession({
        id: `sess_${startedAt}`,
        subjectId,
        mode: 'rotation',
        cardsSeen: queue.length,
        correct: correctCount,
        accuracy,
        durationMs: Date.now() - startedAt,
        finishedAt: Date.now(),
      })
    }
    return (
      <div className="min-h-screen">
        <Header breadcrumb={[{ label: 'Dashboard', to: '/' }]} center={<span className="font-display">{subject.name}</span>} />
        <div className="mx-auto max-w-lg px-8 py-24 text-center">
          <div className="text-3xl mb-3">🎉</div>
          <div className="font-display text-2xl mb-2">{isPractice ? 'Practice run complete' : 'Session complete'}</div>
          <div className="font-mono text-lg mb-6" style={{ color: 'var(--color-green)' }}>
            {correctCount}/{queue.length} · {Math.round(accuracy)}% accurate
          </div>
          {isPractice && (
            <div className="text-xs mb-6" style={{ color: 'var(--color-muted)' }}>
              Practice runs don't affect your card stats or mastery.
            </div>
          )}
          <div className="flex gap-3 justify-center">
            <Button variant="secondary" onClick={() => navigate(`/deck/${subjectId}`)}>
              Back to deck
            </Button>
            <Button onClick={() => window.location.reload()}>Study again</Button>
          </div>
        </div>
      </div>
    )
  }

  // Past the loading/empty/finished checks above, the queue is guaranteed
  // non-empty and index is in range, so there is always a current card here.
  const liveCard = current!
  const { question, answer } = promptFor(liveCard)

  function submitTyped() {
    const correct = checkAnswer(typedValue, answer)
    finishCard(correct, typedValue)
  }

  function finishCard(correct: boolean, given?: string) {
    setWasCorrect(correct)
    setRevealed(true)
    setAnswered((a) => [...a, { given: given ?? selectedChoice ?? '', correct }])
    if (correct) setCorrectCount((c) => c + 1)
    if (!isPractice) {
      const patch = applyResult(liveCard, correct)
      db.updateCard(liveCard.id, patch)
    }
  }

  function next() {
    setIndex((i) => i + 1)
    setRevealed(false)
    setTypedValue('')
    setSelectedChoice(null)
    setChoices([])
    setEditingLive(false)
    setDeleted(false)
  }

  function startEditLive() {
    setEditTerm(liveCard.term)
    setEditDef(liveCard.definition)
    setEditingLive(true)
  }

  function saveEditLive() {
    db.updateCard(liveCard.id, { term: editTerm.trim(), definition: editDef.trim() })
    setEditingLive(false)
  }

  function deleteLive() {
    db.deleteCard(liveCard.id)
    setDeleted(true)
    setTimeout(next, 400)
  }

  const dotItems = queue.map((_, i) => {
    if (i < answered.length) return answered[i].correct ? 'correct' : 'missed'
    if (i === index) return 'current'
    return 'upcoming'
  })

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        breadcrumb={[{ label: 'Dashboard', to: '/' }]}
        center={
          <div className="flex items-center gap-3">
            <span className="font-display">{subject.name}</span>
            {isPractice && (
              <span
                className="text-[11px] uppercase tracking-[0.08em] rounded-full px-2 py-0.5 font-semibold"
                style={{ background: 'var(--color-amber-bg)', color: 'var(--color-amber)' }}
              >
                Practice
              </span>
            )}
            <div className="flex rounded-full border p-0.5 text-xs" style={{ borderColor: 'var(--color-border)' }}>
              {(['typed', 'multiple'] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    setMode(m)
                    setSelectedChoice(null)
                  }}
                  className="rounded-full px-3 py-1 capitalize"
                  style={{
                    background: mode === m ? 'var(--color-ink)' : 'transparent',
                    color: mode === m ? 'var(--color-bg)' : 'var(--color-ink)',
                  }}
                >
                  {m === 'typed' ? 'Typed' : 'Multiple choice'}
                </button>
              ))}
            </div>
          </div>
        }
      />

      <div className="h-1 w-full" style={{ background: 'var(--color-border)' }}>
        <div className="h-1" style={{ width: `${(index / queue.length) * 100}%`, background: 'var(--color-green)' }} />
      </div>

      <div className="mx-auto w-full max-w-2xl px-8 flex-1 flex flex-col">
        <div className="flex justify-between py-2 text-sm font-mono" style={{ color: 'var(--color-muted)' }}>
          <span>
            {index + 1} / {queue.length}
          </span>
          <span>{answered.length ? Math.round((correctCount / answered.length) * 100) : 0}% accurate</span>
        </div>

        <div className="flex-1 flex items-center justify-center py-6">
          {reviewIndex !== null ? (
            <ReviewCard card={queue[reviewIndex]} result={answered[reviewIndex]} onClose={() => setReviewIndex(null)} />
          ) : (
            <Card
              className="w-full text-center flex flex-col"
              style={{ height: CARD_HEIGHT }}
            >
              <div className="text-[11px] uppercase tracking-[0.08em] mb-3" style={{ color: 'var(--color-muted)' }}>
                {deleted ? 'Card removed' : 'Question'}
              </div>

              {deleted ? (
                <div className="flex-1 flex items-center justify-center text-sm" style={{ color: 'var(--color-muted)' }}>
                  Removed from the deck.
                </div>
              ) : editingLive ? (
                <div className="flex-1 flex flex-col justify-center space-y-2 text-left">
                  <input
                    autoFocus
                    value={editTerm}
                    onChange={(e) => setEditTerm(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 font-display text-lg"
                    style={{ borderColor: 'var(--color-border)' }}
                  />
                  <textarea
                    value={editDef}
                    onChange={(e) => setEditDef(e.target.value)}
                    rows={3}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    style={{ borderColor: 'var(--color-border)' }}
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => setEditingLive(false)}>
                      Cancel
                    </Button>
                    <Button className="!px-3 !py-1.5 text-xs" onClick={saveEditLive}>
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex-1 overflow-y-auto flex items-center justify-center px-2">
                    <div className="font-display text-xl">{question}</div>
                  </div>

                  <div className="shrink-0">
                    {mode === 'typed' ? (
                      <>
                        <input
                          autoFocus
                          disabled={revealed}
                          value={typedValue}
                          onChange={(e) => setTypedValue(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && !revealed && submitTyped()}
                          placeholder="Type your answer..."
                          className="w-full rounded-lg border px-4 py-3 text-center mb-3"
                          style={{ borderColor: 'var(--color-border)' }}
                        />
                        {!revealed ? (
                          <Button className="w-full" onClick={submitTyped} disabled={!typedValue.trim()}>
                            Check Answer
                          </Button>
                        ) : (
                          <Feedback correct={wasCorrect} answer={answer} onNext={next} onEdit={startEditLive} onDelete={deleteLive} />
                        )}
                      </>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 gap-2 mb-3">
                          {choices.map((choice, i) => {
                            const isSelected = selectedChoice === choice
                            const showCorrect = revealed && choice === answer
                            const showWrong = revealed && isSelected && choice !== answer
                            return (
                              <button
                                key={choice}
                                disabled={revealed}
                                onClick={() => setSelectedChoice(choice)}
                                className="min-h-[48px] flex items-center gap-3 rounded-lg border px-4 py-2 text-left"
                                style={{
                                  borderColor: showCorrect
                                    ? 'var(--color-green)'
                                    : showWrong
                                      ? 'var(--color-rose)'
                                      : isSelected
                                        ? 'var(--color-ink)'
                                        : 'var(--color-border)',
                                  background: showCorrect ? 'var(--color-amber-bg)' : isSelected && !revealed ? 'var(--color-bg)' : 'transparent',
                                }}
                              >
                                <span
                                  className="font-mono text-xs shrink-0 h-5 w-5 flex items-center justify-center rounded"
                                  style={{ background: 'var(--color-border)', color: 'var(--color-muted)' }}
                                >
                                  {i + 1}
                                </span>
                                <span className="line-clamp-2">{choice}</span>
                              </button>
                            )
                          })}
                        </div>
                        {!revealed ? (
                          <Button
                            className="w-full"
                            disabled={!selectedChoice}
                            onClick={() => selectedChoice && finishCard(selectedChoice === answer)}
                          >
                            Check Answer <span className="opacity-60 text-xs">(1-4, Enter)</span>
                          </Button>
                        ) : (
                          <Feedback correct={wasCorrect} answer={answer} onNext={next} onEdit={startEditLive} onDelete={deleteLive} />
                        )}
                      </>
                    )}
                  </div>
                </>
              )}
            </Card>
          )}
        </div>

        <div className="pb-8">
          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {dotItems.map((state, i) => (
              <button
                key={i}
                disabled={state === 'upcoming' || state === 'current'}
                onClick={() => setReviewIndex(reviewIndex === i ? null : i)}
                className="h-2.5 w-2.5 rounded-full border transition"
                style={{
                  background:
                    state === 'correct' ? 'var(--color-green)' : state === 'missed' ? 'var(--color-amber)' : 'transparent',
                  borderColor:
                    state === 'correct'
                      ? 'var(--color-green)'
                      : state === 'missed'
                        ? 'var(--color-amber)'
                        : state === 'current'
                          ? 'var(--color-ink)'
                          : 'var(--color-border)',
                  cursor: state === 'correct' || state === 'missed' ? 'pointer' : 'default',
                  outline: reviewIndex === i ? '2px solid var(--color-ink)' : 'none',
                  outlineOffset: 2,
                }}
              />
            ))}
          </div>
          <div className="flex justify-center gap-4 mt-2 text-xs" style={{ color: 'var(--color-muted)' }}>
            <span>● correct</span>
            <span>● missed</span>
            <span>○ upcoming</span>
            <span className="opacity-60">· click a dot to review</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function ReviewCard({ card, result, onClose }: { card: CardT; result: Answered; onClose: () => void }) {
  const { question, answer } = promptFor(card)
  return (
    <Card className="w-full text-center flex flex-col" style={{ height: CARD_HEIGHT }}>
      <div className="text-[11px] uppercase tracking-[0.08em] mb-3" style={{ color: 'var(--color-muted)' }}>
        Reviewing · {result.correct ? 'Correct' : 'Missed'}
      </div>
      <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center gap-4 px-2">
        <div className="font-display text-xl">{question}</div>
        <div className="text-sm space-y-1">
          <div>
            Your answer:{' '}
            <span style={{ color: result.correct ? 'var(--color-green)' : 'var(--color-rose)' }}>{result.given || '(none)'}</span>
          </div>
          {!result.correct && <div>Correct answer: <span style={{ color: 'var(--color-green)' }}>{answer}</span></div>}
        </div>
      </div>
      <Button variant="secondary" className="w-full shrink-0" onClick={onClose}>
        Back to studying
      </Button>
    </Card>
  )
}

function Feedback({
  correct,
  answer,
  onNext,
  onEdit,
  onDelete,
}: {
  correct: boolean
  answer: string
  onNext: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <div>
      <div
        className="rounded-lg px-4 py-3 mb-3 text-sm font-semibold"
        style={{
          background: correct ? 'var(--color-amber-bg)' : 'var(--color-rose-bg)',
          color: correct ? 'var(--color-green)' : 'var(--color-rose)',
        }}
      >
        {correct ? 'Correct!' : `Answer: ${answer}`}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <button onClick={onEdit} className="text-xs font-semibold py-1" style={{ color: 'var(--color-muted)' }}>
          ✎ Edit card
        </button>
        <button onClick={onDelete} className="text-xs font-semibold py-1" style={{ color: 'var(--color-rose)' }}>
          🗑 Delete card
        </button>
        <Button className="!py-1.5 text-xs" onClick={onNext}>
          Next (Enter)
        </Button>
      </div>
    </div>
  )
}
