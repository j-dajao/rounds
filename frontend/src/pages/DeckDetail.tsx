import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Header } from '../components/Header'
import { Card, Panel, Eyebrow } from '../components/Surfaces'
import { SegmentedProgressBar } from '../components/ProgressBar'
import { Button } from '../components/Button'
import { db, uid } from '../lib/storage'
import { useLiveData } from '../lib/useLiveData'
import { isDue, masteryBreakdown } from '../lib/srs'
import { RotationIcon, PracticeIcon, RaceIcon, UploadIcon, ArchiveIcon, TrashIcon } from '../components/icons'
import type { ReactNode } from 'react'
import type { Card as CardT } from '../lib/types'

export function DeckDetail() {
  useLiveData()
  const { subjectId = '' } = useParams()
  const navigate = useNavigate()
  const [, force] = useState(0)
  const rerender = () => force((n) => n + 1)

  const subject = db.getSubjects().find((s) => s.id === subjectId)
  const allCards = db.getCards().filter((c) => c.subjectId === subjectId && c.status === 'active')
  const dueCount = allCards.filter((c) => isDue(c)).length
  const { fresh, learning, mastered } = masteryBreakdown(allCards)

  const byTopic = useMemo(() => {
    const map = new Map<string, CardT[]>()
    for (const c of allCards) {
      const list = map.get(c.topic) ?? []
      list.push(c)
      map.set(c.topic, list)
    }
    return map
  }, [allCards])

  const sessions = db.getSessions().filter((s) => s.subjectId === subjectId)
  const raceSessions = sessions.filter((s) => s.mode === 'race')
  const bestRace = raceSessions.sort((a, b) => a.durationMs - b.durationMs)[0]
  const avgAccuracy = sessions.length ? Math.round(sessions.reduce((a, s) => a + s.accuracy, 0) / sessions.length) : null
  const totalCorrect = sessions.reduce((a, s) => a + s.correct, 0)
  const totalSeen = sessions.reduce((a, s) => a + s.cardsSeen, 0)

  const [addingTopic, setAddingTopic] = useState<string | null>(null)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [newTopicName, setNewTopicName] = useState('')
  const [addingNewTopic, setAddingNewTopic] = useState(false)
  const [renamingDeck, setRenamingDeck] = useState(false)
  const [deckNameDraft, setDeckNameDraft] = useState(subject?.name ?? '')
  const [editingCardId, setEditingCardId] = useState<string | null>(null)
  const [editCardTerm, setEditCardTerm] = useState('')
  const [editCardDef, setEditCardDef] = useState('')

  if (!subject) {
    return (
      <div className="min-h-screen">
        <Header breadcrumb={[{ label: 'Dashboard', to: '/' }]} />
        <div className="p-8">Subject not found.</div>
      </div>
    )
  }

  function submitCard(topic: string) {
    if (!question.trim() || !answer.trim()) return
    const card: CardT = {
      id: uid('card'),
      subjectId,
      topic,
      format: 'term-def',
      term: question.trim(),
      definition: answer.trim(),
      clozeSentence: '',
      status: 'active',
      box: 1,
      dueAt: Date.now(),
      correctCount: 0,
      missedCount: 0,
    }
    db.addCards([card])
    setQuestion('')
    setAnswer('')
    setAddingTopic(null)
    rerender()
  }

  function deleteCard(id: string) {
    db.deleteCard(id)
    rerender()
  }

  function startEditCard(c: CardT) {
    setEditingCardId(c.id)
    setEditCardTerm(c.term)
    setEditCardDef(c.definition)
  }

  function saveEditCard() {
    if (!editingCardId) return
    db.updateCard(editingCardId, { term: editCardTerm.trim(), definition: editCardDef.trim() })
    setEditingCardId(null)
    rerender()
  }

  function saveDeckName() {
    if (deckNameDraft.trim()) {
      db.updateSubject(subjectId, { name: deckNameDraft.trim() })
    }
    setRenamingDeck(false)
    rerender()
  }

  function deleteDeck() {
    if (!window.confirm(`Delete "${subject!.name}" and all ${allCards.length} of its cards? This can't be undone.`)) return
    db.deleteSubject(subjectId)
    navigate('/')
  }

  function toggleArchive() {
    db.updateSubject(subjectId, { archived: !subject!.archived })
    rerender()
  }

  function deleteTopic(topic: string, count: number) {
    if (!window.confirm(`Delete "${topic}" and all ${count} card(s) in it? This can't be undone.`)) return
    db.deleteCardsByTopic(subjectId, topic)
    rerender()
  }

  return (
    <div className="min-h-screen">
      <Header
        breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: subject.name }]}
      />

      <main className="mx-auto max-w-6xl px-4 sm:px-8 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-6">
            <div>
              <Eyebrow>Deck detail</Eyebrow>
              {renamingDeck ? (
                <div className="flex items-center gap-2 mt-1">
                  <input
                    autoFocus
                    value={deckNameDraft}
                    onChange={(e) => setDeckNameDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && saveDeckName()}
                    className="font-display text-3xl bg-transparent border-b outline-none"
                    style={{ borderColor: 'var(--color-border)' }}
                  />
                  <button onClick={saveDeckName} className="text-sm font-semibold" style={{ color: 'var(--color-green)' }}>
                    Save
                  </button>
                  <button onClick={() => setRenamingDeck(false)} className="text-sm" style={{ color: 'var(--color-muted)' }}>
                    Cancel
                  </button>
                </div>
              ) : (
                <h1 className="font-display text-3xl mt-1 group flex items-center gap-2">
                  {subject.name}
                  <button
                    onClick={() => {
                      setDeckNameDraft(subject.name)
                      setRenamingDeck(true)
                    }}
                    className="text-sm opacity-0 group-hover:opacity-100"
                    style={{ color: 'var(--color-muted)' }}
                    title="Rename deck"
                  >
                    ✎
                  </button>
                </h1>
              )}
            </div>
            <div className="flex items-center gap-4 overflow-x-auto w-full sm:w-auto">
              <div className="flex gap-2 shrink-0">
                <ActionStackButton icon={<RotationIcon size={18} />} label="Rotation" onClick={() => navigate(`/study/${subjectId}?mode=rotation`)} />
                <ActionStackButton icon={<PracticeIcon size={18} />} label="Practice" onClick={() => navigate(`/study/${subjectId}?mode=practice`)} />
                <ActionStackButton icon={<RaceIcon size={18} />} label="Race" onClick={() => navigate(`/race/${subjectId}`)} />
                <ActionStackButton
                  icon={<UploadIcon size={18} />}
                  label="Add PDF"
                  primary
                  onClick={() => navigate(`/deck/${subjectId}/intake`)}
                />
              </div>
              <div className="w-px self-stretch shrink-0" style={{ background: 'var(--color-border)' }} />
              <div className="flex gap-1 shrink-0">
                <IconOnlyButton
                  icon={<ArchiveIcon size={16} />}
                  label={subject.archived ? 'Unarchive' : 'Archive'}
                  onClick={toggleArchive}
                />
                <IconOnlyButton icon={<TrashIcon size={16} />} label="Delete deck" danger onClick={deleteDeck} />
              </div>
            </div>
          </div>

          {subject.archived && (
            <Card className="mb-6 flex items-center justify-between" style={{ background: 'var(--color-amber-bg)', borderColor: 'var(--color-amber-bg)' }}>
              <span className="text-sm">
                This deck is archived — it won't show up in Race Mode, Pomodoro, or the dashboard's due count.
              </span>
              <Button className="!px-3 !py-1.5 text-xs whitespace-nowrap" onClick={toggleArchive}>
                Unarchive
              </Button>
            </Card>
          )}

          <Card className="mb-6">
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold">Mastery</span>
              <span className="text-sm font-mono" style={{ color: 'var(--color-muted)' }}>
                {allCards.length} cards total
              </span>
            </div>
            <SegmentedProgressBar
              segments={[
                { value: fresh, color: 'var(--color-border)' },
                { value: learning, color: 'var(--color-amber)' },
                { value: mastered, color: 'var(--color-green)' },
              ]}
            />
            <div className="flex gap-4 mt-2 text-xs" style={{ color: 'var(--color-muted)' }}>
              <span>● New {fresh}</span>
              <span style={{ color: 'var(--color-amber)' }}>● Learning {learning}</span>
              <span style={{ color: 'var(--color-green)' }}>● Mastered {mastered}</span>
            </div>
          </Card>

          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-xl">Cards by Topic</h2>
            {addingNewTopic ? (
              <div className="flex gap-2">
                <input
                  autoFocus
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  placeholder="Topic name"
                  className="rounded-lg border px-2 py-1 text-sm"
                  style={{ borderColor: 'var(--color-border)' }}
                />
                <Button
                  className="!px-3 !py-1"
                  onClick={() => {
                    if (newTopicName.trim()) {
                      setAddingTopic(newTopicName.trim())
                    }
                    setAddingNewTopic(false)
                    setNewTopicName('')
                  }}
                >
                  Add
                </Button>
              </div>
            ) : (
              <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={() => setAddingNewTopic(true)}>
                + New topic
              </Button>
            )}
          </div>

          <div className="space-y-3">
            {[...byTopic.entries()].map(([topic, topicCards]) => (
              <TopicGroup
                key={topic}
                topic={topic}
                cards={topicCards}
                isAdding={addingTopic === topic}
                onStartAdd={() => setAddingTopic(topic)}
                onCancelAdd={() => {
                  setAddingTopic(null)
                  setQuestion('')
                  setAnswer('')
                }}
                question={question}
                answer={answer}
                setQuestion={setQuestion}
                setAnswer={setAnswer}
                onSubmit={() => submitCard(topic)}
                onDelete={deleteCard}
                editingCardId={editingCardId}
                editCardTerm={editCardTerm}
                editCardDef={editCardDef}
                setEditCardTerm={setEditCardTerm}
                setEditCardDef={setEditCardDef}
                onStartEditCard={startEditCard}
                onSaveEditCard={saveEditCard}
                onCancelEditCard={() => setEditingCardId(null)}
                onDeleteTopic={() => deleteTopic(topic, topicCards.length)}
              />
            ))}
            {addingTopic && !byTopic.has(addingTopic) && (
              <TopicGroup
                topic={addingTopic}
                cards={[]}
                isAdding
                onStartAdd={() => {}}
                onCancelAdd={() => setAddingTopic(null)}
                question={question}
                answer={answer}
                setQuestion={setQuestion}
                setAnswer={setAnswer}
                onSubmit={() => submitCard(addingTopic)}
                onDelete={deleteCard}
              />
            )}
            {byTopic.size === 0 && !addingTopic && (
              <Card className="text-sm text-center" style={{ color: 'var(--color-muted)' }}>
                No cards yet. Add one from a PDF, or create a topic above.
              </Card>
            )}
          </div>
        </div>

        <div className="space-y-5">
          <Panel>
            <Eyebrow style={{ color: '#8fa79a' }}>Performance · Race Mode</Eyebrow>
            <div className="grid grid-cols-2 gap-4 mt-3">
              <div>
                <div className="font-mono text-3xl">{bestRace ? formatDuration(bestRace.durationMs) : '—'}</div>
                <div className="text-xs" style={{ color: '#8fa79a' }}>
                  {bestRace ? `${bestRace.cardsSeen} cards · ${raceSessions.length} attempts` : 'No race yet'}
                </div>
              </div>
              <div className="text-right">
                <Eyebrow style={{ color: '#8fa79a' }}>Accuracy trend</Eyebrow>
                <div className="font-mono text-lg" style={{ color: 'var(--color-mint)' }}>
                  {avgAccuracy !== null ? `${avgAccuracy}%` : '—'}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-white/10">
              <div>
                <Eyebrow style={{ color: '#8fa79a' }}>Correct</Eyebrow>
                <div className="font-mono">{totalCorrect}/{totalSeen}</div>
              </div>
              <div>
                <Eyebrow style={{ color: '#8fa79a' }}>Accuracy</Eyebrow>
                <div className="font-mono">{avgAccuracy !== null ? `${avgAccuracy}%` : '—'}</div>
              </div>
              <div>
                <Eyebrow style={{ color: '#8fa79a' }}>Sessions</Eyebrow>
                <div className="font-mono">{sessions.length}</div>
              </div>
            </div>
          </Panel>

          <Card>
            <span className="font-semibold">Recent Sessions</span>
            <div className="mt-3 space-y-3">
              {sessions.length === 0 && (
                <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                  No sessions yet.
                </div>
              )}
              {[...sessions]
                .sort((a, b) => b.finishedAt - a.finishedAt)
                .slice(0, 4)
                .map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-sm">
                    <div>
                      <div className="font-semibold capitalize">{s.mode}</div>
                      <div style={{ color: 'var(--color-muted)' }}>
                        {new Date(s.finishedAt).toLocaleDateString()} · {s.cardsSeen} cards
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div>{Math.round(s.accuracy)}%</div>
                      {s.mode === 'race' && <div style={{ color: 'var(--color-muted)' }}>{formatDuration(s.durationMs)}</div>}
                    </div>
                  </div>
                ))}
            </div>
          </Card>

          {dueCount > 0 && (
            <Card style={{ background: 'var(--color-amber-bg)', borderColor: 'var(--color-amber-bg)' }}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">{dueCount} cards due today</div>
                  <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                    Review before they lapse
                  </div>
                </div>
                <Button onClick={() => navigate(`/study/${subjectId}`)} className="!px-3 !py-1.5 text-xs whitespace-nowrap">
                  Review
                </Button>
              </div>
            </Card>
          )}
        </div>
      </main>
    </div>
  )
}

function ActionStackButton({
  icon,
  label,
  onClick,
  primary = false,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  primary?: boolean
}) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center justify-center gap-1 rounded-[10px] border px-3.5 py-2 min-w-[68px] text-[11px] font-semibold transition"
      style={
        primary
          ? { background: 'var(--color-green)', borderColor: 'var(--color-green)', color: '#fff' }
          : { background: 'var(--color-surface)', borderColor: 'var(--color-border)', color: 'var(--color-ink)' }
      }
    >
      {icon}
      {label}
    </button>
  )
}

function IconOnlyButton({
  icon,
  label,
  onClick,
  danger = false,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <div className="relative group/tip">
      <button
        onClick={onClick}
        className="flex items-center justify-center rounded-[10px] border"
        style={{
          width: 36,
          height: 36,
          borderColor: 'var(--color-border)',
          color: danger ? 'var(--color-rose)' : 'var(--color-ink)',
          background: 'var(--color-surface)',
        }}
      >
        {icon}
      </button>
      <span
        className="pointer-events-none absolute left-1/2 top-full z-10 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold opacity-0 transition group-hover/tip:opacity-100"
        style={{ background: 'var(--color-ink)', color: 'var(--color-bg)' }}
      >
        {label}
      </span>
    </div>
  )
}

function TopicGroup({
  topic,
  cards,
  isAdding,
  onStartAdd,
  onCancelAdd,
  question,
  answer,
  setQuestion,
  setAnswer,
  onSubmit,
  onDelete,
  editingCardId = null,
  editCardTerm = '',
  editCardDef = '',
  setEditCardTerm = () => {},
  setEditCardDef = () => {},
  onStartEditCard = () => {},
  onSaveEditCard = () => {},
  onCancelEditCard = () => {},
  onDeleteTopic = () => {},
}: {
  topic: string
  cards: CardT[]
  isAdding: boolean
  onStartAdd: () => void
  onCancelAdd: () => void
  question: string
  answer: string
  setQuestion: (v: string) => void
  setAnswer: (v: string) => void
  onSubmit: () => void
  onDelete: (id: string) => void
  editingCardId?: string | null
  editCardTerm?: string
  editCardDef?: string
  setEditCardTerm?: (v: string) => void
  setEditCardDef?: (v: string) => void
  onStartEditCard?: (c: CardT) => void
  onSaveEditCard?: () => void
  onCancelEditCard?: () => void
  onDeleteTopic?: () => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <Card className="!p-0 overflow-hidden group/topic">
      <div className="w-full flex items-center justify-between px-5 py-4">
        <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 font-semibold text-left flex-1">
          <span>{open ? '▾' : '▸'}</span>
          {topic}
        </button>
        <span className="flex items-center gap-3">
          <span className="text-sm font-mono" style={{ color: 'var(--color-muted)' }}>
            {cards.length} cards
          </span>
          <button
            onClick={onDeleteTopic}
            className="opacity-0 group-hover/topic:opacity-100"
            style={{ color: 'var(--color-rose)' }}
            title="Delete topic and all its cards"
          >
            🗑
          </button>
        </span>
      </div>
      {open && (
        <div className="border-t" style={{ borderColor: 'var(--color-border)' }}>
          {cards.map((c) => {
            const attempts = c.correctCount + c.missedCount
            const isEditing = editingCardId === c.id
            if (isEditing) {
              return (
                <div key={c.id} className="p-4 space-y-2 border-b last:border-b-0" style={{ borderColor: 'var(--color-border)' }}>
                  <input
                    autoFocus
                    value={editCardTerm}
                    onChange={(e) => setEditCardTerm(e.target.value)}
                    placeholder="Question / term"
                    className="w-full rounded-lg border px-3 py-2 text-sm font-semibold"
                    style={{ borderColor: 'var(--color-border)' }}
                  />
                  <textarea
                    value={editCardDef}
                    onChange={(e) => setEditCardDef(e.target.value)}
                    placeholder="Answer / definition"
                    rows={2}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                    style={{ borderColor: 'var(--color-border)' }}
                  />
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={onCancelEditCard}>
                      Cancel
                    </Button>
                    <Button className="!px-3 !py-1.5 text-xs" onClick={onSaveEditCard}>
                      Save
                    </Button>
                  </div>
                </div>
              )
            }
            return (
              <button
                key={c.id}
                onClick={() => onStartEditCard(c)}
                className="group flex items-center justify-between w-full px-5 py-3 border-b last:border-b-0 text-sm text-left"
                style={{ borderColor: 'var(--color-border)' }}
              >
                <span>{c.term}</span>
                <span className="flex items-center gap-3">
                  <span className="font-mono" style={{ color: 'var(--color-muted)' }}>
                    {attempts > 0 ? `${c.correctCount}/${attempts}` : 'new'}
                  </span>
                  <span
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete(c.id)
                    }}
                    className="opacity-0 group-hover:opacity-100"
                    style={{ color: 'var(--color-rose)' }}
                    title="Delete card"
                  >
                    🗑
                  </span>
                </span>
              </button>
            )
          })}

          {isAdding ? (
            <div className="p-4 space-y-2">
              <input
                autoFocus
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Type the question..."
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--color-border)' }}
              />
              <input
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && onSubmit()}
                placeholder="Type the answer..."
                className="w-full rounded-lg border px-3 py-2 text-sm"
                style={{ borderColor: 'var(--color-border)' }}
              />
              <div className="flex justify-end gap-2">
                <Button variant="secondary" className="!px-3 !py-1.5 text-xs" onClick={onCancelAdd}>
                  Cancel
                </Button>
                <Button className="!px-3 !py-1.5 text-xs" onClick={onSubmit}>
                  Add card
                </Button>
              </div>
            </div>
          ) : (
            <button
              onClick={onStartAdd}
              className="w-full text-left px-5 py-3 text-sm font-semibold"
              style={{ color: 'var(--color-green)' }}
            >
              + Add card
            </button>
          )}
        </div>
      )}
    </Card>
  )
}

function formatDuration(ms: number) {
  const totalSeconds = Math.round(ms / 1000)
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}
