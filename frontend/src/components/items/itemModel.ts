export type ItemContext = 'search' | 'bookmark' | 'candidate' | 'adminPreview'
export interface ItemIdentity { itemId: number; itemNo: number; academicYear: number }
export interface ItemPhoto { src: string; alt: string }
export interface PublicItemView extends ItemIdentity {
  displayState: 'PUBLIC_HELD'
  category: string
  subcategory: string | null
  colors: readonly string[]
  photo: ItemPhoto | null
}
export interface RestrictedItemView extends ItemIdentity {
  displayState: 'PRIVATE_HELD' | 'NOT_HELD'
  category?: never
  subcategory?: never
  colors?: never
  photo?: never
}
export type ItemView = PublicItemView | RestrictedItemView

/** Presentation input, not an API client/DTO. Screen adapters decide the authorized source. */
export interface ItemDisplaySource extends ItemIdentity {
  displayState: ItemView['displayState']
  available?: boolean
  category?: string | null
  subcategory?: string | null
  colors?: readonly string[] | null
  photo?: ItemPhoto | null
}
/** Explicit whitelist: restricted views never carry URLs or classifications, even with dirty input. */
export function createItemView(source: ItemDisplaySource): ItemView {
  const identity = { itemId: source.itemId, itemNo: source.itemNo, academicYear: source.academicYear }
  if (source.displayState !== 'PUBLIC_HELD' || source.available === false) return {
    ...identity, displayState: source.displayState === 'NOT_HELD' ? 'NOT_HELD' : 'PRIVATE_HELD',
  }
  return { ...identity, displayState: 'PUBLIC_HELD', category: source.category ?? '',
    subcategory: source.subcategory ?? null, colors: [...new Set(source.colors ?? [])],
    photo: source.photo ? { src: source.photo.src, alt: source.photo.alt } : null }
}
export function restrictedItemMessage(state: RestrictedItemView['displayState']) {
  return state === 'NOT_HELD'
    ? 'この拾得物は、処分予定・返却済み・処分済みのいずれかの状態にあるため、現在確認できません。'
    : 'この拾得物は現在確認できません'
}
