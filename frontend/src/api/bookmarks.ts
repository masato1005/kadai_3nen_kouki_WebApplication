import { AuthApiError, request } from './studentAuth'
import { photoUrl } from './studentItems'
import type { SearchFilterValue } from '../components/items/searchModel'
type Identity = { itemId: number; itemNo: number; academicYear: number }
export type BookmarkItem = Identity & (
  { displayState: 'PUBLIC_HELD'; available: true; category: string; subcategory: string | null; colors: string[]; thumbnailImageId: number; thumbnailUrl: string } |
  { displayState: 'PRIVATE_HELD' | 'NOT_HELD'; available: false; category: null; subcategory: null; colors: null; thumbnailImageId: null; thumbnailUrl: null })
export type BookmarkPage = { items: BookmarkItem[]; page: number; size: 20; totalElements: number; totalPages: number }
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const integer = (x: unknown, min = 0): x is number => Number.isSafeInteger(x) && Number(x) >= min
const invalid = () => new AuthApiError('response')
export function bookmarkQuery(value: SearchFilterValue, page: number) {
  if (!integer(page)) throw invalid()
  const q = new URLSearchParams()
  const put = (key: string, id: string) => {
    if (!/^\d+$/.test(id) || !integer(Number(id), 1)) throw invalid()
    q.append(key, id)
  }
  if (value.categoryId) put('categoryId', value.categoryId)
  value.subcategoryIds.forEach(id => put('subcategoryIds', id))
  value.colorIds.forEach(id => put('colorIds', id))
  q.set('page', String(page))
  return q.toString()
}
export function parseBookmarkPage(value: unknown, filtered: boolean): BookmarkPage {
  if (!record(value) || !Array.isArray(value.items) || value.size !== 20 ||
    !integer(value.page) || !integer(value.totalElements) || !integer(value.totalPages)) throw invalid()
  const items = value.items.map((item): BookmarkItem => {
    if (!record(item) || !integer(item.itemId, 1) || !integer(item.itemNo, 1) || !integer(item.academicYear)) throw invalid()
    const identity = { itemId: item.itemId, itemNo: item.itemNo, academicYear: item.academicYear }
    if (item.displayState === 'PUBLIC_HELD') {
      if (item.available !== true || typeof item.category !== 'string' ||
        !(item.subcategory === null || typeof item.subcategory === 'string') ||
        !Array.isArray(item.colors) || !item.colors.every(c => typeof c === 'string') ||
        !integer(item.thumbnailImageId, 1) || !photoUrl(item.thumbnailUrl)) throw invalid()
      return { ...identity, displayState: 'PUBLIC_HELD', available: true, category: item.category,
        subcategory: item.subcategory, colors: item.colors, thumbnailImageId: item.thumbnailImageId, thumbnailUrl: item.thumbnailUrl }
    }
    if (filtered || !['PRIVATE_HELD', 'NOT_HELD'].includes(String(item.displayState)) || item.available !== false ||
      ['category', 'subcategory', 'colors', 'thumbnailImageId', 'thumbnailUrl'].some(k => item[k] !== null)) throw invalid()
    return { ...identity, displayState: item.displayState as 'PRIVATE_HELD' | 'NOT_HELD', available: false,
      category: null, subcategory: null, colors: null, thumbnailImageId: null, thumbnailUrl: null }
  })
  return { items, page: value.page, size: 20, totalElements: value.totalElements, totalPages: value.totalPages }
}
export async function getBookmarks(value: SearchFilterValue, page: number, signal?: AbortSignal) {
  const result = await request('/api/bookmarks?' + bookmarkQuery(value, page), { signal })
  return parseBookmarkPage(result, !!(value.categoryId || value.subcategoryIds.length || value.colorIds.length))
}
