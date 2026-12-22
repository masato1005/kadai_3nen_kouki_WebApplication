import { lazy, Suspense, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { RequireStudent } from './auth/RequireStudent'
import { AdminAuthProvider } from './auth/AdminAuthProvider'
import { RequireAdmin } from './auth/RequireAdmin'
import { useAdminAuth } from './auth/AdminAuthContext'
import { ADMIN_SCREENS } from './auth/adminRoutes'
import { StudentItemsPage } from './pages/StudentItemsPage'
import { LostItemManagePage } from './pages/student/LostItemManagePage'
import { LossReportRegisterPage } from './pages/student/LossReportRegisterPage'
import { LossReportUpdatePage } from './pages/student/LossReportUpdatePage'
import { BookmarkPage } from './pages/student/BookmarkPage'
import { ReceiveGuidePage } from './pages/student/ReceiveGuidePage'
import { StudentLoginPage } from './pages/StudentLoginPage'
import { AdminLogin } from './pages/auth/AdminLogin'
import { AdminSearchMemoryProvider } from './pages/admin/AdminSearchMemoryProvider'
import { useRegistrationState } from './pages/admin/useRegistrationState'
import { AdminRegisterPage } from './pages/admin/AdminRegisterPage'
import { AdminEditPage } from './pages/admin/AdminEditPage'
import { AdminReturnPage } from './pages/admin/AdminReturnPage'
import { AdminDisposePage } from './pages/admin/AdminDisposePage'
import { AdminSessionPage } from './pages/admin/AdminSessionPage'
import { AdminStudentViewPage } from './pages/admin/AdminStudentViewPage'
import AdminSearchDummyPage from './pages/admin/AdminSearchDummyPage'

// The production build removes the preview module and route entirely.
const UiPreviewPage = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/UiPreviewPage'))
  : null

const A01PreviewPage = import.meta.env.DEV
  ? lazy(() => import('./pages/dev/A01PreviewPage'))
  : null

function StudentApplication() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<StudentLoginPage />} />

        <Route
          path="/student/items"
          element={<RequireStudent><StudentItemsPage /></RequireStudent>}
        />

        <Route
          path="/student/lost-items"
          element={<RequireStudent><LostItemManagePage /></RequireStudent>}
        />

        <Route
          path="/student/lost-items/register"
          element={
            <RequireStudent>
              <LossReportRegisterPage />
            </RequireStudent>
          }
        />

        <Route
          path="/student/lost-items/:reportId/edit"
          element={
            <RequireStudent>
              <LossReportUpdatePage />
            </RequireStudent>
          }
        />

        <Route
          path="/student/lost-items/closed"
          element={
            <RequireStudent>
              <LostItemManagePage key="closed" ended />
            </RequireStudent>
          }
        />

        <Route
          path="/student/bookmarks"
          element={<RequireStudent><BookmarkPage /></RequireStudent>}
        />

        <Route
          path="/student/guide"
          element={<RequireStudent><ReceiveGuidePage /></RequireStudent>}
        />

        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </AuthProvider>
  )
}

function AdminApplication() {
  return (
    <AdminAuthProvider>
      <AdminSearchMemoryProvider>
        <AdminRoutes />
      </AdminSearchMemoryProvider>
    </AdminAuthProvider>
  )
}

function AdminRoutes() {
  const { state } = useAdminAuth()
  const { pathname } = useLocation()
  const registration = useRegistrationState()
  const key = `${pathname}:${state.status === 'guest' || state.status === 'locked' ? 'ended' : 'active'}`
  const [previous, setPrevious] = useState(key)

  if (previous !== key) {
    setPrevious(key)
    registration.reset(key.endsWith(':ended'))
  }

  return (
    <Routes>
      <Route path="login" element={<AdminLogin />} />
      <Route path="search/dummy" element={<AdminSearchDummyPage />} />

      <Route element={<RequireAdmin />}>
        <Route path="found-items/:itemId/return" element={<AdminReturnPage />} />

        {ADMIN_SCREENS.map(screen => {
          let element

          switch (screen.id) {
            case 'A-01':
              element = <AdminRegisterPage formState={registration} />
              break
            case 'A-03':
              element = <AdminEditPage />
              break
            case 'A-04':
              element = <AdminReturnPage />
              break
            case 'A-05':
              element = <AdminDisposePage />
              break
            case 'A-06':
              element = <AdminStudentViewPage />
              break
            default:
              element = <AdminSessionPage screen={screen} />
          }

          return <Route key={screen.id} path={screen.path} element={element} />
        })}
      </Route>

      <Route path="*" element={<Navigate to="/admin/register" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {UiPreviewPage && (
          <Route
            path="/ui-preview"
            element={
              <Suspense fallback={<p role="status">プレビューを読み込んでいます…</p>}>
                <UiPreviewPage />
              </Suspense>
            }
          />
        )}
        {A01PreviewPage && (
          <Route
            path="/dev/a01"
            element={
              <Suspense fallback={<p role="status">プレビューを読み込んでいます…</p>}>
                <A01PreviewPage />
              </Suspense>
            }
          />
        )}
        <Route path="/admin/*" element={<AdminApplication />} />
        <Route path="/*" element={<StudentApplication />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App