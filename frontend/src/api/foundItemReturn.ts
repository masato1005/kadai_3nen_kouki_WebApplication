import { AuthApiError, getCsrfToken, request } from './studentAuth'
import type { ReturnInput } from '../pages/admin/returnModel'
export interface ReturnTarget { itemId: number; itemStatus: string }
export async function getReturnTarget(itemId: number): Promise<ReturnTarget> {
  const value = await request(`/api/admin/found-items/${itemId}`)
  if (!value || typeof value !== 'object' || !('itemId' in value) || value.itemId !== itemId
    || !('itemStatus' in value) || !['保管中', '処分予定', '返却済み', '処分済み'].includes(String(value.itemStatus))) throw new AuthApiError('response')
  return { itemId, itemStatus: String(value.itemStatus) }
}
export async function returnFoundItem(itemId: number, input: ReturnInput): Promise<void> {
  const csrf = await getCsrfToken()
  const value = await request(`/api/admin/found-items/${itemId}/return`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', [csrf.headerName]: csrf.token },
    body: JSON.stringify(input),
  })
  if (!value || typeof value !== 'object' || !('itemId' in value) || value.itemId !== itemId
    || !('itemStatus' in value) || value.itemStatus !== '返却済み'
    || !('receivedAt' in value) || typeof value.receivedAt !== 'string' || !Number.isFinite(Date.parse(value.receivedAt))) throw new AuthApiError('response')
}
