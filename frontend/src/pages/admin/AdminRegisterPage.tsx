import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createFoundItem } from '../../api/foundItemRegister'
import { AuthApiError } from '../../api/studentAuth'
import { adminErrorMessage } from '../../api/adminAuth'
import { useAdminAuth } from '../../auth/AdminAuthContext'
import { AdminHeader } from '../../components/layout/AdminHeader'
import { AdminSearchBrand } from './AdminSearchBrand'
import { adminMenuItems } from '../../components/layout/headerMenus'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'
import { AdminRegisterForm } from './AdminRegisterForm'
import type { RegistrationState } from './useRegistrationState'
import './AdminRegisterPage.css'

export function AdminRegisterPage({ formState }: { formState: RegistrationState }) {
  const navigate = useNavigate(), { logout, refreshSession } = useAdminAuth()
  const pending = formState.pending
  const { options, loadOptions } = formState
  const [logoutOpen, setLogoutOpen] = useState(false), [logoutBusy, setLogoutBusy] = useState(false), [logoutError, setLogoutError] = useState('')
  const ending = useRef(false)
  useEffect(() => {
    let active = true
    void loadOptions().catch(error => {
      if (active && error instanceof AuthApiError && [401, 403].includes(error.status ?? 0)) void refreshSession()
    })
    return () => { active = false }
  }, [loadOptions, refreshSession])
  async function confirmLogout() {
    if (ending.current || pending) return
    ending.current = true; setLogoutBusy(true); setLogoutError('')
    try { await logout(); setLogoutOpen(false); navigate('/admin/login', { replace: true }) }
    catch (error) { setLogoutError(adminErrorMessage(error)) }
    finally { ending.current = false; setLogoutBusy(false) }
  }
  return <div className="a01-page ui-theme" data-ui-theme="admin">
    <AdminHeader brand={<AdminSearchBrand />} userLabel="管理者" logoutDisabled={pending} logoutLoading={logoutBusy}
      homeTo={pending ? null : '/admin/register'} items={pending ? adminMenuItems.map(item => ({ ...item, disabled: true })) : adminMenuItems}
      onLogout={() => { setLogoutError(''); setLogoutOpen(true) }} />
    <AdminRegisterForm options={options.data} optionsLoading={options.loading} optionsError={options.error}
      onRetry={() => { void loadOptions(true).catch(error => { if (error instanceof AuthApiError && [401, 403].includes(error.status ?? 0)) void refreshSession() }) }}
      onSubmit={async (data, files) => {
        try { return await createFoundItem(data, files) }
        catch (error) {
          // A business 403 can mean CSRF failure: only API-30 decides the auth state.
          if (error instanceof AuthApiError && [401, 403].includes(error.status ?? 0)) await refreshSession()
          throw error
        }
      }} state={formState} onSuccess={() => navigate('/admin/search', { state: { foundItemRegistered: true } })} />
    <LogoutConfirmDialog open={logoutOpen} busy={logoutBusy} errorMessage={logoutError} onCancel={() => { if (!ending.current) setLogoutOpen(false) }} onConfirm={() => void confirmLogout()} />
  </div>
}
export { AdminRegisterPage as LostItemRegisterPage }
export default AdminRegisterPage
