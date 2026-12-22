import type { ItemOptions } from '../../api/itemOptions'
import { foundImageSelectionError } from './foundItemImagePolicy.ts'
export interface FoundItemDraft {
  categoryId: string
  subcategoryIds: string[]
  colorIds: string[]
  foundDay: string
  foundTimeSlot: string
  buildingId: string
  floorId: string
  foundPlace: string
  isPublic: boolean
}
export interface CreateFoundItemData {
  categoryId: number
  subcategoryId: number | null
  colorIds: number[]
  foundDay: string
  foundTimeSlot: number | null
  buildingId: number
  floorId: number | null
  foundPlace: string | null
  isPublic: boolean
}
export type RegistrationErrors = Partial<Record<keyof FoundItemDraft | 'images', string>>
export function emptyFoundItemDraft(): FoundItemDraft {
  return { categoryId: '', subcategoryIds: [], colorIds: [], foundDay: '', foundTimeSlot: '', buildingId: '', floorId: '', foundPlace: '', isPublic: false }
}
export const isCalendarDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number(value.slice(0,4)) > 0 && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value
export function validateRegistration(value: FoundItemDraft, images: readonly { file?: File }[], options: ItemOptions): RegistrationErrors {
  const errors: RegistrationErrors = {}
  if (!options.categories.some(row => String(row.id) === value.categoryId)) errors.categoryId = 'カテゴリを選択してください。'
  if (value.subcategoryIds.length > 1 || value.subcategoryIds.some(id => !options.subcategories.some(row => String(row.id) === id && String(row.categoryId) === value.categoryId))) errors.subcategoryIds = 'カテゴリに対応するサブカテゴリを0〜1個選択してください。'
  if (value.colorIds.length > 3 || new Set(value.colorIds).size !== value.colorIds.length || value.colorIds.some(id => !options.colors.some(row => String(row.id) === id))) errors.colorIds = '色は候補から3個以内で選択してください。'
  if (!isCalendarDate(value.foundDay)) errors.foundDay = '拾得日を正しい日付で入力してください。'
  if (value.foundTimeSlot !== '' && (!/^\d{1,2}$/.test(value.foundTimeSlot) || Number(value.foundTimeSlot) > 23)) errors.foundTimeSlot = '拾得時間は0〜23時で選択してください。'
  if (!options.buildings.some(row => String(row.id) === value.buildingId)) errors.buildingId = '号館を選択してください。'
  if (value.floorId && !options.floors.some(row => String(row.id) === value.floorId && String(row.buildingId) === value.buildingId)) errors.floorId = '号館に対応する階を選択してください。'
  if (Array.from(value.foundPlace).length > 50) errors.foundPlace = '具体的な場所は50文字以内で入力してください。'
  if (!images.length || images.some(image => !image.file)) errors.images = '写真を1枚以上追加してください。'
  else errors.images = foundImageSelectionError(images.flatMap(image => image.file ? [image.file] : []))
  if (!errors.images) delete errors.images
  return errors
}
/** Only validated form fields; generated No/year/receipt/status never enter the payload. */
export function registrationData(value: FoundItemDraft): CreateFoundItemData {
  return { categoryId: Number(value.categoryId), subcategoryId: value.subcategoryIds.length ? Number(value.subcategoryIds[0]) : null,
    colorIds: [...value.colorIds].map(Number), foundDay: value.foundDay,
    foundTimeSlot: value.foundTimeSlot === '' ? null : Number(value.foundTimeSlot), buildingId: Number(value.buildingId),
    floorId: value.floorId === '' ? null : Number(value.floorId), foundPlace: value.foundPlace === '' ? null : value.foundPlace, isPublic: value.isPublic }
}
export function registrationFormData(data: CreateFoundItemData, files: readonly File[]): FormData {
  const body = new FormData()
  body.append('data', new Blob([JSON.stringify(data)], { type: 'application/json' }))
  for (const file of files) body.append('images', file, file.name)
  return body
}
