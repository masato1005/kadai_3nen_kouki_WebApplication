type Anchor = { left: number; right: number; top: number; bottom: number; width: number }
type Viewport = { left: number; top: number; width: number; height: number }
/** Coordinates are viewport-relative; no scaling or CSS ancestor assumptions. */
export function popupPosition(anchor: Anchor, viewport: Viewport, width: number, height: number,
  { placement = 'below', align = 'start', offset = 0, limit = Infinity }: {
    placement?: 'above' | 'below'; align?: 'start' | 'auto'; offset?: number; limit?: number
  } = {}) {
  const leftEdge = viewport.left + 8, rightEdge = viewport.left + viewport.width - 8
  const topEdge = viewport.top + 8, bottomEdge = viewport.top + viewport.height - 8
  const w = Math.max(0, Math.min(width, rightEdge - leftEdge))
  const above = Math.max(0, anchor.top - topEdge - 4), below = Math.max(0, bottomEdge - anchor.bottom - 4)
  const up = placement === 'above' ? above >= height || above > below : below < Math.min(height, limit) && above > below
  const end = align === 'auto' && anchor.left + w + offset > rightEdge
  const left = Math.max(leftEdge, Math.min(end ? anchor.right - w : anchor.left + offset, rightEdge - w))
  const maxHeight = Math.max(0, Math.min(up ? above : below, limit))
  const top = Math.max(topEdge, Math.min(up ? anchor.top - Math.min(height, maxHeight) - 4 : anchor.bottom + 4, bottomEdge - Math.min(height, maxHeight)))
  return { left, top, width: w, maxHeight, align: end ? 'end' : 'start' }
}
