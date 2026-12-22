import type { ItemOptions } from '../../api/itemOptions'
import type { AdminItemDetail, ItemStatus } from '../../api/foundItemEdit'
import type { UploadImage } from '../../components/admin/ImageUpload'
import { isCalendarDate, registrationData } from './foundItemRegisterModel'
import type { CreateFoundItemData, FoundItemDraft } from './foundItemRegisterModel'
import { foundImageSelectionError } from './foundItemImagePolicy'

/** 遷移先。実際のルート定義（App.tsx）に合わせて、直す場所をここだけにしている。 */
export const foundItemEditPaths = {
  search: '/admin/search',
  edit: (itemId: number) => `/admin/manage?itemId=${itemId}`,
  returnProcess: (itemId: number) => `/admin/found-items/${itemId}/return`,
}

/** 変更先として新しく選べるステータス。返却済み・処分済みへの変更は専用画面（A-04/A-05）だけ。 */
export const CHANGEABLE_STATUSES = ['保管中', '処分予定'] as const
export const NON_CHANGEABLE_STATUSES = ['返却済み', '処分済み'] as const

export type EditErrors = Partial<Record<keyof FoundItemDraft | 'images' | 'itemStatus', string>>
export type ReplaceFoundItemData = CreateFoundItemData & { itemStatus: ItemStatus; removedImageIds: number[] }

export interface StatusChange { from: ItemStatus; to: ItemStatus; notes: string[] }

export const isStatusAllowed = (current: ItemStatus, next: ItemStatus) =>
  next === current || (CHANGEABLE_STATUSES as readonly string[]).includes(next)

/** 現在値が返却済み/処分済みのときだけ、その現在値を「維持」の選択肢として残す。 */
export function statusOptions(current: ItemStatus) {
  const base = CHANGEABLE_STATUSES.map(status => ({ value: status, label: status }))
  return (NON_CHANGEABLE_STATUSES as readonly string[]).includes(current) ? [{ value: current, label: `${current}（現在の状態）` }, ...base] : base
}

/** 状態訂正の確認ダイアログに出す内容。変更がなければnull。 */
export function statusChange(from: ItemStatus, to: ItemStatus): StatusChange | null {
  if (from === to) return null
  const notes: string[] = []
  if (from === '返却済み') notes.push('返却先の学生情報・扱者などの返却情報がクリアされます。',
    '訂正後は、この画面から「返却済み」に戻すことはできません。返却済みにするには返却手続き画面で操作してください。')
  if (from === '処分済み') notes.push('処分日時がクリアされます。',
    '訂正後は、この画面から「処分済み」に戻すことはできません。処分済みにするには拾得物処分画面で操作してください。')
  return { from, to, notes }
}

export function draftFromItem(item: AdminItemDetail): FoundItemDraft {
  return {
    categoryId: String(item.categoryId),
    subcategoryIds: item.subcategoryId === null ? [] : [String(item.subcategoryId)],
    colorIds: item.colorIds.map(String),
    foundDay: item.foundDay,
    foundTimeSlot: item.foundTimeSlot === null ? '' : String(item.foundTimeSlot),
    buildingId: String(item.buildingId),
    floorId: item.floorId === null ? '' : String(item.floorId),
    foundPlace: item.foundPlace ?? '',
    isPublic: item.isPublic,
  }
}

/** 既存画像は src を持つ UploadImage。id は imageId の文字列。 */
export const imagesFromItem = (item: AdminItemDetail): UploadImage[] =>
  item.images.map((image, index) => ({ id: String(image.imageId), src: image.url, alt: `登録済みの画像${index + 1}` }))

/**
 * 画面上の画像一覧から API-25 の removedImageIds / newImages を導く。
 * 差し替えは「既存idのまま file を持つ」状態になるので、src が残っているかで保持を判定する。
 */
export function imageChanges(originalImageIds: readonly number[], images: readonly UploadImage[]) {
  const kept = new Set(images.flatMap(image => image.src !== undefined ? [Number(image.id)] : []))
  const newFiles = images.flatMap(image => image.file ? [image.file] : [])
  return { removedImageIds: originalImageIds.filter(id => !kept.has(id)), newFiles, keptCount: images.length - newFiles.length }
}

export function validateEdit(input: {
  draft: FoundItemDraft; status: ItemStatus; current: ItemStatus; images: readonly UploadImage[]
  originalImageIds: readonly number[]; options: ItemOptions
}): EditErrors {
  const { draft: value, options } = input
  const errors: EditErrors = {}
  if (!options.categories.some(row => String(row.id) === value.categoryId)) errors.categoryId = 'カテゴリを選択してください。'
  if (value.subcategoryIds.length > 1 || value.subcategoryIds.some(id => !options.subcategories.some(row => String(row.id) === id && String(row.categoryId) === value.categoryId))) errors.subcategoryIds = 'カテゴリに対応するサブカテゴリを0〜1個選択してください。'
  if (value.colorIds.length > 3 || new Set(value.colorIds).size !== value.colorIds.length || value.colorIds.some(id => !options.colors.some(row => String(row.id) === id))) errors.colorIds = '色は候補から3個以内で選択してください。'
  if (!isCalendarDate(value.foundDay)) errors.foundDay = '拾得日を正しい日付で入力してください。'
  if (value.foundTimeSlot !== '' && (!/^\d{1,2}$/.test(value.foundTimeSlot) || Number(value.foundTimeSlot) > 23)) errors.foundTimeSlot = '拾得時間は0〜23時で選択してください。'
  if (!options.buildings.some(row => String(row.id) === value.buildingId)) errors.buildingId = '号館を選択してください。'
  if (value.floorId && !options.floors.some(row => String(row.id) === value.floorId && String(row.buildingId) === value.buildingId)) errors.floorId = '号館に対応する階を選択してください。'
  if (Array.from(value.foundPlace).length > 50) errors.foundPlace = '具体的な場所は50文字以内で入力してください。'
  if (!isStatusAllowed(input.current, input.status)) errors.itemStatus = 'ステータスは「保管中」または「処分予定」から選択してください。'
  const { newFiles, keptCount } = imageChanges(input.originalImageIds, input.images)
  // 最終枚数は「既存−削除＋追加」= images.length。newImagesの件数だけでは判定しない。
  if (input.images.length < 1) errors.images = '写真を1枚以上残してください。'
  else errors.images = foundImageSelectionError(newFiles, keptCount)
  if (!errors.images) delete errors.images
  return errors
}

export function replaceData(draft: FoundItemDraft, status: ItemStatus, removedImageIds: number[]): ReplaceFoundItemData {
  return { ...registrationData(draft), itemStatus: status, removedImageIds }
}

/** API-25 multipart: dataはapplication/json、追加画像は newImages（なければ省略）。 */
export function foundItemEditFormData(data: ReplaceFoundItemData, files: readonly File[]): FormData {
  const body = new FormData()
  body.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }))
  for (const file of files) body.append('newImages', file, file.name)
  return body
}

export function formatDay(day: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  return match ? `${match[1]}年${Number(match[2])}月${Number(match[3])}日` : day
}
