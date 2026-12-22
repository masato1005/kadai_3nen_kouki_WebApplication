import { useId, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { AppButton } from '../CustomButton'
import { Checkbox } from '../ui/Checkbox'
import { Loading } from '../ui/Loading'
import { ErrorMessage } from '../ui/ErrorMessage'
import { Pagination } from '../ui/Pagination'
import type { PaginationProps } from '../ui/Pagination'
import { ItemImage } from '../items/ItemImage'
import type { ItemImageProps } from '../items/ItemImage'
import type { ItemPhoto } from '../items/itemModel'
import { tableSelection, changeTableSelection } from './adminUiState'
import './AdminControls.css'
import './DisposalItemTable.css'

export interface AdminItemRow {
  itemId: number
  itemNo: number
  academicYear: number
  category: string
  subcategory: string | null
  colors: readonly string[]
  /** Resolve building/floor names in the caller; never expose IDs as location labels. */
  location: string
  foundDay: string
  photo?: ItemPhoto | null
  itemStatus?: string
  isPublic?: boolean
  imageRetryKey?: number
  imageState?: ItemImageProps['state']
  onImageError?: () => void
  disabled?: boolean
}
export interface ItemTableProps {
  rows: readonly AdminItemRow[]
  caption?: string
  /** true のとき見出しを視覚的に隠す（スクリーンリーダー向けには残す） */
  hideCaption?: boolean
  disabled?: boolean
  loading?: boolean
  error?: string
  emptyMessage?: string
  showImages?: boolean
  showManagementInfo?: boolean
  onRowAction?: (row: AdminItemRow) => void
  actionLabel?: string
  busyItemIds?: readonly number[]
  pagination?: Pick<PaginationProps, 'page' | 'totalPages' | 'onPageChange'>
  theme?: 'student' | 'admin'
}
export interface SelectableItemTableProps extends ItemTableProps {
  selectedIds: readonly number[]
  onSelectionChange: (ids: number[]) => void
  isRowSelectable?: (row: AdminItemRow) => boolean
  selectionActions?: ReactNode
}
interface Selection {
  selectedIds: readonly number[]
  onSelectionChange: (ids: number[]) => void
  isRowSelectable?: (row: AdminItemRow) => boolean
  actions?: ReactNode
}

function ItemTableView({ rows, caption = '検索結果', hideCaption = false, disabled = false, loading = false, error, emptyMessage = '該当する拾得物はありません',
  showImages = true, showManagementInfo = false, onRowAction, actionLabel = '編集/返却', busyItemIds = [], pagination, theme, selection }: ItemTableProps & { selection?: Selection }) {
  const id = useId(), blocked = disabled || loading || Boolean(error)
  const sectionRef = useRef<HTMLElement>(null)
  const selectionRef = useRef<HTMLDivElement>(null)
  const hasSelection = Boolean(selection)

  // ツールバーの高さを CSS 変数に渡す（テーブル見出しを固定表示するときの位置合わせ用）。
  // 折り返しで高さが変わっても追従させるため ResizeObserver で測る。
  useLayoutEffect(() => {
    const section = sectionRef.current
    const bar = selectionRef.current
    if (!section || !bar) return
    const update = () => section.style.setProperty('--lf-selection-h', `${bar.offsetHeight}px`)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [hasSelection])

  const eligible = rows.filter(row => !row.disabled && !busyItemIds.includes(row.itemId) && (!selection?.isRowSelectable || selection.isRowSelectable(row))).map(row => row.itemId)
  const selected = selection?.selectedIds ?? []
  const state = tableSelection(selected, eligible)
  const widths = [...(selection ? [80] : []), ...(showImages ? [80] : []), 50, 80, 120, 170, 100, 150, 100, ...(showManagementInfo ? [120,100] : []), ...(onRowAction ? [105] : [])]
  const change = (targets: number[], checked: boolean) => {
    if (!blocked) selection?.onSelectionChange(changeTableSelection(selected, targets, checked))
  }
  return <section ref={sectionRef} className={`lf-admin-table ${theme ? 'ui-theme' : ''}`} data-ui-theme={theme} data-management-info={showManagementInfo || undefined} aria-busy={loading || undefined} aria-labelledby={`${id}-title`}>
    <h3 id={`${id}-title`} className={`lf-admin-table__heading${hideCaption ? ' lf-admin-table__heading--hidden' : ''}`}>{caption}</h3>
{selection && (
  <div className="lf-admin-table__selection" ref={selectionRef}>
    <Checkbox
      label={state.all ? '表示中の選択を全て解除' : '表示中を全て選択'}
      checked={state.all}
      ref={node => {
        if (node) node.indeterminate = state.mixed
      }}
      disabled={blocked || !eligible.length}
      onChange={event => change(eligible, event.currentTarget.checked)}
    />

    {selection.actions}

    <p role="status" aria-atomic="true">
      {state.count}件選択中（表示中 {rows.length}件）
    </p>
  </div>
)}
    {loading ? <Loading message="拾得物一覧を読み込み中です" /> : error ? <ErrorMessage message={error} /> : !rows.length ? <p role="status">{emptyMessage}</p> : <>
      {/* <p className="lf-admin-table__scroll-hint" id={`${id}-hint`}>表が収まらない場合は横にスクロールできます。</p> */}
      <div className="lf-admin-table__scroll" role="region" aria-label={`${caption}の表`} aria-describedby={`${id}-hint`} tabIndex={0}>
        <table style={{ minWidth: widths.reduce((sum, width) => sum + width, 0) }}>
          <caption className="visually-hidden">{caption}・忘れ物No.と受付年度で識別</caption>
          <colgroup>{widths.map((width, index) => <col key={index} style={{ width }} />)}</colgroup>
          <thead><tr>
            {selection && <th scope="col"><span className="visually-hidden">選択</span></th>}{showImages && <th scope="col"><span className="visually-hidden">画像</span></th>}
            <th scope="col">No.</th><th scope="col">受付年度</th><th scope="col">カテゴリ</th><th scope="col">サブカテゴリ</th>
            <th scope="col">色</th><th scope="col">場所</th><th scope="col">拾得日</th>{showManagementInfo && <><th scope="col">ステータス</th><th scope="col">公開設定</th></>}{onRowAction && <th scope="col">操作</th>}
          </tr></thead>
          <tbody>{rows.map(row => {
            const rowBlocked = blocked || row.disabled || busyItemIds.includes(row.itemId)
            return <tr key={row.itemId} data-item-id={row.itemId}>
              {selection && <td><Checkbox aria-label={`No.${row.itemNo}（${row.academicYear}年度）を選択`} checked={selected.includes(row.itemId)}
                disabled={rowBlocked || !eligible.includes(row.itemId)} onChange={event => change([row.itemId], event.currentTarget.checked)} /></td>}
              {showImages && <td className="lf-admin-table__photo"><ItemImage photo={row.photo ?? null} retryKey={row.imageRetryKey} state={row.imageState} onImageError={row.onImageError} /></td>}
              <th scope="row">{row.itemNo}</th><td>{row.academicYear}年度</td><td>{row.category}</td><td>{row.subcategory ?? '—'}</td>
              <td>{row.colors.length ? showManagementInfo ? row.colors.map((color, index) =>
                <span className="lf-admin-table__color" key={`${index}:${color}`}>{color}{index < row.colors.length - 1 ? '、' : ''}</span>
              ) : row.colors.join('、') : '—'}</td><td>{row.location || '—'}</td><td><time dateTime={row.foundDay}>{row.foundDay}</time></td>
              {showManagementInfo && <><td>{row.itemStatus ?? '—'}</td><td>{row.isPublic === undefined ? '—' : row.isPublic ? '公開' : '非公開'}</td></>}
              {onRowAction && <td><AppButton className="lf-admin-table__action" label={actionLabel} variant="outline" size="login"
                aria-label={`No.${row.itemNo}（${row.academicYear}年度）の${actionLabel}`} disabled={rowBlocked} loading={busyItemIds.includes(row.itemId)} onClick={() => onRowAction(row)} /></td>}
            </tr>
          })}</tbody>
        </table>
      </div>
    </>}
    {pagination && <Pagination {...pagination} disabled={blocked} />}
  </section>
}
export function ItemTable(props: ItemTableProps) { return <ItemTableView {...props} /> }
export function SelectableItemTable({
  selectedIds,
  onSelectionChange,
  isRowSelectable,
  selectionActions,
  showImages = false,
  caption = '処分対象の拾得物',
  ...props
}: SelectableItemTableProps) {
  return (
    <ItemTableView
      {...props}
      caption={caption}
      showImages={showImages}
      selection={{
        selectedIds,
        onSelectionChange,
        isRowSelectable,
        actions: selectionActions,
      }}
    />
  )
}
