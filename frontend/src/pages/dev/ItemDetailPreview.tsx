import { useState } from 'react'
import { ItemDetailModal } from '../../components/items/ItemDetailModal'
import { ItemDetailActions } from '../../components/items/ItemDetailActions'
import { ItemCard } from '../../components/items/ItemCard'
import { detailFixtures } from './itemFixtures'
import mousePhoto from './assets/figma-mouse.png'

/** Same content as 910 for visual comparison. Restricted fixtures contain no private fields. */
const fixtures = detailFixtures.map(fixture => ({ ...fixture, item: fixture.item.displayState === 'PUBLIC_HELD'
  ? { ...fixture.item, itemNo: 1100, category: 'マウス', subcategory: 'ワイヤレス', colors: ['黒'], photo: { src: mousePhoto, alt: '公開写真の固定見本' } }
  : { ...fixture.item, itemNo: 1100 } }))
export function ItemDetailPreview() {
  const [selected, setSelected] = useState(8), [open, setOpen] = useState(false), [theme, setTheme] = useState<'student' | 'admin'>('student')
  const [marked, setMarked] = useState(false), [busy, setBusy] = useState(false), [qr, setQr] = useState(0), [operations, setOperations] = useState(0)
  const [long, setLong] = useState(false)
  const fixture = fixtures[selected]
  const item = fixture.item.displayState === 'PUBLIC_HELD' && long ? { ...fixture.item, category: 'マウス'.repeat(40), subcategory: 'ワイヤレス'.repeat(40) } : fixture.item
  const bookmark = async (_id: number, next: boolean) => {
    if (busy) return
    setBusy(true); setOperations(value => value + 1)
    try { await new Promise(resolve => window.setTimeout(resolve, 300)); setMarked(next) } finally { setBusy(false) }
  }
  return <main className="ui-preview ui-theme" data-ui-theme={theme} data-detail-preview>
    <h1>910 詳細モーダル · Figma比較</h1>
    <p>固定データのみ。QR・ブックマークはcallbackの確認で、生成・認証・API通信は行いません。閲覧制限時はFigma旧版の分類・色を表示しません。</p>
    <div className="ui-preview__buttons">{fixtures.map((value, index) => <button type="button" key={value.node} data-detail-example={value.node}
      onClick={() => { setSelected(index); setMarked(value.bookmarked); setOpen(true) }}>{value.label}</button>)}</div>
    <div className="ui-preview__buttons"><button type="button" onClick={() => setTheme(value => value === 'student' ? 'admin' : 'student')}>テーマ切替：{theme}</button>
      <button type="button" aria-pressed={long} onClick={() => setLong(value => !value)}>長文見本を切替</button><a href="?figma=student">学生一覧</a> · <a href="/ui-preview">共通UI</a></div>
    <p role="status">ブックマーク操作：<output data-detail-operations>{operations}</output> ／ QR表示callback：<output data-detail-qr>{qr}</output></p>
    <ItemCard item={item} context={fixture.context} bookmarked={marked} onOpen={() => setOpen(true)} />
    <ItemDetailModal open={open} item={item} context={fixture.context} bookmarked={marked} theme={theme} busy={busy} onClose={() => setOpen(false)}
      actions={<ItemDetailActions item={item} context={fixture.context} bookmarked={marked} loading={busy} onClose={() => setOpen(false)} onBookmarkChange={bookmark}
        onCandidateRemove={() => { setOperations(value => value + 1); setOpen(false) }} onShowQr={() => setQr(value => value + 1)} />} />
  </main>
}
