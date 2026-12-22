/** UI page shape shared by API-08 and API-22 adapters. No request/authorization logic. */
export interface PageResult<T> {
  items: readonly T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export function pageRange(result: PageResult<unknown>) {
  const { page, size, totalElements, totalPages, items } = result
  if (!Number.isSafeInteger(totalElements) || totalElements < 0) return null
  if (totalElements === 0) return { total: 0, from: null, to: null }
  if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(size) || size <= 0
    || !Number.isSafeInteger(totalPages) || page >= totalPages || items.length === 0) return { total: totalElements, from: null, to: null }
  const offset = page * size
  if (offset >= totalElements) return { total: totalElements, from: null, to: null }
  return { total: totalElements, from: offset + 1, to: Math.min(totalElements, offset + size, offset + items.length) }
}
