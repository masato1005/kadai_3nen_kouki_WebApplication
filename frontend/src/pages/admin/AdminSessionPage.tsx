import { useRef, useState } from 'react'
import { Toast, ToastRegion } from '../../components/ui/Toast'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAdminAuth } from '../../auth/AdminAuthContext'
import { adminErrorMessage } from '../../api/adminAuth'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'
import { ADMIN_SCREENS } from '../../auth/adminRoutes'
import type { AdminScreen } from '../../auth/adminRoutes'
import AdminSearchPage from './AdminSearchPage';

// 認証・ロックを確認するための受け皿。登録・検索などの既存画面や業務APIは変更しない。
export function AdminSessionPage({ screen }: { screen: AdminScreen }) {
  const location = useLocation(), navigate = useNavigate()
  const notice: unknown = location.state
  const registered = screen.id === 'A-02' && notice !== null && typeof notice === 'object' && 'foundItemRegistered' in notice && notice.foundItemRegistered === true
  const { logout } = useAdminAuth()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const inFlight = useRef(false)
  async function confirmLogout() {
    if (inFlight.current) return
    inFlight.current = true; setBusy(true); setMessage('')
    try { await logout(); setOpen(false) } catch (error) { setMessage(adminErrorMessage(error)) }
    finally { inFlight.current = false; setBusy(false) }
  }

  // A-02（拾得物検索）の場合はAdminSearchPageをそのまま表示する
  if (screen.id === 'A-02') {
    return <AdminSearchPage />;
  }

  return <main className="admin-session"><div className="admin-session__content">
    <header className="d-flex flex-wrap gap-3 justify-content-between align-items-center border-bottom pb-3">
      <span className="fw-bold">落し物管理／管理者</span>
      <button type="button" className="btn btn-outline-dark" disabled={busy} aria-haspopup="dialog"
        onClick={event => { event.currentTarget.focus(); setMessage(''); setOpen(true) }}>ログアウト</button>
    </header>
    <nav className="admin-session__nav" aria-label="管理者画面">
      {ADMIN_SCREENS.map(value => <Link key={value.id} to={`/admin/${value.path}`}>{value.id} {value.title}</Link>)}
    </nav>
    {registered && <ToastRegion className="a01-registration-notice"><Toast theme="admin" title="拾得物を登録しました" onDismiss={() => navigate(location.pathname, { replace: true, state: null })} /></ToastRegion>}
    <h1>{screen.id} {screen.title}</h1>
    {screen.id === 'A-03' && /^[1-9][0-9]*$/.test(new URLSearchParams(location.search).get('itemId') ?? '') && <Link className="btn btn-outline-warning" to={'/admin/return?itemId=' + new URLSearchParams(location.search).get('itemId')}>返却手続き</Link>}
    <p>管理者認証の確認用仮画面です。画面の業務機能は別作業で接続します。</p>
    <LogoutConfirmDialog open={open} busy={busy} errorMessage={message}
      onCancel={() => { if (!inFlight.current) setOpen(false) }} onConfirm={() => void confirmLogout()} />
  </div></main>
}