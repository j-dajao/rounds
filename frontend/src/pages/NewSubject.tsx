import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Header } from '../components/Header'
import { Card } from '../components/Surfaces'
import { Button } from '../components/Button'
import { db, uid } from '../lib/storage'
import type { Subject } from '../lib/types'

const ACCENTS: Subject['accent'][] = ['gray', 'amber', 'tan', 'rose', 'teal', 'red']

export function NewSubject() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('📘')
  const [accent, setAccent] = useState<Subject['accent']>('teal')

  function create() {
    if (!name.trim()) return
    const subject: Subject = { id: uid('subject'), name: name.trim(), icon, accent }
    db.addSubject(subject)
    navigate(`/deck/${subject.id}`)
  }

  return (
    <div className="min-h-screen">
      <Header breadcrumb={[{ label: 'Dashboard', to: '/' }, { label: 'New subject' }]} />
      <div className="mx-auto max-w-md px-8 py-16">
        <h1 className="font-display text-2xl mb-6">Add a subject</h1>
        <Card className="space-y-4">
          <div>
            <label className="text-xs" style={{ color: 'var(--color-muted)' }}>
              Name
            </label>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Toxicology"
              className="w-full rounded-lg border px-3 py-2 mt-1"
              style={{ borderColor: 'var(--color-border)' }}
            />
          </div>
          <div>
            <label className="text-xs" style={{ color: 'var(--color-muted)' }}>
              Icon (emoji)
            </label>
            <input
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              className="w-full rounded-lg border px-3 py-2 mt-1"
              style={{ borderColor: 'var(--color-border)' }}
            />
          </div>
          <div>
            <label className="text-xs" style={{ color: 'var(--color-muted)' }}>
              Accent
            </label>
            <div className="flex gap-2 mt-1">
              {ACCENTS.map((a) => (
                <button
                  key={a}
                  onClick={() => setAccent(a)}
                  className="h-7 w-7 rounded-full border-2"
                  style={{
                    background: `var(--color-${a === 'gray' ? 'border' : a === 'tan' ? 'amber' : a})`,
                    borderColor: accent === a ? 'var(--color-ink)' : 'transparent',
                  }}
                />
              ))}
            </div>
          </div>
          <Button className="w-full" onClick={create} disabled={!name.trim()}>
            Create subject
          </Button>
        </Card>
      </div>
    </div>
  )
}
