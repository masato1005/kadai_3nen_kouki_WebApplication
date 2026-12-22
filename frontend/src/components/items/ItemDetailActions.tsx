import { AppButton } from '../CustomButton'
import type { ItemContext, ItemView } from './itemModel'

export interface ItemDetailActionsProps {
  item: ItemView
  context?: ItemContext
  bookmarked?: boolean
  loading?: boolean
  allowPrivateQr?: boolean
  onClose?: () => void
  onBookmarkChange?: (itemId: number, next: boolean) => void
  onShowQr?: (itemId: number) => void
  onCandidateRemove?: (itemId: number) => void
}
/** Callbacks only. Availability follows the existing student display model; no API calls. */
export function ItemDetailActions({ item, context = 'search', bookmarked = false, loading = false, allowPrivateQr = false,
  onClose, onBookmarkChange, onShowQr, onCandidateRemove }: ItemDetailActionsProps) {
  if (context === 'adminPreview') return onClose && <AppButton label="閉じる" variant="outline" size="close" disabled={loading} onClick={onClose} />
  if (context === 'candidate') return onCandidateRemove && <AppButton className="lf-item-detail__action" label="候補から削除" variant="dark" size="compact" loading={loading} onClick={() => onCandidateRemove(item.itemId)} />
  return <>
    {onBookmarkChange && (item.displayState === 'PUBLIC_HELD' || bookmarked) && <AppButton
      className="lf-item-detail__action lf-item-detail__action--bookmark"
      label={bookmarked ? 'ブックマークから削除' : 'ブックマークに登録'} variant={bookmarked ? 'dark' : 'studentPrimary'} size="compact" loading={loading}
      onClick={() => onBookmarkChange(item.itemId, !bookmarked)} />}
    {onShowQr && (item.displayState === 'PUBLIC_HELD' || (allowPrivateQr && item.displayState === 'PRIVATE_HELD')) && <AppButton className="lf-item-detail__action lf-item-detail__action--qr" label="本人確認QR" variant="studentPrimary" size="compact" disabled={loading} onClick={() => onShowQr(item.itemId)} />}
  </>
}
