/** D-07 input checks only. Actual content validation and HEIF -> JPEG belong to the server. */
export const FOUND_IMAGE_LIMIT = 3
export const FOUND_IMAGE_MAX_BYTES = 10_485_760
export const FOUND_IMAGE_ACCEPT = 'image/*,.jpg,.jpeg,.png,.heic,.heif'
export const IMAGE_FORMAT_ERROR = '対応していない画像形式です。JPEG・PNG・HEIC・HEIF形式の画像を選択してください。'
export const IMAGE_COUNT_ERROR = '画像は最大3枚まで登録できます。'
export const IMAGE_SIZE_ERROR = '画像のファイルサイズが上限を超えています。1枚10MB以下の画像を選択してください。'
type ImageFile = { name: string; type: string; size: number }
const extensions = new Set(['jpg', 'jpeg', 'png', 'heic', 'heif'])
const mimeTypes = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/heic', 'image/heif'])
export function foundImageSelectionError(files: readonly ImageFile[], existingCount = 0): string | undefined {
  if (existingCount + files.length > FOUND_IMAGE_LIMIT) return IMAGE_COUNT_ERROR
  for (const file of files) {
    const extension = file.name.toLowerCase().split('.').slice(1).pop(), mime = file.type.toLowerCase()
    const allowedExtension = Boolean(extension && extensions.has(extension))
    if ((extension && !allowedExtension) || (!mimeTypes.has(mime) && !(allowedExtension && (!mime || mime === 'application/octet-stream')))) return IMAGE_FORMAT_ERROR
    if (file.size > FOUND_IMAGE_MAX_BYTES) return IMAGE_SIZE_ERROR
  }
}
export function foundImagePreviewError(file: ImageFile): string | undefined {
  return /\.(heic|heif)$/i.test(file.name) || /image\/hei[cf]/i.test(file.type)
    ? 'この画像のプレビューを表示できません。HEIC・HEIFの表示対応はブラウザによって異なります。画像は選択済みで、登録時にサーバーが検証します。' : undefined
}
