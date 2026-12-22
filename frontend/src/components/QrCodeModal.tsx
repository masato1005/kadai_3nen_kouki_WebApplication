import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { authErrorMessage, getStudentMe } from '../api/studentAuth'
import { Modal } from './ui/Modal'
import { AppButton } from './CustomButton'
import { Loading } from './ui/Loading'
import { encodeStudentQr } from './qrPayload'
import './QrCodeModal.css'

export interface QrCodeModalProps { open: boolean; onClose: () => void; preview?: boolean }
function QrCodeContent({ onClose }: Pick<QrCodeModalProps, 'onClose'>) {
  const [src, setSrc] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    void getStudentMe().then(student => QRCode.toDataURL(encodeStudentQr(student), { width: 520, margin: 4, errorCorrectionLevel: 'M' }))
      .then(url => { if (active) setSrc(url) })
      .catch(reason => { if (active) setError(authErrorMessage(reason)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  return <div className="s01-qr-modal__content">
      <h3>本人確認用QRコード</h3>
      <p>厚生窓口で「落し物No」を伝え、この画面をご提示ください。スタッフがQRコードを読み取って本人確認を行い、返却手続きを完了します。</p>
      <div className="s01-qr-modal__image">{loading ? <Loading message="QRコードを準備中です" />
        : error ? <p role="alert">{error}</p> : src ? <img src={src} alt="本人確認用QRコード" /> : null}</div>
      <AppButton label="閉じる" variant="outline" onClick={onClose} />
  </div>
}
export function QrCodeModal({ open, onClose, preview = false }: QrCodeModalProps) {
  return <Modal open={open} onClose={onClose} title="本人確認用QRコード" theme="student" className="s01-qr-modal">
    {open && (preview ? <div className="s01-qr-modal__content"><h3>本人確認用QRコード</h3>
      <p>管理者プレビューでは学生本人のQRコードを表示できません。</p>
      <AppButton label="閉じる" variant="outline" onClick={onClose} /></div> : <QrCodeContent onClose={onClose} />)}
  </Modal>
}
