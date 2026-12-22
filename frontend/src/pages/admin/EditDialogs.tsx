import { useId } from 'react'
import { Modal } from '../../components/ui/Modal'
import { AppButton } from '../../components/CustomButton'
import { ErrorMessage } from '../../components/ui/ErrorMessage'
import type { StatusChange } from './foundItemEditModel'

/** 更新確認ダイアログ。状態を訂正する場合は変更前後と、クリアされる情報・戻せないことを示す。 */
export function EditDialogs({ open, change, pending, error, onCancel, onConfirm }: {
  open: boolean; change: StatusChange | null; pending: boolean; error: string; onCancel: () => void; onConfirm: () => void
}) {
  const id = useId()
  return <Modal open={open} title="拾得物情報を更新しますか？" theme="admin" busy={pending}
    className="a01-confirm-dialog a03-confirm-dialog" describedBy={`${id}-copy`}
    onClose={() => { if (!pending) onCancel() }} actions={<>
      <AppButton label="キャンセル" variant="outline" disabled={pending} onClick={onCancel} />
      <AppButton label="更新する" theme="admin" loading={pending} onClick={onConfirm} />
    </>}>
    <div id={`${id}-copy`} className="a03-confirm-copy">
      {change
        ? <>
          <p className="a03-confirm-change">ステータスを「{change.from}」から「{change.to}」に訂正します。</p>
          {change.notes.length > 0 && <ul className="a03-confirm-notes">{change.notes.map(note => <li key={note}>{note}</li>)}</ul>}
        </>
        : <p>入力した内容で拾得物情報を更新します。</p>}
    </div>
    <ErrorMessage message={error} />
  </Modal>
}
export function DiscardBackDialog({ open, busy, onCancel, onConfirm }: {
  open: boolean; busy: boolean; onCancel: () => void; onConfirm: () => void
}) {
  const id = useId()
  return <Modal open={open} title="変更内容を破棄して戻りますか？" theme="admin" busy={busy}
    className="a01-confirm-dialog a03-confirm-dialog" describedBy={`${id}-back-copy`}
    onClose={() => { if (!busy) onCancel() }}
    actions={<>
      <AppButton label="キャンセル" size="compact" variant="outline" disabled={busy} onClick={onCancel} />
      <AppButton label="破棄して戻る" size="compact" theme="admin" disabled={busy} onClick={onConfirm} />
    </>}>
    <div id={`${id}-back-copy`} className="a03-confirm-copy">
      <p>編集中の内容は保存されずに破棄されます。</p>
    </div>
  </Modal>
}