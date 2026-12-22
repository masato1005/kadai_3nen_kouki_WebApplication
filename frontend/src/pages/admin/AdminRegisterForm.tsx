import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ItemOptions } from '../../api/itemOptions'
import type { FoundItemCreated } from '../../api/foundItemRegister'
import { registrationErrorMessage } from '../../api/foundItemRegister'
import { AppButton } from '../../components/CustomButton'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { CascadingSelect } from '../../components/ui/CascadingSelect'
import { MultiSelect } from '../../components/ui/MultiSelect'
import { Input } from '../../components/ui/Input'
import { FormField } from '../../components/ui/FormField'
import { ErrorMessage } from '../../components/ui/ErrorMessage'
import { Loading } from '../../components/ui/Loading'
import { Modal } from '../../components/ui/Modal'
import { Popover } from '../../components/ui/Popover'
import { FoundTimeField } from './FoundTimeField'
import { RegistrationDialogs } from './RegistrationDialogs'
import { PublicationSwitch } from '../../components/admin/PublicationSwitch'
import { ImageUpload } from '../../components/admin/ImageUpload'
import { registrationData, validateRegistration } from './foundItemRegisterModel'
import { FOUND_IMAGE_ACCEPT, FOUND_IMAGE_LIMIT, FOUND_IMAGE_MAX_BYTES, foundImageSelectionError, foundImagePreviewError } from './foundItemImagePolicy'
import type { CreateFoundItemData, FoundItemDraft } from './foundItemRegisterModel'
import type { suggestFromPhoto } from '../../api/photoSuggestions'
import { useRegistrationState } from './useRegistrationState'
import type { RegistrationState } from './useRegistrationState'
import infoIcon from './assets/publication-info.png'
import './AdminRegisterPage.css'

export interface AdminRegisterFormProps {
  options: ItemOptions | null
  optionsLoading?: boolean
  optionsError?: string
  onRetry: () => void
  onSubmit: (data: CreateFoundItemData, files: readonly File[]) => Promise<FoundItemCreated>
  onSuccess: (created: FoundItemCreated) => void
  analyzePhoto?: typeof suggestFromPhoto
  state?: RegistrationState
}
export function AdminRegisterForm({ options, optionsLoading = false, optionsError, onRetry, onSubmit, onSuccess, state, analyzePhoto }: AdminRegisterFormProps) {
  const localState = useRegistrationState(undefined, analyzePhoto), store = state ?? localState
  const { initializeTime, revision } = store
  useLayoutEffect(() => { initializeTime() }, [initializeTime, revision])
  const { setValue, images, setImages, errors, setErrors, confirm, setConfirm, info, setInfo, pending,
    submissionError, setSubmissionError, created, setCreated, inFlight, generation } = store
  const [photoToConfirm, setPhotoToConfirm] = useState<File | null>(null)
  const photo = store.photo
  const value = photo.value
  const id = useId(), formRef = useRef<HTMLFormElement>(null), infoRef = useRef<HTMLButtonElement>(null)
  const blocked = pending || Boolean(created) || optionsLoading || !options || Boolean(optionsError)
  const opts = options ?? { categories: [], subcategories: [], colors: [], buildings: [], floors: [] }
  const map = (rows: readonly { id: number; name: string }[]) => rows.map(row => ({ value: String(row.id), label: row.name }))
  function update(patch: Partial<FoundItemDraft>) {
    if ('categoryId' in patch) {
      photo.remember({ category: true, subcategory: patch.categoryId === value.categoryId || Boolean(patch.subcategoryIds?.length) })
    }
    if ('colorIds' in patch) photo.remember({ colors: true })
    setValue(current => ({ ...current, ...patch }))
    setErrors(current => {
      const next = { ...current }
      for (const key of Object.keys(patch) as (keyof FoundItemDraft)[]) delete next[key]
      return next
    })
  }
  function clear() { if (!inFlight.current) store.setClearConfirm(true) }
  async function commit() {
    if (inFlight.current || !options || blocked) return
    const issues = validateRegistration(value, images, options)
    if (Object.keys(issues).length) { setErrors(issues); setConfirm(false); return }
    const current = store.begin()
    if (current === null) return
    setSubmissionError('')
    try {
      const result = await onSubmit(registrationData(value), images.flatMap(image => image.file ? [image.file] : []))
      if (current === generation.current) { setConfirm(false); setCreated(result) }
    } catch (error) { if (current === generation.current) setSubmissionError(registrationErrorMessage(error)) }
    finally { store.finish(current) }
  }
  return <PageContainer className="a01-content">
    <PageTitle>拾得物登録</PageTitle>
    <form ref={formRef} className="a01-form" aria-label="拾得物新規登録" aria-busy={pending || optionsLoading} noValidate onSubmit={event => {
      event.preventDefault(); if (blocked || inFlight.current || !options) return
      const issues = validateRegistration(value, images, options); setErrors(issues); setSubmissionError('')
      if (Object.keys(issues).length) { window.setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not([type="file"]), .lf-image-upload__add')?.focus(), 0); return }
      photo.finishReview()
      setConfirm(true)
    }}>
      <div className="a01-form-status">
        {optionsLoading || photo.analyzing
          ? <Loading message={optionsLoading ? '選択肢を読み込み中です' : '写真を解析中…'} />
          : photo.error
            ? <ErrorMessage message={photo.message} />
            : <span role="status" className="lf-loading a01-form-status__message">{photo.message}</span>}
      </div>
      <div className="a01-grid">
        <fieldset className="a01-fields" disabled={blocked}>
          <legend className="visually-hidden">拾得物の登録情報</legend>
          <div className="a01-classification" data-analyzing={photo.analyzing || undefined}>
            <CascadingSelect key={store.revision} presentation="flyout" parentName="categoryId" childName="subcategoryId" id={`${id}-category`} legend="分類" className="a01-category" options={map(opts.categories)}
              childOptions={opts.subcategories.map(row => ({ value: String(row.id), label: row.name, parentValue: String(row.categoryId) }))}
              value={{ parentValue: value.categoryId, childValues: value.subcategoryIds }} maxChildSelections={1} parentPlaceholder="未選択" childPlaceholder="未選択" required
              parentError={value.categoryId ? undefined : errors.categoryId} childError={errors.subcategoryIds} disabled={blocked} onChange={next => update({ categoryId: next.parentValue, subcategoryIds: [...next.childValues] })} />
            <MultiSelect id={`${id}-colors`} label="色" options={map(opts.colors)} maxSelections={3} value={value.colorIds} disabled={blocked}
              error={errors.colorIds} placeholder="未選択" onChange={colorIds => update({ colorIds })} />
          </div>
          <div className="a01-dates">
            <FormField id={`${id}-found-day`} label="拾得日" required error={errors.foundDay}>{field => <div className="a01-date-control" data-empty={!value.foundDay}><Input {...field} type="date" value={value.foundDay} disabled={blocked} onChange={event => update({ foundDay: event.target.value })} /></div>}</FormField>
            <FoundTimeField id={`${id}-found-time`} value={value.foundTimeSlot} disabled={blocked} error={errors.foundTimeSlot}
              onChange={foundTimeSlot => update({ foundTimeSlot })} />
          </div>
          <div className="a01-location">
            <CascadingSelect key={store.revision} presentation="flyout" id={`${id}-location`} legend="拾得場所" className="a01-building"
              parentLabel={<>拾得場所<span className="visually-hidden">（号館）</span></>} parentLabelText="号館" childLabel="階"
              parentName="buildingId" childName="floorId" parentPlaceholder="号館" childPlaceholder="階" required maxChildSelections={1}
              options={map(opts.buildings)} childOptions={opts.floors.map(row => ({ value: String(row.id), label: row.name, parentValue: String(row.buildingId) }))}
              value={{ parentValue: value.buildingId, childValues: value.floorId ? [value.floorId] : [] }} disabled={blocked}
              parentError={errors.buildingId} childError={errors.floorId} onChange={next => update({ buildingId: next.parentValue, floorId: next.childValues[0] ?? '' })} />
            <FormField id={`${id}-place`} label="具体的な場所" error={errors.foundPlace}>{field => <Input {...field} type="text" placeholder="場所" disabled={blocked} value={value.foundPlace}
              onChange={event => update({ foundPlace: event.target.value })} />}</FormField>
          </div>
          <div className="a01-publication">
            <div className="a01-publication__label"><span>公開設定</span><button ref={infoRef} type="button" aria-label="公開設定の説明" aria-expanded={info} aria-controls={`${id}-publication-info`} disabled={blocked} onClick={() => setInfo(current => !current)}><img src={infoIcon} alt="" /></button></div>
            <PublicationSwitch id={`${id}-publication`} checked={value.isPublic} disabled={blocked} aria-label="公開設定" label={null} onChange={event => update({ isPublic: event.target.checked })} />
          </div>
        </fieldset>
        <div className="a01-image-area">
          <ImageUpload key={store.revision} id={`${id}-images`} value={images} required emphasizeSelectedCount layout="carousel" theme="admin" disabled={blocked} loading={pending} error={errors.images}
            accept={FOUND_IMAGE_ACCEPT} maxImages={FOUND_IMAGE_LIMIT} maxFileBytes={FOUND_IMAGE_MAX_BYTES} validateSelection={foundImageSelectionError} previewErrorMessage={foundImagePreviewError}
            onChange={next => { setImages(next); setErrors(current => ({ ...current, images: undefined })) }} />
          <div className="a01-photo-ai">
            <AppButton label="自動で入力する" theme="admin" size="regular" fullWidth
              aria-describedby={`${id}-photo-ai-privacy`}
              disabled={blocked || !images[0]?.file || photo.analyzing} onClick={() => setPhotoToConfirm(images[0]?.file ?? null)} />
            <p className="lf-admin-hint" id={`${id}-photo-ai-privacy`}>※<strong>個人情報が写っている場合</strong>は自動入力ではなく手入力してください</p>
          </div>
        </div>
      </div>
      <div className="a01-operation-feedback">
        {optionsError && <div><ErrorMessage message={optionsError} /><AppButton label="選択肢を再取得" size="login" variant="outline" onClick={onRetry} /></div>}
        {!confirm && <ErrorMessage message={submissionError} />}
      </div>
      <div className="a01-actions"><button type="button" className="a01-clear" disabled={pending} onClick={clear}>条件をクリア</button><AppButton label="登録する" type="submit" theme="admin" size="regular" disabled={blocked} loading={pending} /></div>
    </form>
    <Popover open={info && !blocked} anchorRef={infoRef} onClose={() => setInfo(false)} id={`${id}-publication-info`}
      label="公開設定について" width={417} placement="above" anchorOffset={-26.5} className="a01-publication-popover">
      <p>非公開（OFF）に設定すると、学生側のアプリ検索結果にこの拾得物の画像が表示されなくなります。 貴重品など、窓口での対面確認を行いたい場合に設定してください。</p>
    </Popover>
    <Modal open={photoToConfirm !== null && photoToConfirm === images[0]?.file && !blocked}
      title="写真から自動入力しますか？" theme="admin" className="a01-confirm-dialog a01-photo-confirm-dialog"
      describedBy={`${id}-photo-ai-confirm-copy ${id}-photo-ai-confirm-privacy`}
      onClose={() => setPhotoToConfirm(null)} actions={<>
        <AppButton label="キャンセル" variant="outline" onClick={() => setPhotoToConfirm(null)} />
        <AppButton label="自動入力を開始" theme="admin" onClick={() => {
          setPhotoToConfirm(null)
          if (photoToConfirm && photoToConfirm === images[0]?.file && !blocked) void photo.start()
        }} />
      </>}>
      <p id={`${id}-photo-ai-confirm-copy`} className="a01-confirm-copy">先頭の写真1枚を外部AI（Google Gemini）に送信し、カテゴリ・サブカテゴリ・色の候補を入力します。</p>
      <p id={`${id}-photo-ai-confirm-privacy`} className="a01-photo-confirm-privacy">※氏名・学籍番号・学生証などの<strong>個人情報が写っている場合</strong>は、キャンセルして手入力してください。</p>
    </Modal>
    <RegistrationDialogs store={store} onCommit={() => void commit()} onComplete={onSuccess} />
  </PageContainer>
}
