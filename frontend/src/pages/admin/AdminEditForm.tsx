import { useId, useRef } from 'react'
import { AppButton } from '../../components/CustomButton'
import { PublicationSwitch } from '../../components/admin/PublicationSwitch'
import { ImageUpload } from '../../components/admin/ImageUpload'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { CascadingSelect } from '../../components/ui/CascadingSelect'
import { MultiSelect } from '../../components/ui/MultiSelect'
import { Input } from '../../components/ui/Input'
import { FormField } from '../../components/ui/FormField'
import { ErrorMessage } from '../../components/ui/ErrorMessage'
import { Loading } from '../../components/ui/Loading'
import { RequiredBadge } from '../../components/ui/RequiredBadge'
import { Popover } from '../../components/ui/Popover'
import { Toast, ToastRegion } from '../../components/ui/Toast'
import { FoundTimeField } from './FoundTimeField'
import { DiscardBackDialog, EditDialogs } from './EditDialogs'
import { FOUND_IMAGE_ACCEPT, FOUND_IMAGE_LIMIT, FOUND_IMAGE_MAX_BYTES, foundImagePreviewError, foundImageSelectionError } from './foundItemImagePolicy'
import { formatDay, statusOptions } from './foundItemEditModel'
import type { FoundItemEditState } from './useFoundItemEdit'
import infoIcon from './assets/publication-info.png'
import chevronLeftIcon from './assets/chevron_left.svg'

const heading = (onBack: () => void) => <div className="a03-heading">
  <button type="button" className="a03-back-btn" aria-label="戻る" onClick={onBack}>
    <img src={chevronLeftIcon} alt="" className="a03-back-btn__icon" />
  </button>
  <PageTitle>拾得物情報管理</PageTitle>
</div>

export function AdminEditForm({ store, onBack, onReturn }: { store: FoundItemEditState; onBack: () => void; onReturn: () => void }) {
  const {
    detail, options, load, value, update, status, setStatus, change, images, changeImages, errors, setConfirm, confirm, info, setInfo,
    backConfirm, setBackConfirm, requestBack, pending, submissionError, revision, retryImage, requestConfirm, commit,
    toast, dismissToast, undoUpdate, reload
  } = store
  const id = useId(), formRef = useRef<HTMLFormElement>(null), infoRef = useRef<HTMLButtonElement>(null)
  const blocked = pending || load.loading

  if (!detail || !options) return <PageContainer className="a01-content a03-content">
    {heading(() => requestBack(onBack))}
    {load.loading
      ? <Loading message="拾得物情報を読み込み中です" />
      : <div className="a01-operation-feedback"><ErrorMessage message={load.error} />
        {!load.notFound && <AppButton label="再取得" size="login" variant="outline" onClick={() => void reload()} />}</div>}
    <DiscardBackDialog open={backConfirm && !blocked} busy={pending} onCancel={() => setBackConfirm(false)}
      onConfirm={() => { setBackConfirm(false); onBack() }} />
  </PageContainer>

  const map = (rows: readonly { id: number; name: string }[]) => rows.map(row => ({ value: String(row.id), label: row.name }))
  const returnInfo = detail.returnInfo
  const canReturn = detail.itemStatus === '保管中' || detail.itemStatus === '処分予定'

  return <PageContainer className="a01-content a03-content">
    {heading(() => requestBack(onBack))}
    <form ref={formRef} className="a01-form" aria-label="拾得物情報の編集" aria-busy={blocked} noValidate onSubmit={event => {
      event.preventDefault(); if (blocked) return
      const issues = requestConfirm()
      if (Object.keys(issues).length) window.setTimeout(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not([type="file"]), .lf-image-upload__add')?.focus(), 0)
    }}>
      <div className="a01-grid">
        <fieldset className="a01-fields" disabled={blocked}>
          <legend className="visually-hidden">拾得物の編集内容</legend>
          <div className="a03-summary">
            <div className="a03-itemno"><span className="a03-itemno__label">忘れ物No.</span><strong className="a03-itemno__value">No.{detail.itemNo}</strong></div>
            <dl className="a03-meta">
              <div><dt>受付年度</dt><dd>{detail.academicYear}年度</dd></div>
              <div><dt>受付日</dt><dd>{formatDay(detail.createdDay)}</dd></div>
              <div><dt>返却先学生氏名</dt><dd>{returnInfo ? `${returnInfo.receiverStudentId} ${returnInfo.receiverStudentName}` : 'ー'}</dd></div>
              <div><dt>返却手続担当者氏名</dt><dd>{returnInfo ? returnInfo.handler : 'ー'}</dd></div>
            </dl>
          </div>
          <div className="a03-status">
            <label className="a03-status__label" htmlFor={`${id}-status`}>ステータス<RequiredBadge /></label>
            <select id={`${id}-status`} name="itemStatus" className="a03-select" value={status} disabled={blocked}
              aria-invalid={Boolean(errors.itemStatus) || undefined} aria-describedby={errors.itemStatus ? `${id}-status-error` : undefined}
              onChange={event => setStatus(event.target.value)}>
              {statusOptions(detail.itemStatus).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
            <ErrorMessage id={`${id}-status-error`} message={errors.itemStatus} />
          </div>
          <div className="a01-classification">
            <CascadingSelect key={revision} presentation="flyout" parentName="categoryId" childName="subcategoryId" id={`${id}-category`} legend="分類" className="a01-category" options={map(options.categories)}
              childOptions={options.subcategories.map(row => ({ value: String(row.id), label: row.name, parentValue: String(row.categoryId) }))}
              value={{ parentValue: value.categoryId, childValues: value.subcategoryIds }} maxChildSelections={1} parentPlaceholder="未選択" childPlaceholder="未選択" required
              parentError={errors.categoryId} childError={errors.subcategoryIds} disabled={blocked} onChange={next => update({ categoryId: next.parentValue, subcategoryIds: [...next.childValues] })} />
            <MultiSelect id={`${id}-colors`} label="色" options={map(options.colors)} maxSelections={3} value={value.colorIds} disabled={blocked}
              error={errors.colorIds} placeholder="未選択" onChange={colorIds => update({ colorIds })} />
          </div>
          <div className="a01-dates">
            <FormField id={`${id}-found-day`} label="拾得日" required error={errors.foundDay}>{field => <div className="a01-date-control" data-empty={!value.foundDay}><Input {...field} type="date" value={value.foundDay} disabled={blocked} onChange={event => update({ foundDay: event.target.value })} /></div>}</FormField>
            <FoundTimeField id={`${id}-found-time`} value={value.foundTimeSlot} disabled={blocked} error={errors.foundTimeSlot}
              onChange={foundTimeSlot => update({ foundTimeSlot })} />
          </div>
          <div className="a01-location">
            <CascadingSelect key={revision} presentation="flyout" id={`${id}-location`} legend="拾得場所" className="a01-building"
              parentLabel={<>拾得場所<span className="visually-hidden">（号館）</span></>} parentLabelText="号館" childLabel="階"
              parentName="buildingId" childName="floorId" parentPlaceholder="号館" childPlaceholder="階" required maxChildSelections={1}
              options={map(options.buildings)} childOptions={options.floors.map(row => ({ value: String(row.id), label: row.name, parentValue: String(row.buildingId) }))}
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
        <ImageUpload key={revision} id={`${id}-images`} label="写真" value={images} required layout="carousel" theme="admin" disabled={blocked} loading={pending} error={errors.images}
          accept={FOUND_IMAGE_ACCEPT} maxImages={FOUND_IMAGE_LIMIT} maxFileBytes={FOUND_IMAGE_MAX_BYTES} validateSelection={foundImageSelectionError} previewErrorMessage={foundImagePreviewError}
          onImageError={image => void retryImage(image)} onChange={changeImages} />
      </div>
      <div className="a01-operation-feedback">
        {load.error && <div><ErrorMessage message={load.error} /><AppButton label="最新情報を再取得（入力内容は破棄されます）" size="login" variant="outline" onClick={() => void reload()} /></div>}
        {!confirm && <ErrorMessage message={submissionError} />}
        {!canReturn && <p className="a03-hint">「{detail.itemStatus}」の拾得物は返却手続きに進めません。</p>}
      </div>
      <div className="a01-actions">
        <AppButton label="情報更新" type="submit" size="regular" variant="outline" disabled={blocked} />
        <AppButton label="返却手続き" type="button" theme="admin" size="regular" disabled={blocked || !canReturn} onClick={onReturn} />
      </div>
    </form>
    <Popover open={info && !blocked} anchorRef={infoRef} onClose={() => setInfo(false)} id={`${id}-publication-info`}
      label="公開設定について" width={417} placement="above" anchorOffset={-26.5} className="a01-publication-popover">
      <p>非公開（OFF）に設定すると、学生側のアプリ検索結果にこの拾得物の画像が表示されなくなります。 貴重品など、窓口での対面確認を行いたい場合に設定してください。</p>
    </Popover>
    <EditDialogs open={confirm} change={change} pending={pending} error={submissionError} onCancel={() => setConfirm(false)} onConfirm={() => void commit()} />
    <DiscardBackDialog open={backConfirm && !blocked} busy={pending} onCancel={() => setBackConfirm(false)}
      onConfirm={() => { setBackConfirm(false); onBack() }} />
{toast && <ToastRegion className="a01-registration-notice">
  <Toast key={toast.title} className="a03-toast" title={toast.title} tone="success" theme="admin" duration={5000}
    onDismiss={dismissToast} onUndo={toast.undoable ? undoUpdate : undefined} />
</ToastRegion>}
  </PageContainer>
}