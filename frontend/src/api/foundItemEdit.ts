import { AuthApiError, getCsrfToken, request } from './studentAuth'
import { readPublicError, registrationErrorMessage } from './foundItemRegister'
import { isCalendarDate } from '../pages/admin/foundItemRegisterModel'
import { foundItemEditFormData } from '../pages/admin/foundItemEditModel'
import type { ReplaceFoundItemData } from '../pages/admin/foundItemEditModel'

export type ItemStatus = '保管中' | '処分予定' | '返却済み' | '処分済み'
export interface AdminItemImage { imageId: number; url: string }
export interface ReturnInfo { receiverStudentId: string; receiverStudentName: string; handler: string; receivedAt: string }
/** API-23 AdminItemDetail */
export interface AdminItemDetail {
  itemId: number; itemNo: number; academicYear: number
  categoryId: number; subcategoryId: number | null; colorIds: number[]
  foundDay: string; foundTimeSlot: number | null
  buildingId: number; floorId: number | null; foundPlace: string | null
  isPublic: boolean; itemStatus: ItemStatus; createdDay: string
  images: AdminItemImage[]; returnInfo: ReturnInfo | null; disposedAt: string | null
}

const STATUSES: readonly string[] = ['保管中', '処分予定', '返却済み', '処分済み']
const isInt = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value)
const isNullableInt = (value: unknown) => value === null || isInt(value)
const isString = (value: unknown): value is string => typeof value === 'string'
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value)

function isReturnInfo(value: unknown): boolean {
  return value === null || (isRecord(value) && isString(value.receiverStudentId) && isString(value.receiverStudentName)
    && isString(value.handler) && isString(value.receivedAt))
}
function parseAdminItem(value: unknown): AdminItemDetail {
  if (!isRecord(value)) throw new AuthApiError('response')
  const images = value.images
  const valid = isInt(value.itemId) && value.itemId >= 1 && isInt(value.itemNo) && isInt(value.academicYear)
    && isInt(value.categoryId) && isNullableInt(value.subcategoryId) && Array.isArray(value.colorIds) && value.colorIds.every(isInt)
    && isString(value.foundDay) && isCalendarDate(value.foundDay) && isNullableInt(value.foundTimeSlot)
    && isInt(value.buildingId) && isNullableInt(value.floorId) && (value.foundPlace === null || isString(value.foundPlace))
    && typeof value.isPublic === 'boolean' && isString(value.itemStatus) && STATUSES.includes(value.itemStatus)
    && isString(value.createdDay) && isCalendarDate(value.createdDay)
    && Array.isArray(images) && images.length >= 1 && images.every(image => isRecord(image) && isInt(image.imageId) && isString(image.url))
    && isReturnInfo(value.returnInfo) && (value.disposedAt === null || isString(value.disposedAt))
  if (!valid) throw new AuthApiError('response')
  return value as unknown as AdminItemDetail
}

/** API-23: 編集初期値。GETなのでCSRF不要。画像URLは180秒で失効する（再発行はAPI-10）。 */
export async function getAdminItem(itemId: number): Promise<AdminItemDetail> {
  return parseAdminItem(await request(`/api/admin/found-items/${itemId}`))
}

/** API-25: 全項目置換。成功は204（本文なし）。 */
export async function replaceFoundItem(itemId: number, data: ReplaceFoundItemData, newImages: readonly File[]): Promise<void> {
  const csrf = await getCsrfToken()
  await request(`/api/admin/found-items/${itemId}`,
    { method: 'PUT', headers: { [csrf.headerName]: csrf.token }, body: foundItemEditFormData(data, newImages) }, 204, readPublicError)
}

export function editErrorMessage(error: unknown): string {
  if (error instanceof AuthApiError && !error.publicMessage) {
    if (error.status === 404) return '対象の拾得物が見つかりません。検索画面から選び直してください。'
    if (error.status === 409) return '他の操作により拾得物の状態が変わっています。内容を確認し、最新の情報を取得してからもう一度お試しください。'
  }
  return registrationErrorMessage(error)
}
