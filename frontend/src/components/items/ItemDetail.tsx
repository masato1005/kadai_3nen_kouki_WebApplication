import { useId } from 'react'
import type { ReactNode } from 'react'
import { ItemImage } from './ItemImage'
import { ItemUnavailableImage } from './ItemUnavailableImage'
import type { ItemImageProps } from './ItemImage'
import type { ItemView, ItemContext } from './itemModel'
import { ColorSwatch } from './ColorSwatch'
import { itemDetailPresentation } from './itemDetailPresentation'
import './Items.css'

export interface ItemDetailProps {
  item: ItemView
  context?: ItemContext
  actions?: ReactNode
  guidance?: ReactNode
  imageState?: ItemImageProps['state']
  onImageError?: () => void
  bookmarked?: boolean
  imageContent?: ReactNode
}
/** Only the current display branch is constructed. Restricted content uses local artwork only. */
export function ItemDetail({ item, context = 'search', actions, guidance, imageState, onImageError, bookmarked, imageContent }: ItemDetailProps) {
  const headingId = useId()
  const isPublic = item.displayState === 'PUBLIC_HELD'
  return <section className={`lf-item-detail ${itemDetailPresentation(item, context, bookmarked)}`} aria-labelledby={headingId}>
    {isPublic ? imageContent ?? <ItemImage photo={item.photo} state={imageState} onImageError={onImageError} />
      : <ItemUnavailableImage state={item.displayState} className="lf-item-detail__restricted" />}
    <div className="lf-item-detail__content">
      <div className="lf-item-detail__information"><div className="lf-item-detail__identity"><h3 id={headingId}><span className="lf-item-detail__glyph">No.{item.itemNo}</span></h3><span><span className="lf-item-detail__glyph">{item.academicYear}年度</span></span></div></div>
      {isPublic ? <>
        <h4 className="lf-item-detail__classification"><span className="lf-item-detail__glyph">{item.category}{item.subcategory ? ` / ${item.subcategory}` : ''}</span></h4>
        <div className="lf-item-detail__colors">{item.colors.map(color => <span key={color}><ColorSwatch name={color} /><span className="lf-item-detail__glyph">{color}</span></span>)}</div>
        {guidance != null ? <div className="lf-item-detail__guidance">{guidance}</div> : <PublicPickupGuidance />}
      </> : guidance != null ? <div className="lf-item-detail__guidance">{guidance}</div> : <div className="lf-item-detail__guidance">
        <h4><span className="lf-item-detail__glyph">{item.displayState === 'NOT_HELD' ? '取り扱いは終了しました' : '「自分のかも」と思ったら'}</span></h4>
        <p><span className="lf-item-detail__glyph">{item.displayState === 'NOT_HELD'
          ? '規定の保管期間経過または持ち主への返却に伴い、この落し物の取扱い・保管は終了いたしました。あらかじめご了承ください。'
          : '貴重品・個人情報保護のため画像を非表示にしています。お心当たりのある方は、2号館3階の学生厚生窓口にて直接ご確認ください。窓口で落し物Noをお伝えいただき、事前に本人確認QRコードをご用意いただくと受取がスムーズになります。'}</span></p>
      </div>}
      {actions && <div className="lf-item-detail__actions">{actions}</div>}
    </div>
  </section>
}

/** Shared static instructions only: no item data, images, or API effects. */
export function PublicPickupGuidance() {
  return <div className="lf-item-detail__guidance lf-pickup-guidance"><><h4><span className="lf-item-detail__glyph">「自分のかも」と思ったら</span></h4><p className="lf-pickup-guidance__text"><span className="lf-item-detail__glyph">受け取りは2号館3階の学生厚生窓口へお越しください。窓口で落し物Noをお伝えください。事前に拾得物をブックマークし、下部ボタンまたはマイページから本人確認QRコードをご用意いただくと受取がスムーズになります。</span></p></></div>
}
