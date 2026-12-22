import { useId, useRef, useState } from 'react'
import { Popover } from '../ui/Popover'
import infoIcon from '../../pages/admin/assets/publication-info.png'
import './SmallItemNotice.css'

const NOTICE_TEXT = '一部の小物は、このシステムに掲載されません'
export const SMALL_ITEM_NOTICE_DETAIL =
  'キーホルダー等の小物は窓口外に展示しておりアプリの掲載対象外です。2号館3階の学生厚生窓口前の展示で直接確認してください。'

export function SmallItemNotice({ className = '' }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef<HTMLButtonElement>(null)
  const iconRef = useRef<HTMLImageElement>(null)
  const popoverId = useId()

  return (
    <div className={`lf-small-item-notice ${className}`.trim()}>
      <span className="lf-small-item-notice__text">{NOTICE_TEXT}</span>
      <button
        ref={anchorRef}
        type="button"
        className="lf-small-item-notice__trigger"
        aria-label="掲載対象外の小物の詳細を表示"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        onClick={() => setOpen((current) => !current)}
      >
        <img ref={iconRef} src={infoIcon} alt="" />
      </button>
      <Popover
        open={open}
        anchorRef={anchorRef}
        positionAnchorRef={iconRef}
        onClose={() => setOpen(false)}
        id={popoverId}
        label="掲載対象外の小物の詳細"
        role="group"
        portal
        align="auto"
        width={340}
        closeWhenAnchorHidden
        className="lf-small-item-notice__popover"
      >
        <p>{SMALL_ITEM_NOTICE_DETAIL}</p>
      </Popover>
    </div>
  )
}
