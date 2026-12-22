import { Navigate, Outlet } from 'react-router-dom'
import { useAdminAuth } from './AdminAuthContext'
import './RequireAdmin.css'

export function RequireAdmin() {
  const { state, refreshSession } = useAdminAuth()
  if (state.status === 'checking') return <main className="admin-session" role="status">管理者のログイン状態を確認しています…</main>
  if (state.status === 'unavailable') return <main className="admin-session"><div className="admin-session__content">
    <h1>ログイン状態を確認できません</h1><p role="alert">{state.message}</p>
    <button type="button" className="btn btn-outline-dark mt-3" onClick={() => void refreshSession()}>ログイン状態を再確認</button>
  </div></main>
  if (state.status !== 'authenticated' && state.status !== 'rechecking') return <Navigate to="/admin/login" replace />
  const pending = state.status === 'rechecking'
  const block = (event: { preventDefault: () => void; stopPropagation: () => void }) => {
    if (!pending) return
    event.preventDefault()
    event.stopPropagation()
  }
  return <div className="admin-auth-boundary" aria-busy={pending || undefined}
    onPointerDownCapture={block} onClickCapture={block} onKeyDownCapture={block} onSubmitCapture={block}>
    <Outlet />
    {pending && <div className="admin-auth-rechecking" role="status" aria-live="polite">
      <span>管理者のログイン状態を確認しています…</span>
    </div>}
  </div>
}
