import { useRef, useState } from 'react'
import { AppButton } from '../../components/CustomButton'
import { Modal } from '../../components/ui/Modal'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { Loading } from '../../components/ui/Loading'
import { Toast, ToastRegion } from '../../components/ui/Toast'
import type { ToastProps } from '../../components/ui/Toast'
import { Input } from '../../components/ui/Input'
import './FeedbackPreview.css'

function ThemeFeedback({ theme }: { theme: 'student' | 'admin' }) {
  const [modal, setModal] = useState<'normal' | 'long' | null>(null)
  const [confirm, setConfirm] = useState<'normal' | 'disabled' | 'error' | null>(null)
  const [executions, setExecutions] = useState(0)
  const [cancels, setCancels] = useState(0)
  const [backgroundClicks, setBackgroundClicks] = useState(0)
  const [toasts, setToasts] = useState<Array<{ id: number; tone: ToastProps['tone']; duration: number }>>([])
  const sequence = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const id = (name: string) => `${theme}-feedback-${name}`
  const dismiss = (toastId: number) => setToasts(items => items.filter(item => item.id !== toastId))
  const titles = { success: '登録内容を確認しました', error: '処理を完了できませんでした', info: '表示内容を確認してください' }
  return <article className="feedback-preview__theme ui-theme" data-ui-theme={theme} data-feedback-theme={theme}>
    <h3>{theme === 'student' ? '学生' : '管理者'}テーマ</h3>
    <Loading message="一覧を読み込み中です（表示見本）" />
    <div className="feedback-preview__actions">
      <AppButton id={id('modal')} label="Modalを開く" size="compact" onClick={() => setModal('normal')} />
      <AppButton id={id('long')} label="長文Modalを開く" size="compact" onClick={() => setModal('long')} />
      <AppButton id={id('confirm')} label="登録の確認" size="compact" onClick={() => setConfirm('normal')} />
      <AppButton id={id('disabled')} label="Disabledの確認" size="compact" variant="outline" onClick={() => setConfirm('disabled')} />
      <AppButton id={id('error')} label="失敗時の確認" size="compact" variant="outline" onClick={() => setConfirm('error')} />
      <AppButton id={id('background')} label="背景の操作確認" size="compact" variant="outline" onClick={() => setBackgroundClicks(value => value + 1)} />
    </div>
    <p>実行：<output data-feedback-output="executions">{executions}</output> ／ キャンセル：<output data-feedback-output="cancels">{cancels}</output> ／ 背景：<output data-feedback-output="background">{backgroundClicks}</output></p>
    <Modal open={modal !== null} title={modal === 'long' ? '登録内容の確認・長い日本語の表示例' : '登録内容の確認'}
      theme={theme} onClose={() => setModal(null)} initialFocusRef={inputRef}
      actions={<AppButton label="閉じる" variant="outline" onClick={() => setModal(null)} />}>
      <label htmlFor={id('input')}>確認用の入力欄</label><Input id={id('input')} ref={inputRef} defaultValue="マウス / ワイヤレス" />
      <p>この画面は共通UIの操作例です。登録・更新・API送信は行いません。</p>
      {modal === 'long' && Array.from({ length: 24 }, (_, index) => <p key={index}>{index + 1}. 長い日本語の説明をスクロールして確認します。画面内に収まり、操作ボタンまでキーボードで移動できます。</p>)}
    </Modal>
    <ConfirmDialog open={confirm !== null} title="登録内容を確定しますか？"
      message="共通UIの確認用です。実際の登録やメール送信は行いません。実行後は固定の待ち時間で完了します。"
      confirmLabel="登録する" theme={theme} disabled={confirm === 'disabled'}
      onCancel={() => { setCancels(value => value + 1); setConfirm(null) }}
      onConfirm={async () => {
        setExecutions(value => value + 1)
        await new Promise(resolve => window.setTimeout(resolve, 700))
        if (confirm === 'error') throw new Error('preview failure')
        setConfirm(null)
      }} />
    <h4>Toast · 複数通知・手動／自動消去</h4>
    <div className="feedback-preview__actions">
      {(['success', 'error', 'info'] as const).map(tone => <AppButton key={tone} id={id(`toast-${tone}`)} label={`${tone}通知を追加`} variant="outline" size="compact"
        onClick={() => setToasts(items => [...items, { id: ++sequence.current, tone, duration: 0 }])} />)}
      <AppButton id={id('toast-auto')} label="3秒で消える通知" variant="outline" size="compact" onClick={() => setToasts(items => [...items, { id: ++sequence.current, tone: 'info', duration: 3000 }])} />
    </div>
    <p className="ui-preview__note">通知は既定では自動消去しません。時間指定時は、マウスやフォーカスが通知上にある間とタブが非表示の間、残り時間を止めます。</p>
    <ToastRegion aria-label={`${theme}の確認用通知`}>
      {toasts.map(toast => <Toast key={toast.id} data-toast-id={toast.id} theme={theme} tone={toast.tone} title={titles[toast.tone ?? 'info']}
        message="操作確認用の固定メッセージです。長い日本語でも折り返し、内容と閉じるボタンが重ならないことを確認できます。"
        duration={toast.duration} onDismiss={() => dismiss(toast.id)} />)}
    </ToastRegion>
  </article>
}

export function FeedbackPreview() {
  return <section className="ui-preview__section feedback-preview" aria-labelledby="feedback-heading">
    <h2 id="feedback-heading">UI-04 · ダイアログ・Loading・通知</h2>
    <p className="ui-preview__note">Figma参照：910モーダル（10463:1736）、登録確認（10463:4789 / 4073）、Toast（10463:4785 / 3357）。通知の種類・時間制御、フォーカス、タブレット対応は補完判断です。</p>
    <div className="feedback-preview__themes"><ThemeFeedback theme="student" /><ThemeFeedback theme="admin" /></div>
  </section>
}
