import { useState } from 'react'
import { ImageUpload } from '../../components/admin/ImageUpload'
import type { UploadImage } from '../../components/admin/ImageUpload'
import { ImageViewer } from '../../components/admin/ImageViewer'
import { PublicationSwitch } from '../../components/admin/PublicationSwitch'
import { StatusSelector } from '../../components/admin/StatusSelector'
import { ItemTable, SelectableItemTable } from '../../components/admin/ItemTable'
import type { AdminItemRow } from '../../components/admin/ItemTable'
import { Select } from '../../components/ui/Select'
import { FormField } from '../../components/ui/FormField'
import { Checkbox } from '../../components/ui/Checkbox'
import { AppButton } from '../../components/CustomButton'
import placeholder from '../../components/items/assets/reference-placeholder.png'
import './AdminPreview.css'

const statuses = ['保管中', '返却済み', '処分予定', '処分済み'].map(value => ({ value, label: value }))
const editableStatuses = statuses.filter(option => ['保管中', '処分予定'].includes(option.value))
const photos = [{ id: 'first', src: placeholder, alt: 'プレビュー用の仮画像1' }, { id: 'second', src: placeholder, alt: 'プレビュー用の仮画像2' }]
const fixtureRows: AdminItemRow[] = [
  { itemId: 1501, itemNo: 1203, academicYear: 2026, category: '充電器', subcategory: 'Type-C', colors: ['黒'], location: '2号館5階2503教室', foundDay: '2026-10-13', photo: photos[0] },
  { itemId: 1502, itemNo: 1203, academicYear: 2025, category: 'イヤホン', subcategory: 'ワイヤレス', colors: ['白'], location: '1号館5階ルーフガーデン', foundDay: '2025-10-12', photo: photos[1] },
  { itemId: 1503, itemNo: 1201, academicYear: 2026, category: '衣類', subcategory: 'パーカー', colors: ['黒', '白'], location: '2号館5階2503教室', foundDay: '2026-10-11' },
]
function ThemeAdmin({ theme }: { theme: 'student' | 'admin' }) {
  const [images, setImages] = useState<UploadImage[]>([])
  const [phase, setPhase] = useState('normal'), [max, setMax] = useState('3'), [multiple, setMultiple] = useState(true)
  const [publication, setPublication] = useState(false), [search, setSearch] = useState<string[]>(['保管中']), [edit, setEdit] = useState('保管中')
  const [selected, setSelected] = useState<number[]>([1501, 1502, 1503]), [page, setPage] = useState(0), [action, setAction] = useState('')
  const [long, setLong] = useState(false), [rowDisabled, setRowDisabled] = useState(false)
  const disabled = phase === 'disabled', loading = phase === 'loading', error = phase === 'error' ? '固定データのエラー表示です。通信は行っていません。' : undefined
  const rows = phase === 'empty' ? [] : fixtureRows.map((row, index) => ({ ...row, disabled: rowDisabled && index === 2,
    location: long && index === 0 ? '2号館5階2503教室・長い日本語の拾得場所を折り返して表示するための固定データです'.repeat(3) : row.location }))
  return <section className="admin-preview ui-theme" data-ui-theme={theme} data-admin-theme={theme}>
    <h3>{theme === 'admin' ? '管理者' : '学生'}テーマでの管理者用共通UI</h3>
    <div className="admin-preview__controls">
      <FormField id={`${theme}-admin-phase`} label="確認状態">{field => <Select {...field} value={phase} onChange={event => setPhase(event.currentTarget.value)}
        options={[{ value: 'normal', label: '通常' }, { value: 'disabled', label: 'Disabled' }, { value: 'loading', label: 'Loading' }, { value: 'error', label: 'Error' }, { value: 'empty', label: '0件・画像なし' }]} />}</FormField>
      <FormField id={`${theme}-image-limit`} label="画像上限（プレビュー設定）">{field => <Select {...field} value={max} onChange={event => setMax(event.currentTarget.value)}
        options={[{ value: '1', label: '1枚' }, { value: '3', label: '3枚' }, { value: '', label: '上限なし' }]} />}</FormField>
      <Checkbox label="一度に複数の画像を選ぶ" checked={multiple} onChange={event => setMultiple(event.currentTarget.checked)} />
      <Checkbox label="長い拾得場所" checked={long} onChange={event => setLong(event.currentTarget.checked)} />
      <Checkbox label="3行目の操作を無効化" checked={rowDisabled} onChange={event => setRowDisabled(event.currentTarget.checked)} />
    </div>
    <div className="admin-preview__images">
      <ImageUpload id={`${theme}-image-upload`} value={images} onChange={setImages} required disabled={disabled} loading={loading} error={error}
        multiple={multiple} maxImages={max ? Number(max) : undefined} theme={theme} />
      <div><h4>登録済み画像の表示・切り替え</h4><ImageViewer images={phase === 'empty' ? [] : photos}
        state={loading ? 'loading' : error ? 'error' : 'auto'} disabled={disabled || loading} /></div>
    </div>
    <div className="admin-preview__controls">
      <PublicationSwitch id={`${theme}-publication`} checked={publication} onChange={event => setPublication(event.currentTarget.checked)} disabled={disabled} loading={loading} error={error} />
      <p aria-live="polite">公開設定：<output>{publication ? '公開' : '非公開'}</output></p>
      <StatusSelector mode="search" id={`${theme}-status-search`} label="ステータス検索" options={statuses} value={search} onChange={setSearch} disabled={disabled} loading={loading} error={error} />
      <StatusSelector mode="edit" id={`${theme}-status-edit`} label="ステータス編集" options={editableStatuses} value={edit} onChange={setEdit} disabled={disabled} loading={loading} error={error} />
    </div>
    <p className="admin-preview__note">検索用の複数選択はUI例です。現行API-22のstatusは単一値のため、API接続前の仕様確認が必要です。編集の変更先は設計どおり保管中・処分予定のみを渡しています。</p>
    <div data-admin-search-table><ItemTable rows={rows} caption="管理者の拾得物検索結果" disabled={disabled} loading={loading} error={error}
      onRowAction={row => setAction(`${row.academicYear}年度 No.${row.itemNo} / itemId=${row.itemId}`)} pagination={{ page, totalPages: rows.length ? 4 : 0, onPageChange: setPage }} /></div>
    <p role="status" data-admin-action>行の操作：{action || '未操作'} ／ 表示ページ：{page + 1}（ページ番号の操作例）</p>
    <div data-admin-selection-table><SelectableItemTable rows={rows} selectedIds={selected} onSelectionChange={setSelected}
      disabled={disabled} loading={loading} error={error} /></div>
    <AppButton label="選択を初期値に戻す" variant="outline" size="compact" onClick={() => setSelected([1501, 1502, 1503])} />
    <p className="admin-preview__note">画像上限3枚、同じNo.の異年度データ、ページ数は確認用fixtureです。業務上限・API呼び出し・実際の処分操作は設定していません。</p>
  </section>
}
export function AdminPreview() {
  return <section className="ui-preview__section" data-admin-preview aria-labelledby="admin-preview-heading">
    <h2 id="admin-preview-heading">UI-07 · 画像・公開設定・ステータス・一覧</h2>
    <p>Figma 211・223・221/222・231・903/906/907を参照。画像ファイルは端末内で表示するだけです。API通信はありません。</p>
    <ThemeAdmin theme="admin" /><ThemeAdmin theme="student" />
  </section>
}
