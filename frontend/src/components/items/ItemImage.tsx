import { useState } from 'react'
import { Loading } from '../ui/Loading'
import type { ItemPhoto } from './itemModel'
import './Items.css'

export interface ItemImageProps {
  photo: ItemPhoto | null
  state?: 'auto' | 'loading' | 'error' | 'missing'
  onImageError?: () => void
  errorMessage?: string
  /** Changes only when an explicit URL reissue has completed successfully. */
  retryKey?: number
}
function Photo({ photo, onImageError, errorMessage }: { photo: ItemPhoto; onImageError?: () => void; errorMessage: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  return <>
    {state === 'loading' && <Loading message="写真を読み込み中です" />}
    {state === 'error' ? <span role="status">{errorMessage}</span>
      : <img src={photo.src} alt={photo.alt} className={state === 'loading' ? 'lf-item-image__pending' : ''}
        onLoad={() => setState('ready')} onError={() => { setState('error'); onImageError?.() }} />}
  </>
}
export function ItemImage({ photo, state = 'auto', onImageError, errorMessage = '写真を読み込めませんでした', retryKey = 0 }: ItemImageProps) {
  return <div className="lf-item-image">
    {state === 'loading' ? <Loading message="写真を読み込み中です" />
      : state === 'error' ? <span role="status">{errorMessage}</span>
        : !photo || state === 'missing' ? <span>写真はありません</span>
          : <Photo key={`${retryKey}:${photo.src}`} photo={photo} onImageError={onImageError} errorMessage={errorMessage} />}
  </div>
}
