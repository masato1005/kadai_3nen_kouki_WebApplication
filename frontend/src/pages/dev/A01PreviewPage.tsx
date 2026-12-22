import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AdminHeader } from '../../components/layout/AdminHeader'
import { adminMenuItems } from '../../components/layout/headerMenus'
import { AdminRegisterForm } from '../admin/AdminRegisterForm'
import { registrationOptions } from './foundItemFixtures'
import { AuthApiError } from '../../api/studentAuth'
import { Toast, ToastRegion } from '../../components/ui/Toast'
import { AppButton } from '../../components/CustomButton'

// This preview uses a fixed response; the production route calls Spring Boot.
async function previewSuggestions() {
  await new Promise(resolve => window.setTimeout(resolve, 350))
  return { categoryId: 1, subcategoryId: 11, colorIds: [1, 2] }
}

export default function A01PreviewPage() {
  const [phase, setPhase] = useState('success'), [registered, setRegistered] = useState(false), [notice, setNotice] = useState('')
  const [snapshot, setSnapshot] = useState('')
  return <div className="a01-page ui-theme" data-ui-theme="admin">
    <aside style={{ padding: '12px 24px', borderBottom: '1px solid #676767' }} aria-label="開発プレビュー設定">
      <Link to="/ui-preview">共通UIプレビューへ戻る</Link><p>開発用：本番と同じA-01フォームです。写真解析・登録は固定応答です。API・DB通信は行いません。</p>
      <label>確認する応答 <select value={phase} onChange={event => setPhase(event.target.value)}><option value="success">登録成功</option><option value="failure">登録失敗</option><option value="options-error">選択肢取得失敗</option><option value="loading">選択肢読み込み中</option></select></label>
    </aside>
    <AdminHeader userLabel="管理者" homeTo={null} selectedId="register" items={adminMenuItems.map(({ id, label }) => ({ id, label, onSelect: () => setNotice(`プレビュー内の遷移確認：${label}`) }))} onLogout={() => setNotice('プレビューでは認証操作を行いません。')} />
    <ToastRegion>{notice && <Toast title={notice} onDismiss={() => setNotice('')} theme="admin" />}</ToastRegion>
    {registered ? <div style={{ padding: 40 }}><Toast title="拾得物を登録しました" message="本番ではA-02へ遷移します。これは固定応答の確認結果です。" onDismiss={() => setRegistered(false)} theme="admin" />
      <AppButton label="A-01をもう一度確認する" theme="admin" size="compact" onClick={() => setRegistered(false)} /><pre>{snapshot}</pre></div>
      : <AdminRegisterForm analyzePhoto={previewSuggestions} options={registrationOptions} optionsLoading={phase === 'loading'} optionsError={phase === 'options-error' ? '選択肢を取得できませんでした（固定応答）。' : undefined}
        onRetry={() => setPhase('success')} onSubmit={async (data, files) => {
          setSnapshot(JSON.stringify({ data, images: files.map(file => ({ name: file.name, size: file.size })) }, null, 2))
          await new Promise(resolve => window.setTimeout(resolve, 400))
          if (phase === 'failure') throw new AuthApiError('http', 500)
          return { itemId: 1501, itemNo: 1204, academicYear: 2026, createdDay: '2026-11-02', itemStatus: '保管中' }
        }} onSuccess={() => setRegistered(true)} />}
  </div>
}
