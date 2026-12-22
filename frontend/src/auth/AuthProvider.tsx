import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AuthApiError, authErrorMessage, getCsrfToken, getStudentMe, studentLogin, studentLogout } from '../api/studentAuth'
import type { LoginInput } from '../api/studentAuth'
import { AuthContext } from './AuthContext'
import type { AuthState } from './AuthContext'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'checking' })
  const generation = useRef(0)
  const loadSession = useCallback(async (current: number, active: () => boolean) => {
    try {
      await getCsrfToken()
      const student = await getStudentMe()
      if (active() && current === generation.current) setState({ status: 'authenticated', student })
    } catch (error) {
      if (!active() || current !== generation.current) return
      setState(error instanceof AuthApiError && error.status === 401 ? { status: 'guest' }
        : { status: 'unavailable', message: authErrorMessage(error), recoveryRequired: false })
    }
  }, [])
  const refreshSession = useCallback(async () => {
    const current = ++generation.current
    setState({ status: 'checking' })
    await loadSession(current, () => true)
  }, [loadSession])
  useEffect(() => {
    let active = true
    void loadSession(++generation.current, () => active)
    return () => { active = false }
  }, [loadSession])

  async function login(input: LoginInput) {
    const current = ++generation.current
    const student = await studentLogin(input)
    try {
      // セッションとCSRFトークンの更新を完了してから画面遷移する。
      await getCsrfToken()
      if (current === generation.current) setState({ status: 'authenticated', student })
    } catch (error) {
      if (current === generation.current) setState({ status: 'unavailable', recoveryRequired: true,
        message: 'ログイン後の通信を完了できませんでした。ログイン状態を再確認してください。' })
      throw error
    }
  }
  async function logout() {
    generation.current++
    try { await studentLogout() } catch (error) {
      if (!(error instanceof AuthApiError) || error.status !== 401) throw error
    }
    setState({ status: 'guest' })
    try { await getCsrfToken() } catch { /* 次回のログイン前に再取得する。 */ }
  }
  return <AuthContext.Provider value={{ state, refreshSession, login, logout }}>{children}</AuthContext.Provider>
}
