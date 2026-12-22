import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import './Popover.css'
import { PopupPortal } from './PopupPortal'
import { popupPosition } from './popupPosition'
import { exitPopupOnTab } from './popupFocus'

export interface PopoverProps {
  open: boolean
  anchorRef: RefObject<HTMLElement | null>
  /** Use a visible element inside the trigger for placement while retaining trigger focus and hit area. */
  positionAnchorRef?: RefObject<HTMLElement | null>
  scopeRef?: RefObject<HTMLElement | null>
  onClose: () => void
  id?: string
  label: string
  children: ReactNode
  width?: number
  placement?: 'below' | 'above'
  anchorOffset?: number
  className?: string
  role?: 'dialog' | 'group'
  /** Opt-in for source pickers: avoid a detached popup when its trigger scrolls away. */
  closeWhenAnchorHidden?: boolean
  initialFocusRef?: RefObject<HTMLElement | null>
  portal?: boolean
  align?: 'start' | 'auto'
}

/** Non-modal popup: native controls remain keyboard-operable; Escape restores the trigger. */
export function Popover({ open, anchorRef, positionAnchorRef, scopeRef, onClose, id, label, children, width = 409,
  placement = 'below', anchorOffset = 0, className = '', role = 'dialog', closeWhenAnchorHidden = false, initialFocusRef, portal = false, align = 'start' }: PopoverProps) {
  const panel = useRef<HTMLDivElement>(null)
  const hasFocused = useRef(false)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose }, [onClose])
  const [position, setPosition] = useState<(CSSProperties & {
    '--lf-popup-height': string; '--lf-popup-align': string; '--lf-popup-anchor-x'?: string
  })>()
  const [side, setSide] = useState<'above' | 'below'>()
  useLayoutEffect(() => {
    if (!open) return
    const anchor = positionAnchorRef?.current ?? anchorRef.current
    function place() {
      if (!anchor) return
      const r = anchor.getBoundingClientRect(), viewport = window.visualViewport
      const top = viewport?.offsetTop ?? 0, bottom = top + (viewport?.height ?? innerHeight)
      if (closeWhenAnchorHidden && (r.bottom < top || r.top > bottom)) { close.current(); return }
      const height = panel.current?.getBoundingClientRect().height ?? 0
      const next = popupPosition(r, { top, left: viewport?.offsetLeft ?? 0, width: viewport?.width ?? document.documentElement.clientWidth, height: bottom - top }, width, height, { placement, align, offset: anchorOffset })
      setPosition({ left: next.left, top: next.top, width: next.width, maxHeight: next.maxHeight,
        '--lf-popup-height': `${next.maxHeight}px`, '--lf-popup-align': next.align,
        '--lf-popup-anchor-x': positionAnchorRef ? `${r.left + r.width / 2 - next.left}px` : undefined })
      if (positionAnchorRef) setSide(next.top < r.top ? 'above' : 'below')
    }
    place()
    const observer = new ResizeObserver(place)
    if (anchor) observer.observe(anchor)
    if (panel.current) observer.observe(panel.current)
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true)
    window.visualViewport?.addEventListener('resize', place); window.visualViewport?.addEventListener('scroll', place)
    return () => {
      observer.disconnect(); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true)
      window.visualViewport?.removeEventListener('resize', place); window.visualViewport?.removeEventListener('scroll', place)
    }
  }, [open, anchorRef, positionAnchorRef, width, placement, anchorOffset, closeWhenAnchorHidden, align])
  useLayoutEffect(() => {
    if (!open) { hasFocused.current = false; return }
    if (position && initialFocusRef?.current && !hasFocused.current) {
      initialFocusRef.current.focus({ preventScroll: true }); hasFocused.current = true
    }
  }, [open, position, initialFocusRef])
  useEffect(() => {
    if (!open) return
    function outside(event: Event) {
      const target = event.target
      if (target instanceof Node && !panel.current?.contains(target) && !anchorRef.current?.contains(target) && !scopeRef?.current?.contains(target)) onClose()
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault(); onClose(); anchorRef.current?.focus({ preventScroll: true })
    }
    document.addEventListener('pointerdown', outside, true); document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside, true); document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open, onClose, anchorRef, scopeRef])
  if (!open) return null
  const content = <div ref={panel} id={id} role={role} aria-label={label} data-align={position?.['--lf-popup-align']} data-side={side} className={`lf-popover ${className}`.trim()}
    style={position ?? { visibility: 'hidden' }} onKeyDown={portal ? event => exitPopupOnTab(event, anchorRef.current, onClose) : undefined}>{children}</div>
  return portal ? <PopupPortal anchorRef={anchorRef}>{content}</PopupPortal> : content
}
