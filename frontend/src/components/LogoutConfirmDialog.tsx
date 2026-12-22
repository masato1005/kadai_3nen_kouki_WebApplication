import { ConfirmDialog } from './ui/ConfirmDialog'
import './LogoutConfirmDialog.css'

type LogoutConfirmDialogProps = {
  open: boolean
  busy: boolean
  errorMessage: string
  onCancel: () => void
  onConfirm: () => void
  theme?: 'student' | 'admin'
}

export function LogoutConfirmDialog({
  open,
  busy,
  errorMessage,
  onCancel,
  onConfirm,
  theme,
}: LogoutConfirmDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      theme={theme}
      className="logout-confirm-dialog"
      showCloseButton={false}
      title="ログアウトしますか？"
      message={<p>再度ログインが必要になります。</p>}
      confirmLabel="ログアウト"
      cancelLabel="キャンセル"
      confirmVariant="primary"
      loading={busy}
      error={errorMessage || undefined}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  )
}
