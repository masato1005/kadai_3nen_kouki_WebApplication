import type { ItemContext, ItemView } from './itemModel'

/** 910 display variants, independent from authorization or API state transitions. */
export function itemDetailPresentation(item: ItemView, context: ItemContext = 'search', bookmarked?: boolean) {
  const kind = item.displayState === 'PUBLIC_HELD' ? 'public' : item.displayState === 'NOT_HELD' ? 'ended' : 'private'
  const marked = bookmarked ?? context === 'bookmark'
  return `lf-detail-${kind}${context === 'adminPreview' ? ' lf-detail-admin' : marked ? ' lf-detail-marked' : ''}`
}
