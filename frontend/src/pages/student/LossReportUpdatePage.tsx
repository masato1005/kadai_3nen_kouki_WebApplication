import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { getItemOptions } from '../../api/itemOptions'
import type { ItemOptions } from '../../api/itemOptions'
import { getEditableLossReport, replaceLossReport } from '../../api/lossReports'
import type { CreateLossReport } from '../../api/lossReportTypes'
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
import { LossReportFields, LossReportSummary } from './LossReportFields'
import { lossReportErrors, lossReportPayload } from './lossReportDraft'
import type { LossReportDraft } from './lossReportDraft'
import backIcon from '../admin/assets/return-back.png'
import '../../components/ui/RegistrationActions.css'
import './LossReportRegisterPage.css'

const optionalId = (id: number | null) => id === null ? '' : String(id)
const toDraft = (report: CreateLossReport): LossReportDraft => ({
  classification: { parentValue: String(report.categoryId), childValues: report.subcategoryId === null ? [] : [String(report.subcategoryId)] },
  location: { parentValue: optionalId(report.buildingId), childValues: report.floorId === null ? [] : [String(report.floorId)] },
  colorIds: report.colorIds.map(String), lostDay: report.lostDay ?? '', lostPlace: report.lostPlace ?? '', memo: report.memo ?? '',
})

function draftKey(draft: LossReportDraft) {
  return JSON.stringify({ ...draft, colorIds: [...draft.colorIds].sort() })
}

function loadErrorMessage(error: unknown) {
  return error instanceof AuthApiError && error.status === 404
    ? '対象のなくした物が見つかりません。'
    : 'なくした物の情報または選択肢を取得できませんでした。' + authErrorMessage(error)
}

export function LossReportUpdatePage() {
  const { reportId } = useParams()
  return <LossReportEditor key={reportId} reportId={reportId ?? ''} />
}

function LossReportEditor({ reportId }: { reportId: string }) {
  const mobile = useMediaQuery('(max-width: 600px)')
  const id = Number(reportId)
  const validId = /^[1-9][0-9]*$/.test(reportId) && Number.isInteger(id) && id <= 2147483647
  const { state, logout, refreshSession } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const listParams = new URLSearchParams()
  const page = params.get('page')
  if (page) listParams.set('page', page)
  if (validId) listParams.set('reportId', reportId)
  const scenario = params.get('scenario')
  if (import.meta.env.DEV && import.meta.env.MODE === 's02-mock' && scenario) listParams.set('scenario', scenario)
  const listUrl = '/student/lost-items' + (listParams.size ? '?' + listParams : '')
  const [original, setOriginal] = useState<LossReportDraft>()
  const [draft, setDraft] = useState<LossReportDraft>()
  const [options, setOptions] = useState<ItemOptions>()
  const [loadError, setLoadError] = useState('')
  const [uneditable, setUneditable] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [validated, setValidated] = useState(false)
  const [confirmation, setConfirmation] = useState<'update' | 'discard' | null>(null)
  const [submitError, setSubmitError] = useState('')
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const pending = useRef<AbortController | null>(null)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!validId) return
    const controller = new AbortController()
    void Promise.all([getEditableLossReport(id, controller.signal), getItemOptions(controller.signal)])
      .then(([report, choices]) => {
        if (controller.signal.aborted) return
        if (report.status !== '捜索中') { setUneditable(true); return }
        const initial = toDraft(report)
        setOptions(choices)
        setOriginal(initial)
        setDraft(initial)
      }).catch(error => {
        if (controller.signal.aborted) return
        if (error instanceof AuthApiError && error.status === 401) void refreshSession()
        setLoadError(loadErrorMessage(error))
        controller.abort()
      })
    return () => controller.abort()
  }, [validId, id, attempt, refreshSession])

  useEffect(() => () => pending.current?.abort(), [])

  function leave() {
    if (draft && original && draftKey(draft) !== draftKey(original)) setConfirmation('discard')
    else navigate(listUrl)
  }

  async function submit() {
    if (!draft || pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setSubmitError('')
    try {
      await replaceLossReport(id, lossReportPayload(draft), controller.signal)
      if (!controller.signal.aborted) navigate(listUrl, { replace: true, state: { updatedId: id } })
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof AuthApiError && error.status === 401) void refreshSession()
      setConfirmation(null)
      setSubmitError(error instanceof AuthApiError && error.status === 409
        ? '捜索中のなくした物のみ更新できます。対象の状態をご確認ください。'
        : 'なくした物を更新できませんでした。' + authErrorMessage(error))
      requestAnimationFrame(() => form.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'nearest' }))
    } finally {
      pending.current = null
    }
  }

  if (state.status !== 'authenticated') return null
  return <div className="s01-page s03-page ui-theme" data-ui-theme="student">
    <StudentHeader selectedId="lost" userLabel={state.student.studentId} onLogout={() => { setLogoutError(''); setLogoutOpen(true) }} />
    <PageContainer className="s03-content">
      <div className="s03-heading">
        <button type="button" aria-label="戻る" className="s03-back s04-back" onClick={leave}><img src={backIcon} alt="" /></button>
        <PageTitle>なくした物の編集</PageTitle>
      </div>
      {!validId ? <ErrorMessage message="なくした物のIDが正しくありません。" />
        : uneditable ? <ErrorMessage message="捜索を終了したなくした物は編集できません。" />
        : loadError ? <>
          <ErrorMessage message={loadError} />
          <AppButton label="再取得" variant="outline" size="compact" onClick={() => { setLoadError(''); setAttempt(value => value + 1) }} />
        </> : !draft && <Loading message="なくした物の情報と選択肢を読み込んでいます" />}
      {options && draft && <form ref={form} aria-label="なくした物の情報更新" className="s03-form" noValidate onSubmit={event => {
        event.preventDefault()
        setValidated(true)
        const { categoryError, placeError } = lossReportErrors(draft)
        if (categoryError || placeError) {
          requestAnimationFrame(() => {
            const input = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
            input?.closest('.lf-form-field')?.scrollIntoView({ block: 'center', behavior: 'instant' })
            input?.focus({ preventScroll: true })
          })
        } else setConfirmation('update')
      }}>
        <LossReportFields options={options} draft={draft} validated={validated}
          update={change => setDraft(previous => previous && ({ ...previous, ...change }))} />
        <ErrorMessage message={submitError} />
        <div className="s03-actions s04-actions lf-registration-actions">
          <AppButton label="キャンセル" size="regular" variant="outline" onClick={leave} />
          <AppButton label="情報を更新" type="submit" size="regular" />
        </div>
      </form>}
    </PageContainer>
    {confirmation === 'update' && options && draft && <ConfirmDialog open theme="student" className="s03-confirm lf-modal--stacked-actions"
      confirmFirst={mobile}
      title="なくした物の情報を更新しますか？" showCloseButton={false} confirmLabel="更新する" confirmVariant="studentPrimary"
      message={<><p>メールでの通知内容が変わる可能性があります。</p><LossReportSummary options={options} draft={draft} /></>}
      loadingMessage="なくした物を更新しています。しばらくお待ちください。"
      onCancel={() => setConfirmation(null)} onConfirm={submit} />}
    {confirmation === 'discard' && <ConfirmDialog open theme="student" className="s03-confirm s04-confirm-discard"
      title="変更を取り消しますか？" showCloseButton={false} cancelLabel="取り消さない" confirmLabel="取り消す" confirmVariant="studentPrimary"
      message={<p>保存していない変更を破棄して、なくした物の管理に戻ります。</p>}
      onCancel={() => setConfirmation(null)} onConfirm={() => navigate(listUrl)} />}
    <LogoutConfirmDialog open={logoutOpen} errorMessage={logoutError} onCancel={() => setLogoutOpen(false)}
      busy={logoutBusy} onConfirm={async () => {
        setLogoutError('')
        setLogoutBusy(true)
        try { await logout(); navigate('/login', { replace: true }) }
        catch (error) { setLogoutError(authErrorMessage(error)) }
        finally { setLogoutBusy(false) }
      }} />
  </div>
}
