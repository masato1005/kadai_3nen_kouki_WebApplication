import { useEffect, useRef, useState } from 'react'
import type jsQR from 'jsqr'
import { Modal } from '../../components/ui/Modal'
import { AppButton } from '../../components/CustomButton'
import { ErrorMessage } from '../../components/ui/ErrorMessage'
import { decodeStudentQr } from './returnModel'
import type { ReturnInput } from './returnModel'
import closeIcon from './assets/return-scan-close.svg'
import line from './assets/return-scan-line.svg'

function cameraMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'カメラの利用を許可してください。手入力でも手続きを続けられます。'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '利用できるカメラがありません。手入力をご利用ください。'
  if (name === 'NotReadableError' || name === 'AbortError') return 'カメラを起動できません。他のアプリで使用していないか確認してください。'
  return 'カメラを使用できません。HTTPSまたはlocalhostで接続し、再試行するか手入力してください。'
}
export function QrScanner({ onClose, onRead }: { onClose: () => void; onRead: (value: Pick<ReturnInput, 'receiverStudentId' | 'receiverStudentName'>) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const callbacks = useRef({ onClose, onRead })
  useEffect(() => { callbacks.current = { onClose, onRead } }, [onClose, onRead])
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0), [ready, setReady] = useState(false)
  useEffect(() => {
    let active = true, stream: MediaStream | undefined, timer: number | undefined
    const element = video.current
    let decoder: typeof jsQR | undefined
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })
    const stop = () => {
      if (timer !== undefined) { window.clearTimeout(timer); timer = undefined }
      element?.removeEventListener('error', mediaError)
      const ownedStream = stream
      stream = undefined
      ownedStream?.getTracks().forEach(track => { track.onended = null; track.stop() })
      // An earlier play() may finish after retry: it must not detach the new stream.
      if (element && ownedStream && element.srcObject === ownedStream) element.srcObject = null
    }
    const fail = (message: string) => {
      if (!active) return
      active = false
      stop(); setReady(false); setError(message)
    }
    const mediaError = () => fail('カメラ映像が停止しました。再試行してください。')
    element?.addEventListener('error', mediaError)
    const scan = () => {
      if (!active || !element || !context || !decoder) return
      if (element.readyState >= 2 && element.videoWidth) {
        canvas.width = Math.min(960, element.videoWidth)
        canvas.height = Math.round(element.videoHeight * canvas.width / element.videoWidth)
        try {
          context.drawImage(element, 0, 0, canvas.width, canvas.height)
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
          const code = decoder(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'attemptBoth' })
          if (code) {
            try {
              const value = decodeStudentQr(code.data)
              active = false; stop(); callbacks.current.onRead(value); return
            } catch (reason) { setError(reason instanceof Error ? reason.message : '学生用のQRコードを読み取ってください。') }
          }
        } catch { fail('QRコードを解析できません。再試行するか手入力してください。'); return }
      }
      timer = window.setTimeout(scan, 200)
    }
    void (async () => {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { fail(cameraMessage(null)); return }
        decoder = (await import('jsqr')).default
        if (!active) return
        const acquired = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } })
        if (!active) { acquired.getTracks().forEach(track => track.stop()); return }
        stream = acquired
        if (!element || !context) { fail('カメラ映像を準備できません。手入力してください。'); return }
        stream.getVideoTracks().forEach(track => { track.onended = () => fail('カメラ映像が停止しました。再試行してください。') })
        element.srcObject = stream
        await element.play()
        if (!active) { stop(); return }
        setReady(true); setError(''); scan()
      } catch (reason) { fail(cameraMessage(reason)) }
    })()
    return () => { active = false; stop(); element?.removeEventListener('error', mediaError) }
  }, [attempt])
  return <Modal open title="カメラ起動中（QRスキャン）" theme="admin" className="a04-scan" onClose={onClose}
    closeIcon={<img src={closeIcon} alt="" />}>
    <div className="a04-scan__line"><img src={line} alt="" /></div>
    <div className="a04-scan__video"><video ref={video} muted playsInline aria-label="QR読み取り用のカメラ映像" />
      <div className="a04-scan__frame"><span>{ready ? 'QRコードを枠内に' : 'カメラを準備しています'}</span></div></div>
    <p>学生マイページのQRコードをかざしてください</p>
    <ErrorMessage message={error} />
    {error && <AppButton label="カメラを再試行" variant="outline" size="compact" onClick={() => { setError(''); setReady(false); setAttempt(current => current + 1) }} />}
    <AppButton label="キャンセル" variant="outline" onClick={onClose} />
  </Modal>
}
