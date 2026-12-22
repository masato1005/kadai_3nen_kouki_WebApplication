import { useItemImages } from '../components/items/useItemImages'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AuthApiError, authErrorMessage } from '../api/studentAuth'
import { getItemOptions, searchStudentItems, setStudentBookmark, studentSearchQuery } from '../api/studentItems'
import type { ItemOptions, StudentItemPage } from '../api/studentItems'
import { useAuth } from '../auth/AuthContext'
import { LogoutConfirmDialog } from '../components/LogoutConfirmDialog'
import { StudentHeader } from '../components/layout/StudentHeader'
import { AdminHeader } from '../components/layout/AdminHeader'
import { AdminSearchBrand } from './admin/AdminSearchBrand'
import { AppButton } from '../components/CustomButton'
import { PageContainer } from '../components/layout/PageContainer'
import { PageTitle } from '../components/layout/PageTitle'
import { SearchFilter } from '../components/items/SearchFilter'
import { emptySearchValue } from '../components/items/searchModel'
import type { SearchFilterValue } from '../components/items/searchModel'
import { createItemView } from '../components/items/itemModel'
import { ItemGrid } from '../components/items/ItemGrid'
import { ItemCard } from '../components/items/ItemCard'
import { ItemDetailModal } from '../components/items/ItemDetailModal'
import { ItemDetailActions } from '../components/items/ItemDetailActions'
import { ImageViewer } from '../components/admin/ImageViewer'
import { ResultCount } from '../components/ui/ResultCount'
import { Pagination } from '../components/ui/Pagination'
import { Loading } from '../components/ui/Loading'
import { Modal } from '../components/ui/Modal'
import { useMediaQuery } from '../components/ui/useMediaQuery'
import { QrCodeModal } from '../components/QrCodeModal'
import { BookmarkNotice } from '../components/items/BookmarkNotice'
import { SmallItemNotice } from '../components/items/SmallItemNotice'
import { usePublicItemDetail } from '../hooks/usePublicItemDetail'
import './StudentItemsPage.css'

const emptyOptions: ItemOptions = { categories: [], subcategories: [], colors: [] }

export function StudentItemsPage() {
  const { state, logout, refreshSession } = useAuth()
  return <FoundItemsPage authenticated={state.status === 'authenticated'}
    userLabel={state.status === 'authenticated' ? state.student.studentId : ''} logout={logout} refreshSession={refreshSession} />
}

/** Shared public catalogue. Authentication belongs to the route-specific provider. */
export function FoundItemsPage({ mode = 'student', authenticated, userLabel, logout, refreshSession }: {
  mode?: 'student' | 'adminPreview'; authenticated: boolean; userLabel: string;
  logout: () => Promise<void>; refreshSession: () => Promise<void>;
}) {
  const adminPreview = mode === 'adminPreview'
  const [draft, setDraft] = useState(emptySearchValue)
  const [applied, setApplied] = useState(emptySearchValue)
  const [page, setPage] = useState(0)
  const [result, setResult] = useState<StudentItemPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [searchError, setSearchError] = useState('')
  const [options, setOptions] = useState<ItemOptions>(emptyOptions)
  const [optionsLoading, setOptionsLoading] = useState(true)
  const [optionsError, setOptionsError] = useState('')
  const [bookmarkBusy, setBookmarkBusy] = useState(false)
  const [bookmarkError, setBookmarkError] = useState('')
  const noticeSequence = useRef(0)
  const [notice, setNotice] = useState<{ title: string; id: number; itemId: number; removed: boolean } | null>(null)
  const [bookmarks, setBookmarks] = useState<Record<number, boolean>>({})
  const { images, retryImage } = useItemImages()
  const [qrOpen, setQrOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const compact = useMediaQuery('(max-width: 1600px)')
  const listSeq = useRef(0), pendingBookmarks = useRef(new Set<number>())
  const pendingLogout = useRef(false)
  const refreshUnavailable = useCallback(() => {
    setResult(null); setListError(''); setLoading(true); setApplied(value => ({ ...value }))
  }, [])
  const { detail, setDetail, loading: detailLoading, error: detailError, clearError: clearDetailError,
    open: openDetail, close: closeDetail } = usePublicItemDetail({
    audience: mode, enabled: authenticated, onUnavailable: refreshUnavailable, refreshSession,
  })

  useEffect(() => {
    let active = true
    void getItemOptions().then(value => { if (active) setOptions(value) })
      .catch(error => { if (active) setOptionsError(authErrorMessage(error)) })
      .finally(() => { if (active) setOptionsLoading(false) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    const seq = ++listSeq.current
    let active = true, pageAdjusted = false
    void searchStudentItems(applied, page, mode).then(value => {
      if (!active || seq !== listSeq.current) return
      // Visibility changes can remove the last row of the last page.
      if (value.totalPages > 0 && page >= value.totalPages) {
        pageAdjusted = true; setPage(value.totalPages - 1)
      } else setResult(value)
    })
      .catch(error => {
        if (active && seq === listSeq.current) {
          setResult(null); setListError(authErrorMessage(error))
          if (error instanceof AuthApiError && error.status === 401) void refreshSession()
        }
      }).finally(() => { if (active && seq === listSeq.current && !pageAdjusted) setLoading(false) })
    return () => { active = false }
  }, [applied, page, refreshSession, mode])

  if (!authenticated) return null

  function handleSearch(value: SearchFilterValue) {
    try { studentSearchQuery(value, 0) } catch (error) {
      setSearchError(error instanceof Error ? error.message : '検索条件を確認してください。'); return
    }
    setSearchError(''); setListError(''); clearDetailError(); setLoading(true); setPage(0); setApplied(value)
  }
  async function changeBookmark(itemId: number, next: boolean, preserveNotice = false) {
    if (adminPreview) return
    if (pendingBookmarks.current.has(itemId)) return
    pendingBookmarks.current.add(itemId); setBookmarkBusy(true); setBookmarkError(''); if (!preserveNotice) setNotice(null)
    try {
      await setStudentBookmark(itemId, next)
      setBookmarks(value => ({ ...value, [itemId]: next }))
      setDetail(value => value?.itemId === itemId ? { ...value, isBookmarked: next } : value)
      setNotice({ title: next ? 'ブックマークに登録しました' : 'ブックマークを解除しました', id: ++noticeSequence.current, itemId, removed: !next })
    } catch (error) {
      setBookmarkError(authErrorMessage(error))
      if (error instanceof AuthApiError && error.status === 401) void refreshSession()
      throw error
    }
    finally { pendingBookmarks.current.delete(itemId); setBookmarkBusy(pendingBookmarks.current.size > 0) }
  }
  async function handleLogout() {
    if (pendingLogout.current) return
    pendingLogout.current = true; setLogoutBusy(true); setLogoutError('')
    try { closeDetail(); await logout(); setLogoutOpen(false) }
    catch (error) { setLogoutError(authErrorMessage(error)) }
    finally { pendingLogout.current = false; setLogoutBusy(false) }
  }
  const detailItem = detail && createItemView({ ...detail, displayState: 'PUBLIC_HELD',
    photo: detail.images[0] ? { src: images[detail.images[0].imageId]?.url || detail.images[0].url, alt: `No.${detail.itemNo}の写真` } : null })
  const detailBookmarked = detail ? bookmarks[detail.itemId] ?? detail.isBookmarked : false
  const mockMode = import.meta.env.DEV && ['s01-mock', 'a06-mock'].includes(import.meta.env.MODE)
  return <div className={`s01-page ui-theme${adminPreview ? ' a06-page' : ''}`} data-ui-theme="student">
    {adminPreview ? <AdminHeader brand={<AdminSearchBrand />} userLabel={userLabel} selectedId="student-view" onLogout={() => setLogoutOpen(true)} />
      : <StudentHeader userLabel={userLabel} selectedId="items" onLogout={() => setLogoutOpen(true)} />}
    <PageContainer className="s01-page__content">
      {mockMode && <p className="s01-page__mock-notice" role="note">開発用モックAPI：実バックエンド・DBには接続していません。No.9999で0件、No.9998で通信エラーを確認できます。</p>}
      <div className="s01-page__search">
        <div className="s01-page__heading">
          <PageTitle>届いた落とし物を探す</PageTitle>
          <SmallItemNotice />
        </div>
        <SearchFilter variant="student" theme="student" value={draft} onChange={value => { setDraft(value); setSearchError('') }}
          onSearch={handleSearch} onReset={() => { setSearchError(''); setListError(''); clearDetailError(); setLoading(true); setPage(0); setApplied(emptySearchValue()) }}
          categories={options.categories.map(value => ({ value: String(value.id), label: value.name }))}
          subcategories={options.subcategories.map(value => ({ value: String(value.id), label: value.name, parentValue: String(value.categoryId) }))}
          colors={options.colors.map(value => ({ value: String(value.id), label: value.name }))}
          loading={loading} error={searchError} optionsLoading={optionsLoading} optionsError={optionsError} />
      </div>
      <section className="s01-page__results" aria-label="届いた落とし物の検索結果">
        {result && <ResultCount result={result} />}
        <ItemGrid className="s01-page__grid" loading={loading} error={listError}>
          {result?.items.map(item => {
            const image = images[item.thumbnailImageId]
            const view = createItemView({ ...item, displayState: 'PUBLIC_HELD', photo: {
              src: image?.url || item.thumbnailUrl, alt: `No.${item.itemNo}の代表写真`,
            } })
            return <ItemCard key={item.itemId} item={view} density={compact ? 'compact' : 'default'}
              context={adminPreview ? 'adminPreview' : 'search'}
              bookmarked={bookmarks[item.itemId] ?? item.isBookmarked ?? false} imageState={image?.error ? 'error' : undefined}
              imageRetryKey={image?.retryKey}
              onImageError={() => { void retryImage(item.thumbnailImageId) }} onOpen={id => { setBookmarkError(''); void openDetail(id) }}
              onBookmarkChange={adminPreview ? undefined : changeBookmark} />
          })}
        </ItemGrid>
        {detailError && <p role="alert" className="s01-page__error">{detailError}</p>}
        {bookmarkError && <p role="alert" className="s01-page__error">{bookmarkError}</p>}
        {result && <Pagination page={result.page} totalPages={result.totalPages} theme="student" disabled={loading}
          onPageChange={value => { setLoading(true); setListError(''); setPage(value); clearDetailError() }} />}
      </section>
    </PageContainer>
    <Modal open={detailLoading} busy closeOnBackdrop={false} onClose={() => {}}
      title="詳細を読み込み中です" theme="student" className="s01-detail-loading">
      <Loading message="詳細を読み込み中です" />
    </Modal>
    {detail && detailItem && <ItemDetailModal open item={detailItem} context={adminPreview ? 'adminPreview' : 'search'} theme="student" bookmarked={detailBookmarked ?? false}
      onClose={() => { closeDetail() }}
      imageContent={<ImageViewer label={`No.${detail.itemNo}の写真`} images={detail.images.map(image => ({
        id: String(image.imageId), src: images[image.imageId]?.url || image.url, alt: `No.${detail.itemNo}の写真`,
        retryKey: images[image.imageId]?.retryKey,
      }))} onImageError={image => { void retryImage(Number(image.id)) }} />}
      actions={adminPreview ? <><ItemDetailActions item={detailItem} context="adminPreview" onClose={() => { closeDetail() }} />
        <AppButton label="本人確認QR" variant="studentPrimary" size="compact" onClick={() => setQrOpen(true)} /></> : <><ItemDetailActions item={detailItem} bookmarked={detailBookmarked ?? false} loading={bookmarkBusy}
        onBookmarkChange={(id, next) => { void changeBookmark(id, next).catch(() => {}) }} onShowQr={() => setQrOpen(true)} />
        {bookmarkError && <p role="alert" className="s01-page__detail-error">{bookmarkError}</p>}
        {notice && <BookmarkNotice key={notice.id} title={notice.title} onDismiss={() => setNotice(null)}
          onUndo={notice.removed ? () => changeBookmark(notice.itemId, true, true) : undefined} />}</>} />}
    {!detail && notice && <BookmarkNotice key={notice.id} title={notice.title} onDismiss={() => setNotice(null)}
      onUndo={notice.removed ? () => changeBookmark(notice.itemId, true, true) : undefined} />}
    <QrCodeModal open={qrOpen} onClose={() => setQrOpen(false)} preview={adminPreview} />
    <LogoutConfirmDialog open={logoutOpen} busy={logoutBusy} errorMessage={logoutError}
      onCancel={() => { if (!pendingLogout.current) setLogoutOpen(false) }} onConfirm={() => { void handleLogout() }} />
  </div>
}
