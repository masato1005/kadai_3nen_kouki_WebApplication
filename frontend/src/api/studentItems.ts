import { AuthApiError, getCsrfToken, request } from './studentAuth'
import type { SearchFilterValue } from '../components/items/searchModel'

export interface ItemOptions {
  categories: { id: number; name: string }[]
  subcategories: { id: number; categoryId: number; name: string }[]
  colors: { id: number; name: string }[]
}
export interface StudentListItem {
  itemId: number
  itemNo: number
  academicYear: number
  category: string
  subcategory: string | null
  colors: string[]
  thumbnailImageId: number
  thumbnailUrl: string
  isBookmarked: boolean | null
}
export interface StudentItemPage {
  items: StudentListItem[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}
export interface StudentItemDetail extends Omit<StudentListItem, 'thumbnailImageId' | 'thumbnailUrl'> {
  imageIds: number[]
  images: { imageId: number; url: string }[]
}

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const positive = (value: unknown): value is number => Number.isInteger(value) && Number(value) > 0
const nonnegative = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0
export const photoUrl = (value: unknown): value is string => typeof value === 'string' && (/^https:\/\//.test(value)
  || (import.meta.env.DEV && ['s01-mock', 'a06-mock', 's02-mock'].includes(import.meta.env.MODE) && [
    '/src/pages/dev/assets/figma-mouse.png',
    '/src/components/items/assets/reference-placeholder.png',
    '/s01-mock-missing.png',
  ].includes(value)))
const responseError = () => new AuthApiError('response')
const pendingReads = new Map<string, Promise<unknown>>()
function readOnce(path: string): Promise<unknown> {
  const existing = pendingReads.get(path)
  if (existing) return existing
  const promise = request(path)
  pendingReads.set(path, promise)
  void promise.then(() => pendingReads.delete(path), () => pendingReads.delete(path))
  return promise
}
export type CatalogueAudience = 'student' | 'adminPreview'
function baseItem(value: unknown, audience: CatalogueAudience): value is Record<string, unknown> & Omit<StudentListItem, 'thumbnailImageId' | 'thumbnailUrl'> {
  return record(value) && positive(value.itemId) && positive(value.itemNo) && nonnegative(value.academicYear)
    && typeof value.category === 'string' && (value.subcategory === null || typeof value.subcategory === 'string')
    && Array.isArray(value.colors) && value.colors.every(color => typeof color === 'string')
    && (audience === 'adminPreview' ? value.isBookmarked === null : typeof value.isBookmarked === 'boolean')
}
export async function getItemOptions(): Promise<ItemOptions> {
  const value = await readOnce('/api/items/options')
  if (!record(value) || !Array.isArray(value.categories) || !Array.isArray(value.subcategories) || !Array.isArray(value.colors)
    || !value.categories.every(option => record(option) && positive(option.id) && typeof option.name === 'string')
    || !value.subcategories.every(option => record(option) && positive(option.id) && positive(option.categoryId) && typeof option.name === 'string')
    || !value.colors.every(option => record(option) && positive(option.id) && typeof option.name === 'string')) throw responseError()
  return value as unknown as ItemOptions
}

/** API-08: No. search wins; classification filters require categoryId. */
export function studentSearchQuery(value: SearchFilterValue, page: number): string {
  const query = new URLSearchParams()
  if (value.itemNo.trim()) {
    if (!/^\d+$/.test(value.itemNo.trim())) throw new Error('半角数字で入力してください。')
    if (!positive(Number(value.itemNo))) throw new Error('忘れ物No.は1以上の半角数字で入力してください。')
    query.set('itemNo', value.itemNo.trim())
  } else if (value.categoryId) {
    query.set('categoryId', value.categoryId)
    value.subcategoryIds.forEach(id => query.append('subcategoryIds', id))
    value.colorIds.forEach(id => query.append('colorIds', id))
  } else if (value.subcategoryIds.length || value.colorIds.length) {
    throw new Error('分類条件で検索する場合はカテゴリを選択してください。')
  }
  query.set('page', String(page))
  return query.toString()
}
export async function searchStudentItems(value: SearchFilterValue, page: number, audience: CatalogueAudience = 'student'): Promise<StudentItemPage> {
  const result = await readOnce(`/api/found-items?${studentSearchQuery(value, page)}`)
  if (!record(result) || !Array.isArray(result.items) || !result.items.every(item => baseItem(item, audience)
    && positive(item.thumbnailImageId) && photoUrl(item.thumbnailUrl)) || !nonnegative(result.page)
    || result.size !== 20 || !nonnegative(result.totalElements) || !nonnegative(result.totalPages)) throw responseError()
  return result as unknown as StudentItemPage
}
export async function getPublicItem(itemId: number, audience: CatalogueAudience = 'student', signal?: AbortSignal): Promise<StudentItemDetail> {
  const value = await request(`/api/found-items/${itemId}`, { signal })
  if (!baseItem(value, audience) || !Array.isArray(value.imageIds) || !value.imageIds.length || !value.imageIds.every(positive)
    || !Array.isArray(value.images) || !value.images.length || !value.images.every(image => record(image)
      && positive(image.imageId) && photoUrl(image.url))) throw responseError()
  return value as unknown as StudentItemDetail
}
export async function reissueImageUrl(imageId: number): Promise<string> {
  const value = await request(`/api/images/${imageId}`)
  if (!record(value) || value.imageId !== imageId || !photoUrl(value.url)) throw responseError()
  return value.url
}
export async function setStudentBookmark(itemId: number, next: boolean): Promise<void> {
  const csrf = await getCsrfToken()
  if (next) {
    const value = await request('/api/bookmarks', { method: 'POST', headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token }, body: JSON.stringify({ itemId }) }, 201)
    if (!record(value) || value.itemId !== itemId) throw responseError()
  } else await request(`/api/bookmarks/${itemId}`, { method: 'DELETE', headers: { [csrf.headerName]: csrf.token } }, 204)
}
