import { useState } from 'react'
import { SearchFilter } from '../../components/items/SearchFilter'
import { emptySearchValue } from '../../components/items/searchModel'
import type { SearchVariant } from '../../components/items/searchModel'
import { ItemCard } from '../../components/items/ItemCard'
import { ItemGrid } from '../../components/items/ItemGrid'
import { CategoryChips } from '../../components/items/CategoryChips'
import { ItemDetailModal } from '../../components/items/ItemDetailModal'
import { itemFixtures, detailFixtures, availabilityComparisonFixtures, categoryOptions, subcategoryOptions, colorOptions } from './itemFixtures'
import type { ItemFixture } from './itemFixtures'
import { ItemDetailActions } from '../../components/items/ItemDetailActions'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Toast, ToastRegion } from '../../components/ui/Toast'
import { PageTitle } from '../../components/layout/PageTitle'
import { Pagination } from '../../components/ui/Pagination'
import type { ItemView } from '../../components/items/itemModel'
import './ItemPreview.css'

function ThemeItems({ theme }: { theme: 'student' | 'admin' }) {
  const [variant, setVariant] = useState<SearchVariant>('student')
  const [compact, setCompact] = useState(false)
  const [conditions, setConditions] = useState(emptySearchValue)
  const [searches, setSearches] = useState(0)
  const [snapshot, setSnapshot] = useState('')
  const [empty, setEmpty] = useState(false)
  const [bookmarks, setBookmarks] = useState<Record<number, boolean>>({})
  const [selected, setSelected] = useState<ItemFixture | null>(null)
  const [remove, setRemove] = useState<ItemFixture | null>(null)
  const [removed, setRemoved] = useState<number[]>([])
  const [operations, setOperations] = useState(0)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [longCategory, setLongCategory] = useState('')
  const [transition, setTransition] = useState<ItemView['displayState']>('PUBLIC_HELD')
  const [transitionOpen, setTransitionOpen] = useState(false)
  const transitionItem: ItemView = transition === 'PUBLIC_HELD' ? itemFixtures[10].item
    : { itemId: 1510, itemNo: 1110, academicYear: 2026, displayState: transition }
  const longFixture: ItemFixture = { ...itemFixtures[10], item: { ...itemFixtures[10].item,
    displayState: 'PUBLIC_HELD', category: '長いカテゴリ名の省略表示を確認します'.repeat(3),
    subcategory: '長いサブカテゴリ名'.repeat(4), colors: ['黒', '白', 'ネイビー'], photo: null } }
  const stateButtons = <div className="item-preview__toolbar">{([
    ['PUBLIC_HELD','公開・保管中'],['PRIVATE_HELD','非公開'],['NOT_HELD','取扱終了'],
  ] as const).map(([state,label]) => <button type="button" key={state} data-transition-state={state} onClick={() => setTransition(state)}>{label}</button>)}</div>
  const marked = (fixture: ItemFixture) => bookmarks[fixture.item.itemId] ?? fixture.bookmarked
  const bookmark = async (itemId: number, next: boolean) => {
    setOperations(value => value + 1)
    await new Promise(resolve => window.setTimeout(resolve, 300))
    setBookmarks(values => ({ ...values, [itemId]: next }))
    setMessage(next ? 'ブックマーク操作を確認しました' : '解除操作を確認しました')
  }
  const actions = selected && <ItemDetailActions item={selected.item} context={selected.context} bookmarked={marked(selected)} loading={busy}
    onClose={() => setSelected(null)} onCandidateRemove={() => { setRemove(selected); setSelected(null) }}
    onBookmarkChange={async (id, next) => { if (busy) return; setBusy(true); try { await bookmark(id, next) } finally { setBusy(false) } }}
    onShowQr={() => setMessage('QR表示のコールバックを確認しました。QR生成・API取得は行いません。')} />
  return <article className="item-preview__theme ui-theme" data-ui-theme={theme} data-item-theme={theme}>
    <h3>{theme === 'student' ? '学生' : '管理者'}テーマ</h3>
    <div className="item-preview__toolbar">
      {(['student','bookmarks','admin'] as const).map(type => <button key={type} type="button" aria-pressed={variant === type} onClick={() => { setVariant(type); setConditions(emptySearchValue()) }}>{type}</button>)}
      <button type="button" onClick={() => setEmpty(value => !value)}>検索結果0件を切替</button>
      <button type="button" onClick={() => setFailed(value => !value)}>検索エラーを切替</button>
      <button type="button" aria-pressed={compact} onClick={() => setCompact(value => !value)}>コンパクトカードを切替</button>
    </div>
    <SearchFilter variant={variant} theme={theme} value={conditions} onChange={setConditions}
      categories={categoryOptions} subcategories={subcategoryOptions} colors={colorOptions}
      buildings={[{ value: '1', label: '1号館' }, { value: '2', label: '2号館' }]}
      floors={[{ value: '1', parentValue: '1', label: '1階' }, { value: '2', parentValue: '2', label: '2階' }]}
      statuses={['保管中','処分予定','返却済み','処分済み'].map(label => ({ value: label, label }))}
      error={failed ? '検索条件を確認してください（固定データの表示例）。' : undefined}
      onSearch={value => { setSearches(count => count + 1); setSnapshot(JSON.stringify(value)) }} onReset={() => setSnapshot('')} />
    <p>検索操作：<output data-item-output="searches">{searches}</output> ／ 操作：<output data-item-output="operations">{operations}</output></p>
    <output data-item-output="conditions">{JSON.stringify(conditions)}</output>
    <output data-item-output="snapshot">{snapshot}</output>
    <p>長いラベルの表示見本（正式なマスタではありません）</p>
    <CategoryChips label="長いカテゴリ名の折り返し" value={longCategory} onChange={setLongCategory}
      options={[{ value: 'long', label: '電子機器'.repeat(24) }]} />
    <h4>公開・非公開・取扱終了のカードサイズ比較</h4>
    <p className="ui-preview__note">処分予定・返却済み・処分済みは、見出しだけを分けた固定見本です。表示モデルはすべてNOT_HELDで、実際の状態を推測・開示しません。</p>
    <div className="item-preview__availability" data-availability-comparison>
      {availabilityComparisonFixtures.map(fixture => <figure key={fixture.key} data-availability-case={fixture.key}>
        <figcaption>{fixture.label}</figcaption>
        <ItemCard item={fixture.item} density={compact ? 'compact' : 'default'} onOpen={itemId => setSelected(availabilityComparisonFixtures.find(item => item.item.itemId === itemId) ?? null)} />
      </figure>)}
    </div>
    <PageTitle level={4}>909 カード11種（制限状態の表示は現行API仕様を優先）</PageTitle>
    <ItemGrid className="item-preview__cards">
      {!empty && itemFixtures.filter(fixture => !removed.includes(fixture.item.itemId)).map(fixture => <figure key={fixture.node} data-item-node={fixture.node}>
        <figcaption>{fixture.label} · {fixture.node}</figcaption>
        <ItemCard item={fixture.item} density={compact ? 'compact' : 'default'} context={fixture.context} bookmarked={marked(fixture)} onOpen={itemId => setSelected(itemFixtures.find(item => item.item.itemId === itemId) ?? null)}
          onBookmarkChange={bookmark} onCandidateRemove={itemId => setRemove(itemFixtures.find(item => item.item.itemId === itemId) ?? null)} />
      </figure>)}
    </ItemGrid>
    <Pagination totalPages={empty ? 0 : 1} page={0} onPageChange={() => {}} />
    <div className="item-preview__toolbar"><button type="button" onClick={() => { setRemoved([]); setBookmarks({}) }}>カード見本を戻す</button></div>
    <h4>写真・操作状態</h4>
    <ItemGrid className="item-preview__cards">
      {(['missing','error','loading'] as const).map(state => <figure key={state} data-item-image={state}><figcaption>{state}</figcaption>
        <ItemCard item={itemFixtures[10].item} imageState={state} onOpen={() => setSelected({ ...itemFixtures[10], imageState: state })} />
      </figure>)}
      <figure data-item-image="native-error"><figcaption>実際の画像GET失敗（存在しないローカル画像）</figcaption>
        <ItemCard item={{ ...itemFixtures[10].item, displayState: 'PUBLIC_HELD', category: '電子機器', subcategory: 'USBメモリ', colors: ['黒'], photo: { src: '/ui06-missing-fixture.png', alt: '写真の取得失敗見本' } }} onOpen={() => setSelected(itemFixtures[10])} />
      </figure>
      <figure data-item-state="disabled"><figcaption>Disabled</figcaption><ItemCard item={itemFixtures[10].item} disabled onOpen={() => setSelected(itemFixtures[10])} onBookmarkChange={bookmark} /></figure>
      <figure data-item-state="loading"><figcaption>Loading</figcaption><ItemCard item={itemFixtures[10].item} loading onOpen={() => setSelected(itemFixtures[10])} onBookmarkChange={bookmark} /></figure>
      <figure data-item-state="long"><figcaption>長い日本語（カードは省略、詳細は全文）</figcaption><ItemCard item={longFixture.item} density={compact ? 'compact' : 'default'} onOpen={() => setSelected(longFixture)} /></figure>
    </ItemGrid>
    <h4>910 詳細9種の操作見本</h4>
    <div className="item-preview__toolbar">{detailFixtures.map(fixture => <button type="button" key={fixture.node} data-detail-node={fixture.node} onClick={() => setSelected(fixture)}>{fixture.label} · {fixture.node}</button>)}</div>
    <h4>表示中の状態変更（API-09の404等を受けた画面側更新の見本）</h4>
    <div data-item-transition>{stateButtons}<ItemCard item={transitionItem} onOpen={() => setTransitionOpen(true)} /></div>
    <ItemDetailModal open={transitionOpen} item={transitionItem} theme={theme} onClose={() => setTransitionOpen(false)} actions={stateButtons} />
    {selected && <ItemDetailModal open item={selected.item} context={selected.context} bookmarked={marked(selected)} theme={theme} imageState={selected.imageState} onClose={() => setSelected(null)} busy={busy} actions={actions} />}
    <ConfirmDialog open={Boolean(remove)} title="遺失物候補から削除しますか？" message="確認用の固定データだけを変更します。拾得物本体やAPIは変更しません。" theme={theme}
      onCancel={() => setRemove(null)} onConfirm={() => { if (remove) { setRemoved(ids => [...ids, remove.item.itemId]); setOperations(count => count + 1); setRemove(null); setMessage('候補から削除する操作を確認しました') } }} />
    <ToastRegion>{message && <Toast title={message} theme={theme} onDismiss={() => setMessage('')} />}</ToastRegion>
  </article>
}
export function ItemPreview() {
  return <section className="ui-preview__section item-preview" aria-labelledby="item-preview-heading">
    <h2 id="item-preview-heading">UI-06 · 検索・カード・詳細</h2>
    <p className="ui-preview__note">固定fixtureのみ。3構成はFigmaの表示差で、API-08の3検索モードとは異なります。カードに年度は表示しません。非公開・取扱終了は共通イラスト・閲覧不可案内とNo.を表示し、詳細で年度と閲覧不可案内を表示します。Figmaの旧分類表示は再現しません。実API・QR生成・業務更新は行いません。</p>
    <ThemeItems theme="student" /><ThemeItems theme="admin" />
  </section>
}
