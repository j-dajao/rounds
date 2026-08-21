import { useState } from 'react'
import { Header } from '../components/Header'
import { Card } from '../components/Surfaces'
import { Button } from '../components/Button'
import { db, uid } from '../lib/storage'
import { useLiveData } from '../lib/useLiveData'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function Schedule() {
  useLiveData()
  const subjects = db.getSubjects().filter((s) => !s.archived)
  const schedule = db.getSchedule()
  const exams = [...db.getExams()].sort((a, b) => a.date.localeCompare(b.date))

  const [newDay, setNewDay] = useState(1)
  const [newSubjectId, setNewSubjectId] = useState(subjects[0]?.id ?? '')
  const [examSubjectId, setExamSubjectId] = useState(subjects[0]?.id ?? '')
  const [examDate, setExamDate] = useState('')
  const [examLabel, setExamLabel] = useState('')

  function addScheduleEntry() {
    if (!newSubjectId) return
    db.addScheduleEntry({ id: uid('sched'), subjectId: newSubjectId, dayOfWeek: newDay })
  }

  function addExam() {
    if (!examSubjectId || !examDate) return
    db.addExam({ id: uid('exam'), subjectId: examSubjectId, date: examDate, label: examLabel.trim() || undefined })
    setExamDate('')
    setExamLabel('')
  }

  const today = new Date()
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()

  return (
    <div className="min-h-screen">
      <Header breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: 'Schedule' }]} />
      <main className="mx-auto max-w-2xl px-8 py-8 space-y-8">
        {subjects.length === 0 && (
          <Card className="text-sm text-center" style={{ color: 'var(--color-muted)' }}>
            Add a subject first from the dashboard before setting up your schedule.
          </Card>
        )}

        <section>
          <h1 className="font-display text-2xl mb-1">Weekly classes</h1>
          <p className="text-sm mb-4" style={{ color: 'var(--color-muted)' }}>
            Which subject do you have class for on each day?
          </p>

          {subjects.length > 0 && (
            <Card className="flex items-center gap-2 mb-4 flex-wrap">
              <select
                value={newDay}
                onChange={(e) => setNewDay(Number(e.target.value))}
                className="rounded-lg border px-2 py-2 text-sm"
                style={{ borderColor: 'var(--color-border)' }}
              >
                {DAYS.map((d, i) => (
                  <option key={i} value={i}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={newSubjectId}
                onChange={(e) => setNewSubjectId(e.target.value)}
                className="rounded-lg border px-2 py-2 text-sm flex-1"
                style={{ borderColor: 'var(--color-border)' }}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.icon} {s.name}
                  </option>
                ))}
              </select>
              <Button className="!px-3 !py-2 text-xs" onClick={addScheduleEntry}>
                + Add
              </Button>
            </Card>
          )}

          <div className="space-y-2">
            {DAYS.map((day, dayIdx) => {
              const entries = schedule.filter((s) => s.dayOfWeek === dayIdx)
              if (entries.length === 0) return null
              return (
                <div key={dayIdx} className="flex items-center gap-3 text-sm">
                  <span className="w-24 font-semibold shrink-0">{day}</span>
                  <div className="flex flex-wrap gap-2 flex-1">
                    {entries.map((entry) => {
                      const subject = subjects.find((s) => s.id === entry.subjectId)
                      return (
                        <span
                          key={entry.id}
                          className="inline-flex items-center gap-2 rounded-full border px-3 py-1"
                          style={{ borderColor: 'var(--color-border)' }}
                        >
                          {subject ? `${subject.icon} ${subject.name}` : 'Unknown subject'}
                          <button onClick={() => db.deleteScheduleEntry(entry.id)} style={{ color: 'var(--color-rose)' }}>
                            ✕
                          </button>
                        </span>
                      )
                    })}
                  </div>
                </div>
              )
            })}
            {schedule.length === 0 && subjects.length > 0 && (
              <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                No classes added yet.
              </div>
            )}
          </div>
        </section>

        <section>
          <h2 className="font-display text-xl mb-1">Have an exam coming up?</h2>
          <p className="text-sm mb-4" style={{ color: 'var(--color-muted)' }}>
            Give me the dates — subjects with an exam soon will get flagged on your dashboard.
          </p>

          {subjects.length > 0 && (
            <Card className="flex items-center gap-2 mb-4 flex-wrap">
              <select
                value={examSubjectId}
                onChange={(e) => setExamSubjectId(e.target.value)}
                className="rounded-lg border px-2 py-2 text-sm"
                style={{ borderColor: 'var(--color-border)' }}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.icon} {s.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="rounded-lg border px-2 py-2 text-sm"
                style={{ borderColor: 'var(--color-border)' }}
              />
              <input
                value={examLabel}
                onChange={(e) => setExamLabel(e.target.value)}
                placeholder="e.g. Revalida (optional)"
                className="rounded-lg border px-2 py-2 text-sm flex-1 min-w-[120px]"
                style={{ borderColor: 'var(--color-border)' }}
              />
              <Button className="!px-3 !py-2 text-xs" disabled={!examDate} onClick={addExam}>
                + Add
              </Button>
            </Card>
          )}

          <div className="space-y-2">
            {exams.map((exam) => {
              const subject = subjects.find((s) => s.id === exam.subjectId)
              const daysAway = Math.round((new Date(exam.date).getTime() - todayStart) / (24 * 60 * 60 * 1000))
              return (
                <Card key={exam.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 !py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-semibold text-sm">
                      {subject ? `${subject.icon} ${subject.name}` : 'Unknown subject'}
                    </span>
                    {exam.label && (
                      <span className="text-sm" style={{ color: 'var(--color-muted)' }}>
                        {exam.label}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3">
                    <span className="text-xs font-mono" style={{ color: daysAway <= 3 ? 'var(--color-rose)' : 'var(--color-muted)' }}>
                      {new Date(exam.date).toLocaleDateString()} ·{' '}
                      {daysAway < 0 ? 'passed' : daysAway === 0 ? 'today' : `${daysAway}d away`}
                    </span>
                    <button onClick={() => db.deleteExam(exam.id)} style={{ color: 'var(--color-rose)' }}>
                      🗑
                    </button>
                  </div>
                </Card>
              )
            })}
            {exams.length === 0 && (
              <div className="text-sm" style={{ color: 'var(--color-muted)' }}>
                No exams added yet.
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
