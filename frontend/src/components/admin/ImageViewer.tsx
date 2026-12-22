import { useState } from 'react'
import { ItemImage } from '../items/ItemImage'
import type { ItemImageProps } from '../items/ItemImage'
import type { ItemPhoto } from '../items/itemModel'
import chevron from './assets/image-chevron.png'
import './AdminControls.css'

export interface ViewerImage extends ItemPhoto { id: string; retryKey?: number }
export interface ImageViewerProps {
  images: readonly ViewerImage[]
  index?: number
  defaultIndex?: number
  onIndexChange?: (index: number) => void
  state?: ItemImageProps['state']
  onImageError?: (image: ViewerImage) => void
  errorMessage?: string
  disabled?: boolean
  label?: string
}
export function ImageViewer({ images, index, defaultIndex = 0, onIndexChange, state, onImageError, errorMessage, disabled,
  label = '拾得物の画像' }: ImageViewerProps) {
  const [internal, setInternal] = useState(defaultIndex)
  const current = Math.max(0, Math.min(images.length - 1, Math.trunc(index ?? internal) || 0))
  const photo = images[current]
  const move = (next: number) => {
    if (disabled || next < 0 || next >= images.length || current === next) return
    if (index === undefined) setInternal(next)
    onIndexChange?.(next)
  }
  return <div className="lf-image-viewer" role="group" aria-label={label}>
    <ItemImage photo={photo ?? null} state={state} retryKey={photo?.retryKey} errorMessage={errorMessage} onImageError={() => { if (photo) onImageError?.(photo) }} />
    {images.length > 1 && <>
      <div className="lf-image-viewer__navigation">
        <button type="button" aria-label="前の画像" disabled={disabled || current === 0} onClick={() => move(current - 1)}><img src={chevron} alt="" /></button>
        <span role="status" aria-atomic="true">{current + 1} / {images.length}</span>
        <button type="button" aria-label="次の画像" disabled={disabled || current === images.length - 1} onClick={() => move(current + 1)}><img src={chevron} alt="" /></button>
      </div>
      <div className="lf-image-viewer__dots" aria-label="表示する画像">
        {images.map((image, position) => <button type="button" key={image.id} aria-label={`${position + 1}枚目を表示`}
          aria-pressed={position === current} disabled={disabled} onClick={() => move(position)}><span /></button>)}
      </div>
    </>}
  </div>
}
