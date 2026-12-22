import { useState } from 'react'
import { StudentHeader } from '../../components/layout/StudentHeader'
import { AdminHeader } from '../../components/layout/AdminHeader'
import { studentMenuItems, adminMenuItems } from '../../components/layout/headerMenus'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { SearchFilter } from '../../components/items/SearchFilter'
import type { SearchFilterValue } from '../../components/items/searchModel'
import { emptySearchValue } from '../../components/items/searchModel'
import { ItemCard } from '../../components/items/ItemCard'
import { ItemGrid } from '../../components/items/ItemGrid'
import { ResultCount } from '../../components/ui/ResultCount'
import { useMediaQuery } from '../../components/ui/useMediaQuery'
import { fixturePage, listCategories, listSubcategories, listColors, mockStudentSearch, mockAdminSearch } from './listFixtures'
import { ItemDetailModal } from '../../components/items/ItemDetailModal'
import { ItemDetailActions } from '../../components/items/ItemDetailActions'
import type { ItemView } from '../../components/items/itemModel'
import { ItemTable } from '../../components/admin/ItemTable'
import { Pagination } from '../../components/ui/Pagination'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { FormField } from '../../components/ui/FormField'
import { AppButton } from '../../components/CustomButton'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Toast, ToastRegion } from '../../components/ui/Toast'
import { itemFixtures, availabilityComparisonFixtures } from './itemFixtures'
import mousePhoto from './assets/figma-mouse.png'
import './FigmaPreview.css'

/** Development fixture only: same frame width/content slots as Figma, no business routes/API. */
export function FigmaPreview({ mode }: { mode: 'student' | 'admin' | 'controls' }) {
  const theme = mode === 'student' ? 'student' : 'admin'
  const Header = theme === 'student' ? StudentHeader : AdminHeader
  const [menu, setMenu] = useState(theme === 'student' ? 'items' : 'search')
  const [value, setValue] = useState<SearchFilterValue>(() => ({ ...emptySearchValue(), status: theme === 'admin' ? ['保管中'] : [] }))
  const [applied, setApplied] = useState(value)
  const compact = useMediaQuery('(max-width: 1600px)')
  const [bookmarks, setBookmarks] = useState<Record<number, boolean>>({})
  const [qrRequests, setQrRequests] = useState(0)
  const [detail, setDetail] = useState<ItemView | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [toast, setToast] = useState(false)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState('10')
  const studentResult = fixturePage(mockStudentSearch(applied), page, 20)
  const adminResult = fixturePage(mockAdminSearch(applied), page, Number(pageSize))
  const result = mode === 'admin' ? adminResult : studentResult
  const menus = (theme === 'student' ? studentMenuItems : adminMenuItems).map(item => ({ id: item.id, label: item.label, onSelect: () => setMenu(item.id) }))
  const items = [{ ...itemFixtures[10].item, displayState: 'PUBLIC_HELD' as const, itemNo: 1100, category: 'カテゴリ', subcategory: 'サブカテゴリ', colors: ['色'], photo: { src: mousePhoto, alt: 'Figmaの公開画像見本' } }, { ...itemFixtures[10].item, itemId: 50 }, availabilityComparisonFixtures[1].item, availabilityComparisonFixtures[2].item]
  return <main className="ui-preview figma-preview ui-theme" data-ui-theme={theme} data-figma-view={mode}>
    <Header items={menus} selectedId={menu} homeTo={null} userLabel={theme === 'student' ? '24f000' : '管理者'} onLogout={() => setToast(true)} />
    <PageContainer as="div" className="figma-preview__content">
      <div className="figma-preview__primary"><PageTitle level={1}>拾得物検索</PageTitle>
      {mode === 'controls' ? <div className="figma-preview__controls">
        <FormField label="カテゴリ">{field => <Select {...field} options={[{ value: '', label: '選択' }]} />}</FormField>
        <FormField label="具体的な場所">{field => <Input {...field} placeholder="例：2503教室" />}</FormField>
        <AppButton label="登録する" onClick={() => setConfirm(true)} />
        <AppButton label="通知を表示" variant="outline" onClick={() => setToast(true)} />
      </div> : <SearchFilter variant={theme} theme={theme} value={value} onChange={next => { setValue(next); setPage(0) }} onSearch={next => { setApplied(next); setPage(0) }} onReset={() => { setApplied(emptySearchValue()); setPage(0) }}
        categories={listCategories} subcategories={listSubcategories} colors={listColors}
        buildings={[{ value: '1', label: '1号館' }, { value: '2', label: '2号館' }]} floors={[{ value: '5', label: '5階', parentValue: '1' }, { value: '6', label: '5階', parentValue: '2' }]}
        statuses={['保管中', '処分予定', '返却済み', '処分済み'].map(label => ({ value: label, label }))} />}
      </div>
      {mode === 'controls' ? <div className="figma-preview__cards">
        {items.map(item => <ItemCard key={item.itemId} item={item} onOpen={() => setDetail(item)} onBookmarkChange={() => {}} />)}
      </div> : mode === 'student' ? <section className="figma-preview__student-results" aria-label="拾得物検索結果">
        <ResultCount result={studentResult} />
        <ItemGrid className="figma-preview__student-grid">{studentResult.items.map(item => <ItemCard key={item.itemId} item={item} density={compact ? 'compact' : 'default'} bookmarked={bookmarks[item.itemId] ?? false}
          onOpen={() => setDetail(item)} onBookmarkChange={(id, next) => setBookmarks(values => ({ ...values, [id]: next }))} />)}</ItemGrid>
      </section> : <div className="figma-preview__results"><div className="figma-preview__result-count"><ResultCount result={adminResult} /><Select aria-label="1ページの表示件数" options={['10', '20', '50', '100'].map(n => ({ value: n, label: n }))} value={pageSize} onChange={event => { setPageSize(event.currentTarget.value); setPage(0) }} /><span>件表示</span></div><ItemTable rows={adminResult.items} theme="admin" onRowAction={() => setConfirm(true)} /></div>}
    </PageContainer>
    <Pagination page={mode === 'controls' ? page : result.page} totalPages={mode === 'controls' ? 15 : result.totalPages} onPageChange={setPage} />
    <footer className="figma-preview__footer">Figma比較用の固定データ・API通信なし。<a href="/ui-preview">全コンポーネント</a> · <a href="?figma=student">学生</a> · <a href="?figma=admin">管理者</a> · <a href="?figma=controls">入力・ダイアログ</a> · <a href="?figma=details">詳細9状態</a><p>QR表示callback：<output data-qr-requests>{qrRequests}</output>（生成・API接続なし）</p></footer>
    {detail && <ItemDetailModal open item={detail} theme={theme} context={theme === 'admin' ? 'adminPreview' : 'search'} bookmarked={bookmarks[detail.itemId] ?? false} onClose={() => setDetail(null)}
      actions={<ItemDetailActions item={detail} context={theme === 'admin' ? 'adminPreview' : 'search'} bookmarked={bookmarks[detail.itemId] ?? false}
        onClose={() => setDetail(null)} onBookmarkChange={(id, next) => setBookmarks(values => ({ ...values, [id]: next }))} onShowQr={() => setQrRequests(value => value + 1)} />} />}
    <ConfirmDialog open={confirm} title="拾得物を登録しますか？" message="登録すると拾得物ナンバーが確定し、リストに追加されます。拾得物情報は後から変更できます。" confirmLabel="登録する" theme={theme} onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); setToast(true) }} />
    <ToastRegion>{toast && <Toast title="遺失物を登録しました" message="確認のメールを送信したのでメールを見れるか確認してください" theme={theme} onDismiss={() => setToast(false)} />}</ToastRegion>
  </main>
}
