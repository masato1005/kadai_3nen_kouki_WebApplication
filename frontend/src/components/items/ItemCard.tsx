import { useEffect, useRef, useState } from 'react'
import type { ItemContext, ItemView } from './itemModel'
import { ItemImage } from './ItemImage'
import { ItemUnavailableImage } from './ItemUnavailableImage'
import type { ItemImageProps } from './ItemImage'
import { Loading } from '../ui/Loading'
import { Toast, ToastRegion } from '../ui/Toast'
import bookmarkOutline from './assets/bookmark-outline.png'
import bookmarkFilled from './assets/bookmark-filled.png'
import bookmarkBackground from './assets/bookmark-background.svg'
import closeBackground from './assets/candidate-close-background.svg'
import closeIcon from './assets/candidate-close.svg'
import { ColorSwatch } from './ColorSwatch'
import './Items.css'

export interface ItemCardProps {
  item: ItemView
  context?: ItemContext
  bookmarked?: boolean
  onOpen?: (itemId: number) => void
  onBookmarkChange?: (itemId: number, next: boolean) => void | Promise<void>
  onCandidateRemove?: (itemId: number) => void | Promise<void>
  disabled?: boolean
  loading?: boolean
  imageState?: ItemImageProps['state']
  imageRetryKey?: ItemImageProps['retryKey']
  onImageError?: () => void
  className?: string
  /** Opt-in density. Layout/column count remains the caller's responsibility. */
  density?: 'default' | 'compact'
}
export function ItemCard({ item, context = 'search', bookmarked = false, onOpen, onBookmarkChange,
  onCandidateRemove, disabled = false, loading = false, imageState, imageRetryKey, onImageError, className = '', density = 'default' }: ItemCardProps) {
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const [noticeDismissed, setNoticeDismissed] = useState(false)
  const inFlight = useRef(false), mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const blocked = disabled || loading || pending
  const isPublic = item.displayState === 'PUBLIC_HELD'
  const candidate = context === 'candidate'
  const canBookmark = context !== 'adminPreview' && !candidate && onBookmarkChange && (isPublic || bookmarked)
  const run = async (operation: () => void | Promise<void>) => {
    if (blocked || inFlight.current) return
    inFlight.current = true; setPending(true); setFailed(false); setNoticeDismissed(false)
    try { await operation() } catch { if (mounted.current) setFailed(true) } finally { inFlight.current = false; if (mounted.current) setPending(false) }
  }
  return <article className={`lf-item-card ${candidate ? 'lf-item-card--candidate' : ''} ${!isPublic ? 'lf-item-card--restricted' : ''} ${density === 'compact' ? 'lf-item-card--compact' : ''} ${className}`.trim()} data-display-state={item.displayState} aria-busy={loading || pending || undefined}>
    {isPublic ? <ItemImage photo={item.photo} state={imageState} retryKey={imageRetryKey} onImageError={onImageError} />
      : <ItemUnavailableImage state={item.displayState} size="card" className="lf-item-image" />}
    <button type="button" className="lf-item-card__open" disabled={blocked || !onOpen}
      aria-label={`No.${item.itemNo}${isPublic ? ` ${item.category}${item.subcategory ? ` / ${item.subcategory}` : ''}` : ''}の詳細を表示`} aria-haspopup="dialog" onClick={() => onOpen?.(item.itemId)}>
      <span className="lf-item-card__content">
        <span className="lf-item-card__number"><span className="lf-item-card__number-text">No.{item.itemNo}</span></span>
        {isPublic && <>
          <span className="lf-item-card__classification">{item.category}{item.subcategory ? ` / ${item.subcategory}` : ''}</span>
          <span className="lf-item-card__colors">{item.colors.map(color => <span key={color}><ColorSwatch name={color} />{color}</span>)}</span>
        </>}
      </span>
    </button>
    {canBookmark && <button type="button" className="lf-item-card__bookmark" disabled={blocked} aria-pressed={bookmarked}
      aria-label={`No.${item.itemNo}をブックマーク${bookmarked ? 'から削除' : 'に登録'}`}
      onClick={() => { void run(() => onBookmarkChange(item.itemId, !bookmarked)) }}>
      <span className="lf-item-card__bookmark-art"><img className="lf-item-card__bookmark-bg" src={bookmarkBackground} alt="" />
      <img className="lf-item-card__bookmark-icon" src={bookmarked ? bookmarkFilled : bookmarkOutline} alt="" /></span>
    </button>}
    {candidate && onCandidateRemove && <button type="button" className="lf-item-card__remove" aria-label={`No.${item.itemNo}を遺失物候補から削除`} disabled={blocked}
      onClick={() => { void run(() => onCandidateRemove(item.itemId)) }}>
      <img src={closeBackground} alt="" /><img src={closeIcon} alt="" />
    </button>}
    {(pending || failed) && <ToastRegion placement="bottom-right" aria-label={`No.${item.itemNo}の操作通知`}>
      {!noticeDismissed && pending && <Toast key="pending" theme="student" className="lf-toast--student-feedback" title="操作を処理中です"
        message={<Loading message="しばらくお待ちください" />} onDismiss={() => setNoticeDismissed(true)} />}
      {failed && <Toast key="failed" title="操作を完了できませんでした" tone="error"
        message="もう一度お試しください。" onDismiss={() => setFailed(false)} />}
    </ToastRegion>}
  </article>
}
