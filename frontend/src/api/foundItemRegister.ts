import { AuthApiError, authErrorMessage, getCsrfToken, request } from './studentAuth'
import { isCalendarDate, registrationFormData } from '../pages/admin/foundItemRegisterModel'
import type { CreateFoundItemData } from '../pages/admin/foundItemRegisterModel'

export interface FoundItemCreated { itemId: number; itemNo: number; academicYear: number; createdDay: string; itemStatus: '保管中' }
/** Only agreed user-facing D-07 messages, never arbitrary server exceptions or SQL. */
const publicMessages: Record<number, { code: string; messages: readonly string[] }> = {
  400: { code: 'INVALID_REQUEST', messages: [
    '対応していない画像形式です', '写真を1枚以上指定してください',
    '対応していない画像形式です。JPEG・PNG・HEIC・HEIFを選択してください。',
    '写真は3枚まで登録できます。', '写真を1枚以上追加してください。',
    '画像を読み込めません。破損していない画像を選択してください。',
  ] },
  413: { code: 'PAYLOAD_TOO_LARGE', messages: ['画像1枚の容量は10MB以下にしてください。', '送信データ全体の容量が上限を超えています。'] },
  500: { code: 'INTERNAL_SERVER_ERROR', messages: ['画像の変換に失敗しました。時間をおいて再度お試しいただくか、JPEG・PNGを選択してください。'] },
}
export function readPublicError(body: unknown, status: number): string | undefined {
  const rule = publicMessages[status]
  if (!rule || !body || typeof body !== 'object' || Array.isArray(body) || !('code' in body) || body.code !== rule.code
    || !('message' in body) || typeof body.message !== 'string') return undefined
  return rule.messages.includes(body.message) ? body.message : undefined
}
export function registrationErrorMessage(error: unknown): string {
  if (error instanceof AuthApiError) {
    if (error.publicMessage) return error.publicMessage
    if (error.status === 413) return '送信データの容量が上限を超えています。画像の容量を確認してください。'
  }
  return authErrorMessage(error)
}
export async function createFoundItem(data: CreateFoundItemData, images: readonly File[]): Promise<FoundItemCreated> {
  const csrf = await getCsrfToken()
  const value = await request('/api/admin/found-items', { method: 'POST', headers: { [csrf.headerName]: csrf.token }, body: registrationFormData(data, images) }, 201, readPublicError)
  const int32 = (entry: unknown) => typeof entry === 'number' && Number.isInteger(entry) && entry >= -2147483648 && entry <= 2147483647
  if (!value || typeof value !== 'object' || Array.isArray(value) || !('itemId' in value) || !int32(value.itemId) || Number(value.itemId) < 1
    || !('itemNo' in value) || !int32(value.itemNo) || Number(value.itemNo) < 1
    || !('academicYear' in value) || !int32(value.academicYear) || !('createdDay' in value) || typeof value.createdDay !== 'string'
    || !isCalendarDate(value.createdDay) || !('itemStatus' in value) || value.itemStatus !== '保管中') throw new AuthApiError('response')
  return value as FoundItemCreated
}
