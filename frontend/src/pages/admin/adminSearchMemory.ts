import { createContext, useContext } from 'react'
import type { SearchFilterValue } from '../../components/items/searchModel'
import type { ItemOptions } from '../../api/adminAuth'
import { adminSearchQuery } from '../../api/adminSearchQuery'
import type { AdminFoundItem } from '../../api/adminSearchQuery'
import { getAdminItem } from '../../api/foundItemEdit'
import type { AdminItemDetail } from '../../api/foundItemEdit'
export type SearchSnapshot = {
  filter: SearchFilterValue; draft: SearchFilterValue; page: number; size: number
  options?: ItemOptions; items: AdminFoundItem[]; total: number; pages: number; collapsed: boolean
  x: number; y: number; horizontal: number; itemId: number; top: number
}
export class AdminSearchMemory {
  private snapshot?: SearchSnapshot
  private detailVisit = false
  private original?: SearchSnapshot
  private updated = new Map<number, { detail: AdminItemDetail; options: ItemOptions }>()
  private pending = new Set<number>()
  private requests = new Map<number, Promise<AdminItemDetail>>()
  save(snapshot: SearchSnapshot) {
    this.snapshot = snapshot; this.original = snapshot
    this.updated.clear(); this.pending.clear()
  }
  /** API-25/API-26が成功した場合だけ、一覧の更新対象にする。 */
  markUpdated(itemId: number) {
    if (this.original?.items.some(item => item.itemId === itemId)) this.pending.add(itemId)
  }
  hasPending() { return this.pending.size > 0 }
  /** 詳細画面と一覧復帰が重なっても、同じ詳細リクエストを共有する。 */
  loadDetail(itemId: number) {
    const existing = this.requests.get(itemId)
    if (existing) return existing
    const request = getAdminItem(itemId)
    this.requests.set(itemId, request)
    // 更新後の取得済み結果は、一覧に反映するまで保持する（選択肢の取得待ちも含む）。
    void request.then(() => {
      if (!this.pending.has(itemId) && this.requests.get(itemId) === request) this.requests.delete(itemId)
    }, () => {
      if (this.requests.get(itemId) === request) this.requests.delete(itemId)
    })
    return request
  }
  acceptDetail(detail: AdminItemDetail, options: ItemOptions) {
    if (!this.pending.delete(detail.itemId) || !this.original) return
    this.requests.delete(detail.itemId)
    this.updated.set(detail.itemId, { detail, options })
    const base = this.original
    const items = base.items.flatMap(row => {
      const update = this.updated.get(row.itemId)
      if (!update) return [row]
      if (!matchesAppliedFilter(update.detail, base.filter)) return []
      const { detail: item, options: opts } = update
      const image = item.images[0]
      return [{ ...row, itemNo: item.itemNo, academicYear: item.academicYear,
        category: opts.categories.find(c => c.id === item.categoryId)?.name ?? row.category,
        subcategory: item.subcategoryId === null ? null : opts.subcategories.find(c => c.id === item.subcategoryId)?.name ?? row.subcategory,
        colors: item.colorIds.map(id => opts.colors.find(c => c.id === id)?.name).filter((name): name is string => name !== undefined),
        foundDay: item.foundDay, foundTimeSlot: item.foundTimeSlot, buildingId: item.buildingId,
        floorId: item.floorId, foundPlace: item.foundPlace, itemStatus: item.itemStatus, isPublic: item.isPublic,
        thumbnailImageId: image?.imageId ?? row.thumbnailImageId, thumbnailUrl: image?.url ?? row.thumbnailUrl }]
    })
    const total = Math.max(0, base.total - (base.items.length - items.length))
    this.snapshot = { ...base, items, total, pages: Math.ceil(total / base.size) }
  }
  /** 通常は成功後の詳細取得で反映済み。取得前に戻った場合だけAPI-23で補完する。 */
  async refreshUpdatedItems() {
    const options = this.snapshot?.options
    if (options) await Promise.all([...this.pending].map(async id => {
      const detail = await this.loadDetail(id)
      this.acceptDetail(detail, options)
    }))
    return this.restore()
  }
  enterDetail() { this.detailVisit = true }
  clear() {
    this.snapshot = undefined; this.original = undefined; this.detailVisit = false
    this.updated.clear(); this.pending.clear(); this.requests.clear()
  }
  restore() { return this.detailVisit ? this.snapshot : undefined }
}
export const AdminSearchMemoryContext = createContext<AdminSearchMemory | null>(null)
export function useAdminSearchMemory() {
  const memory = useContext(AdminSearchMemoryContext)
  if (!memory) throw new Error('AdminSearchMemoryProvider required')
  return memory
}

/** API-22に実際に送る条件を利用する。未送信のdraftや独自の優先順位は使わない。 */
export function matchesAppliedFilter(item: AdminItemDetail, filter: SearchFilterValue) {
  const query = new URLSearchParams(adminSearchQuery({
    itemNo: filter.itemNo.trim() || undefined, categoryId: filter.categoryId || undefined,
    subcategoryIds: filter.subcategoryIds, colorIds: filter.colorIds,
    foundDay: filter.foundDay || undefined, buildingId: filter.buildingId || undefined,
    floorId: filter.floorId || undefined, status: filter.status[0],
  }))
  const equals = (key: string, value: number | string | null) => !query.has(key) || query.get(key) === String(value)
  const any = (key: string, values: readonly number[]) => !query.has(key) || query.getAll(key).some(id => values.includes(Number(id)))
  return equals('itemNo', item.itemNo) && equals('categoryId', item.categoryId)
    && any('subcategoryIds', item.subcategoryId === null ? [] : [item.subcategoryId])
    && any('colorIds', item.colorIds) && equals('foundDay', item.foundDay)
    && equals('buildingId', item.buildingId) && equals('floorId', item.floorId)
    && equals('status', item.itemStatus)
}
