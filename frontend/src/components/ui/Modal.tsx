import { useEffect, useId, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import './Feedback.css'

export interface ModalProps {
  open: boolean
  title: ReactNode
  children: ReactNode
  actions?: ReactNode
  onClose: () => void
  busy?: boolean
  closeOnBackdrop?: boolean
  initialFocusRef?: RefObject<HTMLElement | null>
  width?: 'standard' | 'wide'
  theme?: 'student' | 'admin'
  describedBy?: string
  className?: string
  closeIcon?: ReactNode
  showCloseButton?: boolean
}

// Multiple common modals must not unlock scrolling while another is still open.
let scrollLocks = 0
let savedOverflow = ''
function lockScroll() {
  if (scrollLocks++ === 0) {
    savedOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
  }
  return () => { if (--scrollLocks === 0) document.body.style.overflow = savedOverflow }
}
function focusableElements(dialog: HTMLDialogElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex]'))
    .filter(element => !element.matches(':disabled, [inert], [tabindex="-1"]') && element.getClientRects().length > 0)
}

export function Modal({ open, title, children, actions, onClose, busy = false, closeOnBackdrop = true,
  initialFocusRef, width = 'standard', theme, describedBy, className = '', closeIcon, showCloseButton = true }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const initialFocus = useRef(initialFocusRef)
  useEffect(() => { initialFocus.current = initialFocusRef }, [initialFocusRef])
  const titleId = useId()
  const pointerStartedOutside = useRef(false)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!open || !dialog) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const unlock = lockScroll()
    dialog.showModal()
    const target = initialFocus.current?.current
    ;(target && dialog.contains(target) ? target : focusableElements(dialog)[0] ?? dialog).focus()
    return () => {
      dialog.close()
      unlock()
      if (previous?.isConnected) previous.focus()
    }
  }, [open])
  useEffect(() => {
    if (open && busy && document.activeElement?.matches(':disabled')) dialogRef.current?.focus()
  }, [open, busy])
  const outside = (x: number, y: number) => {
    const rect = dialogRef.current?.getBoundingClientRect()
    return Boolean(rect && (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom))
  }
  return <dialog ref={dialogRef} tabIndex={-1} aria-modal="true" aria-labelledby={titleId}
    aria-describedby={describedBy} aria-busy={busy || undefined} data-ui-theme={theme}
    className={`lf-modal lf-modal--${width} ${theme ? 'ui-theme' : ''} ${className}`.trim()}
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    onPointerDown={event => { pointerStartedOutside.current = event.target === event.currentTarget && outside(event.clientX, event.clientY) }}
    onClick={event => {
      if (closeOnBackdrop && !busy && pointerStartedOutside.current && event.target === event.currentTarget && outside(event.clientX, event.clientY)) onClose()
      pointerStartedOutside.current = false
    }}
    onKeyDown={event => {
      if (event.key !== 'Tab') return
      const elements = focusableElements(event.currentTarget)
      const first = elements[0], last = elements.at(-1)
      if (!first) { event.preventDefault(); event.currentTarget.focus(); return }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === event.currentTarget)) {
        event.preventDefault(); last?.focus()
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === event.currentTarget)) {
        event.preventDefault(); first.focus()
      }
    }}>
    <header className="lf-modal__header"><h2 id={titleId} className="lf-modal__title">{title}</h2>
      {showCloseButton && <button className="lf-feedback-close lf-modal__close" type="button" aria-label="ダイアログを閉じる" disabled={busy} onClick={onClose}>{closeIcon ?? '×'}</button>}
    </header>
    <div className="lf-modal__body">{children}</div>
    {actions && <footer className="lf-modal__actions">{actions}</footer>}
  </dialog>
}
