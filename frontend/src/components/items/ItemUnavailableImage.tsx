import type { RestrictedItemView } from './itemModel'
import restrictedIcon from './assets/restricted.svg'
import endedIcon from './assets/not-held.svg'
import cardRestrictedIcon from './assets/card-restricted.svg'
import cardEndedIcon from './assets/card-not-held.svg'
import './Items.css'

export interface ItemUnavailableImageProps {
  state: RestrictedItemView['displayState']
  size?: 'card' | 'detail'
  className?: string
}
/** Static artwork only: this component cannot receive a real photo or private item fields. */
export function ItemUnavailableImage({ state, size = 'detail', className = '' }: ItemUnavailableImageProps) {
  return <div className={`lf-item-unavailable lf-item-unavailable--${size} ${className}`.trim()} aria-hidden={size === 'detail' || undefined}>
    <span className="lf-item-unavailable__art"><span className="lf-item-unavailable__icon"><img src={size === 'card' ? (state === 'NOT_HELD' ? cardEndedIcon : cardRestrictedIcon) : (state === 'NOT_HELD' ? endedIcon : restrictedIcon)} alt="" /></span></span>
    <span className="lf-item-unavailable__caption"><span className="lf-item-unavailable__caption-text">{state === 'NOT_HELD'
      ? '取扱終了' : '非表示中'}</span></span>
  </div>
}
