import { useAdminAuth } from '../../auth/AdminAuthContext'
import { FoundItemsPage } from '../StudentItemsPage'
import './AdminStudentViewPage.css'

export function AdminStudentViewPage() {
  const { state, logout, refreshSession } = useAdminAuth()
  return <FoundItemsPage mode="adminPreview" userLabel="管理者"
    authenticated={state.status === 'authenticated' || state.status === 'rechecking'}
    logout={logout} refreshSession={refreshSession} />
}
