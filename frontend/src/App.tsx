import { useEffect } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { Dashboard } from './pages/Dashboard'
import { DeckDetail } from './pages/DeckDetail'
import { NewSubject } from './pages/NewSubject'
import { StudySession } from './pages/StudySession'
import { RaceMode } from './pages/RaceMode'
import { PomodoroTimer } from './pages/PomodoroTimer'
import { IntakeFlow } from './pages/IntakeFlow'
import { Schedule } from './pages/Schedule'
import { db } from './lib/storage'
import { AuthProvider } from './lib/auth'
import { NamePrompt } from './components/NamePrompt'

export default function App() {
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', db.getTheme())
  }, [])

  return (
    <AuthProvider>
      <NamePrompt />
      <HashRouter>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/deck/new" element={<NewSubject />} />
          <Route path="/deck/:subjectId" element={<DeckDetail />} />
          <Route path="/deck/:subjectId/intake" element={<IntakeFlow />} />
          <Route path="/study/:subjectId" element={<StudySession />} />
          <Route path="/race" element={<RaceMode />} />
          <Route path="/race/:subjectId" element={<RaceMode />} />
          <Route path="/pomodoro" element={<PomodoroTimer />} />
          <Route path="/schedule" element={<Schedule />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
