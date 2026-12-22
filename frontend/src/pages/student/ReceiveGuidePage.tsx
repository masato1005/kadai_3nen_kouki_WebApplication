import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../../auth/AuthContext'
import { LogoutConfirmDialog } from '../../components/LogoutConfirmDialog'
import { StudentHeader } from '../../components/layout/StudentHeader'
import { AdminHeader } from '../../components/layout/AdminHeader'
import { AdminSearchBrand } from '../admin/AdminSearchBrand'
import { PageContainer } from '../../components/layout/PageContainer'
import { PageTitle } from '../../components/layout/PageTitle'
import { AppButton } from '../../components/CustomButton'
import { QrCodeModal } from '../../components/QrCodeModal'
import { SMALL_ITEM_NOTICE_DETAIL } from '../../components/items/SmallItemNotice'
import { authErrorMessage } from '../../api/studentAuth'
import mapCompletedSvg from './assets/map-completed.svg'
import './ReceiveGuidePage.css'

const ICON_PROPS = {
  width: 26,
  height: 26,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const

const BookmarkCheckIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16Z" />
    <path d="m9 10 2 2 4-4" />
  </svg>
)

const MapPinIcon = () => (
  <svg {...ICON_PROPS}>
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
)

const ClipboardIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="8" y="2" width="8" height="4" rx="1" />
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <path d="M9 12h6" />
    <path d="M9 16h4" />
  </svg>
)

const QrIcon = () => (
  <svg {...ICON_PROPS}>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h3v3" />
    <path d="M21 14v3" />
    <path d="M14 20h3" />
    <path d="M21 20v1" />
  </svg>
)

const InfoCircleIcon = () => (
  <svg {...ICON_PROPS}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 16v-4" />
    <path d="M12 8h.01" />
  </svg>
)

const ClockIcon = () => (
  <svg {...ICON_PROPS}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
)

const RECEIVE_STEPS: { title: string; icon: ReactNode; body: ReactNode }[] = [
  {
    title: 'ブックマークに登録',
    icon: <BookmarkCheckIcon />,
    body: (
      <>
        「自分のかも」と思ったら、対象の落とし物をブックマークへ登録します。
      </>
    ),
  },
  {
    title: '窓口で申し出る',
    icon: <MapPinIcon />,
    body: (
      <>
        <strong>2号館3階の学生厚生窓口</strong>へお越しになり、スタッフへ落とし物No.をお伝えください。
      </>
    ),
  },
  {
    title: '状況の確認',
    icon: <ClipboardIcon />,
    body: (
      <>
        落としたと思われる<strong>日時や場所</strong>について質問されます。分かる範囲でお答えください。
      </>
    ),
  },
  {
    title: '受け取り',
    icon: <QrIcon />,
    body: (
      <>
        <strong>本人確認QR</strong>を提示して学生情報を確認します。手続き完了後、受け取りとなります。
      </>
    ),
  },
]

export function ReceiveGuidePage() {
  const { state, logout } = useAuth()
  const authenticated = state.status === 'authenticated'
  const userLabel = authenticated ? state.student.studentId : ''

  return (
    <ReceiveGuideContent
      mode="student"
      authenticated={authenticated}
      userLabel={userLabel}
      logout={logout}
    />
  )
}

export function ReceiveGuideContent({
  mode = 'student',
  authenticated,
  userLabel,
  logout,
}: {
  mode?: 'student' | 'adminPreview'
  authenticated: boolean
  userLabel: string
  logout: () => Promise<void>
}) {
  const adminPreview = mode === 'adminPreview'

  const [mapModalOpen, setMapModalOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [logoutOpen, setLogoutOpen] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [logoutError, setLogoutError] = useState('')

  useEffect(() => {
    if (!mapModalOpen) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMapModalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mapModalOpen])

  if (!authenticated) return null

  async function handleLogout() {
    if (logoutBusy) return
    setLogoutBusy(true)
    setLogoutError('')
    try {
      await logout()
      setLogoutOpen(false)
    } catch (error) {
      setLogoutError(authErrorMessage(error))
    } finally {
      setLogoutBusy(false)
    }
  }

  return (
    <div className={`receive-guide-page ui-theme${adminPreview ? ' a06-page' : ''}`} data-ui-theme="student">
      {adminPreview ? (
        <AdminHeader
          brand={<AdminSearchBrand />}
          userLabel={userLabel}
          selectedId="student-view"
          onLogout={() => setLogoutOpen(true)}
        />
      ) : (
        <StudentHeader
          userLabel={userLabel}
          selectedId="guide"
          onLogout={() => setLogoutOpen(true)}
        />
      )}

      <PageContainer className="receive-guide-page__content">
        <div className="receive-guide-page__header-section">
          <PageTitle>落とし物の受け取り方法</PageTitle>
          <p className="receive-guide-page__lead">
            写真や特徴を見て少しでも心当たりがある場合は、念のため窓口で実物をご確認いただけます。お手元の落とし物Noをお控えの上、2号館3階の学生厚生窓口までお越しください。
          </p>
        </div>

        <div className="receive-guide-page__section">
          <h2 className="receive-guide-page__section-title">学生厚生窓口までの地図</h2>
          <div className="receive-guide-page__map-wrapper">
            <div className="receive-guide-page__map-box">
              <button
                type="button"
                className="receive-guide-page__map-button"
                onClick={() => setMapModalOpen(true)}
                aria-label="学生厚生窓口までの地図を拡大表示"
              >
                <img src={mapCompletedSvg} alt="学生厚生窓口までの地図" />
              </button>
            </div>
            <button
              type="button"
              className="receive-guide-page__zoom-button"
              onClick={() => setMapModalOpen(true)}
            >
              拡大する
            </button>
          </div>
        </div>

        <div className="receive-guide-page__section">
          <h2 className="receive-guide-page__section-title">受け取るまでの流れ</h2>
          <ol className="receive-guide-page__flow">
            {RECEIVE_STEPS.map((item, index) => (
              <li key={item.title} className="receive-guide-page__step">
                <div className="receive-guide-page__step-marker" aria-hidden="true">
                  <span className="receive-guide-page__step-number">{index + 1}</span>
                </div>
                <div className="receive-guide-page__step-card">
                  <div className="receive-guide-page__step-icon">{item.icon}</div>
                  <h3 className="receive-guide-page__step-title">{item.title}</h3>
                  <p className="receive-guide-page__step-body">{item.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="receive-guide-page__section">
          <h2 className="receive-guide-page__section-title">学内の落とし物の取り扱いについて</h2>
          <div className="receive-guide-page__policy-grid">
            <section className="receive-guide-page__policy-card" aria-labelledby="policy-counter">
              <div className="receive-guide-page__policy-header">
                <div className="receive-guide-page__step-icon"><MapPinIcon /></div>
                <h3 id="policy-counter" className="receive-guide-page__step-title">届けられる場所・受け取り窓口</h3>
              </div>
              <p className="receive-guide-page__step-body">
                学内で拾われた落とし物は、<strong>2号館3階の学生厚生窓口</strong>に届けられます。
                確認や受け取りも、同じ学生厚生窓口で行います。
              </p>
            </section>

            <section className="receive-guide-page__policy-card" aria-labelledby="policy-scope">
              <div className="receive-guide-page__policy-header">
                <div className="receive-guide-page__step-icon"><InfoCircleIcon /></div>
                <h3 id="policy-scope" className="receive-guide-page__step-title">掲載対象と管理方法</h3>
              </div>
              <ul className="receive-guide-page__policy-list">
                <li>
                  <strong>ショーケース管理（システム掲載）</strong>：一般的な落とし物はショーケース等で保管され、このシステムに掲載されます。
                </li>
                <li>
                  <strong>貴重品・個人情報を含むもの</strong>：防犯・個人情報保護のため、窓口で直接管理しています（システム上では写真が非公開となる場合があります）。心当たりがある場合は窓口で直接ご確認ください。
                </li>
                <li>
                  <strong>一部の小物（掲載対象外）</strong>：{SMALL_ITEM_NOTICE_DETAIL}
                </li>
              </ul>
            </section>

            <section className="receive-guide-page__policy-card" aria-labelledby="policy-retention">
              <div className="receive-guide-page__policy-header">
                <div className="receive-guide-page__step-icon"><ClockIcon /></div>
                <h3 id="policy-retention" className="receive-guide-page__step-title">保管期限と期限後の取り扱い</h3>
              </div>
              <p className="receive-guide-page__step-body">
                システムへの<strong>登録日から90日間</strong>保管されます。
                90日を過ぎた落とし物は処分対象となり、学生画面では<strong>非表示</strong>になります（その後、窓口の運用に沿って処分されます）。心当たりのある物は、お早めに窓口までお越しください。
              </p>
            </section>
          </div>
        </div>

        <div className="receive-guide-page__actions">
          <AppButton
            label="本人確認QR"
            variant="studentPrimary"
            size="lg"
            onClick={() => setQrOpen(true)}
          />
        </div>
      </PageContainer>

      {mapModalOpen &&
        createPortal(
          <div
            className="receive-guide-page__map-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="学生厚生窓口までの地図"
            onClick={() => setMapModalOpen(false)}
          >
            <div
              className="receive-guide-page__map-modal-content"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="receive-guide-page__map-close"
                onClick={() => setMapModalOpen(false)}
                aria-label="地図モーダルを閉じる"
              >
                ×
              </button>
              <img src={mapCompletedSvg} alt="学生厚生窓口までの地図（拡大）" />
            </div>
          </div>,
          document.body
        )}

      <QrCodeModal open={qrOpen} onClose={() => setQrOpen(false)} preview={adminPreview} />
      <LogoutConfirmDialog
        open={logoutOpen}
        busy={logoutBusy}
        errorMessage={logoutError}
        onCancel={() => { if (!logoutBusy) setLogoutOpen(false) }}
        onConfirm={() => void handleLogout()}
      />
    </div>
  )
}