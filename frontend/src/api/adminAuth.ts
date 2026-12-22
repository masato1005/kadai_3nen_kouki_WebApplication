import { adminSearchQuery } from './adminSearchQuery'
import type { AdminSearchParams, AdminSearchResult } from './adminSearchQuery'
import { AuthApiError, authErrorMessage, getCsrfToken, request, studentLogout } from './studentAuth'

export type Admin = { role: 'ADMIN' }
export type AdminLoginInput = { pin: string }

export async function adminLogin(input: AdminLoginInput): Promise<Admin> {
  const csrf = await getCsrfToken().catch(error => {
    // Only API-02's rejection can mean an incorrect PIN; API-29 never checks a PIN.
    if (error instanceof AuthApiError && error.status === 401) throw new AuthApiError('response')
    throw error
  })
  const value = await request('/api/auth/admin/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    body: JSON.stringify(input),
  })
  if (!value || typeof value !== 'object' || !('role' in value) || value.role !== 'ADMIN') throw new AuthApiError('response')
  return { role: 'ADMIN' }
}

// API-30: session Cookie only. Do not fetch business data or require CSRF for this GET.
export async function verifyAdminSession(): Promise<void> {
  const value = await request('/api/admin/me')
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('role' in value) || value.role !== 'ADMIN') {
    throw new AuthApiError('response')
  }
}

export async function adminLogout(): Promise<void> {
  try { await studentLogout() } catch (error) {
    if (!(error instanceof AuthApiError) || error.status !== 401) throw error
  }
  // セッション終了後の再取得失敗でログアウト成功を取り消さない。次のPIN認証時にも新たに取得する。
  try { await getCsrfToken() } catch { /* 終了済みの認証状態は復元しない。 */ }
}

export function adminErrorMessage(error: unknown, login = false): string {
  if (login && error instanceof AuthApiError && error.status === 401) return 'PINが正しくありません。'
  return authErrorMessage(error)
}

// API-22 uses the shared Cookie client; GET needs no CSRF.
export async function searchAdminItems(params: AdminSearchParams = {}): Promise<AdminSearchResult> {
  const value = await request('/api/admin/found-items?' + adminSearchQuery(params))
  if (!value || typeof value !== 'object' || !('items' in value) || !Array.isArray(value.items)
    || !('page' in value) || !Number.isInteger(value.page) || !('size' in value) || ![10,20,50,100].includes(Number(value.size))
    || !('totalElements' in value) || !Number.isInteger(value.totalElements) || !('totalPages' in value) || !Number.isInteger(value.totalPages)) throw new AuthApiError('response')
  return value as AdminSearchResult
}

// API-05 分類・場所の共通選択肢
export type ItemOptions = {
  categories: { id: number; name: string }[]
  subcategories: { id: number; categoryId: number; name: string }[]
  colors: { id: number; name: string }[]
  buildings: { id: number; name: string }[]
  floors: { id: number; buildingId: number; name: string }[]
}

export async function getItemOptions(): Promise<ItemOptions> {
  const value = await request('/api/items/options', {
    method: 'GET', headers: { Accept: 'application/json' },
  })
  if (!value || typeof value !== 'object') throw new AuthApiError('response')
  return value as ItemOptions
}