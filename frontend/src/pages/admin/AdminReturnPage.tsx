import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAdminAuth } from '../../auth/AdminAuthContext'
import { adminErrorMessage } from '../../api/adminAuth'
import { AuthApiError } from '../../api/studentAuth'
import { getReturnTarget, returnFoundItem } from '../../api/foundItemReturn'
import type { ReturnTarget } from '../../api/foundItemReturn'
import { AdminSearchBrand } from './AdminSearchBrand'
import { AdminHeader } from '../../components/layout/AdminHeader'
import { adminMenuItems } from '../../components/layout/headerMenus'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { AppButton } from '../../components/CustomButton'
import { Input } from '../../components/ui/Input'
import { FormField } from '../../components/ui/FormField'
import { Modal } from '../../components/ui/Modal'
import { ErrorMessage } from '../../components/ui/ErrorMessage'
import { Loading } from '../../components/ui/Loading'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'
import { QrScanner } from './QrScanner'
import { foundItemEditPaths } from './foundItemEditModel'
import { isReturnable, validateReturn } from './returnModel'
import type { ReturnErrors, ReturnInput } from './returnModel'
import qrIcon from './assets/return-qr.png'
import nextIcon from './assets/return-next.png'
import backIcon from './assets/return-back.png'
import './AdminReturnPage.css'
import { useAdminSearchMemory } from './adminSearchMemory'

export function AdminReturnPage() {
  const params = useParams(), [query] = useSearchParams()
  const raw = params.itemId ?? query.get('itemId') ?? ''
  const itemId = /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) && Number(raw) > 0 && Number(raw) <= 2147483647 ? Number(raw) : null
  return <ReturnScreen key={itemId ?? 'invalid'} itemId={itemId} />
}
function ReturnScreen({ itemId }: { itemId: number | null }) {
  const memory = useAdminSearchMemory()
  const navigate = useNavigate(), { logout, refreshSession } = useAdminAuth()
  const [target, setTarget] = useState<ReturnTarget | null>(null), [loading, setLoading] = useState(itemId !== null)
  const [loadError, setLoadError] = useState(itemId === null ? '拾得物IDが正しくありません。検索画面から選び直してください。' : '')
  const [input, setInput] = useState<ReturnInput>({ receiverStudentId: '', receiverStudentName: '', handler: '' })
  const [errors, setErrors] = useState<ReturnErrors>({})
  const [scanner, setScanner] = useState(false), [dialog, setDialog] = useState(false)
  const [pending, setPending] = useState(false), [submitError, setSubmitError] = useState('')
  const [logoutOpen, setLogoutOpen] = useState(false), [logoutBusy, setLogoutBusy] = useState(false), [logoutError, setLogoutError] = useState('')
  const mounted = useRef(false), inFlight = useRef(false), ending = useRef(false), sequence = useRef(0)
  const authError = useCallback((error: unknown) => {
    if (error instanceof AuthApiError && [401, 403].includes(error.status ?? 0)) void refreshSession()
  }, [refreshSession])
  const reload = useCallback(async () => {
    if (itemId === null) return
    const requestId = ++sequence.current
    setLoading(true); setLoadError('')
    try {
      const latest = await getReturnTarget(itemId)
      if (mounted.current && requestId === sequence.current) setTarget(latest)
    } catch (error) {
      if (mounted.current && requestId === sequence.current) {
        setTarget(null); authError(error)
        setLoadError(error instanceof AuthApiError && error.status === 404 ? '対象の拾得物が見つかりません。' : adminErrorMessage(error))
      }
    } finally { if (mounted.current && requestId === sequence.current) setLoading(false) }
  }, [itemId, authError])
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void reload() }); return () => { active = false } }, [reload])
  const allowed = !loading && !loadError && target !== null && isReturnable(target.itemStatus)
  const back = () => navigate(itemId === null ? '/admin/search' : foundItemEditPaths.edit(itemId))
  function change(field: keyof ReturnInput, value: string) {
    setInput(current => ({ ...current, [field]: value }))
    setErrors(current => ({ ...current, [field]: undefined }))
  }
  async function complete() {
    if (inFlight.current || !allowed || itemId === null) return
    const issues = validateReturn(input, true); setErrors(issues)
    if (Object.keys(issues).length) return
    inFlight.current = true; setPending(true); setSubmitError('')
    try {
      await returnFoundItem(itemId, input)
      memory.markUpdated(itemId)
      if (mounted.current) navigate(foundItemEditPaths.edit(itemId), { replace: true, state: { foundItemReturned: true } })
    } catch (error) {
      if (mounted.current) {
        authError(error)
        setSubmitError(error instanceof AuthApiError && error.status === 409 ? '拾得物の状態が変更されています。最新の状態を確認してください。' : error instanceof AuthApiError && error.status === 400 ? '学籍番号・氏名・担当者名前と、学生の登録状況を確認してください。' : adminErrorMessage(error))
        // 応答喪失による確定済みも含め、最新状態を確認できるまでは再送信しない。
        await reload()
      }
    } finally { inFlight.current = false; if (mounted.current) setPending(false) }
  }
  async function confirmLogout() {
    if (ending.current || inFlight.current) return
    ending.current = true; setLogoutBusy(true); setLogoutError(''); setScanner(false)
    try { await logout(); if (mounted.current) navigate('/admin/login', { replace: true }) }
    catch (error) { if (mounted.current) setLogoutError(adminErrorMessage(error)) }
    finally { ending.current = false; if (mounted.current) setLogoutBusy(false) }
  }
  return <div className="a04-page ui-theme" data-ui-theme="admin">
    <AdminHeader brand={<AdminSearchBrand />} userLabel="管理者" logoutDisabled={pending} logoutLoading={logoutBusy}
      items={pending ? adminMenuItems.map(item => ({ ...item, disabled: true })) : adminMenuItems} homeTo={pending ? null : '/admin/register'}
      onLogout={() => { setScanner(false); setLogoutOpen(true) }} />
    <PageContainer className="a04-content">
      <button className="a04-back" type="button" aria-label="拾得物情報管理へ戻る" disabled={pending} onClick={back}><img src={backIcon} alt="" /></button>
      <PageTitle>受け取り確認</PageTitle>
      <div className="a04-description"><p>生徒のQRコードを読み取ると、学籍番号と氏名が自動で入力されます。</p><p>QRを用意できない場合は生徒にタブレットを渡し、学籍番号と氏名を入力してもらってください。</p></div>
      {loading && <Loading message="拾得物情報を読み込み中です" />}
      <ErrorMessage message={loadError} />
      {loadError && itemId !== null && <AppButton label="再取得" size="compact" variant="outline" onClick={() => void reload()} />}
      {target && !isReturnable(target.itemStatus) && <ErrorMessage message={`この拾得物は${target.itemStatus}のため返却できません。`} />}
      <form className="a04-form" noValidate onSubmit={event => { event.preventDefault(); if (!allowed || inFlight.current) return; const issues = validateReturn(input); setErrors(issues); if (!Object.keys(issues).length) { setSubmitError(''); setDialog(true) } }}>
        <div className="a04-input-area">
          <button className="a04-camera" type="button" disabled={!allowed || pending} onClick={() => setScanner(true)}>
            <img src={qrIcon} alt="" /><span>カメラを起動してQRコードを読み取る</span><img src={nextIcon} alt="" />
          </button>
          <div className="a04-student-fields">
            <FormField label="生徒学籍番号" required error={errors.receiverStudentId}>{props => <Input {...props} placeholder="例：24fi999" autoComplete="off" value={input.receiverStudentId} disabled={!allowed || pending} onChange={event => change('receiverStudentId', event.target.value)} />}</FormField>
            <FormField label="生徒氏名" required error={errors.receiverStudentName}>{props => <Input {...props} placeholder="例：電大 太郎" autoComplete="off" value={input.receiverStudentName} disabled={!allowed || pending} onChange={event => change('receiverStudentName', event.target.value)} />}</FormField>
          </div>
        </div>
        <div className="a04-actions"><AppButton label="戻る" variant="outline" disabled={pending} onClick={back} /><AppButton label="次へ" theme="admin" type="submit" disabled={!allowed || pending} /></div>
      </form>
    </PageContainer>
    <Modal open={dialog} title="担当者名前入力" theme="admin" busy={pending} className="a04-handler" onClose={() => setDialog(false)}
      actions={<><AppButton label="キャンセル" variant="outline" disabled={pending} onClick={() => setDialog(false)} /><AppButton label="返却を完了する" theme="admin" loading={pending} disabled={!allowed} onClick={() => void complete()} /></>}>
      <FormField label="担当者名前" required error={errors.handler}>{props => <Input {...props} autoComplete="off" placeholder="担当者の名前を入力" value={input.handler} disabled={pending} onChange={event => change('handler', event.target.value)} />}</FormField>
      <ErrorMessage message={submitError} />
      {!loading && !allowed && <ErrorMessage message="現在は返却できません。対象の最新状態を確認してください。" />}
      {loadError && <AppButton label="状態を再確認" size="compact" variant="outline" onClick={() => void reload()} />}
    </Modal>
    {scanner && <QrScanner onClose={() => setScanner(false)} onRead={value => { setInput(current => ({ ...current, ...value })); setErrors({}); setScanner(false) }} />}
    <LogoutConfirmDialog open={logoutOpen} busy={logoutBusy} errorMessage={logoutError} onCancel={() => setLogoutOpen(false)} onConfirm={() => void confirmLogout()} />
  </div>
}
