import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getItemOptions } from '../../api/itemOptions'
import type { ItemOptions } from '../../api/itemOptions'
import { adminErrorMessage } from '../../api/adminAuth'
import { AuthApiError } from '../../api/studentAuth'
import { reissueImageUrl } from '../../api/studentItems'
import { editErrorMessage, replaceFoundItem } from '../../api/foundItemEdit'
import type { AdminItemDetail, ItemStatus } from '../../api/foundItemEdit'
import type { UploadImage } from '../../components/admin/ImageUpload'
import { emptyFoundItemDraft } from './foundItemRegisterModel'
import type { FoundItemDraft } from './foundItemRegisterModel'
import { draftFromItem, imageChanges, imagesFromItem, replaceData, statusChange, validateEdit } from './foundItemEditModel'
import type { EditErrors } from './foundItemEditModel'
import { useAdminSearchMemory } from './adminSearchMemory'

/** 再発行したURLは180秒有効。この時間内に再度失敗したら本当の読み込み失敗として代替表示に任せる。 */
const REISSUE_COOLDOWN_MS = 30_000

/** A-03の状態管理。取得・編集・確認・送信・画像URL再発行をまとめる（A-01のuseRegistrationStateとは別物）。 */
export function useFoundItemEdit(itemId: number, onAuthError: (error: unknown) => void) {
  const memory = useAdminSearchMemory()
  const [detail, setDetail] = useState<AdminItemDetail | null>(null)
  const [options, setOptions] = useState<ItemOptions | null>(null)
  const [load, setLoad] = useState<{ loading: boolean; error?: string; notFound?: boolean }>({ loading: true })
  const [value, setDraft] = useState<FoundItemDraft>(emptyFoundItemDraft)
  const [status, setStatusValue] = useState<ItemStatus>('保管中')
  const [images, setImages] = useState<UploadImage[]>([])
  const [errors, setErrors] = useState<EditErrors>({})
  const [confirm, setConfirm] = useState(false), [info, setInfo] = useState(false)
  const [backConfirm, setBackConfirm] = useState(false)
  const [initialSnapshot, setInitialSnapshot] = useState<{
    draft: FoundItemDraft
    status: ItemStatus
    images: UploadImage[]
  } | null>(null)
  /** 「元に戻す」で復元する更新前の値。写真の変更や、返却済み・処分済みからの状態訂正は復元できないのでnullにする。 */
  const [undoTarget, setUndoTarget] = useState<{ draft: FoundItemDraft; status: ItemStatus } | null>(null)
  const [toast, setToast] = useState<{ title: string; undoable: boolean } | null>(null)
  const [pending, setPending] = useState(false), [submissionError, setSubmissionError] = useState(''), [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const inFlight = useRef(false), mounted = useRef(true), attempted = useRef(new Map<number, number>())
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  const originalImageIds = useMemo(() => detail?.images.map(image => image.imageId) ?? [], [detail])
  const change = useMemo(() => detail ? statusChange(detail.itemStatus, status) : null, [detail, status])

  const loadItem = useCallback(async () => {
    setLoad(current => ({ ...current, loading: true, error: undefined, notFound: false }))
    try {
      const [item, opts] = await Promise.all([memory.loadDetail(itemId), getItemOptions()])
      memory.acceptDetail(item, opts)
      if (!mounted.current) return
      attempted.current.clear()
      const nextDraft = draftFromItem(item)
      const nextImages = imagesFromItem(item)
      setDetail(item); setOptions(opts); setDraft(nextDraft); setStatusValue(item.itemStatus); setImages(nextImages)
      setInitialSnapshot({ draft: nextDraft, status: item.itemStatus, images: nextImages })
      setBackConfirm(false)
      setErrors({}); setRevision(current => current + 1); setLoad({ loading: false })
    } catch (error) {
      if (!mounted.current) return
      onAuthError(error)
      const notFound = error instanceof AuthApiError && error.status === 404
      setLoad({ loading: false, notFound, error: notFound ? '対象の拾得物が見つかりません。検索画面から選び直してください。' : adminErrorMessage(error) })
    }
  }, [itemId, onAuthError, memory])
  useEffect(() => { void loadItem() }, [loadItem])

  function update(patch: Partial<FoundItemDraft>) {
    setNotice('')
    setDraft(current => ({ ...current, ...patch }))
    setErrors(current => {
      const next = { ...current }
      for (const key of Object.keys(patch) as (keyof FoundItemDraft)[]) delete next[key]
      return next
    })
  }
  function setStatus(next: string) {
    setNotice(''); setStatusValue(next as ItemStatus); setErrors(current => ({ ...current, itemStatus: undefined }))
  }
  function changeImages(next: UploadImage[]) {
    setNotice(''); setImages(next); setErrors(current => ({ ...current, images: undefined }))
  }

  /** API-10: 署名URLの失効・読み込み失敗時に既存画像のURLだけを差し替える。 */
  const retryImage = useCallback(async (image: UploadImage) => {
    if (image.src === undefined) return
    const imageId = Number(image.id), last = attempted.current.get(imageId)
    if (!Number.isInteger(imageId) || (last !== undefined && Date.now() - last < REISSUE_COOLDOWN_MS)) return
    attempted.current.set(imageId, Date.now())
    try {
      const url = await reissueImageUrl(imageId)
      if (!mounted.current) return
      setImages(current => current.map(item => item.id === image.id && item.src !== undefined ? { ...item, src: url, retryKey: (item.retryKey ?? 0) + 1 } : item))
    } catch (error) { onAuthError(error) }
  }, [onAuthError])

  function validate(): EditErrors {
    if (!detail || !options) return {}
    return validateEdit({ draft: value, status, current: detail.itemStatus, images, originalImageIds, options })
  }

  const isDirty = useMemo(() => {
    if (!detail || !initialSnapshot) return false
    const draftChanged = JSON.stringify(value) !== JSON.stringify(initialSnapshot.draft)
    const statusChanged = status !== initialSnapshot.status
    const currentImgSig = images.map(img => `${img.id}:${img.file ? 'new' : 'existing'}`).join('|')
    const initialImgSig = initialSnapshot.images.map(img => `${img.id}:${img.file ? 'new' : 'existing'}`).join('|')
    return draftChanged || statusChanged || currentImgSig !== initialImgSig
  }, [detail, initialSnapshot, value, status, images])

  function requestBack(onBack: () => void) {
    if (inFlight.current || pending) return
    if (isDirty) {
      setBackConfirm(true)
      return
    }
    onBack()
  }

  /** 「情報更新」: 検証して問題なければ確認ダイアログを開く。 */
  function requestConfirm(): EditErrors {
    if (inFlight.current) return {}
    const issues = validate()
    setErrors(issues); setSubmissionError(''); setNotice('')
    if (!Object.keys(issues).length) setConfirm(true)
    return issues
  }

  /** 確認ダイアログの「更新する」: 再検証 → API-25 → 成功したらA-03に留まりAPI-23で再取得。 */
  async function commit() {
    if (inFlight.current || !detail || !options) return
    const issues = validate()
    if (Object.keys(issues).length) { setErrors(issues); setConfirm(false); return }
    const { removedImageIds, newFiles } = imageChanges(originalImageIds, images)
    // 復元できるのは項目とステータスだけ。写真を削除・追加した更新は、削除済みの画像を戻せないので対象外。
    // 返却済み・処分済みからの訂正も、返却情報・処分日時がクリアされ戻せないので対象外。
    const statusRestorable = detail.itemStatus === '保管中' || detail.itemStatus === '処分予定'
      ? true : status === detail.itemStatus
    const target = initialSnapshot && removedImageIds.length === 0 && newFiles.length === 0 && statusRestorable
      ? { draft: initialSnapshot.draft, status: detail.itemStatus } : null
    inFlight.current = true; setPending(true); setSubmissionError('')
    let saved = false
    try {
      await replaceFoundItem(itemId, replaceData(value, status, removedImageIds), newFiles)
      memory.markUpdated(itemId)
      saved = true
    } catch (error) {
      if (mounted.current) setSubmissionError(editErrorMessage(error)) // 失敗時はフォーム・写真を保持する
      onAuthError(error)
    } finally {
      inFlight.current = false
      if (mounted.current) setPending(false)
    }
    if (saved && mounted.current) {
      setConfirm(false)
      setNotice('')
      setUndoTarget(target)
      setToast({ title: '拾得物情報を更新しました', undoable: target !== null })
      await loadItem() // loadItem はトーストを閉じない（閉じるとここで開いた直後に消える）
    }
  }

  /** 更新前の項目・ステータスでAPI-25を再実行する。写真は一切触らない（removedImageIds=[]、newImagesなし）。 */
  const undoUpdate = useCallback(async () => {
    if (!undoTarget || inFlight.current) return
    inFlight.current = true; setPending(true)
    try {
      await replaceFoundItem(itemId, replaceData(undoTarget.draft, undoTarget.status, []), [])
      memory.markUpdated(itemId)
    } catch (error) {
      onAuthError(error)
      throw error // Toast側が「元に戻せませんでした」を表示する
    } finally {
      inFlight.current = false
      if (mounted.current) setPending(false)
    }
    if (!mounted.current) return
    setUndoTarget(null); setToast({ title: '更新前の状態に戻しました', undoable: false })
    await loadItem()
  }, [undoTarget, itemId, onAuthError, loadItem, memory])

  return {
    detail, options, load, value, update, status, setStatus, change, images, changeImages, errors, confirm, setConfirm, info, setInfo,
    backConfirm, setBackConfirm, requestBack, pending, submissionError, notice, revision, retryImage, requestConfirm, commit,
    toast, dismissToast: () => setToast(null), undoUpdate, reload: loadItem
  }
}
export type FoundItemEditState = ReturnType<typeof useFoundItemEdit>