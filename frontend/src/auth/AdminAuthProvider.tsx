import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { adminLogin, adminLogout, verifyAdminSession } from '../api/adminAuth'
import { AuthApiError, getCsrfToken } from '../api/studentAuth'
import { AdminAuthContext } from './AdminAuthContext'
import type { AdminAuthState } from './AdminAuthContext'
import { ADMIN_ACTIVITY_KEY, ADMIN_IDLE_MINUTES, ADMIN_IDLE_MS, adminActivityExpired, readAdminActivity } from './adminSession'
import type { AdminActivity } from './adminSession'

const IDLE_MESSAGE = `${ADMIN_IDLE_MINUTES}分間操作がなかったためロックしました。再度PINを入力してください。`

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const [state, setState] = useState<AdminAuthState>({ status: 'checking' })
  const stateRef = useRef(state)
  const mounted = useRef(true)
  const generation = useRef(0)
  const ending = useRef<Promise<void> | null>(null)
  const verification = useRef<Promise<void> | null>(null)
  const authenticating = useRef<Promise<void> | null>(null)
  const postLoginCsrfPending = useRef(false)
  const confirmedLogin = useRef(false)
  const invalidate = useCallback(() => {
    generation.current++; verification.current = null; authenticating.current = null; confirmedLogin.current = false
    postLoginCsrfPending.current = false
  }, [])
  const publish = useCallback((next: AdminAuthState) => {
    stateRef.current = next
    if (mounted.current) setState(next)
  }, [])
  const read = useCallback(() => {
    try { return readAdminActivity(window.localStorage) } catch { return null }
  }, [])
  const save = useCallback((activity: AdminActivity) => {
    window.localStorage.setItem(ADMIN_ACTIVITY_KEY, JSON.stringify(activity))
  }, [])

  const endLockedSession = useCallback((message = IDLE_MESSAGE): Promise<void> => {
    if (ending.current) {
      // A manual logout can still be in flight when the idle deadline is reached.
      if (stateRef.current.status !== 'locked') {
        const activity = { lastActivity: read()?.lastActivity ?? Date.now(), locked: true, pendingLogout: true }
        try { save(activity) } catch { /* The UI remains locked even without storage. */ }
        publish({ status: 'locked', message, ending: true })
      }
      return ending.current
    }
    invalidate()
    publish({ status: 'locked', message, ending: true })
    const activity = { lastActivity: read()?.lastActivity ?? Date.now(), locked: true, pendingLogout: true }
    try { save(activity) } catch { /* 保存できなくても、画面を遮断してサーバーの終了処理を試みる。 */ }
    const operation = (async () => {
      try {
        await adminLogout()
        if (!mounted.current) return
        try { save({ ...activity, pendingLogout: false }) } catch { /* 次回もサーバー側で確認する。 */ }
        publish({ status: 'guest', message })
      } catch {
        if (!mounted.current) return
        if (read()?.locked && !read()?.pendingLogout) publish({ status: 'guest', message })
        else publish({ status: 'locked', ending: false,
          message: '管理画面をロックしました。サーバーとの通信を確認し、セッション終了を再試行してください。' })
      }
    })()
    ending.current = operation
    void operation.finally(() => { if (ending.current === operation) ending.current = null })
    return operation
  }, [invalidate, publish, read, save])

  const refreshSession = useCallback((): Promise<void> => {
    // Do not let a native password-manager focus event compete with PIN authentication.
    if (authenticating.current) return authenticating.current.catch(() => {})
    if (ending.current) return ending.current
    const activity = read()
    if (activity?.locked) {
      if (activity.pendingLogout) return endLockedSession()
      else publish({ status: 'guest', message: stateRef.current.status === 'guest' ? stateRef.current.message : '管理者セッションが終了しています。再度PINを入力してください。' })
      return Promise.resolve()
    }
    if (activity && adminActivityExpired(activity)) return endLockedSession()
    if (verification.current) return verification.current
    const current = ++generation.current
    // A background check must not unmount a native file input awaiting its change event.
    publish({ status: stateRef.current.status === 'authenticated' ? 'rechecking' : 'checking' })
    const operation = (async () => { try {
      await verifyAdminSession()
      if (!mounted.current || current !== generation.current) return
      // 操作時刻が不明なセッションに新しい期限を与えない。
      const latest = read()
      if (!latest) { await endLockedSession('操作時刻を確認できないためロックしました。再度PINを入力してください。'); return }
      if (adminActivityExpired(latest)) { await endLockedSession(); return }
      // Complete a failed post-login rotation; ordinary API-30 checks need no CSRF call.
      if (postLoginCsrfPending.current) {
        try { await getCsrfToken() } catch (error) {
          if (error instanceof AuthApiError && [401, 403].includes(error.status ?? 0)) throw new AuthApiError('response')
          throw error
        }
        if (!mounted.current || current !== generation.current) return
        postLoginCsrfPending.current = false
      }
      publish({ status: 'authenticated' })
    } catch (error) {
      if (!mounted.current || current !== generation.current) return
      if (error instanceof AuthApiError && error.status === 401) publish({ status: 'guest', message: activity ? '管理者セッションが失効しています。再度PINを入力してください。' : undefined })
      else if (error instanceof AuthApiError && error.status === 403) publish({ status: 'guest', message: '管理者権限がありません。管理者のPINでログインしてください。' })
      else publish({ status: 'unavailable', message: '管理者のログイン状態を確認できません。接続状況を確認して、再確認してください。' })
    } })()
    verification.current = operation
    void operation.finally(() => { if (verification.current === operation) verification.current = null })
    return operation
  }, [endLockedSession, publish, read])

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; invalidate() }
  }, [invalidate])
  useEffect(() => {
    // API-02で管理者認証を確認した直後のA-01遷移では、同じ確認を重ねない。
    if (confirmedLogin.current && pathname === '/admin/register' && stateRef.current.status === 'authenticated') {
      confirmedLogin.current = false
      return
    }
    void refreshSession()
  }, [pathname, refreshSession])

  function login(pin: string): Promise<void> {
    if (authenticating.current) return authenticating.current
    if (ending.current || stateRef.current.status === 'locked') return Promise.reject(new AuthApiError('configuration'))
    invalidate()
    const current = generation.current
    const operation = (async () => {
      await adminLogin({ pin })
      if (!mounted.current || current !== generation.current) return
      try {
        save({ lastActivity: Date.now(), locked: false, pendingLogout: false })
        postLoginCsrfPending.current = true
        await getCsrfToken()
        if (mounted.current && current === generation.current) {
          postLoginCsrfPending.current = false
          confirmedLogin.current = true
          publish({ status: 'authenticated' })
        }
      } catch (error) {
        if (mounted.current && current === generation.current) publish({ status: 'unavailable',
          message: 'ログイン後の確認を完了できませんでした。ログイン状態を再確認してください。' })
        // A post-login CSRF failure is not an incorrect PIN response from API-02.
        if (error instanceof AuthApiError && error.status === 401) throw new AuthApiError('response')
        throw error
      }
    })()
    authenticating.current = operation
    void operation.finally(() => { if (authenticating.current === operation) authenticating.current = null }).catch(() => {})
    return operation
  }
  function logout(): Promise<void> {
    if (ending.current) return ending.current
    invalidate()
    const current = generation.current
    const operation = (async () => {
      try {
        await adminLogout()
        if (!mounted.current || current !== generation.current) return
        try { save({ lastActivity: read()?.lastActivity ?? Date.now(), locked: true, pendingLogout: false }) } catch { /* サーバーでの終了は完了している。 */ }
        publish({ status: 'guest' })
      } catch (error) {
        if (mounted.current && current === generation.current) {
          if (stateRef.current.status === 'locked') publish({ status: 'locked', ending: false, message: '管理画面をロックしました。セッション終了を再試行してください。' })
          else if (stateRef.current.status === 'checking' || stateRef.current.status === 'rechecking') publish({ status: 'unavailable', message: 'セッション終了を確認できません。接続状況を確認し、ログイン状態を再確認してください。' })
        }
        throw error
      }
    })()
    ending.current = operation
    void operation.finally(() => { if (ending.current === operation) ending.current = null }).catch(() => {})
    return operation
  }

  useEffect(() => {
    let timer: number | undefined
    const clear = () => window.clearTimeout(timer)
    const checkDeadline = () => {
      clear()
      const activity = read()
      if (!activity || activity.locked || adminActivityExpired(activity)) { void endLockedSession(); return }
      timer = window.setTimeout(checkDeadline, Math.max(1, activity.lastActivity + ADMIN_IDLE_MS - Date.now()))
    }
    const enabled = state.status === 'authenticated' || state.status === 'rechecking' || state.status === 'unavailable' || state.status === 'checking'
    if (enabled && read() && !read()?.locked) checkDeadline()
    const onActivity = (event: Event) => {
      if (!event.isTrusted || stateRef.current.status !== 'authenticated' || ending.current || authenticating.current) return
      const activity = read()
      if (!activity || adminActivityExpired(activity)) { void endLockedSession(); return }
      try { save({ ...activity, lastActivity: Date.now() }) } catch { void endLockedSession(); return }
      checkDeadline()
      // Real input only updates the local idle deadline; it sends no keepalive requests.
    }
    const onVisibility = () => { if (document.visibilityState === 'visible' && enabled) void refreshSession() }
    const onFocus = () => { if (enabled) void refreshSession() }
    const onOnline = () => {
      if (read()?.pendingLogout) void endLockedSession()
      else if (enabled) void refreshSession()
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== ADMIN_ACTIVITY_KEY) return
      const activity = read()
      if (!activity || activity.locked) {
        if (activity?.pendingLogout && ending.current) return
        generation.current++
        if (activity?.pendingLogout) void endLockedSession()
        else publish({ status: 'guest', message: '管理者セッションが終了しました。再度PINを入力してください。' })
      } else if (enabled) checkDeadline()
    }
    const events = ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart']
    events.forEach(name => window.addEventListener(name, onActivity, { capture: true, passive: true }))
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onOnline)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clear()
      events.forEach(name => window.removeEventListener(name, onActivity, true))
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [state.status, endLockedSession, publish, read, refreshSession, save])

  return <AdminAuthContext.Provider value={{ state, login, logout, refreshSession, retryLogout: endLockedSession }}>{children}</AdminAuthContext.Provider>
}
