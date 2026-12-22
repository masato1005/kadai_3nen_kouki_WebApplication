import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AdminHeader } from '../../components/layout/AdminHeader'
import { AdminSearchBrand } from './AdminSearchBrand'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'
import { SelectableItemTable } from '../../components/admin/DisposalItemTable'
import type { AdminItemRow } from '../../components/admin/DisposalItemTable'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Toast, ToastRegion } from '../../components/ui/Toast'
import { useAdminAuth } from '../../auth/AdminAuthContext'
import { adminErrorMessage } from '../../api/adminAuth'
import { getAdminItem, replaceFoundItem } from '../../api/foundItemEdit'
import { AuthApiError } from '../../api/studentAuth'
import {
  DisposalApiError,
  disposeItems,
  errorMessageOf,
  formatFoundLocation,
  getDisposalCandidates,
  getLocationNames,
} from '../../api/disposals'
import type { DisposalCandidate, DisposalSort, LocationNames } from '../../api/disposals'
import { draftFromItem, replaceData } from './foundItemEditModel'
import './AdminDisposePage.css'

export type SortOrder = 'NEWEST' | 'OLDEST'

type DisposeToast =
  | { kind: 'disposed'; count: number; itemIds: number[] }
  | { kind: 'restored'; count: number }

/** 画面の並び順 → API-27 の sort パラメータ（年度 → 年度内No. → 内部ID の複合順）。 */
const SORT_PARAM: Record<SortOrder, DisposalSort> = {
  NEWEST: 'itemNoDesc',
  OLDEST: 'itemNoAsc',
}

function toTableRow(item: DisposalCandidate, names: LocationNames): AdminItemRow {
  return {
    itemId: item.itemId,
    itemNo: item.itemNo,
    academicYear: item.academicYear,
    category: item.category,
    subcategory: item.subcategory,
    colors: item.colors,
    location: formatFoundLocation(item, names),
    foundDay: item.foundDay,
  }
}

export function AdminDisposePage() {
  const navigate = useNavigate()
  const { logout, refreshSession } = useAdminAuth()

  const [candidates, setCandidates] = useState<DisposalCandidate[]>([])
  const [locationNames, setLocationNames] = useState<LocationNames | null>(null)
  const [candidatesLoading, setCandidatesLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [optionsError, setOptionsError] = useState('')

  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [sortOrder, setSortOrder] = useState<SortOrder>('NEWEST')

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [dialogError, setDialogError] = useState('')
  const [toast, setToast] = useState<DisposeToast | null>(null)

  const [logoutOpen, setLogoutOpen] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  const selectedCount = selectedIds.length

  // ---- 認証切れ・権限エラー：判定は API-30（refreshSession）に任せる（A-03 と同じ方針） ----
  const refreshRef = useRef(refreshSession)
  useEffect(() => {
    refreshRef.current = refreshSession
  })

  const reportAuthError = useCallback((reason: unknown) => {
    if (
      (reason instanceof DisposalApiError || reason instanceof AuthApiError) &&
      [401, 403].includes(reason.status ?? 0)
    ) {
      void refreshRef.current()
    }
  }, [])

  // ---- 一覧の取得（API-27） ----
  const loadSeq = useRef(0) // 古い応答を捨てるための通し番号
  const selectionInitialized = useRef(false) // 「全件選択」は最初の取得時だけ

  const loadCandidates = useCallback(
    async (sort: DisposalSort, selectAdditionalIds: readonly number[] = []) => {
      const seq = ++loadSeq.current
      setCandidatesLoading(true)
      setLoadError('')

      try {
        const { items } = await getDisposalCandidates(sort)
        if (seq !== loadSeq.current) return

        setCandidates(items)
        const ids = items.map(item => item.itemId)

        if (!selectionInitialized.current) {
          selectionInitialized.current = true
          setSelectedIds(ids)
        } else {
          // 並び替え・処分後の再取得では、残っている項目の選択状態を保つ（取り消し時は復元対象も選択状態に戻す）
          const alive = new Set(ids)
          setSelectedIds(current => {
            const merged = new Set(current.filter(id => alive.has(id)))
            for (const id of selectAdditionalIds) {
              if (alive.has(id)) merged.add(id)
            }
            return [...merged]
          })
        }
      } catch (reason) {
        if (seq !== loadSeq.current) return
        reportAuthError(reason)
        setLoadError(errorMessageOf(reason, '拾得物の一覧を取得できませんでした。'))
      } finally {
        if (seq === loadSeq.current) setCandidatesLoading(false)
      }
    },
    [reportAuthError],
  )

  useEffect(() => {
    void loadCandidates(SORT_PARAM[sortOrder])
  }, [sortOrder, loadCandidates])

  // ---- 号館・階の名称（API-05）：最初の1回だけ ----
  useEffect(() => {
    let cancelled = false

    getLocationNames()
      .then(names => {
        if (!cancelled) setLocationNames(names)
      })
      .catch(reason => {
        if (cancelled) return
        reportAuthError(reason)
        setOptionsError(errorMessageOf(reason, '場所の名称を取得できませんでした。'))
      })

    return () => {
      cancelled = true
    }
  }, [reportAuthError])

  const rows = useMemo(
    () => (locationNames ? candidates.map(item => toTableRow(item, locationNames)) : []),
    [candidates, locationNames],
  )

  const tableLoading = candidatesLoading || (!locationNames && !optionsError)
  const tableError = loadError || optionsError

  function handleSelectionChange(nextIds: number[]) {
    setSelectedIds([...new Set(nextIds)])
    setError('')
  }

  // ---- 処分の確定（API-28） ----
  const submittingRef = useRef(false) // 二重送信防止

  async function handleConfirmDispose() {
    if (submittingRef.current) return

    if (selectedIds.length === 0) {
      setDialogError('処分する拾得物を1件以上選択してください。')
      return
    }

    submittingRef.current = true
    setSubmitting(true)
    setDialogError('')

    let disposedResult: { updatedCount: number; updatedItemIds: number[] } | null = null

    try {
      disposedResult = await disposeItems(selectedIds)
    } catch (reason) {
      reportAuthError(reason)

      if (reason instanceof DisposalApiError && reason.status === 409) {
        // 競合：一部が既に処分・返却済みなど。ダイアログを閉じて、更新した一覧で再確認してもらう
        setConfirmOpen(false)
        setError('拾得物の状態が変わっていたため、処分できませんでした。一覧を更新したので、内容を確認してもう一度お試しください。')
        void loadCandidates(SORT_PARAM[sortOrder])
      } else {
        // その他の失敗：ダイアログを開いたまま、選択状態を保持して再実行できるようにする
        setDialogError(errorMessageOf(reason, '処分に失敗しました。時間をおいて、もう一度お試しください。'))
      }
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }

    if (disposedResult === null) return

    setConfirmOpen(false)
    setError('')
    setToast({
      kind: 'disposed',
      count: disposedResult.updatedCount,
      itemIds: disposedResult.updatedItemIds,
    })
    // 処分は成功しているので、再取得に失敗しても完了通知は残し、一覧側にエラーを出す
    await loadCandidates(SORT_PARAM[sortOrder])
  }

  // ---- 処分の取り消し（API-23 + API-25 で各拾得物のステータスを「処分予定」に戻す） ----
  async function handleUndoDispose() {
    if (toast?.kind !== 'disposed' || toast.itemIds.length === 0 || submittingRef.current) return

    submittingRef.current = true
    setSubmitting(true)
    const targetIds = toast.itemIds
    const restoredIds: number[] = []

    try {
      for (const itemId of targetIds) {
        const detail = await getAdminItem(itemId)
        if (detail.itemStatus !== '処分済み') continue
        await replaceFoundItem(itemId, replaceData(draftFromItem(detail), '処分予定', []), [])
        restoredIds.push(itemId)
      }

      if (restoredIds.length === 0) {
        throw new Error('取り消し対象の拾得物が見つかりませんでした。')
      }
    } catch (reason) {
      reportAuthError(reason)
      if (restoredIds.length > 0) {
        void loadCandidates(SORT_PARAM[sortOrder], restoredIds)
      }
      throw reason // Toast側が「元に戻せませんでした。もう一度お試しください。」を表示する
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }

    setError('')
    setToast({ kind: 'restored', count: restoredIds.length })
    await loadCandidates(SORT_PARAM[sortOrder], restoredIds)
  }

  // ---- ログアウト ----
  async function handleLogout() {
    if (logoutBusy) return

    setLogoutBusy(true)
    setLogoutError('')

    try {
      await logout()
      setLogoutOpen(false)
      navigate('/admin/login', { replace: true })
    } catch (reason) {
      setLogoutError(adminErrorMessage(reason))
    } finally {
      setLogoutBusy(false)
    }
  }

  // ヘッダーと見出しの高さを測り、CSS変数に渡す（ツールバーなどを固定表示する位置の基準）。
  const screenRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const screen = screenRef.current
    const heading = headingRef.current
    if (!screen) return
    const header = screen.querySelector<HTMLElement>('.lf-header-shell')

    const update = () => {
      screen.style.setProperty('--a05-header-h', `${header?.getBoundingClientRect().height ?? 0}px`)
      screen.style.setProperty('--a05-heading-h', `${heading?.getBoundingClientRect().height ?? 0}px`)
    }

    update()
    const observer = new ResizeObserver(update)
    if (header) observer.observe(header)
    if (heading) observer.observe(heading)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="a05-screen ui-theme" data-ui-theme="admin" ref={screenRef}>
      <AdminHeader
        brand={<AdminSearchBrand />}
        userLabel="管理者"
        selectedId="dispose"
        logoutLoading={logoutBusy}
        onLogout={() => {
          setLogoutError('')
          setLogoutOpen(true)
        }}
      />

      <main className="a05-main">
        <header className="a05-heading" ref={headingRef}>
          <h1>拾得物処分</h1>
          <p>処分予定の拾得物を確認し、実際に処分したものを選択してください。</p>
        </header>

        <section className="a05-panel">
          {error && (
            <p className="a05-error" role="alert">
              {error}
            </p>
          )}

          <SelectableItemTable
            rows={rows}
            selectedIds={selectedIds}
            onSelectionChange={handleSelectionChange}
            loading={tableLoading}
            error={tableError}
            disabled={submitting}
            theme="admin"
            caption="処分予定の拾得物"
            hideCaption
            emptyMessage="処分予定の拾得物はありません。"
            selectionActions={
              <label className="a05-sort">
                並び順
                <select
                  value={sortOrder}
                  onChange={event =>
                    setSortOrder(event.target.value as SortOrder)
                  }
                >
                  <option value="NEWEST">登録が新しい順</option>
                  <option value="OLDEST">登録が古い順</option>
                </select>
              </label>
            }
          />
        </section>
      </main>

      <div className="a05-actions">
        <button
          type="button"
          className="a05-dispose-button"
          disabled={tableLoading || Boolean(tableError) || submitting || candidates.length === 0}
          onClick={() => {
            setError('')

            if (selectedCount === 0) {
              setError('処分する拾得物を1件以上選択してください。')
              return
            }

            setDialogError('')
            setConfirmOpen(true)
          }}
        >
          処分する（{selectedCount}件）
        </button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        theme="admin"
        className="a05-confirm-dialog"
        title="拾得物を処分しますか？"
        message={
          <p>
            選択した<strong>{selectedCount}件</strong>
            を処分済みに変更します。この操作を確定しますか？
          </p>
        }
        confirmLabel="処分する"
        cancelLabel="キャンセル"
        confirmVariant="primary"
        onConfirm={handleConfirmDispose}
        onCancel={() => {
          if (submittingRef.current) return
          setConfirmOpen(false)
          setDialogError('')
        }}
        error={dialogError}
      />

      {toast && (
        <ToastRegion className="a05-disposal-notice">
          <Toast
            key={`${toast.kind}-${toast.count}-${toast.kind === 'disposed' ? toast.itemIds.join(',') : ''}`}
            className="a05-toast"
            theme="admin"
            tone="success"
            title={
              toast.kind === 'disposed'
                ? `${toast.count}件の拾得物を処分済みにしました。`
                : `${toast.count}件の処分を取り消しました。`
            }
            onDismiss={() => setToast(null)}
            onUndo={toast.kind === 'disposed' && toast.itemIds.length > 0 ? handleUndoDispose : undefined}
            duration={5000}
          />
        </ToastRegion>
      )}

      <LogoutConfirmDialog
        open={logoutOpen}
        busy={logoutBusy}
        errorMessage={logoutError}
        onCancel={() => {
          if (!logoutBusy) setLogoutOpen(false)
        }}
        onConfirm={() => void handleLogout()}
      />
    </div>
  )
}
