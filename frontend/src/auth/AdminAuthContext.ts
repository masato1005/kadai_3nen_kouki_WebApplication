import { createContext, useContext } from 'react'

export type AdminAuthState =
  | { status: 'checking' }
  | { status: 'rechecking' }
  | { status: 'guest'; message?: string }
  | { status: 'authenticated' }
  | { status: 'unavailable'; message: string }
  | { status: 'locked'; message: string; ending: boolean }
export type AdminAuthValue = {
  state: AdminAuthState
  login: (pin: string) => Promise<void>
  logout: () => Promise<void>
  refreshSession: () => Promise<void>
  retryLogout: () => Promise<void>
}
export const AdminAuthContext = createContext<AdminAuthValue | null>(null)
export function useAdminAuth(): AdminAuthValue {
  const context = useContext(AdminAuthContext)
  if (!context) throw new Error('AdminAuthProvider is required')
  return context
}
