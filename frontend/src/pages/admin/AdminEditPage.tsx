import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthApiError } from '../../api/studentAuth'
import { adminErrorMessage } from '../../api/adminAuth'
import { useAdminAuth } from '../../auth/AdminAuthContext'
import { AdminHeader } from '../../components/layout/AdminHeader'
import { AdminSearchBrand } from './AdminSearchBrand'
import { adminMenuItems } from '../../components/layout/headerMenus'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'
import { Toast, ToastRegion } from '../../components/ui/Toast'
import { AdminEditForm } from './AdminEditForm'
import { useFoundItemEdit } from './useFoundItemEdit'
import { foundItemEditPaths } from './foundItemEditModel'
import './AdminRegisterPage.css' // A-01のフォームレイアウト(a01-*)を流用している
import './AdminEditPage.css'

/** A-03 拾得物情報管理画面。URL: /admin/manage?itemId=123（foundItemEditPaths.edit） */
export function AdminEditPage() {
  const [params] = useSearchParams()
  const raw = params.get('itemId'), itemId = Number(raw)
  // itemId が無い/不正なら編集対象が決まらないので検索画面へ戻す（直接URLを開いた場合など）。
  if (!raw || !/^\d+$/.test(raw) || !Number.isInteger(itemId) || itemId < 1) return <Navigate to={foundItemEditPaths.search} replace />
  // itemIdごとに状態を作り直す（別の拾得物へ移ったとき前の入力が残らない）。
  return <AdminEditScreen key={itemId} itemId={itemId} />
}

function AdminEditScreen({ itemId }: { itemId: number }) {
  const navigate = useNavigate(), { logout, refreshSession } = useAdminAuth()
  // 業務APIの403はCSRF失敗の可能性があるため、認証状態の判定はAPI-30(refreshSession)に任せる。
  const onAuthError = useCallback((error: unknown) => {
    if (error instanceof AuthApiError && [401, 403].includes(error.status ?? 0)) void refreshSession()
  }, [refreshSession])
  const location = useLocation()
  const [returnNotice, setReturnNotice] = useState(() => location.state?.foundItemReturned === true)
  useEffect(() => {
    if (location.state?.foundItemReturned === true) navigate(location.pathname + location.search, { replace: true, state: null })
  }, [location.state, location.pathname, location.search, navigate])
  const store = useFoundItemEdit(itemId, onAuthError)
  const pending = store.pending
  const [logoutOpen, setLogoutOpen] = useState(false), [logoutBusy, setLogoutBusy] = useState(false), [logoutError, setLogoutError] = useState('')
  const ending = useRef(false)
  async function confirmLogout() {
    if (ending.current || pending) return
    ending.current = true; setLogoutBusy(true); setLogoutError('')
    try { await logout(); setLogoutOpen(false); navigate('/admin/login', { replace: true }) }
    catch (error) { setLogoutError(adminErrorMessage(error)) }
    finally { ending.current = false; setLogoutBusy(false) }
  }
  return <div className="a01-page a03-page ui-theme" data-ui-theme="admin">
    <AdminHeader brand={<AdminSearchBrand />} userLabel="管理者" logoutDisabled={pending} logoutLoading={logoutBusy}
      homeTo={pending ? null : '/admin/register'} items={pending ? adminMenuItems.map(item => ({ ...item, disabled: true })) : adminMenuItems}
      onLogout={() => { setLogoutError(''); setLogoutOpen(true) }} />
    {returnNotice && <ToastRegion className="a04-return-notice"><Toast className="a03-toast" tone="success" theme="admin" title="返却手続きが完了しました。" onDismiss={() => setReturnNotice(false)} /></ToastRegion>}
    <AdminEditForm store={store} onBack={() => navigate(foundItemEditPaths.search)}
      onReturn={() => navigate(foundItemEditPaths.returnProcess(itemId))} />
    <LogoutConfirmDialog open={logoutOpen} busy={logoutBusy} errorMessage={logoutError} onCancel={() => { if (!ending.current) setLogoutOpen(false) }} onConfirm={() => void confirmLogout()} />
  </div>
}
export default AdminEditPage
