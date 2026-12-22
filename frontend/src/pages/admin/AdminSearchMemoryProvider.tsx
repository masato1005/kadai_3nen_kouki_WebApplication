import { useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useAdminAuth } from '../../auth/AdminAuthContext'
import { AdminSearchMemory, AdminSearchMemoryContext } from './adminSearchMemory'
export function AdminSearchMemoryProvider({ children }: { children: ReactNode }) {
  const [memory] = useState(() => new AdminSearchMemory())
  const { pathname } = useLocation()
  const { state } = useAdminAuth()
  const inSearchFlow = ['/admin/search', '/admin/manage', '/admin/return'].includes(pathname) || /^\/admin\/found-items\/\d+\/return$/.test(pathname)
  useLayoutEffect(() => {
    if (state.status === 'guest' || state.status === 'locked' ||
      !inSearchFlow) memory.clear()
    else if (pathname !== '/admin/search') memory.enterDetail()
  }, [pathname, state.status, memory, inSearchFlow])
  useLayoutEffect(() => {
    if (!inSearchFlow) return
    const previous = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => { history.scrollRestoration = previous }
  }, [pathname, inSearchFlow])
  return <AdminSearchMemoryContext.Provider value={memory}>{children}</AdminSearchMemoryContext.Provider>
}
