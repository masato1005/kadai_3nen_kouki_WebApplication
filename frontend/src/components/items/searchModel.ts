export type SearchVariant = 'student' | 'bookmarks' | 'admin'
export interface SearchFilterValue {
  itemNo: string
  categoryId: string
  subcategoryIds: readonly string[]
  colorIds: readonly string[]
  foundDay: string
  buildingId: string
  floorId: string
  status: readonly string[]
}
export function emptySearchValue(): SearchFilterValue {
  return { itemNo: '', categoryId: '', subcategoryIds: [], colorIds: [], foundDay: '', buildingId: '', floorId: '', status: ['保管中'] }
}
/** UI projection only. API-08's initial/classification/No priority is decided at the screen/API layer. */
export function visibleSearchValue(variant: SearchVariant, value: SearchFilterValue): SearchFilterValue {
  return { ...emptySearchValue(),
    ...(variant === 'admin' ? { foundDay: value.foundDay, buildingId: value.buildingId, floorId: value.floorId, status: [...new Set(value.status)] } : {}),
    itemNo: variant === 'bookmarks' ? '' : value.itemNo, categoryId: value.categoryId,
    subcategoryIds: [...new Set(value.subcategoryIds)], colorIds: [...new Set(value.colorIds)] }
}