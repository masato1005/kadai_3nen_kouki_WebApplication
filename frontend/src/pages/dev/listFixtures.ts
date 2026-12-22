import type { PageResult } from '../../components/ui/pageRange'
import type { PublicItemView } from '../../components/items/itemModel'
import type { SearchFilterValue } from '../../components/items/searchModel'
import type { AdminItemRow } from '../../components/admin/ItemTable'
import mousePhoto from './assets/figma-mouse.png'
import phonePhoto from './assets/figma-phone.png'
import placeholder from '../../components/items/assets/reference-placeholder.png'

// Figma's generic category labels are display fixtures, not a business master.
export const listCategories = Array.from({ length: 15 }, (_, i) => ({ value: String(i + 1), label: 'カテゴリ' }))
export const listSubcategories = [{ value: '2', parentValue: '1', label: 'サブカテゴリ' }, { value: '3', parentValue: '1', label: 'サブカテゴリ2' }, { value: '4', parentValue: '2', label: 'Type-C' }]
export const listColors = ['色', '白', 'ネイビー', 'グレー', 'レッド', 'ブルー'].map((label, i) => ({ value: String(i + 1), label }))
interface FilterKeys { itemNo: number; categoryId: string; subcategoryId: string; colorIds: readonly string[] }
export const studentListFixtures = Array.from({ length: 47 }, (_, i): FilterKeys & { item: PublicItemView } => ({
  itemNo: 1100 - i, categoryId: String(i % 3 + 1), subcategoryId: i % 3 === 0 ? '2' : i % 3 === 1 ? '4' : '', colorIds: [String(i % listColors.length + 1)],
  item: { itemId: 5000 + i, itemNo: 1100 - i, academicYear: 2026, displayState: 'PUBLIC_HELD', category: 'カテゴリ',
    subcategory: i % 3 === 0 ? 'サブカテゴリ' : i % 3 === 1 ? 'Type-C' : null,
    colors: [listColors[i % listColors.length].label], photo: { src: i % 2 === 0 ? mousePhoto : placeholder, alt: '公開画像の固定見本' } },
}))
export const adminListFixtures = Array.from({ length: 47 }, (_, i): FilterKeys & { row: AdminItemRow; status: string; buildingId: string; floorId: string } => ({
  itemNo: 1203 - i, categoryId: i % 2 === 0 ? '2' : '1', subcategoryId: i % 2 === 0 ? '4' : '3', colorIds: [i % 2 === 0 ? '1' : '2'],
  status: '保管中', buildingId: i % 2 === 0 ? '2' : '1', floorId: i % 2 === 0 ? '6' : '5',
  row: { itemId: 6000 + i, itemNo: 1203 - i, academicYear: 2026, category: i % 2 === 0 ? '充電器' : 'イヤホン', subcategory: i % 2 === 0 ? 'type-C' : 'ワイヤレス',
    colors: [i % 2 === 0 ? '黒' : '白'], location: i % 2 === 0 ? '2号館5階2503教室' : '1号館5階ルーフガーデン', foundDay: i % 2 === 0 ? '2026-10-13' : '2026-10-12', photo: { src: phonePhoto, alt: '公開画像の固定見本' } },
}))
function classificationMatches(row: FilterKeys, value: SearchFilterValue) {
  if (value.itemNo.trim()) return row.itemNo === Number(value.itemNo)
  return (!value.categoryId || value.categoryId === row.categoryId)
    && (!value.subcategoryIds.length || value.subcategoryIds.includes(row.subcategoryId))
    && (!value.colorIds.length || value.colorIds.some(id => row.colorIds.includes(id)))
}
export function mockStudentSearch(value: SearchFilterValue) { return studentListFixtures.filter(row => classificationMatches(row, value)).map(row => row.item) }
export function mockAdminSearch(value: SearchFilterValue) {
  return adminListFixtures.filter(row => classificationMatches(row, value) && (value.itemNo.trim() || (
    (!value.status.length || value.status.includes(row.status)) && (!value.buildingId || value.buildingId === row.buildingId)
    && (!value.floorId || value.floorId === row.floorId) && (!value.foundDay || value.foundDay === row.row.foundDay)
  ))).map(row => row.row)
}
/** Development-only local pagination, not a mock network endpoint. */
export function fixturePage<T>(rows: readonly T[], page: number, size: number): PageResult<T> {
  const totalElements = rows.length, totalPages = Math.ceil(totalElements / size)
  const current = Math.max(0, Math.min(page, Math.max(0, totalPages - 1)))
  return { page: current, size, totalElements, totalPages, items: rows.slice(current * size, (current + 1) * size) }
}
