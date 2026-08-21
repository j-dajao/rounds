import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { Card, Panel, Eyebrow } from '../components/Surfaces'
import { Button } from '../components/Button'
import { SegmentedProgressBar } from '../components/ProgressBar'
import { db, uid } from '../lib/storage'
import { useLiveData } from '../lib/useLiveData'
import type { ParsedLesson } from '../lib/api'
import { parsePdfClientSide } from '../lib/pdfParser'
import type { Card as CardT, CardFormat } from '../lib/types'

type Step = 'upload' | 'processing' | 'lessons' | 'review' | 'done'

interface Lesson extends ParsedLesson {
  included: boolean
}

interface QueueItem {
  id: string
  lessonTitle: string
  term: string
  definition: string
  clozeSentence: string
  sourcePage: number
  format: CardFormat
  decision: 'pending' | 'accepted' | 'skipped'
}

const STATUS_STEPS = ['Skipping cover pages', 'Splitting into lessons', 'Extracting key terms']

export function IntakeFlow() {
  useLiveData()
  const { subjectId = '' } = useParams()
  const navigate = useNavigate()
  const subject = db.getSubjects().find((s) => s.id === subjectId)

  const [step, setStep] = useState<Step>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [statusIdx, setStatusIdx] = useState(0)
  const [lessons, setLessons] = useState<Lesson[]>([])
  const [pageCount, setPageCount] = useState(0)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [cursor, setCursor] = useState(0)
  const [editing, setEditing] = useState(false)
  const [editTerm, setEditTerm] = useState('')
  const [editDef, setEditDef] = useState('')
  const [addedCount, setAddedCount] = useState(0)
  const [copied, setCopied] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  if (!subject) return <div className="p-8">Subject not found.</div>

  function pickFile(f: File | null) {
    setFile(f)
    setError(null)
  }

  async function startProcessing() {
    if (!file) return
    setStep('processing')
    setStatusIdx(0)
    const tick = setInterval(() => setStatusIdx((i) => Math.min(i + 1, STATUS_STEPS.length - 1)), 700)
    try {
      const result = await parsePdfClientSide(file)
      clearInterval(tick)
      setStatusIdx(STATUS_STEPS.length - 1)
      setPageCount(result.pageCount)
      setLessons(result.lessons.map((l) => ({ ...l, included: true })))
      setTimeout(() => setStep('lessons'), 400)
    } catch (e) {
      clearInterval(tick)
      setError(e instanceof Error ? e.message : 'Something went wrong reading that PDF.')
      setStep('upload')
    }
  }

  function generateCards() {
    const items: QueueItem[] = []
    for (const lesson of lessons) {
      if (!lesson.included) continue
      for (const t of lesson.terms) {
        items.push({
          id: uid('intake'),
          lessonTitle: lesson.title,
          term: t.term,
          definition: t.definition,
          clozeSentence: t.clozeSentence,
          sourcePage: t.sourcePage,
          format: 'term-def',
          decision: 'pending',
        })
      }
    }
    setQueue(items)
    setCursor(0)
    setAddedCount(0)
    setStep(items.length ? 'review' : 'done')
  }

  const includedLessonCount = lessons.filter((l) => l.included).length
  const includedTermCount = lessons.filter((l) => l.included).reduce((a, l) => a + l.terms.length, 0)

  function updateItem(id: string, patch: Partial<QueueItem>) {
    setQueue((q) => q.map((it) => (it.id === id ? { ...it, ...patch } : it)))
  }

  function commitCard(item: QueueItem) {
    const card: CardT = {
      id: uid('card'),
      subjectId,
      topic: item.lessonTitle,
      format: item.format,
      term: item.term,
      definition: item.definition,
      clozeSentence: item.clozeSentence,
      sourceNote: item.lessonTitle,
      status: 'active',
      box: 1,
      dueAt: Date.now(),
      correctCount: 0,
      missedCount: 0,
    }
    db.addCards([card])
  }

  function accept(item: QueueItem) {
    commitCard(item)
    updateItem(item.id, { decision: 'accepted' })
    setAddedCount((n) => n + 1)
    advance()
  }

  function skip(item: QueueItem) {
    updateItem(item.id, { decision: 'skipped' })
    advance()
  }

  function advance() {
    setEditing(false)
    const next = queue.findIndex((it, i) => i > cursor && it.decision === 'pending')
    if (next === -1) {
      const anyPending = queue.some((it) => it.decision === 'pending')
      if (!anyPending) {
        setStep('done')
        return
      }
    }
    setCursor((c) => Math.min(c + 1, queue.length - 1))
  }

  function acceptAllInLesson(lessonTitle: string) {
    const targets = queue.filter((it) => it.lessonTitle === lessonTitle && it.decision === 'pending')
    for (const t of targets) commitCard(t)
    setAddedCount((n) => n + targets.length)
    setQueue((q) => q.map((it) => (it.lessonTitle === lessonTitle && it.decision === 'pending' ? { ...it, decision: 'accepted' } : it)))
    const nextPending = queue.findIndex((it) => it.decision === 'pending' && it.lessonTitle !== lessonTitle)
    if (nextPending === -1) setStep('done')
    else setCursor(nextPending)
  }

  function acceptAllRemaining() {
    const targets = queue.filter((it) => it.decision === 'pending')
    for (const t of targets) commitCard(t)
    setAddedCount((n) => n + targets.length)
    setQueue((q) => q.map((it) => (it.decision === 'pending' ? { ...it, decision: 'accepted' } : it)))
    setStep('done')
  }

  function copyCurrent(item: QueueItem) {
    const text =
      item.format === 'cloze' && item.clozeSentence
        ? `${item.clozeSentence}\nAnswer: ${item.term}`
        : `${item.term}: ${item.definition}`
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      })
      .catch(() => {})
  }

  const current = queue[cursor]
  const pendingCount = queue.filter((it) => it.decision === 'pending').length
  const acceptedCount = queue.filter((it) => it.decision === 'accepted').length
  const skippedCount = queue.filter((it) => it.decision === 'skipped').length
  const reviewedCount = acceptedCount + skippedCount

  return (
    <div className="min-h-screen">
      <Header breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: subject.name, to: `/deck/${subjectId}` }, { label: 'Add from PDF' }]} />

      {step === 'upload' && (
        <div className="mx-auto max-w-xl px-8 py-12">
          <h1 className="font-display text-2xl mb-1">Add cards to {subject.name}</h1>
          <p className="text-sm mb-8" style={{ color: 'var(--color-muted)' }}>
            Upload your lecture notes and Rounds will pull out lessons and key terms automatically.
          </p>

          {error && (
            <div className="rounded-lg px-4 py-3 mb-4 text-sm" style={{ background: 'var(--color-rose-bg)', color: 'var(--color-rose)' }}>
              {error}
            </div>
          )}

          {!file ? (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-2xl border-2 border-dashed py-16 flex flex-col items-center gap-3"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="text-3xl">📄</div>
              <div className="font-semibold">Drop a PDF here or click to browse</div>
              <div className="text-xs" style={{ color: 'var(--color-muted)' }}>
                PDF only, up to 50 pages works best
              </div>
            </button>
          ) : (
            <Card className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-xl">📄</span>
                <div>
                  <div className="font-semibold text-sm">{file.name}</div>
                  <div className="text-xs" style={{ color: 'var(--color-muted)' }}>
                    {(file.size / 1024 / 1024).toFixed(1)} MB
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span style={{ color: 'var(--color-green)' }}>✓</span>
                <button onClick={() => pickFile(null)} className="text-xs" style={{ color: 'var(--color-rose)' }}>
                  Remove
                </button>
              </div>
            </Card>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />

          <div className="mt-6 space-y-2 text-sm">
            {['Splits your notes into lessons', 'Pulls out key terms automatically', 'You approve everything before it’s added'].map(
              (t) => (
                <div key={t} className="flex items-center gap-2" style={{ color: 'var(--color-muted)' }}>
                  <span style={{ color: 'var(--color-green)' }}>✓</span>
                  {t}
                </div>
              )
            )}
          </div>

          <Button className="mt-8 w-full" disabled={!file} onClick={startProcessing}>
            Continue
          </Button>
        </div>
      )}

      {step === 'processing' && (
        <div className="mx-auto max-w-xl px-8 py-16">
          <Panel>
            <Eyebrow style={{ color: '#8fa79a' }}>Reading notes</Eyebrow>
            <div className="mt-4 space-y-2">
              {STATUS_STEPS.map((s, i) => (
                <div key={s} className="flex items-center gap-2 text-sm" style={{ opacity: i <= statusIdx ? 1 : 0.4 }}>
                  <span>{i < statusIdx ? '✓' : i === statusIdx ? '●' : '○'}</span>
                  {s}
                  {i === statusIdx && '...'}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {step === 'lessons' && (
        <div className="mx-auto max-w-2xl px-8 py-12 pb-28">
          <h1 className="font-display text-2xl mb-1">{lessons.length} lessons found</h1>
          <p className="text-sm mb-6" style={{ color: 'var(--color-muted)' }}>
            Pulled from {pageCount} pages of your notes. Uncheck any lesson you'd rather skip.
          </p>
          <div className="space-y-3">
            {lessons.map((l, i) => (
              <Card key={l.index} className="flex items-center gap-4">
                <input
                  type="checkbox"
                  checked={l.included}
                  onChange={(e) =>
                    setLessons((ls) => ls.map((x, xi) => (xi === i ? { ...x, included: e.target.checked } : x)))
                  }
                />
                <span className="font-mono text-xs w-6" style={{ color: 'var(--color-muted)' }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <input
                  value={l.title}
                  onChange={(e) => setLessons((ls) => ls.map((x, xi) => (xi === i ? { ...x, title: e.target.value } : x)))}
                  className="font-semibold bg-transparent flex-1 outline-none"
                />
                <span className="text-xs font-mono whitespace-nowrap" style={{ color: 'var(--color-muted)' }}>
                  p.{l.pageStart}-{l.pageEnd} · {l.terms.length} terms
                </span>
              </Card>
            ))}
            {lessons.length === 0 && (
              <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                No lessons detected in this PDF.
              </div>
            )}
          </div>

          <div
            className="fixed bottom-0 left-0 right-0 border-t px-8 py-4 flex items-center justify-between"
            style={{ background: 'var(--color-bg)', borderColor: 'var(--color-border)' }}
          >
            <span className="text-sm font-mono" style={{ color: 'var(--color-muted)' }}>
              {includedLessonCount} lessons, {includedTermCount} terms found
            </span>
            <Button disabled={includedTermCount === 0} onClick={generateCards}>
              Generate cards →
            </Button>
          </div>
        </div>
      )}

      {step === 'review' && current && (
        <div className="mx-auto max-w-xl px-8 py-8">
          <div className="mb-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-mono" style={{ color: 'var(--color-muted)' }}>
                {reviewedCount} / {queue.length} reviewed
              </span>
              <button
                onClick={acceptAllRemaining}
                className="text-xs font-semibold"
                style={{ color: 'var(--color-green)' }}
              >
                Accept all for now →
              </button>
            </div>
            <SegmentedProgressBar
              segments={[
                { value: pendingCount, color: 'var(--color-border)' },
                { value: acceptedCount, color: 'var(--color-green)' },
                { value: skippedCount, color: 'var(--color-rose)' },
              ]}
            />
          </div>

          <Card className="text-center">
            <div className="flex items-center justify-between mb-4">
              <Eyebrow>{current.lessonTitle}</Eyebrow>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyCurrent(current)}
                  className="text-xs"
                  style={{ color: copied ? 'var(--color-green)' : 'var(--color-muted)' }}
                  title="Copy question and answer"
                >
                  {copied ? '✓ Copied' : '⧉ Copy'}
                </button>
                <div className="flex rounded-full border p-0.5 text-xs" style={{ borderColor: 'var(--color-border)' }}>
                  {(['term-def', 'cloze'] as CardFormat[]).map((f) => (
                    <button
                      key={f}
                      onClick={() => updateItem(current.id, { format: f })}
                      className="rounded-full px-3 py-1"
                      style={{
                        background: current.format === f ? 'var(--color-ink)' : 'transparent',
                        color: current.format === f ? 'var(--color-bg)' : 'var(--color-ink)',
                      }}
                    >
                      {f === 'term-def' ? 'Term → Definition' : 'Cloze'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {editing ? (
              <div className="space-y-2 text-left">
                <input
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
                  <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                  <Button
                    className="!px-3 !py-1.5 text-xs"
                    onClick={() => {
                      updateItem(current.id, { term: editTerm, definition: editDef })
                      setEditing(false)
                    }}
                  >
                    Save
                  </Button>
                </div>
              </div>
            ) : current.format === 'cloze' ? (
              <div className="font-display text-xl mb-3">{current.clozeSentence || `____ — ${current.definition}`}</div>
            ) : (
              <>
                <div className="font-display text-2xl mb-3">{current.term}</div>
                <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                  {current.definition}
                </div>
              </>
            )}

            {!editing && (
              <div className="text-xs mt-4 italic" style={{ color: 'var(--color-muted)' }}>
                from p.{current.sourcePage}
              </div>
            )}
          </Card>

          {!editing && (
            <>
              <div className="grid grid-cols-3 gap-3 mt-5">
                <Button variant="outline-rose" onClick={() => skip(current)}>
                  ✕ Skip
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditTerm(current.term)
                    setEditDef(current.definition)
                    setEditing(true)
                  }}
                >
                  ✎ Edit
                </Button>
                <Button onClick={() => accept(current)}>✓ Accept</Button>
              </div>
              <div className="text-center mt-3">
                <button
                  className="text-sm font-semibold"
                  style={{ color: 'var(--color-green)' }}
                  onClick={() => acceptAllInLesson(current.lessonTitle)}
                >
                  Accept all remaining in this lesson
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {step === 'done' && (
        <div className="mx-auto max-w-lg px-8 py-24 text-center">
          <div className="text-3xl mb-3" style={{ color: 'var(--color-green)' }}>
            ✓
          </div>
          <div className="font-display text-2xl mb-2">{addedCount} cards added to {subject.name}</div>
          <p className="text-sm mb-8" style={{ color: 'var(--color-muted)' }}>
            They're ready to study right away.
          </p>
          <div className="flex gap-3 justify-center">
            <Button onClick={() => navigate(`/deck/${subjectId}`)}>Back to deck</Button>
            <Button
              variant="secondary"
              onClick={() => {
                setStep('upload')
                setFile(null)
                setLessons([])
                setQueue([])
              }}
            >
              Upload another PDF
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
