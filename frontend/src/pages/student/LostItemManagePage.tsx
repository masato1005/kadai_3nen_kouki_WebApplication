import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { getClosureReasons, getLossReport, getLossReports, getSimilarItems, closeLossReport, removeCandidate, reopenLossReport } from '../../api/lossReports'
import type { ReopenConflict } from '../../api/lossReports'
import type { Candidate, ClosureReason, ReportCard, ReportDetail, ReportPage } from '../../api/lossReportTypes'
import { AuthApiError, authErrorMessage } from '../../api/studentAuth'
import { getBookmarks } from '../../api/bookmarks'
import { setStudentBookmark } from '../../api/studentItems'
import { ItemDetailActions } from '../../components/items/ItemDetailActions'
import { emptySearchValue } from '../../components/items/searchModel'
import type { ItemView } from '../../components/items/itemModel'
import { QrCodeModal } from '../../components/QrCodeModal'
import { useAuth } from '../../auth/AuthContext'
import { AppButton } from '../../components/CustomButton'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'
import { ImageViewer } from '../../components/admin/ImageViewer'
import { ColorSwatch } from '../../components/items/ColorSwatch'
import { ItemCard } from '../../components/items/ItemCard'
import { ItemDetailModal } from '../../components/items/ItemDetailModal'
import { ItemGrid } from '../../components/items/ItemGrid'
import { createItemView, restrictedItemMessage } from '../../components/items/itemModel'
import { useItemImages } from '../../components/items/useItemImages'
import { usePublicItemWatch } from '../../components/items/usePublicItemWatch'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { StudentHeader } from '../../components/layout/StudentHeader'
import { ErrorMessage } from '../../components/ui/ErrorMessage'
import { Loading } from '../../components/ui/Loading'
import { Modal } from '../../components/ui/Modal'
import { Popover } from '../../components/ui/Popover'
import '../../components/ui/SelectionControls.css'
import { Pagination } from '../../components/ui/Pagination'
import { Toast, ToastRegion } from '../../components/ui/Toast'
import { useMediaQuery } from '../../components/ui/useMediaQuery'
import helpIcon from '../admin/assets/publication-info.png'
import memoChevron from '../../components/ui/assets/select-chevron.svg'
import '../StudentItemsPage.css'
import './LostItemManagePage.css'

const lossReportsPath = '/student/lost-items'
const searchIntroduction = 'なくした物を登録すると、似たカテゴリの品物が学生厚生に届いたときに、メールでお知らせします。心当たりのある品物は、学生厚生窓口でご確認ください。'
const dateTime = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Tokyo' })
const date = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'long', timeZone: 'Asia/Tokyo' })
type Notice = { title: string; message?: string; id?: number }
const savedNoticeMessage = '近いカテゴリの落し物が届いたときにメールで通知します。'
const registeredNotice: Notice = {
  title: 'なくした物を登録しました',
  message: savedNoticeMessage,
}
const updatedNotice: Notice = { title: 'なくした物を更新しました。', message: savedNoticeMessage }
const reopenedNotice = { title: '捜索を再開しました', message: '確認のメールを送信したのでメールを見れるか確認してください' }
type Confirmation = { kind: 'close' | 'reopen' } | { kind: 'exclude'; itemId: number }

function Colors({ colors }: { colors: string[] }) {
  return colors.length ? <span className="s02-colors">{colors.map(color =>
    <span key={color}><ColorSwatch name={color} />{color}</span>)}</span> : '—'
}

function MobileSearchHelp() {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const icon = useRef<HTMLImageElement>(null)
  const id = useId()
  return <>
    <button ref={anchor} type="button" className="s02-mobile-help" aria-expanded={open}
      aria-controls={open ? id : undefined} onClick={() => setOpen(value => !value)}>
      <img ref={icon} src={helpIcon} alt="" />なくした物の管理とは
    </button>
    <Popover open={open} anchorRef={anchor} positionAnchorRef={icon} onClose={() => setOpen(false)} id={id} label="なくした物の管理の説明"
      width={340} anchorOffset={-42} role="group" className="s02-help-popover" closeWhenAnchorHidden>
      <p>{searchIntroduction}</p>
    </Popover>
  </>
}

function useReportError() {
  const { refreshSession } = useAuth()
  return useCallback((error: unknown) => {
    if (error instanceof AuthApiError && error.status === 401) {
      void refreshSession()
      return 'ログインの有効期限が切れました。もう一度ログインしてください。'
    }
    return authErrorMessage(error)
  }, [refreshSession])
}

function ConfirmOperation({ operation, report, onCancel, onSuccess, onReopenConflict }: {
  operation: Confirmation; report: ReportCard; onCancel: () => void; onSuccess: () => void
  onReopenConflict: (conflict: ReopenConflict) => void
}) {
  const { reportId, category, subcategory, colors } = report
  const mobile = useMediaQuery('(max-width: 600px)')
  const closing = operation.kind === 'close'
  const reopening = operation.kind === 'reopen'
  const title = reopening ? '捜索を再開しますか？' : closing ? 'このなくした物の捜索を終了しますか？' : 'この落とし物を候補から外しますか？'
  const action = reopening ? '捜索を再開する' : closing ? '捜索を終了する' : '除外する'
  const description = reopening ? '再開すると、情報提供メールが再び届くようになります。'
    : closing ? <>捜索を終了すると、このなくした物に関する情報提供メールの配信と、新しい候補の追加が停止します。<br />
      これまでの「近い落とし物」は、終了済みのなくした物の詳細には表示されません。</> : '自分のものではないと思ったら候補から外してください。'
  const describeError = useReportError()
  const [reasons, setReasons] = useState<ClosureReason[] | null>(null)
  const [reasonId, setReasonId] = useState<number | null>(null)
  const [reasonError, setReasonError] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [retry, setRetry] = useState(0)
  const submitting = useRef(false)
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    if (!closing) return
    const controller = new AbortController()
    void getClosureReasons(controller.signal).then(value => {
      if (!controller.signal.aborted) {
        setReasons(value)
        if (!value.length) setReasonError('選択できる終了理由がありません。')
      }
    }).catch(failure => {
      if (!controller.signal.aborted) setReasonError(describeError(failure))
    })
    return () => controller.abort()
  }, [closing, describeError, retry])

  async function submit() {
    if (submitting.current) return
    if (operation.kind === 'close' && reasonId === null) { setError('終了する理由を選択してください。'); return }
    submitting.current = true
    setPending(true); setError('')
    try {
      if (operation.kind === 'exclude') await removeCandidate(reportId, operation.itemId)
      else if (reopening) {
        const result = await reopenLossReport(reportId)
        if (result !== 'reopened') {
          if (mounted.current) onReopenConflict(result)
          return
        }
      } else if (reasonId !== null) await closeLossReport(reportId, reasonId)
      if (mounted.current) onSuccess()
    } catch (failure) {
      if (mounted.current) setError(describeError(failure))
    } finally {
      submitting.current = false
      if (mounted.current) setPending(false)
    }
  }

  const cancel = <AppButton key="cancel" label="キャンセル" variant="outline" disabled={pending} onClick={onCancel} />
  const confirm = <AppButton key="confirm" label={action} variant={reopening ? 'studentPrimary' : 'dark'} loading={pending}
    disabled={closing && !reasons?.length} onClick={() => void submit()} />
  return <Modal open title={title} showCloseButton={false}
    theme="student" className={operation.kind === 'exclude' ? 's02-confirm s02-confirm--exclude lf-modal--stacked-actions' : 's02-confirm lf-modal--stacked-actions'}
    busy={pending} onClose={onCancel} actions={mobile ? [confirm, cancel] : [cancel, confirm]}>
    {reopening && <p>対象のなくした物：{[category, subcategory, colors.join('、')].filter(Boolean).join('／')}</p>}
    <p className="s02-description">{description}</p>
    {closing && (!reasons && !reasonError ? <Loading message="終了理由を読み込んでいます" /> : <>
      {reasonError && <><ErrorMessage message={reasonError} /><AppButton label="終了理由を再取得" variant="outline" size="regular"
        onClick={() => { setReasons(null); setReasonError(''); setRetry(value => value + 1) }} /></>}
      {!!reasons?.length && <fieldset className="s02-reasons" disabled={pending}>
        <legend>終了する理由</legend>
        {reasons.map(reason => <label key={reason.id}>
          <input className="lf-radio" type="radio" name="closureReason" checked={reasonId === reason.id} onChange={() => { setReasonId(reason.id); setError('') }} />
          {reason.name}
        </label>)}
      </fieldset>}
    </>)}
    <ErrorMessage message={error} />
  </Modal>
}

function CandidateDetailActions({ item, initialBookmark, onShowQr, onBusy }: {
  item: ItemView; initialBookmark?: boolean; onShowQr: () => void; onBusy: (busy: boolean) => void
}) {
  const describeError = useReportError()
  const privateHeld = item.displayState === 'PRIVATE_HELD'
  const [bookmarked, setBookmarked] = useState<boolean>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const pending = useRef(false)
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  // API-20 omits bookmark state. Use the student's API-11 list for private candidates.
  useEffect(() => {
    if (!privateHeld) return
    const controller = new AbortController()
    async function loadBookmark() {
      for (let page = 0; !controller.signal.aborted; page++) {
        const result = await getBookmarks(emptySearchValue(), page, controller.signal)
        if (controller.signal.aborted) return
        if (result.items.some(row => row.itemId === item.itemId)) { setBookmarked(true); return }
        if (page + 1 >= result.totalPages) { setBookmarked(false); return }
      }
    }
    void loadBookmark().catch(failure => {
      if (!controller.signal.aborted) setError(describeError(failure))
    })
    return () => controller.abort()
  }, [privateHeld, item.itemId, describeError, revision])

  async function changeBookmark(itemId: number, next: boolean) {
    if (pending.current) return
    pending.current = true; setBusy(true); onBusy(true); setError('')
    try {
      await setStudentBookmark(itemId, next)
      if (mounted.current) setBookmarked(next)
    } catch (failure) {
      if (mounted.current) setError(describeError(failure))
    } finally {
      pending.current = false
      if (mounted.current) { setBusy(false); onBusy(false) }
    }
  }

  const marked = bookmarked ?? initialBookmark
  return <>
    <ItemDetailActions item={item} allowPrivateQr bookmarked={marked} loading={busy}
      onBookmarkChange={(id, next) => void changeBookmark(id, next)} onShowQr={onShowQr} />
    {privateHeld && marked === false && <small className="s02-bookmark-note">非公開の拾得物は新しくブックマークに登録できません。</small>}
    {privateHeld && marked === undefined && !error && <small className="s02-bookmark-note" role="status">ブックマークの登録状況を確認しています。</small>}
    {error && <div className="s02-bookmark-note"><ErrorMessage message={error} />
      {privateHeld && marked === undefined && <AppButton label="登録状況を再確認" variant="outline" size="regular"
        onClick={() => { setError(''); setRevision(value => value + 1) }} />}
    </div>}
  </>
}

function ReportSelection({ report, mobile, editTo, onCount, onCloseReport, onReopenReport, onReopenConflict, onNotice }: {
  report: ReportCard; mobile: boolean; editTo: string; onCount: (count: number) => void; onCloseReport: () => void; onReopenReport: () => void; onNotice: (notice: Notice) => void
  onReopenConflict: (conflict: ReopenConflict) => void
}) {
  const compactCards = useMediaQuery('(max-width: 1600px)')
  const { refreshSession } = useAuth()
  const describeError = useReportError()
  const [memoExpanded, setMemoExpanded] = useState(false)
  const memoId = useId()
  const [detail, setDetail] = useState<ReportDetail | null>(null)
  const [candidates, setCandidates] = useState<Candidate[] | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [operation, setOperation] = useState<Confirmation | null>(null)
  const [restricted, setRestricted] = useState<Candidate | null>(null)
  const [qrOpen, setQrOpen] = useState(false)
  const [bookmarkBusy, setBookmarkBusy] = useState(false)
  const { images, retryImage } = useItemImages()
  const registeredAt = new Date(report.createdAt)
  const searching = report.status === '捜索中'
  const reload = useCallback(() => { setError(''); setCandidates(null); setRevision(value => value + 1) }, [])
  const watch = usePublicItemWatch(reload, refreshSession, 'この拾得物は現在閲覧できません。候補一覧を更新します。')
  useEffect(() => {
    const controller = new AbortController()
    void Promise.all([getLossReport(report.reportId, controller.signal),
      searching ? getSimilarItems(report.reportId, controller.signal) : Promise.resolve([])])
      .then(([nextDetail, nextCandidates]) => {
        if (controller.signal.aborted) return
        setDetail(nextDetail); setCandidates(nextCandidates)
        if (searching) onCount(nextCandidates.length)
      }).catch(failure => {
        if (!controller.signal.aborted) setError(describeError(failure))
      })
    return () => controller.abort()
  }, [report.reportId, searching, revision, describeError, onCount])

  function confirmed() {
    if (!operation) return
    setOperation(null)
    if (operation.kind === 'close') {
      onNotice({ title: '捜索を終了しました', message: '終了済のタブに移動し、今後メールでの通知は行われません' })
      onCloseReport()
    } else if (operation.kind === 'reopen') {
      onReopenReport()
    } else if (operation.kind === 'exclude' && candidates) {
      const remaining = candidates.filter(item => item.itemId !== operation.itemId)
      setCandidates(remaining); onCount(remaining.length)
      onNotice({ title: '候補から除外しました' })
    }
  }

  const openDetail = (candidate: Candidate) => {
    setQrOpen(false)
    setBookmarkBusy(false)
    if (candidate.displayState === 'PUBLIC_HELD') { setRestricted(null); void watch.open(candidate.itemId) }
    else { watch.close(); setRestricted(candidate) }
  }
  const publicDetail = watch.detail
  const publicItem = publicDetail && createItemView({ ...publicDetail, displayState: 'PUBLIC_HELD' })
  const restrictedItem = restricted && createItemView(restricted)
  return <div className="s02-selected">
    <section className="s02-detail" aria-label="選択中のなくした物">
      <div className="s02-detail-heading">
        <h2>選択中のなくした物{!searching && '（終了済み）'}</h2>
        {searching ? <div className="s02-actions">
          <Link className="app-button app-button--outline app-button--regular" to={editTo}>編集する</Link>
          <AppButton label="捜索を終了する" variant="outline" size="regular" disabled={!detail || detail.status !== '捜索中'}
            onClick={() => setOperation({ kind: 'close' })} />
        </div> : <div className="s02-actions">
          <AppButton label="捜索を再開する" variant="outline" size="regular" disabled={detail?.status !== '捜索終了'}
            onClick={() => setOperation({ kind: 'reopen' })} />
        </div>}
      </div>
      <div className="s02-summary">
        <dl className="s02-fields">
          <div><dt>カテゴリ</dt><dd>{report.category}</dd></div>
          <div><dt>サブカテゴリ</dt><dd>{report.subcategory ?? '—'}</dd></div>
          <div><dt>色</dt><dd><Colors colors={report.colors} /></dd></div>
          <div><dt>登録日時</dt><dd><time dateTime={report.createdAt} title={mobile ? dateTime.format(registeredAt) : undefined}>
            {(mobile ? date : dateTime).format(registeredAt)}
          </time></dd></div>
        </dl>
        {detail && <div className="s02-memo" id={memoId} hidden={mobile && !memoExpanded}>
          <div className="s02-memo-heading"><h3>自分用メモ</h3><small>あなただけに表示され、候補の選定には使われません</small></div>
          <dl className="s02-memo-fields">
            <div><dt>紛失した日</dt><dd>{detail.lostDay ?? '—'}</dd></div>
            <div><dt>紛失した場所</dt><dd>{[report.buildingName, report.floorName, detail.lostPlace].filter(Boolean).join(' ') || '—'}</dd></div>
            <div><dt>特徴</dt><dd>{detail.memo ?? '—'}</dd></div>
          </dl>
        </div>}
        {mobile && detail && <button type="button" className="s02-memo-toggle" aria-controls={memoId}
          aria-expanded={memoExpanded} onClick={() => setMemoExpanded(value => !value)}>
          自分用メモを{memoExpanded ? '閉じる' : '開く'}<img src={memoChevron} alt="" />
        </button>}
      </div>
      <small className="s02-description">{searching ? '捜索を終了すると、編集できなくなります' : '捜索を終了しているため、編集することはできません'}</small>
    </section>
    {error && <div><ErrorMessage message={error} /><AppButton label="詳細を再取得" variant="outline" size="regular" onClick={reload} /></div>}
    {!searching && !detail && !error && <Loading />}
    {searching && <section className="s02-similar" aria-label="近い落とし物">
      <h2>近い落とし物 {candidates?.length ?? report.similarCount}件</h2>
      <p className="s02-description">カテゴリ・サブカテゴリ・色が近い落とし物です。あなたの物とは限らないため、詳細を確認してください。</p>
      {!error && <ItemGrid className="s02-candidates" loading={candidates === null && !error} emptyMessage="類似候補はありません">
        {candidates?.map(candidate => {
          const publicItem = candidate.displayState === 'PUBLIC_HELD' ? candidate : null
          const image = publicItem ? images[publicItem.thumbnailImageId] : undefined
          const item = createItemView({ ...candidate, photo: publicItem ? {
            src: image?.url || publicItem.thumbnailUrl, alt: 'No.' + candidate.itemNo + 'の代表写真',
          } : null })
          return <ItemCard key={candidate.itemId} context="candidate" density={compactCards ? 'compact' : 'default'} item={item}
            onOpen={() => openDetail(candidate)} onCandidateRemove={() => setOperation({ kind: 'exclude', itemId: candidate.itemId })}
            imageRetryKey={image?.retryKey} imageState={image?.error ? 'error' : undefined}
            onImageError={publicItem ? () => void retryImage(publicItem.thumbnailImageId) : undefined} />
        })}
      </ItemGrid>}
      {watch.error && <ErrorMessage message={watch.error} />}
    </section>}
    {watch.loading && <Modal open title="詳細を読み込み中です" theme="student" onClose={watch.close}><Loading /></Modal>}
    {publicDetail && publicItem && <ItemDetailModal open theme="student" context="candidate" onClose={watch.close} busy={bookmarkBusy}
      item={publicItem}
      actions={<CandidateDetailActions key={publicItem.itemId} item={publicItem} initialBookmark={publicDetail.isBookmarked ?? false}
        onBusy={setBookmarkBusy} onShowQr={() => setQrOpen(true)} />}
      imageContent={<ImageViewer label={'No.' + publicDetail.itemNo + 'の写真'} images={publicDetail.images.map(image => ({
        id: String(image.imageId), src: images[image.imageId]?.url || image.url,
        retryKey: images[image.imageId]?.retryKey, alt: 'No.' + publicDetail.itemNo + 'の写真',
      }))} onImageError={image => void retryImage(Number(image.id))} />} />}
    {restricted && restrictedItem && restricted.displayState !== 'PUBLIC_HELD' && <ItemDetailModal open theme="student" context="candidate" busy={bookmarkBusy}
      item={restrictedItem} onClose={() => setRestricted(null)}
      guidance={<><h4>{restricted.displayState === 'PRIVATE_HELD' ? '「自分のかも」と思ったら' : '取り扱いは終了しました'}</h4>
        <p>{restrictedItemMessage(restricted.displayState)}</p>
        {restricted.displayState === 'PRIVATE_HELD' && <p>お心当たりのある方は、2号館3階の学生厚生窓口で忘れ物No.をお伝えのうえ、ご確認ください。</p>}
      </>}
      actions={restricted.displayState === 'PRIVATE_HELD'
        ? <CandidateDetailActions key={restrictedItem.itemId} item={restrictedItem} onBusy={setBookmarkBusy} onShowQr={() => setQrOpen(true)} />
        : <ItemDetailActions item={restrictedItem} context="candidate"
          onCandidateRemove={itemId => { setOperation({ kind: 'exclude', itemId }); setRestricted(null) }} />} />}
    <QrCodeModal open={qrOpen && Boolean(publicDetail || restricted)} onClose={() => setQrOpen(false)} />
    {operation && <ConfirmOperation operation={operation} report={report} onCancel={() => setOperation(null)}
      onSuccess={confirmed} onReopenConflict={onReopenConflict} />}
  </div>
}

export function LostItemManagePage({ ended = false }: { ended?: boolean }) {
  const { state, logout } = useAuth()
  const mobile = useMediaQuery('(max-width: 600px)')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const resumedId = typeof location.state?.resumedId === 'number' ? location.state.resumedId : null
  const registeredId = typeof location.state?.registeredId === 'number' ? location.state.registeredId : null
  const updated = typeof location.state?.updatedId === 'number'
  const locateTarget = useRef(registeredId ?? resumedId)
  const describeError = useReportError()
  const [page, setPage] = useState(() => Math.max(0, Number.parseInt(params.get('page') ?? '', 10) || 0))
  const [mobileReportId, setMobileReportId] = useState<number | null>(() => Number(params.get('reportId')) || null)
  const listScroll = useRef<{ top: number; card: HTMLButtonElement } | null>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const [selectedId, setSelectedId] = useState<number | null>(() => registeredId ?? resumedId ?? (Number(params.get('reportId')) || null))
  const [result, setResult] = useState<ReportPage | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [notice, setNotice] = useState<Notice | null>(() => registeredId ? registeredNotice : updated ? updatedNotice : resumedId ? reopenedNotice : null)
  const [reopenError, setReopenError] = useState('')
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const logoutLock = useRef(false)
  const reportPanel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!updated) return
    // Consume the navigation notice so reloading or revisiting this entry cannot show it again.
    const nextState = { ...location.state }
    delete nextState.updatedId
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash },
      { replace: true, state: nextState, preventScrollReset: true })
  }, [location, navigate, updated])
  useLayoutEffect(() => {
    const panel = reportPanel.current
    const sidebar = panel?.parentElement
    if (mobile || !panel || !sidebar) return
    const measureTop = () => {
      const top = Math.round(panel.getBoundingClientRect().top + window.scrollY)
      panel.style.setProperty('--s02-report-panel-top', top + 'px')
    }
    measureTop()
    const observer = new ResizeObserver(measureTop)
    observer.observe(sidebar)
    window.addEventListener('resize', measureTop)
    return () => { observer.disconnect(); window.removeEventListener('resize', measureTop) }
  }, [mobile, state.status])
  useEffect(() => {
    const controller = new AbortController()
    void getLossReports(ended ? '捜索終了' : '捜索中', page, controller.signal).then(value => {
      if (controller.signal.aborted) return
      if (page > 0 && page >= value.totalPages) { setPage(Math.max(0, value.totalPages - 1)); return }
      if (locateTarget.current && !value.items.some(item => item.reportId === locateTarget.current) && page + 1 < value.totalPages) {
        setPage(page + 1)
        return
      }
      locateTarget.current = null
      setResult(value)
    }).catch(failure => { if (!controller.signal.aborted) setError(describeError(failure)) })
    return () => controller.abort()
  }, [ended, page, revision, describeError])
  const selected = result?.items.find(item => item.reportId === selectedId) ?? result?.items[0]
  const currentId = selected?.reportId
  const mobileDetail = mobile && currentId !== undefined && mobileReportId === currentId
  useLayoutEffect(() => {
    if (mobileDetail) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      backButton.current?.focus({ preventScroll: true })
    } else if (listScroll.current) {
      const { top, card } = listScroll.current
      listScroll.current = null
      if (mobile) {
        if (card.isConnected) card.focus({ preventScroll: true })
        window.scrollTo({ top, behavior: 'instant' })
      }
    }
  }, [mobile, mobileDetail])
  const setCount = useCallback((count: number) => {
    setResult(value => value && ({ ...value, items: value.items.map(item =>
      item.reportId === currentId ? { ...item, similarCount: count } : item) }))
  }, [currentId])
  const reloadList = () => { setError(''); setResult(null); setRevision(value => value + 1) }
  const retryList = () => { setReopenError(''); reloadList() }
  const refreshAfterReopenConflict = (conflict: ReopenConflict) => {
    setReopenError(conflict === 'not-found'
      ? '対象のなくした物が見つからないため、捜索を再開できませんでした。'
      : '対象のなくした物はすでに捜索中か、別の操作で状態が変更されたため、捜索を再開できませんでした。')
    setSelectedId(null)
    setMobileReportId(null)
    reloadList()
  }
  const closeReport = () => {
    setResult(value => value && ({ ...value, items: value.items.filter(item => item.reportId !== currentId),
      totalElements: value.totalElements - 1, totalPages: Math.ceil((value.totalElements - 1) / value.size) }))
    setSelectedId(null)
    setMobileReportId(null)
    // Refill this page from the server after removing its selected item.
    setRevision(value => value + 1)
  }
  const scenario = import.meta.env.DEV && import.meta.env.MODE === 's02-mock' ? params.get('scenario') : null
  const scenarioQuery = scenario ? '?scenario=' + encodeURIComponent(scenario) : ''
  const editQuery = '?' + new URLSearchParams({ page: String(page), ...(scenario ? { scenario } : {}) })
  async function confirmLogout() {
    if (logoutLock.current) return
    logoutLock.current = true; setLogoutBusy(true); setLogoutError('')
    try { await logout(); navigate('/login', { replace: true }) }
    catch (failure) { setLogoutError(describeError(failure)) }
    finally { logoutLock.current = false; setLogoutBusy(false) }
  }
  if (state.status !== 'authenticated') return null
  return <div className="s01-page s02-page ui-theme" data-ui-theme="student">
    <StudentHeader selectedId="lost" userLabel={state.student.studentId} onLogout={() => { setLogoutError(''); setLogoutOpen(true) }} />
    <PageContainer className={mobileDetail ? 's02-content s02-content--report' : 's02-content'}>
      <div className="s02-list-intro">
        <PageTitle>なくした物の管理</PageTitle>
        <p className="s02-description s02-intro">{searchIntroduction}</p>
        {mobile && !mobileDetail && <MobileSearchHelp />}
      </div>
      {mobileDetail && <div className="s02-detail-nav">
        <button type="button" ref={backButton} aria-label="一覧へ戻る" onClick={() => setMobileReportId(null)}>
          一覧
        </button>
        <PageTitle>選択中のなくした物詳細</PageTitle>
      </div>}
      <div className="s02-layout">
        <section className="s02-sidebar" aria-label="なくした物一覧">
          <div className="s02-register-panel">
            <Link className="app-button app-button--primary app-button--regular s02-register" to={lossReportsPath + '/register' + scenarioQuery}>＋ なくした物を登録する</Link>
          </div>
          <nav className="s02-tabs" aria-label="捜索状態">
            <Link to={lossReportsPath + scenarioQuery} aria-current={!ended ? 'page' : undefined}>捜索中{!ended && result ? ' ' + result.totalElements : ''}</Link>
            <Link to={lossReportsPath + '/closed' + scenarioQuery} aria-current={ended ? 'page' : undefined}>終了済み</Link>
          </nav>
          <ErrorMessage message={reopenError} />
          <div ref={reportPanel} className="s02-report-panel">
            {error ? <><ErrorMessage message={error} /><AppButton label="一覧を再取得" size="regular" variant="outline" onClick={retryList} /></>
              : !result ? <Loading /> : !result.items.length ? null
                : <div className="s02-reports">{result.items.map(item => <button key={item.reportId} type="button"
                  className="s02-report" data-report-id={item.reportId} aria-pressed={mobile ? undefined : currentId === item.reportId}
                  onClick={event => {
                    if (currentId !== item.reportId) setReopenError('')
                    setSelectedId(item.reportId)
                    if (mobile) {
                      listScroll.current = { top: window.scrollY, card: event.currentTarget }
                      setMobileReportId(item.reportId)
                    }
                  }}>
                  <span className="s02-report-title">{item.category}{item.subcategory ? ' / ' + item.subcategory : ''}</span>
                  {mobile ? <>
                    <span className="s02-report-meta">
                      <Colors colors={item.colors} />
                      {ended ? <span className="s02-badge">捜索済み</span>
                        : <span className={item.similarCount > 0 ? 's02-badge s02-badge--matched' : 's02-badge'}>候補{item.similarCount}件</span>}
                    </span>
                    <span className="s02-report-arrow" aria-hidden="true" />
                  </> : <>
                    {!ended && <span className={item.similarCount > 0 ? 's02-badge s02-badge--matched' : 's02-badge'}>候補{item.similarCount}件</span>}
                    <Colors colors={item.colors} />
                  </>}
                </button>)}</div>}
            {result && <Pagination page={page} totalPages={result.totalPages} theme="student"
              emptyMessage={ended ? '終了済みのなくした物はありません' : '捜索中のなくした物はありません'}
              onPageChange={next => {
              setResult(null); setError(''); setSelectedId(null); setReopenError(''); setPage(next)
            }} />}
          </div>
        </section>
        {selected && (!mobile || mobileDetail) && <ReportSelection key={selected.reportId} report={selected} mobile={mobile}
          editTo={lossReportsPath + '/' + selected.reportId + '/edit' + editQuery}
          onCount={setCount} onCloseReport={closeReport} onNotice={next => setNotice(current => ({ ...next, id: (current?.id ?? 0) + 1 }))}
          onReopenConflict={refreshAfterReopenConflict}
          onReopenReport={() => navigate(lossReportsPath + scenarioQuery, { state: { resumedId: selected.reportId } })} />}
      </div>
    </PageContainer>
    {notice && <ToastRegion placement="bottom-right" className="s02-notice"><Toast key={notice.id ?? 0} className="lf-toast--student-feedback" theme="student" title={notice.title}
      message={notice.message} tone="success" duration={5000} onDismiss={() => setNotice(current => current === notice ? null : current)} /></ToastRegion>}
    <LogoutConfirmDialog open={logoutOpen} busy={logoutBusy} errorMessage={logoutError}
      onCancel={() => setLogoutOpen(false)} onConfirm={() => void confirmLogout()} />
  </div>
}