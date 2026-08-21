import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Header } from '../components/Header'
import { Card, Panel, Eyebrow } from '../components/Surfaces'
import { SubjectPill } from '../components/Pill'
import { SegmentedProgressBar } from '../components/ProgressBar'
import { Button } from '../components/Button'
import { db } from '../lib/storage'
import { useLiveData } from '../lib/useLiveData'
import { isDue, masteryBreakdown } from '../lib/srs'

export function Dashboard() {
  useLiveData()
  const allSubjects = db.getSubjects()
  const subjects = allSubjects.filter((s) => !s.archived)
  const archivedSubjects = allSubjects.filter((s) => s.archived)
  const activeSubjectIds = new Set(subjects.map((s) => s.id))
  const cards = db.getCards().filter((c) => activeSubjectIds.has(c.subjectId))
  const schedule = db.getSchedule()
  const exams = db.getExams()

  const tomorrowSubjects = useMemo(() => {
    const tomorrowDay = (new Date().getDay() + 1) % 7
    const ids = new Set(schedule.filter((s) => s.dayOfWeek === tomorrowDay).map((s) => s.subjectId))
    return subjects.filter((s) => ids.has(s.id))
  }, [schedule, subjects])

  const examsSoon = useMemo(() => {
    const todayStart = new Date().setHours(0, 0, 0, 0)
    const weekAway = todayStart + 7 * 24 * 60 * 60 * 1000
    return exams
      .map((e) => ({ ...e, daysAway: Math.round((new Date(e.date).getTime() - todayStart) / (24 * 60 * 60 * 1000)) }))
      .filter((e) => e.daysAway >= 0 && new Date(e.date).getTime() <= weekAway)
      .sort((a, b) => a.daysAway - b.daysAway)
  }, [exams])

  const dueBySubject = useMemo(() => {
    const map = new Map<string, number>()
    for (const s of subjects) {
      const due = cards.filter((c) => c.subjectId === s.id && c.status === 'active' && isDue(c)).length
      map.set(s.id, due)
    }
    return map
  }, [subjects, cards])

  const totalDue = [...dueBySubject.values()].reduce((a, b) => a + b, 0)
  const topDueSubject = subjects.reduce<{ id: string; due: number } | null>((best, s) => {
    const due = dueBySubject.get(s.id) ?? 0
    if (!best || due > best.due) return { id: s.id, due }
    return best
  }, null)

  const needsReview = [...cards]
    .filter((c) => c.status === 'active' && c.missedCount > 0)
    .sort((a, b) => b.missedCount - a.missedCount)
    .slice(0, 6)

  const sessions = db.getSessions()
  const raceSessions = sessions.filter((s) => s.mode === 'race' && activeSubjectIds.has(s.subjectId))
  const bestRace = raceSessions.sort((a, b) => a.durationMs - b.durationMs)[0]
  const bestRaceSubject = bestRace ? subjects.find((s) => s.id === bestRace.subjectId) : null

  const last14 = useMemo(() => {
    const days: { label: string; accuracy: number | null }[] = []
    const now = new Date()
    for (let i = 13; i >= 0; i--) {
      const day = new Date(now)
      day.setDate(day.getDate() - i)
      const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()
      const dayEnd = dayStart + 24 * 60 * 60 * 1000
      const daySessions = sessions.filter((s) => s.finishedAt >= dayStart && s.finishedAt < dayEnd)
      const accuracy = daySessions.length
        ? daySessions.reduce((a, s) => a + s.accuracy, 0) / daySessions.length
        : null
      days.push({ label: i === 0 ? 'today' : `${i}d ago`, accuracy })
    }
    return days
  }, [sessions])

  const streak = useMemo(() => {
    let count = 0
    const dayMs = 24 * 60 * 60 * 1000
    let cursor = new Date().setHours(0, 0, 0, 0)
    while (true) {
      const has = sessions.some((s) => s.finishedAt >= cursor && s.finishedAt < cursor + dayMs)
      if (!has) break
      count++
      cursor -= dayMs
    }
    return count
  }, [sessions])

  const profileName = db.getProfileName()
  const [showArchived, setShowArchived] = useState(false)

  return (
    <div className="min-h-screen">
      <Header
        center={
          <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
            Good morning{profileName ? `, ${profileName}` : ''}
          </div>
        }
      />

      <main className="mx-auto max-w-6xl px-4 sm:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
        <Panel className="grid grid-cols-1 sm:grid-cols-[auto_1fr_auto] items-center gap-4 sm:gap-8">
          <div className="flex items-center justify-between sm:block">
            <div>
              <Eyebrow style={{ color: '#8fa79a' }}>Current streak</Eyebrow>
              <div className="font-display text-5xl mt-1" style={{ color: 'var(--color-mint)' }}>
                {streak}
                <span className="text-base font-sans ml-1" style={{ color: '#8fa79a' }}>
                  days
                </span>
              </div>
            </div>
            <div className="text-right sm:hidden">
              <div className="font-mono text-xl" style={{ color: 'var(--color-mint)' }}>
                {totalDue === 0 ? '—' : `${totalDue} due`}
              </div>
              <Eyebrow style={{ color: '#8fa79a' }}>across subjects</Eyebrow>
            </div>
          </div>
          <div>
            <Eyebrow style={{ color: '#8fa79a' }}>14-day accuracy</Eyebrow>
            <svg viewBox="0 0 700 90" className="w-full h-16 mt-2">
              <polyline
                fill="none"
                stroke="var(--color-mint)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={last14
                  .map((d, i) => {
                    const x = (i / (last14.length - 1)) * 680 + 10
                    const y = d.accuracy === null ? 70 : 80 - (d.accuracy / 100) * 60
                    return `${x},${y}`
                  })
                  .join(' ')}
              />
            </svg>
          </div>
          <div className="text-right hidden sm:block">
            <div className="font-mono text-xl" style={{ color: 'var(--color-mint)' }}>
              {totalDue === 0 ? '—' : `${totalDue} due`}
            </div>
            <Eyebrow style={{ color: '#8fa79a' }}>across subjects</Eyebrow>
          </div>
        </Panel>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <Card>
            <Eyebrow>Due today</Eyebrow>
            <div className="font-display text-2xl mt-1">
              {totalDue === 0 ? 'All caught up' : `${totalDue} cards`}
            </div>
            {topDueSubject && topDueSubject.due > 0 && (
              <Link
                to={`/study/${topDueSubject.id}`}
                className="mt-6 inline-block text-sm font-semibold"
                style={{ color: 'var(--color-green)' }}
              >
                Review {subjects.find((s) => s.id === topDueSubject.id)?.name} →
              </Link>
            )}

            {tomorrowSubjects.length > 0 && (
              <div className="mt-4">
                <Eyebrow>Tomorrow</Eyebrow>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {tomorrowSubjects.map((s) => (
                    <Link key={s.id} to={`/deck/${s.id}`}>
                      <SubjectPill subject={s} />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {examsSoon.length > 0 && (
              <div className="mt-4">
                <Eyebrow style={{ color: 'var(--color-rose)' }}>Exam this week</Eyebrow>
                <div className="mt-1.5 space-y-1">
                  {examsSoon.map((e) => {
                    const subject = subjects.find((s) => s.id === e.subjectId)
                    if (!subject) return null
                    return (
                      <Link key={e.id} to={`/deck/${e.subjectId}`} className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-1.5">
                          {subject.icon} {subject.name}
                        </span>
                        <span className="font-mono text-xs" style={{ color: 'var(--color-rose)' }}>
                          {e.daysAway === 0 ? 'today' : `${e.daysAway}d`}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            )}

            {schedule.length === 0 ? (
              <Link to="/schedule">
                <Button variant="secondary" className="mt-4 w-full text-xs !py-2">
                  📅 Input your schedule
                </Button>
              </Link>
            ) : (
              <Link
                to="/schedule"
                className="mt-4 block text-xs font-semibold"
                style={{ color: 'var(--color-amber)' }}
              >
                Have an exam coming up? Give me the dates →
              </Link>
            )}
          </Card>

          <Card>
            <Eyebrow>Start session</Eyebrow>
            <div className="font-display text-2xl mt-1">Pomodoro block</div>
            <div className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
              30m study · 5m short · 5m prep
            </div>
            <Link to="/pomodoro">
              <Button className="mt-6 w-full">Begin block</Button>
            </Link>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <Eyebrow>Race mode</Eyebrow>
              {bestRace && <span className="text-xs" style={{ color: 'var(--color-muted)' }}>Personal best</span>}
            </div>
            {bestRace ? (
              <div className="flex gap-6 mt-1">
                <div>
                  <div className="font-mono text-2xl">{formatDuration(bestRace.durationMs)}</div>
                  <Eyebrow>Best time</Eyebrow>
                </div>
                <div>
                  <div className="font-mono text-2xl">{Math.round(bestRace.accuracy)}%</div>
                  <Eyebrow>Accuracy</Eyebrow>
                </div>
              </div>
            ) : (
              <div className="font-display text-2xl mt-1">No runs yet</div>
            )}
            <div className="mt-3">
              {bestRaceSubject ? (
                <div className="flex items-center gap-2">
                  <Eyebrow>🏆 Best subject</Eyebrow>
                  <SubjectPill subject={bestRaceSubject} />
                </div>
              ) : (
                <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                  Pick any subject
                </div>
              )}
            </div>
            <Link to="/race">
              <Button variant="secondary" className="mt-6 w-full">
                {bestRace ? 'Beat your record' : 'Start a race'}
              </Button>
            </Link>
          </Card>
        </div>

        {needsReview.length > 0 && (
          <section>
            <h2 className="font-display text-xl mb-3">Needs Review</h2>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {needsReview.map((c) => {
                const subject = subjects.find((s) => s.id === c.subjectId)
                return (
                  <Card key={c.id} className="min-w-[220px]">
                    {subject && <SubjectPill subject={subject} />}
                    <div className="font-semibold mt-3">{c.term}</div>
                    <div className="text-sm mt-1" style={{ color: 'var(--color-amber)' }}>
                      ×{c.missedCount} missed
                    </div>
                  </Card>
                )
              })}
            </div>
          </section>
        )}

        <section>
          <h2 className="font-display text-xl mb-3">Subject Folders</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {subjects.map((s) => {
              const subjectCards = cards.filter((c) => c.subjectId === s.id && c.status === 'active')
              const { fresh, learning, mastered } = masteryBreakdown(subjectCards)
              return (
                <Link key={s.id} to={`/deck/${s.id}`}>
                  <Card>
                    <div className="text-2xl">{s.icon}</div>
                    <div className="font-semibold mt-3">{s.name}</div>
                    <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                      {subjectCards.length} cards
                    </div>
                    <div className="mt-3">
                      <SegmentedProgressBar
                        segments={[
                          { value: fresh, color: 'var(--color-border)' },
                          { value: learning, color: 'var(--color-amber)' },
                          { value: mastered, color: 'var(--color-green)' },
                        ]}
                      />
                    </div>
                  </Card>
                </Link>
              )
            })}
            <Link to="/deck/new">
              <Card className="border-dashed flex flex-col items-center justify-center text-center h-full min-h-[140px]">
                <div className="text-xl" style={{ color: 'var(--color-muted)' }}>
                  +
                </div>
                <div className="text-sm mt-1" style={{ color: 'var(--color-muted)' }}>
                  Add subject
                </div>
              </Card>
            </Link>
          </div>
        </section>

        {archivedSubjects.length > 0 && (
          <section>
            <button
              onClick={() => setShowArchived((v) => !v)}
              className="text-sm font-semibold flex items-center gap-1.5"
              style={{ color: 'var(--color-muted)' }}
            >
              <span>{showArchived ? '▾' : '▸'}</span>
              Archived ({archivedSubjects.length})
            </button>
            {showArchived && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5 mt-3">
                {archivedSubjects.map((s) => (
                  <Link key={s.id} to={`/deck/${s.id}`}>
                    <Card className="opacity-60">
                      <div className="text-2xl">{s.icon}</div>
                      <div className="font-semibold mt-3">{s.name}</div>
                      <div className="text-xs" style={{ color: 'var(--color-muted)' }}>
                        Archived
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  )
}

function formatDuration(ms: number) {
  const totalSeconds = Math.round(ms / 1000)
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}
