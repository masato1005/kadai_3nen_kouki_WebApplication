import { Modal } from '../ui/Modal'
import { ItemDetail } from './ItemDetail'
import type { ItemDetailProps } from './ItemDetail'
import { itemDetailPresentation } from './itemDetailPresentation'
import closeIcon from './assets/detail-close.svg'

export interface ItemDetailModalProps extends ItemDetailProps {
  open: boolean
  onClose: () => void
  busy?: boolean
  theme?: 'student' | 'admin'
}
export function ItemDetailModal({ open, onClose, busy, theme, ...detail }: ItemDetailModalProps) {
  return <Modal open={open} title="落とし物の詳細" onClose={onClose} busy={busy} theme={theme} width="wide" closeIcon={<img src={closeIcon} alt="" />} className={`lf-item-detail-modal ${itemDetailPresentation(detail.item, detail.context, detail.bookmarked)}`}>
    {/* Closed modals do not retain images or initiate hidden image requests. */}
    {open && <ItemDetail {...detail} />}
  </Modal>
}
