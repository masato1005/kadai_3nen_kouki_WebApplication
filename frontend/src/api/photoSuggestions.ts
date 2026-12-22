import { AuthApiError, getCsrfToken, request } from './studentAuth'

export interface PhotoSuggestions {
  categoryId: number | null
  subcategoryId: number | null
  colorIds: number[]
}

export async function suggestFromPhoto(file: File, signal: AbortSignal): Promise<PhotoSuggestions> {
  const csrf = await getCsrfToken()
  signal.throwIfAborted()
  const body = new FormData()
  body.append('image', file, file.name)
  const result = await request('/api/admin/found-items/photo-suggestions', {
    method: 'POST', body, signal, headers: { [csrf.headerName]: csrf.token },
  })
  if (!result || typeof result !== 'object') throw new AuthApiError('response')
  const { categoryId, subcategoryId, colorIds } = result as Partial<PhotoSuggestions>
  const id = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0
  if ((categoryId != null && !id(categoryId)) || (subcategoryId != null && !id(subcategoryId))
    || !Array.isArray(colorIds) || colorIds.length > 3 || !colorIds.every(id)) {
    throw new AuthApiError('response')
  }
  return { categoryId: categoryId ?? null, subcategoryId: subcategoryId ?? null, colorIds }
}
