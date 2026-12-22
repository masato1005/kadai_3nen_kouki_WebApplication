import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AppButton } from '../CustomButton'
import type { AppButtonProps } from '../CustomButton'
import { Modal } from './Modal'
import { Loading } from './Loading'
import { ErrorMessage } from './ErrorMessage'

export interface ConfirmDialogProps {
  open: boolean
  title: string
  message: ReactNode
  onConfirm: () => void | Promise<void>
  onCancel: () => void
  confirmLabel?: string
  cancelLabel?: string
  confirmVariant?: AppButtonProps['variant']
  loading?: boolean
  loadingMessage?: string
  disabled?: boolean
  error?: string
  theme?: 'student' | 'admin'
  className?: string
  showCloseButton?: boolean
  confirmFirst?: boolean
}

export function ConfirmDialog({ open, title, message, onConfirm, onCancel, confirmLabel = '実行する',
  cancelLabel = 'キャンセル', confirmVariant = 'primary', loading = false, loadingMessage = '処理中です。しばらくお待ちください',
  disabled = false, error, theme, className = '', showCloseButton, confirmFirst = false }: ConfirmDialogProps) {
  const inFlight = useRef(false)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const messageId = useId()
  const busy = loading || pending
  const cancel = () => {
    if (busy) return
    setFailed(false)
    onCancel()
  }
  const confirm = async () => {
    if (inFlight.current || loading || disabled) return
    inFlight.current = true
    setPending(true)
    setFailed(false)
    try { await onConfirm() }
    catch { setFailed(true) }
    finally { inFlight.current = false; setPending(false) }
  }
  const cancelButton = <AppButton key="cancel" label={cancelLabel} variant="outline" disabled={busy} onClick={cancel} />
  const confirmButton = <AppButton key="confirm" label={confirmLabel} variant={confirmVariant} disabled={disabled}
    loading={busy} onClick={() => { void confirm() }} />
  return <Modal open={open} title={title} onClose={cancel} busy={busy} theme={theme}
    showCloseButton={showCloseButton}
    describedBy={messageId} className={`lf-confirm-dialog ${className}`.trim()}
    actions={confirmFirst ? [confirmButton, cancelButton] : [cancelButton, confirmButton]}>
    <div id={messageId}>{message}</div>
    {busy && <Loading message={loadingMessage} />}
    <ErrorMessage message={error || (failed ? '処理を完了できませんでした。もう一度お試しください。' : undefined)} />
  </Modal>
}
