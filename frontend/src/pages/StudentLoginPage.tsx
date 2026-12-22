import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { authErrorMessage } from '../api/studentAuth'
import { useAuth } from '../auth/AuthContext'
import studentLogo from '../components/layout/assets/findly-student.png'
import './StudentLoginPage.css'

export function StudentLoginPage() {
  const { state, login, refreshSession } = useAuth()
  const [studentId, setStudentId] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<{ studentId?: string; password?: string }>({})
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const idInput = useRef<HTMLInputElement>(null)
  const passwordInput = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || state.status === 'checking') return
    const nextErrors: typeof errors = {}
    if (!studentId.trim()) nextErrors.studentId = '学籍番号を入力してください。'
    else if (studentId.length > 10) nextErrors.studentId = '学籍番号は10文字以内で入力してください。'
    if (!password) nextErrors.password = 'パスワードを入力してください。'
    setErrors(nextErrors)
    setMessage('')
    if (Object.keys(nextErrors).length) {
      if (nextErrors.studentId) idInput.current?.focus()
      else passwordInput.current?.focus()
      return
    }
    inFlight.current = true
    setSubmitting(true)
    try { await login({ studentId, password }) }
    catch (error) { setMessage(authErrorMessage(error, true)) }
    finally { setPassword(''); setShowPassword(false); inFlight.current = false; setSubmitting(false) }
  }

  if (state.status === 'authenticated') return <Navigate to="/student/items" replace />
  const recovery = state.status === 'unavailable' && state.recoveryRequired
  const busy = submitting || state.status === 'checking'
  return <main className="student-login">
    <section className="student-login__panel" aria-labelledby="student-login-heading">
      <header className="student-login__header">
        <div className="student-login__brand">
          <img src={studentLogo} alt="Foundly" width={250} height={77} />
          <span className="student-login__brand-caption" aria-hidden="true">落し物・忘れ物管理システム</span>
        </div>
        <h1 id="student-login-heading" className="student-login__title">学生ログイン</h1>
        <div className="student-login__heading-rule" aria-hidden="true" />
      </header>
      {state.status === 'checking' && <p role="status" className="text-secondary">ログイン状態を確認しています…</p>}
      {state.status === 'unavailable' && <div className="alert alert-warning" role="alert">
        <p className="mb-2">{state.message}</p>
        <button type="button" className="btn btn-sm btn-outline-dark" disabled={submitting} onClick={() => void refreshSession()}>ログイン状態を再確認</button>
      </div>}
      {!recovery && <form onSubmit={submit} noValidate aria-busy={busy}>
        {message && <div className="alert alert-danger" role="alert">{message}</div>}
        <div className="student-login__field">
          <div className="student-login__label-row"><label htmlFor="student-id" className="form-label student-login__label">学籍番号</label><span className="student-login__required" aria-hidden="true">必須</span></div>
          <input ref={idInput} id="student-id" name="studentId" type="text" className={`form-control${errors.studentId ? ' is-invalid' : ''}`}
            autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={10} required
            placeholder="例：24fi999" value={studentId} disabled={busy}
            aria-invalid={Boolean(errors.studentId)} aria-describedby={errors.studentId ? 'student-id-error' : undefined}
            onChange={event => { setStudentId(event.target.value); setErrors(previous => ({ ...previous, studentId: undefined })) }} />
          {errors.studentId && <div id="student-id-error" className="invalid-feedback" role="alert">{errors.studentId}</div>}
        </div>
        <div className="student-login__field student-login__field--password">
          <div className="student-login__label-row"><label htmlFor="student-password" className="form-label student-login__label">パスワード</label><span className="student-login__required" aria-hidden="true">必須</span></div>
          <div className="student-login__password-field">
            <input ref={passwordInput} id="student-password" name="password" type={showPassword ? 'text' : 'password'}
              className={`form-control${errors.password ? ' is-invalid' : ''}`} autoComplete="current-password" required
              placeholder="パスワードを入力" value={password} disabled={busy}
              aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'password-error' : undefined}
              onChange={event => { setPassword(event.target.value); setErrors(previous => ({ ...previous, password: undefined })) }} />
            <button type="button" className="student-login__password-toggle" disabled={busy} aria-controls="student-password"
              aria-label={showPassword ? 'パスワードを隠す' : 'パスワードを表示'} aria-pressed={showPassword}
              onClick={() => setShowPassword(value => !value)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
                {showPassword && <path d="m3 3 18 18" />}
              </svg>
            </button>
          </div>
          {errors.password && <div id="password-error" className="invalid-feedback d-block" role="alert">{errors.password}</div>}
        </div>
        <button type="submit" className="btn student-login__submit w-100" disabled={busy}>
          {submitting ? <><span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /><span role="status">ログイン中…</span></> : '学生としてログイン'}
        </button>
      </form>}
    </section>
  </main>
}
