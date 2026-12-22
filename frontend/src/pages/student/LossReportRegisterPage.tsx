import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getItemOptions } from '../../api/itemOptions'
import type { ItemOptions } from '../../api/itemOptions'
import { createLossReport } from '../../api/lossReports'
import { AuthApiError, authErrorMessage } from '../../api/studentAuth'
import { useAuth } from '../../auth/AuthContext'
import { AppButton } from '../../components/CustomButton'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { StudentHeader } from '../../components/layout/StudentHeader'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { ErrorMessage } from '../../components/ui/ErrorMessage'
import { Loading } from '../../components/ui/Loading'
import { useMediaQuery } from '../../components/ui/useMediaQuery'
import { SmallItemNotice } from '../../components/items/SmallItemNotice'
import { LossReportFields, LossReportSummary } from './LossReportFields'
import { emptyDraft, lossReportErrors, lossReportPayload } from './lossReportDraft'
import backIcon from '../admin/assets/return-back.png'
import '../../components/ui/RegistrationActions.css'
import './LossReportRegisterPage.css'

const listPath = '/student/lost-items'

export function LossReportRegisterPage() {
  const mobile = useMediaQuery('(max-width: 600px)')
  const { state, logout, refreshSession } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const scenario = import.meta.env.DEV && import.meta.env.MODE === 's02-mock' ? params.get('scenario') : null
  const listUrl = listPath + (scenario ? '?scenario=' + encodeURIComponent(scenario) : '')
  const [options, setOptions] = useState<ItemOptions>()
  const [optionsError, setOptionsError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState(emptyDraft)
  const [validated, setValidated] = useState(false)
  const [confirmation, setConfirmation] = useState<'register' | 'clear' | null>(null)
  const [submitError, setSubmitError] = useState('')
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const submission = useRef<AbortController | null>(null)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    void getItemOptions(controller.signal).then(data => {
      if (!controller.signal.aborted) setOptions(data)
    }).catch(error => {
      if (controller.signal.aborted) return
      if (error instanceof AuthApiError && error.status === 401) void refreshSession()
      setOptionsError(authErrorMessage(error))
    })
    return () => controller.abort()
  }, [attempt, refreshSession])
  useEffect(() => () => submission.current?.abort(), [])

  const { categoryError, placeError } = lossReportErrors(draft)
  const update = (change: Partial<typeof emptyDraft>) => setDraft(previous => ({ ...previous, ...change }))
  const cancel = () => { setConfirmation(null); setSubmitError('') }
  const clear = () => { setDraft(emptyDraft); setValidated(false); cancel() }

  async function submit() {
    const controller = new AbortController()
    submission.current = controller
    setSubmitError('')
    try {
      const registeredId = await createLossReport(lossReportPayload(draft), controller.signal)
      if (!controller.signal.aborted) navigate(listUrl, { replace: true, state: { registeredId } })
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof AuthApiError && error.status === 401) void refreshSession()
      setSubmitError(authErrorMessage(error))
    } finally {
      submission.current = null
    }
  }

  if (state.status !== 'authenticated') return null

  return <div className="s01-page s03-page ui-theme" data-ui-theme="student">
    <StudentHeader selectedId="lost" userLabel={state.student.studentId} onLogout={() => { setLogoutError(''); setLogoutOpen(true) }} />
    <PageContainer className="s03-content">
      <div className="s03-heading">
        <Link to={listUrl} aria-label="戻る" className="s03-back"><img src={backIcon} alt="" /></Link>
        <div><PageTitle>なくした物の登録</PageTitle>
          <p>紛失したものの情報を入力してください。サブカテゴリや色まで指定していただくと、より精度の高い候補を表示できます。</p>
          <SmallItemNotice className="s03-small-item-notice" /></div>
      </div>
      {!options && (optionsError ? <>
        <ErrorMessage message={`選択肢を取得できませんでした。${optionsError}`} />
        <AppButton label="選択肢を再取得" variant="outline" size="compact" onClick={() => { setOptionsError(''); setAttempt(value => value + 1) }} />
      </> : <Loading message="選択肢を読み込んでいます" />)}
      {options && <form ref={form} aria-label="なくした物の新規登録" className="s03-form" noValidate onReset={clear}
        onSubmit={event => {
          event.preventDefault()
          setValidated(true)
          if (categoryError || placeError) {
            requestAnimationFrame(() => {
              const input = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
              input?.closest('.lf-form-field')?.scrollIntoView({ block: 'center', behavior: 'instant' })
              input?.focus({ preventScroll: true })
            })
          } else setConfirmation('register')
        }}>
        <LossReportFields options={options} draft={draft} validated={validated} update={update} />
        <div className="s03-actions lf-registration-actions">
          <button type="button" className="lf-registration-actions__clear" onClick={() => setConfirmation('clear')}>条件をクリア</button>
          <AppButton label="登録する" type="submit" size="regular" />
        </div>
      </form>}
    </PageContainer>
    {confirmation === 'register' && <ConfirmDialog open theme="student" className="s03-confirm lf-modal--stacked-actions"
      confirmFirst={mobile}
      title="なくした物を登録しますか？" showCloseButton={false} confirmLabel="登録確定" confirmVariant="studentPrimary"
      message={<><p>登録すると、近いカテゴリの落し物が届いたときにメールで通知いたします。</p>
        {options && <LossReportSummary options={options} draft={draft} />}</>}
      loadingMessage="なくした物を登録しています。しばらくお待ちください。"
      error={submitError} onCancel={cancel} onConfirm={submit} />}
    {confirmation === 'clear' && <ConfirmDialog open theme="student" className="s03-confirm s03-confirm--clear"
      title="入力内容をクリアしますか？" showCloseButton={false} confirmLabel="条件をクリア" confirmVariant="studentPrimary"
      message={<p>入力した内容はすべて初期状態に戻ります。この操作は取り消せません。よろしいですか？</p>}
      onCancel={cancel} onConfirm={() => form.current?.reset()} />}
    <LogoutConfirmDialog open={logoutOpen} errorMessage={logoutError} onCancel={() => setLogoutOpen(false)}
      busy={false} onConfirm={async () => {
        setLogoutError('')
        try { await logout(); navigate('/login', { replace: true }) }
        catch (error) { setLogoutError(authErrorMessage(error)) }
      }} />
  </div>
}