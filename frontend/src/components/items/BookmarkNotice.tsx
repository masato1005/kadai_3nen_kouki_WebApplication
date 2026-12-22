import { useEffect, useRef, useState } from 'react'
import { Toast } from '../ui/Toast'

export function BookmarkNotice({ title, onDismiss, onUndo, removed = Boolean(onUndo) }: { title: string; onDismiss: () => void; onUndo?: () => Promise<void>; removed?: boolean }) {
  const popup = useRef<HTMLDivElement>(null)
  const lock = useRef(false)
  const mounted = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { mounted.current = true; popup.current?.showPopover(); return () => { mounted.current = false } }, [])
  return <div ref={popup} popover="manual" className={`lf-student-toast-anchor s01-bookmark-notice${removed ? ' s01-bookmark-notice--removed' : ''}`}>
    <Toast className="lf-toast--student-feedback" tone="success" title={title} message={onUndo ? <>
      <button className="s01-bookmark-undo" type="button" disabled={busy} onClick={() => {
        if (lock.current) return
        lock.current = true; setBusy(true); setError('')
        void onUndo().catch(() => { if (mounted.current) setError('元に戻せませんでした。もう一度お試しください。') })
          .finally(() => { lock.current = false; if (mounted.current) setBusy(false) })
      }}>{busy ? '処理中…' : '元に戻す'}</button>{error && <p role="alert">{error}</p>}</>
      : removed ? undefined : '「ブックマーク閲覧」タブから見返すことができます'}
      theme="student" duration={busy ? 0 : removed ? 6000 : 4500} onDismiss={onDismiss} />
  </div>
}

