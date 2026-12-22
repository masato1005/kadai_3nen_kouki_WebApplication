import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthContext'

export function RequireStudent({ children }: { children: ReactNode }) {
  const { state, refreshSession } = useAuth()
  if (state.status === 'checking') return <main className="student-session container py-5" role="status">ログイン状態を確認しています…</main>
  if (state.status === 'guest') return <Navigate to="/login" replace />
  if (state.status === 'unavailable') return <main className="student-session container py-5">
    <h1 className="h4">ログイン状態を確認できません</h1><p role="alert">{state.message}</p>
    <button className="btn btn-dark" onClick={() => void refreshSession()}>ログイン状態を再確認</button>
  </main>
  return children
}
