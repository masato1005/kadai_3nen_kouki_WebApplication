import { createContext, useContext } from 'react'
import type { LoginInput, Student } from '../api/studentAuth'

export type AuthState =
  | { status: 'checking' }
  | { status: 'guest' }
  | { status: 'authenticated'; student: Student }
  | { status: 'unavailable'; message: string; recoveryRequired: boolean }
export type AuthContextValue = {
  state: AuthState
  refreshSession: () => Promise<void>
  login: (input: LoginInput) => Promise<void>
  logout: () => Promise<void>
}
export const AuthContext = createContext<AuthContextValue | null>(null)
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('AuthProvider is required')
  return context
}
