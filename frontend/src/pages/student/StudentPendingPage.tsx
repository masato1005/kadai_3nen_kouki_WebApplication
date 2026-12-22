import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { authErrorMessage } from '../../api/studentAuth'
import { StudentHeader } from '../../components/layout/StudentHeader'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'

/** Navigation placeholder only; replace with each screen's implementation later. */
export function StudentPendingPage({ title, screen, selectedId }: { title: string; screen: string; selectedId: string }) {
  const { state, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (state.status !== 'authenticated') return null
  return <div className="s01-page ui-theme" data-ui-theme="student">
    <StudentHeader userLabel={state.student.studentId} selectedId={selectedId} onLogout={() => setOpen(true)} />
    <PageContainer><PageTitle>{title}</PageTitle><p>{screen}：現在準備中です</p><Link to="/student/items">拾得物検索へ戻る</Link></PageContainer>
    <LogoutConfirmDialog open={open} busy={busy} errorMessage={error} onCancel={() => setOpen(false)} onConfirm={() => {
      if (busy) return
      setBusy(true); setError('')
      void logout().catch(reason => setError(authErrorMessage(reason))).finally(() => setBusy(false))
    }} />
  </div>
}
