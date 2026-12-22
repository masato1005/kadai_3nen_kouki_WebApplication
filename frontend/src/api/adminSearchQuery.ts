export const ADMIN_ITEM_STATUSES = ['保管中', '処分予定', '返却済み', '処分済み'] as const
export interface AdminSearchParams {
  itemNo?: number | string; categoryId?: number | string;
  subcategoryIds?: readonly (number | string)[]; colorIds?: readonly (number | string)[];
  foundDay?: string; buildingId?: number | string; floorId?: number | string;
  status?: string; page?: number; size?: number;
}
export interface AdminFoundItem {
  itemId: number; itemNo: number; academicYear: number;
  category: string; subcategory: string | null; colors: string[];
  foundDay: string; buildingId: number; floorId: number | null;
  foundTimeSlot: number | null; foundPlace: string | null;
  isPublic: boolean; itemStatus: typeof ADMIN_ITEM_STATUSES[number];
  thumbnailImageId: number; thumbnailUrl: string;
}
export interface AdminSearchResult {
  items: AdminFoundItem[]; page: number; size: number; totalElements: number; totalPages: number;
}
/** API-22: omit unset filters; No. wins; arrays use repeated keys; status is scalar. */
export function adminSearchQuery(params: AdminSearchParams = {}): string {
  const query = new URLSearchParams()
  const integer = (key: string, value: number | string | undefined) => {
    if (value === undefined || value === '') return
    if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value) < 1)
      throw new Error('検索条件には1以上の整数を指定してください。')
    query.append(key, String(Number(value)))
  }
  if (params.itemNo !== undefined && params.itemNo !== '') integer('itemNo', params.itemNo)
  else {
    integer('categoryId', params.categoryId)
    params.subcategoryIds?.forEach(id => integer('subcategoryIds', id))
    params.colorIds?.forEach(id => integer('colorIds', id))
    if (params.foundDay) query.set('foundDay', params.foundDay)
    integer('buildingId', params.buildingId)
    if (params.floorId && !params.buildingId) throw new Error('階を指定する場合は号館を選択してください。')
    integer('floorId', params.floorId)
    if (params.status) {
      if (!(ADMIN_ITEM_STATUSES as readonly string[]).includes(params.status)) throw new Error('ステータスを1つ選択してください。')
      query.set('status', params.status)
    }
  }
  const page = params.page ?? 0, size = params.size ?? 10
  if (!Number.isSafeInteger(page) || page < 0 || ![10,20,50,100].includes(size)) throw new Error('ページ・表示件数を確認してください。')
  query.set('page', String(page)); query.set('size', String(size))
  return query.toString()
}
