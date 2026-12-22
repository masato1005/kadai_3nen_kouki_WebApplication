import { useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AppButton } from '../CustomButton'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Modal } from '../ui/Modal'
import { Popover } from '../ui/Popover'
import { ErrorMessage } from '../ui/ErrorMessage'
import { Loading } from '../ui/Loading'
import { RequiredBadge } from '../ui/RequiredBadge'
import { ImageViewer } from './ImageViewer'
import { imageSelectionError } from './adminUiState'
import { createObjectUrlSource } from './objectUrlSource'
import { createUploadCollectionSource } from './uploadCollectionSource'
import addIcon from './assets/image-add.svg'
import removeIcon from './assets/image-remove.svg'
import cameraIcon from './assets/photo-camera.png'
import libraryIcon from './assets/photo-library.png'
import './AdminControls.css'
import './ImageUploadExtras.css'

export type UploadImage = { id: string; alt?: string; /** 画像URLを再発行して再読み込みさせるための世代番号 */ retryKey?: number } & ({ file: File; src?: never } | { src: string; file?: never })
export interface ImageUploadProps {
  value: readonly UploadImage[]
  onChange: (images: UploadImage[]) => void
  id?: string
  name?: string
  label?: string
  required?: boolean
  disabled?: boolean
  loading?: boolean
  error?: string
  multiple?: boolean
  maxImages?: number
  emphasizeSelectedCount?: boolean
  accept?: string
  maxFileBytes?: number
  /** Opt-in policy supplied by the consuming screen; default shared behavior is unchanged. */
  validateSelection?: (files: readonly File[], currentCount: number) => string | undefined
  previewErrorMessage?: (file: File) => string | undefined
  /** Opt-in: 画像の読み込み失敗を通知する（署名URL失効時の再発行用）。carouselレイアウトで有効。 */
  onImageError?: (image: UploadImage) => void
  capture?: 'user' | 'environment'
  /** Opt-in source chooser; existing direct-picker behavior remains the default. */
  chooseSource?: boolean
  layout?: 'grid' | 'carousel'
  sourcePresentation?: 'dialog' | 'actionSheet' | 'popover'
  theme?: 'student' | 'admin'
}

export function UploadImagePreview({ image, position, previewErrorMessage }: { image: UploadImage; position: number; previewErrorMessage?: (file: File) => string | undefined }) {
  const file = image.file
  const source = useMemo(() => createObjectUrlSource(file), [file])
  const local = useSyncExternalStore(source.subscribe, source.getSnapshot, () => undefined)
  const src = file ? local : image.src
  return <ImageViewer label={`${position + 1}枚目の画像プレビュー`} state={src ? 'auto' : 'loading'} errorMessage={file ? previewErrorMessage?.(file) : undefined}
    images={src ? [{ id: image.id, src, alt: image.alt ?? `${position + 1}枚目の選択画像` }] : []} />
}

function UploadCarousel({ images, index, onIndexChange, disabled, previewErrorMessage, onImageError }: {
  images: readonly UploadImage[]; index: number; onIndexChange: (index: number) => void; disabled: boolean; previewErrorMessage?: (file: File) => string | undefined
  onImageError?: (image: UploadImage) => void
}) {
  const source = useMemo(() => createUploadCollectionSource(images), [images])
  const photos = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot)
  const viewerImages = useMemo(() => photos.map(photo => {
    const retryKey = images.find(image => image.id === photo.id)?.retryKey
    return retryKey ? { ...photo, retryKey } : photo
  }), [photos, images])
  return <ImageViewer label="選択画像のプレビュー" images={viewerImages} index={index} onIndexChange={onIndexChange}
    disabled={disabled} state={photos[index]?.src ? 'auto' : 'loading'} errorMessage={images[index]?.file ? previewErrorMessage?.(images[index].file) : undefined}
    onImageError={viewer => { const image = images.find(item => item.id === viewer.id); if (image) onImageError?.(image) }} />
}

export function ImageUpload({ value, onChange, id, name, label = '写真追加', required, disabled = false, loading = false,
  error, multiple = true, maxImages, emphasizeSelectedCount = false, accept = 'image/*', maxFileBytes, validateSelection, previewErrorMessage, onImageError, capture, chooseSource = false, theme,
  layout = 'grid', sourcePresentation = 'dialog' }: ImageUploadProps) {
  const generatedId = useId(), controlId = id ?? `images-${generatedId}`
  const album = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null), sequence = useRef(0), replaceId = useRef<string | null>(null)
  const [localError, setLocalError] = useState<string>(), [activeId, setActiveId] = useState<string>()
  const [sourceOpen, setSourceOpen] = useState(false), [removeId, setRemoveId] = useState<string | null>(null)
  const [sourceAnchor, setSourceAnchor] = useState<HTMLElement | null>(null)
  const [sourceKind, setSourceKind] = useState<'add' | 'area' | 'replace'>('add')
  const sourceAnchorRef = useMemo(() => ({ current: sourceAnchor }), [sourceAnchor])
  const sourceFocus = useRef<HTMLButtonElement>(null)
  const popover = sourcePresentation === 'popover'
  const blocked = disabled || loading, sheet = sourcePresentation === 'actionSheet'
  const full = maxImages !== undefined && value.length >= Math.max(0, Math.floor(maxImages))
  const activeIndex = Math.max(0, value.findIndex(image => image.id === activeId)), current = value[activeIndex]
  const openPicker = (takePhoto = false) => {
    if (blocked) return
    const input = takePhoto ? camera.current : album.current
    if (!input) return
    input.multiple = !takePhoto && replaceId.current === null && multiple
    setSourceOpen(false)
    // Stay in the trusted click handler: Safari may reject an asynchronously opened picker.
    input.click()
  }
  const pick = (imageId: string | null, anchor: HTMLElement, kind: 'add' | 'area' | 'replace' = 'replace') => {
    if (blocked || (imageId === null && full)) return
    replaceId.current = imageId
    if (chooseSource) { setSourceKind(kind); setSourceAnchor(anchor); setSourceOpen(current => popover && anchor === sourceAnchor ? !current : true) }
    else openPicker(Boolean(capture))
  }
  function receive(files: File[]) {
    if (blocked || !files.length) return
    const target = replaceId.current, replacing = target !== null && value.some(image => image.id === target)
    if (target !== null && !replacing) { setLocalError('差し替え対象が変更されました。もう一度選択してください。'); return }
    const selection = replacing ? files.slice(0, 1) : multiple ? files : files.slice(0, 1)
    const count = value.length - (replacing ? 1 : 0)
    const invalid = validateSelection ? validateSelection(selection, count) : imageSelectionError(selection, count, { maxImages, maxFileBytes, accept })
    setLocalError(invalid)
    if (invalid) return
    if (replacing) { onChange(value.map(image => image.id === target ? { id: image.id, file: selection[0], alt: image.alt } : image)); setActiveId(target) }
    else {
      const added = selection.map(file => ({ id: `${controlId}-${++sequence.current}`, file }))
      onChange([...value, ...added]); setActiveId(added[0]?.id)
    }
  }
  const sourceChoices = <div className="lf-image-source-sheet__choices">
        <button ref={sourceFocus} type="button" onClick={() => openPicker(true)}><img src={cameraIcon} alt="" />カメラを起動する</button>
        <button type="button" onClick={() => openPicker()}><img src={libraryIcon} alt="" />アルバムから画像を選択</button>
      </div>
  const message = localError || error
  return <section className={`lf-image-upload lf-image-upload--${layout} ${theme ? 'ui-theme' : ''}`} data-ui-theme={theme} aria-labelledby={`${controlId}-label`} aria-busy={loading || undefined}>
    <h3 id={`${controlId}-label`} className="lf-admin-label">{label}{required && <RequiredBadge />}</h3>
    {(chooseSource || capture ? [false, true] : [false]).map(takePhoto => <input key={String(takePhoto)} ref={takePhoto ? camera : album} id={takePhoto ? `${controlId}-camera` : controlId}
      name={takePhoto ? undefined : name} className="visually-hidden" tabIndex={-1} aria-label={takePhoto ? `${label}のカメラ撮影` : `${label}のファイル選択`}
      type="file" accept={accept} multiple={!takePhoto && multiple} capture={takePhoto ? capture ?? 'environment' : undefined} disabled={blocked}
      aria-invalid={Boolean(message)} aria-describedby={message ? `${controlId}-error` : undefined}
      onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ''; receive(files) }} />)}
    <div className="lf-image-upload__grid">
      {layout === 'carousel' && current ? <div className="lf-image-upload__item">
        <UploadCarousel images={value} index={activeIndex} onIndexChange={index => setActiveId(value[index]?.id)} disabled={blocked} previewErrorMessage={previewErrorMessage} onImageError={onImageError} />
        {value.length === 1 && <span className="lf-admin-hint" role="status">1 / 1</span>}
        <button type="button" className="lf-image-upload__remove" aria-label={`${activeIndex + 1}枚目の画像を削除`} disabled={blocked} onClick={() => setRemoveId(current.id)}><img src={removeIcon} alt="" /></button>
        <AppButton className="lf-image-action" label={`${activeIndex + 1}枚目を差し替え`} size="login" variant="outline" disabled={blocked} onClick={event => pick(current.id, event.currentTarget)} />
      </div> : layout === 'grid' && value.map((image, position) => <div key={image.id} className="lf-image-upload__item">
        <UploadImagePreview image={image} position={position} previewErrorMessage={previewErrorMessage} />
        <button type="button" className="lf-image-upload__remove" aria-label={`${position + 1}枚目の画像を削除`} disabled={blocked} onClick={() => setRemoveId(image.id)}><img src={removeIcon} alt="" /></button>
        <AppButton className="lf-image-action" label={`${position + 1}枚目を差し替え`} size="login" variant="outline" disabled={blocked} onClick={event => pick(image.id, event.currentTarget)} />
      </div>)}
      {!full && (layout !== 'carousel' || !value.length) && <button type="button" className="lf-image-upload__add" disabled={blocked} aria-label="画像エリアから追加" aria-expanded={popover && chooseSource ? sourceOpen && sourceKind === 'area' : undefined} aria-controls={popover ? `${controlId}-source` : undefined} onClick={event => pick(null, event.currentTarget, 'area')}>
        <img src={addIcon} alt="" /><span>画像エリアをタップ、または「画像を追加する」ボタンをタップ</span>
      </button>}
    </div>
    <AppButton className="lf-image-action" label="画像を追加する" size="login" variant="outline" disabled={blocked || full}
      aria-expanded={popover && chooseSource ? sourceOpen && sourceKind === 'add' : undefined} aria-controls={popover ? `${controlId}-source` : undefined} onClick={event => pick(null, event.currentTarget, 'add')} />
    <p className="lf-admin-hint">
      {emphasizeSelectedCount ? <strong>{value.length}枚</strong> : `${value.length}枚`}選択中
      {maxImages !== undefined ? `（最大${maxImages}枚）` : ''}
      {required ? '・写真が1枚以上必要です' : ''}
    </p>
    {loading && <Loading message="画像を処理中です" />}
    <ErrorMessage id={`${controlId}-error`} message={message} />
    {chooseSource && <><Popover open={sourceOpen && popover && !blocked} anchorRef={sourceAnchorRef} onClose={() => setSourceOpen(false)} id={`${controlId}-source`}
      label="写真の追加方法" width={300} closeWhenAnchorHidden initialFocusRef={sourceFocus} className="lf-image-source-popover">
      {sourceChoices}
    </Popover>
    <Modal open={sourceOpen && !popover && !blocked} title="写真の追加方法" theme={theme} onClose={() => setSourceOpen(false)} className={sheet ? 'lf-image-source-sheet' : undefined}
      actions={sheet ? undefined : <><AppButton label="カメラ起動" theme={theme} size="compact" disabled={blocked} onClick={() => openPicker(true)} />
        <AppButton label="アルバムから追加" theme={theme} size="compact" variant="outline" disabled={blocked} onClick={() => openPicker()} /></>}>
      {sheet ? <>{sourceChoices}<span className="visually-hidden">キャンセルするには外側を押すか、Escapeキーを押してください。</span></> : <p>撮影または端末内の画像から追加できます。カメラの利用方法は端末・ブラウザによって異なります。</p>}
    </Modal></>}
    <ConfirmDialog open={removeId !== null} title="画像を削除しますか？" message="選択した画像を入力内容から削除します。" confirmLabel="削除する"
      theme={theme} disabled={blocked} onCancel={() => setRemoveId(null)} onConfirm={() => {
        if (blocked) return
        const deletedIndex = value.findIndex(image => image.id === removeId), remaining = value.filter(image => image.id !== removeId)
        if (current?.id === removeId) setActiveId(remaining[Math.min(deletedIndex, remaining.length - 1)]?.id)
        onChange(remaining); setRemoveId(null); setLocalError(undefined)
      }} />
  </section>
}
