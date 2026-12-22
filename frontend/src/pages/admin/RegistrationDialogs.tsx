import { useId, useRef } from 'react'
import type { FoundItemCreated } from '../../api/foundItemRegister'
import type { RegistrationState } from './useRegistrationState'
import { Modal } from '../../components/ui/Modal'
import { AppButton } from '../../components/CustomButton'
import { ErrorMessage } from '../../components/ui/ErrorMessage'

export function RegistrationDialogs({ store, onCommit, onComplete }: {
  store: RegistrationState; onCommit: () => void; onComplete: (created: FoundItemCreated) => void
}) {
  const { value, confirm, setConfirm, clearConfirm, setClearConfirm, pending, submissionError, created, inFlight } = store
  const id = useId(), done = useRef<FoundItemCreated | null>(null)
  function complete() { if (created && done.current !== created) { done.current = created; onComplete(created) } }
  const copy = value.isPublic
    ? '登録すると拾得物ナンバーが確定し、リストに追加されます。拾得物情報は後から変更できます。'
    : 'offのまま登録すると学生側のアプリ検索結果にこの拾得物の画像が表示されなくなります。 貴重品など、窓口での対面確認を行いたい場合に設定してください。'
  return <>
    <Modal open={clearConfirm} title="入力内容をクリアしますか？" theme="admin" busy={pending}
      className="a01-confirm-dialog a01-clear-dialog" describedBy={`${id}-clear-copy`}
      onClose={() => { if (!inFlight.current) setClearConfirm(false) }} actions={<>
        <AppButton label="キャンセル" variant="outline" disabled={pending} onClick={() => setClearConfirm(false)} />
        <AppButton label="条件をクリア" theme="admin" disabled={pending} onClick={() => { if (!inFlight.current) store.resetToUnselected() }} />
      </>}>
      <p id={`${id}-clear-copy`} className="a01-confirm-copy">入力した内容や追加した写真はすべて初期状態に戻ります。この操作は取り消せません。よろしいですか？</p>
    </Modal>
    <Modal open={confirm} title={value.isPublic ? '拾得物を登録しますか？' : '公開設定をoffのまま登録してもよろしいですか？'}
      theme="admin" busy={pending} className={`a01-confirm-dialog${value.isPublic ? '' : ' a01-confirm-dialog--private'}`} describedBy={`${id}-copy`}
      onClose={() => { if (!inFlight.current) setConfirm(false) }} actions={<>
        <AppButton label="キャンセル" variant="outline" disabled={pending} onClick={() => setConfirm(false)} />
        <AppButton label="登録する" theme="admin" loading={pending} onClick={onCommit} />
      </>}>
      <p id={`${id}-copy`} className="a01-confirm-copy">{copy}</p>
      <ErrorMessage message={submissionError} />
    </Modal>
    <Modal open={Boolean(created)} title="拾得物を登録しました" theme="admin" className="a01-completion-dialog" onClose={complete}
      actions={<AppButton label="閉じる" size="close" variant="outline" onClick={complete} />}>
      <p className="a01-completion-label">登録した拾得物ナンバー</p>
      <p className="a01-completion-number">No.{created?.itemNo}</p>
      <p className="a01-completion-copy">付箋等にナンバーを記載し、実物に貼り付けてください。</p>
    </Modal>
  </>
}
