import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { AuthApiError, authErrorMessage } from '../../api/studentAuth'
import { getBookmarks } from '../../api/bookmarks'
import type { BookmarkItem, BookmarkPage as BookmarkResult } from '../../api/bookmarks'
import { getItemOptions, setStudentBookmark } from '../../api/studentItems'
import type { ItemOptions } from '../../api/studentItems'
import { StudentHeader } from '../../components/layout/StudentHeader'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { SearchFilter } from '../../components/items/SearchFilter'
import { emptySearchValue } from '../../components/items/searchModel'
import type { SearchFilterValue } from '../../components/items/searchModel'
import { ItemGrid } from '../../components/items/ItemGrid'
import { ItemCard } from '../../components/items/ItemCard'
import { createItemView } from '../../components/items/itemModel'
import { ItemDetailModal } from '../../components/items/ItemDetailModal'
import { ItemDetailActions } from '../../components/items/ItemDetailActions'
import { ImageViewer } from '../../components/admin/ImageViewer'
import { useItemImages } from '../../components/items/useItemImages'
import { usePublicItemWatch } from '../../components/items/usePublicItemWatch'
import { Modal } from '../../components/ui/Modal'
import { Loading } from '../../components/ui/Loading'
import { Pagination } from '../../components/ui/Pagination'
import { ResultCount } from '../../components/ui/ResultCount'
import { useMediaQuery } from '../../components/ui/useMediaQuery'
import { BookmarkNotice } from '../../components/items/BookmarkNotice'
import { QrCodeModal } from '../../components/QrCodeModal'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'
import '../StudentItemsPage.css'
import './BookmarkPage.css'

export function BookmarkPage() {
  const { state, logout, refreshSession } = useAuth()
  const [draft, setDraft] = useState(emptySearchValue)
  const [filter, setFilter] = useState(emptySearchValue), [page, setPage] = useState(0), [revision, setRevision] = useState(0)
  const [result, setResult] = useState<BookmarkResult | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState('')
  const [options, setOptions] = useState<ItemOptions | null>(null), [optionsError, setOptionsError] = useState('')
  const [restricted, setRestricted] = useState<BookmarkItem | null>(null), [qr, setQr] = useState(false)
  const [notice, setNotice] = useState<{ id: number; itemId: number; removed: boolean; canUndo: boolean } | null>(null)
  const noticeSequence = useRef(0)
  const [removeError, setRemoveError] = useState('')
  const [pending, setPending] = useState<Set<number>>(new Set())
  const [logoutOpen, setLogoutOpen] = useState(false), [logoutBusy, setLogoutBusy] = useState(false), [logoutError, setLogoutError] = useState('')
  const mounted = useRef(false), sequence = useRef(0), removing = useRef(new Set<number>()), removed = useRef(new Set<number>()), logoutLock = useRef(false)
  const { images, retryImage } = useItemImages()
  const compact = useMediaQuery('(max-width:1600px)')
  const refresh = useCallback(() => { sequence.current++; setLoading(true); setResult(null); setError(''); setRevision(v => v + 1) }, [])
  const watch = usePublicItemWatch(refresh, refreshSession)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    let active = true
    void getItemOptions().then(value => { if (active) setOptions(value) }).catch(failure => {
      if (active) { setOptionsError(authErrorMessage(failure)); if (failure instanceof AuthApiError && failure.status === 401) void refreshSession() }
    })
    return () => { active = false }
  }, [refreshSession])
  useEffect(() => {
    const seq = ++sequence.current
    let active = true, adjusted = false
    void getBookmarks(filter, page).then(value => {
      if (!active || seq !== sequence.current) return
      if (page > 0 && page >= value.totalPages) { adjusted = true; setPage(Math.max(0, value.totalPages - 1)); return }
      setResult({ ...value, items: value.items.filter(item => !removed.current.has(item.itemId)) })
    }).catch(failure => {
      if (!active || seq !== sequence.current) return
      setResult(null); setError(authErrorMessage(failure))
      if (failure instanceof AuthApiError && failure.status === 401) void refreshSession()
    }).finally(() => { if (active && seq === sequence.current && !adjusted) setLoading(false) })
    return () => { active = false }
  }, [filter, page, revision, refreshSession])
  function search(value: SearchFilterValue) {
    sequence.current++; setResult(null); setError(''); setLoading(true); setPage(0); setFilter({ ...value })
  }
  async function remove(itemId: number) {
    if (removing.current.has(itemId)) return
    const canUndo = result?.items.some(item => item.itemId === itemId && item.displayState === 'PUBLIC_HELD') || watch.detail?.itemId === itemId
    removing.current.add(itemId); setPending(new Set(removing.current)); setRemoveError('')
    try {
      await setStudentBookmark(itemId, false)
      if (!mounted.current) return
      removed.current.add(itemId); sequence.current++
      setResult(value => value && ({ ...value, items: value.items.filter(item => item.itemId !== itemId) }))
      if (watch.detail?.itemId === itemId) watch.close()
      if (restricted?.itemId === itemId) setRestricted(null)
      setNotice({ id: ++noticeSequence.current, itemId, removed: true, canUndo: Boolean(canUndo) }); setRevision(v => v + 1)
    } catch (failure) {
      if (mounted.current) {
        setRemoveError(authErrorMessage(failure))
        if (failure instanceof AuthApiError && failure.status === 401) void refreshSession()
      }
      throw failure
    } finally {
      removing.current.delete(itemId)
      if (mounted.current) setPending(new Set(removing.current))
    }
  }
  async function undo(itemId: number) {
    if (removing.current.has(itemId)) return
    removing.current.add(itemId); setPending(new Set(removing.current))
    try {
      await setStudentBookmark(itemId, true)
      if (!mounted.current) return
      sequence.current++; removed.current.delete(itemId)
      setNotice({ id: ++noticeSequence.current, itemId, removed: false, canUndo: false })
      setRevision(value => value + 1)
    } catch (failure) {
      if (mounted.current && failure instanceof AuthApiError && failure.status === 401) void refreshSession()
      throw failure
    } finally {
      removing.current.delete(itemId)
      if (mounted.current) setPending(new Set(removing.current))
    }
  }
  async function confirmLogout() {
    if (logoutLock.current) return
    logoutLock.current = true; setLogoutBusy(true); setLogoutError(''); watch.close(); setRestricted(null)
    try { await logout() } catch (failure) { if (mounted.current) setLogoutError(authErrorMessage(failure)) }
    finally { logoutLock.current = false; if (mounted.current) setLogoutBusy(false) }
  }
  if (state.status !== 'authenticated') return null
  const detail = watch.detail
  const detailView = detail && createItemView({ ...detail, displayState: 'PUBLIC_HELD' })
  const restrictedView = restricted && createItemView(restricted)
  return <div className="s01-page s06-page ui-theme" data-ui-theme="student">
    <StudentHeader userLabel={state.student.studentId} selectedId="bookmarks" onLogout={() => setLogoutOpen(true)} />
    <PageContainer className="s01-page__content">
      <div className="s01-page__search"><PageTitle>ブックマーク</PageTitle>
        <SearchFilter variant="bookmarks" theme="student" value={draft} onChange={setDraft} onSearch={search}
          onReset={() => setDraft(emptySearchValue())}
          categories={(options?.categories ?? []).map(v => ({ value: String(v.id), label: v.name }))}
          subcategories={(options?.subcategories ?? []).map(v => ({ value: String(v.id), parentValue: String(v.categoryId), label: v.name }))}
          colors={(options?.colors ?? []).map(v => ({ value: String(v.id), label: v.name }))}
          loading={loading} optionsLoading={!options && !optionsError} optionsError={optionsError} />
        {optionsError && <button type="button" onClick={() => window.location.reload()}>選択肢を再取得</button>}
      </div>
      <section className="s01-page__results" aria-label="ブックマーク一覧">
        {result && <ResultCount result={result} />}
        <ItemGrid className="s01-page__grid" loading={loading} error={error}
          emptyMessage={filter.categoryId || filter.subcategoryIds.length || filter.colorIds.length ? '条件に一致するブックマークがありません' : 'ブックマークされた落とし物がありません'}>
          {result?.items.map(item => {
            const image = item.thumbnailImageId ? images[item.thumbnailImageId] : undefined
            const view = createItemView({ ...item, photo: item.displayState === 'PUBLIC_HELD' ? {
              src: image?.url || item.thumbnailUrl, alt: 'No.' + item.itemNo + 'の代表写真',
            } : null })
            return <ItemCard key={item.itemId} item={view} context="bookmark" density={compact ? 'compact' : 'default'}
              bookmarked loading={pending.has(item.itemId)} onBookmarkChange={id => remove(id)}
              onOpen={() => { setRemoveError(''); if (item.displayState === 'PUBLIC_HELD') { setRestricted(null); void watch.open(item.itemId) } else { watch.close(); setRestricted(item) } }}
              imageRetryKey={image?.retryKey} imageState={image?.error ? 'error' : undefined}
              onImageError={() => { if (item.thumbnailImageId) void retryImage(item.thumbnailImageId) }} />
          })}
        </ItemGrid>
        {error && <button type="button" onClick={refresh}>一覧を再取得</button>}
        {watch.error && <p role="alert">{watch.error}</p>}
        {removeError && !restricted && !detail && <p role="alert">{removeError}</p>}
        {result && <Pagination page={result.page} totalPages={result.totalPages} theme="student" disabled={loading}
          onPageChange={value => { sequence.current++; setLoading(true); setResult(null); setError(''); setPage(value) }} />}
      </section>
    </PageContainer>
    <Modal open={watch.loading} title="詳細を読み込み中です" theme="student" busy closeOnBackdrop={false} onClose={() => {}} className="s01-detail-loading"><Loading message="詳細を読み込み中です" /></Modal>
    {detail && detailView && <ItemDetailModal open item={detailView} context="bookmark" theme="student" bookmarked onClose={watch.close}
      imageContent={<ImageViewer label={'No.' + detail.itemNo + 'の写真'} images={detail.images.map(image => ({
        id: String(image.imageId), src: images[image.imageId]?.url || image.url, alt: 'No.' + detail.itemNo + 'の写真', retryKey: images[image.imageId]?.retryKey,
      }))} onImageError={image => { void retryImage(Number(image.id)) }} />}
      actions={<><ItemDetailActions item={detailView} context="bookmark" bookmarked loading={pending.has(detail.itemId)}
        onBookmarkChange={id => { void remove(id).catch(() => {}) }} onShowQr={() => setQr(true)} />
        {removeError && <p role="alert">{removeError}</p>}</>} />}
    {restrictedView && <ItemDetailModal open item={restrictedView} theme="student" busy={pending.has(restrictedView.itemId)}
      onClose={() => setRestricted(null)}
      actions={<><ItemDetailActions item={restrictedView} context="bookmark" bookmarked allowPrivateQr
        loading={pending.has(restrictedView.itemId)} onBookmarkChange={id => { void remove(id).catch(() => {}) }}
        onShowQr={() => setQr(true)} />
        {removeError && <p className="s06-detail-error" role="alert">{removeError}</p>}</>} />}
    {notice && <BookmarkNotice key={notice.id} title={notice.removed ? 'ブックマークを解除しました' : 'ブックマークに登録しました'} removed={notice.removed}
      onDismiss={() => setNotice(null)} onUndo={notice.removed && notice.canUndo ? () => undo(notice.itemId) : undefined} />}
    <QrCodeModal open={qr} onClose={() => setQr(false)} />
    <LogoutConfirmDialog open={logoutOpen} busy={logoutBusy} errorMessage={logoutError} onCancel={() => setLogoutOpen(false)} onConfirm={() => { void confirmLogout() }} />
  </div>
}
