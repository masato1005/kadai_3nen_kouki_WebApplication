import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { getServerToastViewport, toastViewports } from './toastViewport'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import toastClose from './assets/toast-close.svg'
import './Feedback.css'

export interface ToastProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title'> {
  title: string
  message?: ReactNode
  tone?: 'success' | 'error' | 'info'
  onDismiss: () => void
  onUndo?: () => Promise<void> | void
  undoLabel?: string
  /** Milliseconds. Omitted/0 means persistent. Hover, focus and hidden tabs pause the clock. */
  duration?: number
  theme?: 'student' | 'admin'
}

export function Toast({
  title,
  message,
  tone = 'info',
  onDismiss,
  onUndo,
  undoLabel = '元に戻す',
  duration = 0,
  theme,
  className = '',
  ...props
}: ToastProps) {
  const dismiss = useRef(onDismiss)
  useEffect(() => { dismiss.current = onDismiss }, [onDismiss])
  const undoLock = useRef(false)
  const mounted = useRef(true)
  const [undoBusy, setUndoBusy] = useState(false)
  const [undoError, setUndoError] = useState('')
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(document.hidden)
  const remaining = useRef(duration)
  const previousDuration = useRef(duration)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    const change = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])

  const effectiveDuration = undoBusy ? 0 : duration

  useEffect(() => {
    if (previousDuration.current !== effectiveDuration) {
      remaining.current = effectiveDuration
      previousDuration.current = effectiveDuration
    }
    if (effectiveDuration <= 0 || !Number.isFinite(effectiveDuration) || hovered || focused || hidden) return
    const started = performance.now()
    const timer = window.setTimeout(() => dismiss.current(), Math.max(0, remaining.current))
    return () => { window.clearTimeout(timer); remaining.current -= performance.now() - started }
  }, [effectiveDuration, hovered, focused, hidden])

  function handleUndoClick() {
    if (!onUndo || undoLock.current) return
    undoLock.current = true
    setUndoBusy(true)
    setUndoError('')
    void Promise.resolve()
      .then(() => onUndo())
      .catch(() => {
        if (mounted.current) setUndoError('元に戻せませんでした。もう一度お試しください。')
      })
      .finally(() => {
        undoLock.current = false
        if (mounted.current) setUndoBusy(false)
      })
  }

  const renderedMessage = onUndo ? (
    <>
      {message}
      <button type="button" className="lf-toast__undo" disabled={undoBusy} onClick={handleUndoClick}>
        {undoBusy ? '処理中…' : undoLabel}
      </button>
      {undoError && <p className="lf-toast__undo-error" role="alert">{undoError}</p>}
    </>
  ) : message

  return <div {...props} role={tone === 'error' ? 'alert' : 'status'} aria-atomic="true" data-tone={tone}
    data-ui-theme={theme} className={`lf-toast ${theme ? 'ui-theme' : ''} ${className}`.trim()}
    onMouseEnter={event => { setHovered(true); props.onMouseEnter?.(event) }}
    onMouseLeave={event => { setHovered(false); props.onMouseLeave?.(event) }}
    onFocus={event => { setFocused(true); props.onFocus?.(event) }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); props.onBlur?.(event) }}>
    <p className="lf-toast__title">{title}</p>
    {renderedMessage && <div className="lf-toast__message">{renderedMessage}</div>}
    <button type="button" className="lf-feedback-close lf-toast__close" aria-label={`${title}の通知を閉じる`} onClick={onDismiss}><img src={toastClose} alt="" /></button>
  </div>
}

export interface ToastRegionProps extends ComponentPropsWithoutRef<'section'> {
  position?: 'inline' | 'fixed'
  placement?: keyof typeof toastViewports
}

/** The caller owns the notification array and stable keys; this region never drops notifications. */
export function ToastRegion({ children, position = 'fixed', placement = 'top-right', className = '', ...props }: ToastRegionProps) {
  const viewport = toastViewports[placement]
  const host = useSyncExternalStore(viewport.subscribe, viewport.get, getServerToastViewport)
  const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null)
  const theme = anchor?.closest('[data-ui-theme]')?.getAttribute('data-ui-theme') ?? undefined
  const region = <section aria-label="通知" data-ui-theme={theme} {...props}
    className={`lf-toast-region ui-theme lf-toast-region--${position} ${className}`.trim()}>{children}</section>
  return position === 'inline' ? region : <>
    <span hidden ref={setAnchor} />
    {host && createPortal(region, host)}
  </>
}