import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { adminErrorMessage } from '../../api/adminAuth'
import { useAdminAuth } from '../../auth/AdminAuthContext'
import { pinError } from '../../auth/adminSession'
import { AppButton } from '../../components/CustomButton'
import { Input } from '../../components/ui/Input'
import { FormField } from '../../components/ui/FormField'
import { ErrorMessage } from '../../components/ui/ErrorMessage'
import eye from './assets/eye.svg'
import './AdminLogin.css'

export function AdminLogin() {
  const { state, login, refreshSession, retryLogout } = useAdminAuth()
  const [pin, setPin] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const inFlight = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const busy = submitting || state.status === 'checking' || state.status === 'rechecking'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || busy || state.status === 'locked' || state.status === 'unavailable') return
    const validation = pinError(pin)
    setError(validation); setMessage('')
    if (validation) { input.current?.focus(); return }
    inFlight.current = true; setSubmitting(true)
    try { await login(pin) } catch (failure) { setMessage(adminErrorMessage(failure, true)) }
    finally { setPin(''); setVisible(false); inFlight.current = false; setSubmitting(false) }
  }

  if (state.status === 'authenticated') return <Navigate to="/admin/register" replace />
  return <main className="admin-login ui-theme" data-ui-theme="admin">
    <section className="admin-login__panel" aria-labelledby="admin-login-title">
      <header className="admin-login__header">
        <span className="admin-login__badge">管理者</span>
        <h1 id="admin-login-title" className="admin-login__title">落し物管理<span className="visually-hidden"> 管理者ログイン</span></h1>
        <div className="admin-login__rule" aria-hidden="true" />
      </header>
      {state.status === 'checking' && <p role="status">ログイン状態を確認しています…</p>}
      {state.status === 'guest' && state.message && <p className="alert alert-warning" role="status">{state.message}</p>}
      {state.status === 'unavailable' && <div className="alert alert-danger" role="alert">
        <p>{state.message}</p>
        <button type="button" className="btn btn-outline-dark mt-2" onClick={() => void refreshSession()}>ログイン状態を再確認</button>
      </div>}
      {state.status === 'locked' && <div className="alert alert-warning" role="alert">
        <p>{state.message}</p>
        <button type="button" className="btn btn-outline-dark mt-2" disabled={state.ending} onClick={() => void retryLogout()}>
          {state.ending ? 'セッションを終了しています…' : 'セッション終了を再試行'}
        </button>
      </div>}
      {state.status !== 'unavailable' && state.status !== 'locked' && <form onSubmit={submit} noValidate aria-busy={busy}>
        <ErrorMessage className="admin-login__error" message={message} />
        <FormField id="admin-pin" label="PIN" required appearance="login" error={error}>
          {control =>
          <div className="admin-login__pin-field">
            <Input {...control} ref={input} name="pin" type={visible ? 'text' : 'password'} inputMode="numeric" appearance="login"
              autoComplete="off" placeholder="PINを入力" minLength={6} pattern="[0-9]{6}"
              value={pin} disabled={busy}
              onChange={event => { setPin(event.target.value); setError(''); setMessage('') }} />
            <button type="button" className="admin-login__toggle" disabled={busy} aria-controls="admin-pin" aria-pressed={visible}
              aria-label={visible ? 'PINを隠す' : 'PINを表示'} onClick={() => setVisible(value => !value)}>
              <img src={eye} alt="" aria-hidden="true" />
            </button>
          </div>}
        </FormField>
        <AppButton type="submit" className="admin-login__submit" variant="adminPrimary" size="login" fullWidth
          label="管理者としてログイン" loading={submitting} disabled={busy} aria-label={submitting ? 'ログイン中…' : '管理者としてログイン'} />
      </form>}
    </section>
  </main>
}
