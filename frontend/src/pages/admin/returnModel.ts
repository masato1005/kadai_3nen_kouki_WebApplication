export interface ReturnInput { receiverStudentId: string; receiverStudentName: string; handler: string }
export type ReturnErrors = Partial<Record<keyof ReturnInput, string>>
export function fieldError(value: string, max: number, label: string): string {
  if (!value.trim()) return `${label}を入力してください。`
  return Array.from(value).length > max ? `${label}は${max}文字以内で入力してください。` : ''
}
export function validateReturn(value: ReturnInput, includeHandler = false): ReturnErrors {
  const errors: ReturnErrors = {}
  const id = fieldError(value.receiverStudentId, 10, '学籍番号')
  const name = fieldError(value.receiverStudentName, 20, '氏名')
  const handler = includeHandler ? fieldError(value.handler, 20, '担当者名前') : ''
  if (id) errors.receiverStudentId = id
  if (name) errors.receiverStudentName = name
  if (handler) errors.handler = handler
  return errors
}
/** S-07 encodeStudentQrと同じJSON。値を実行したり外部送信したりしない。 */
export function decodeStudentQr(text: string): Pick<ReturnInput, 'receiverStudentId' | 'receiverStudentName'> {
  if (text.length > 1024) throw new Error('QRコードの形式が正しくありません。')
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new Error('学生用のQRコードを読み取ってください。') }
  if (!value || typeof value !== 'object' || !('studentId' in value) || !('name' in value)
    || typeof value.studentId !== 'string' || typeof value.name !== 'string') throw new Error('学籍番号と氏名が含まれるQRコードを読み取ってください。')
  const input = { receiverStudentId: value.studentId, receiverStudentName: value.name, handler: '' }
  if (Object.keys(validateReturn(input)).length) throw new Error('QRコードの学籍番号・氏名を確認してください（学籍番号10文字、氏名20文字以内）。')
  return { receiverStudentId: input.receiverStudentId, receiverStudentName: input.receiverStudentName }
}
export const isReturnable = (status: string) => status === '保管中' || status === '処分予定'
