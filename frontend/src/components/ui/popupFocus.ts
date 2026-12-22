import type { KeyboardEvent } from 'react'

/** A portal must exit back into the trigger's document order, not the browser toolbar. */
export function exitPopupOnTab(event: KeyboardEvent<HTMLElement>, anchor: HTMLElement | null, close: () => void) {
  if (event.key !== 'Tab' || !anchor) return
  const panel = event.currentTarget
  const focusable = (root: ParentNode) => Array.from(root.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'))
    .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length > 0)
  const controls = focusable(panel)
  if (document.activeElement !== (event.shiftKey ? controls[0] : controls.at(-1))) return
  event.preventDefault()
  const outside = focusable(document).filter(el => !panel.contains(el))
  const next = event.shiftKey ? anchor : outside[outside.indexOf(anchor) + 1] ?? anchor
  close(); next.focus()
}
