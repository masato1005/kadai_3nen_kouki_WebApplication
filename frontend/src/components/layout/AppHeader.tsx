import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useEffect, useId, useRef, useState } from 'react'
import { useMediaQuery } from '../ui/useMediaQuery'
import { Navigation } from './Navigation'
import type { NavigationItem } from './Navigation'
import './Layout.css'

export interface AppHeaderProps {
  userLabel: string
  onLogout: () => void
  logoutDisabled?: boolean
  logoutLoading?: boolean
  items?: readonly NavigationItem[]
  selectedId?: string
  /** null renders a text brand, useful when the preview must not navigate. */
  homeTo?: string | null
  className?: string
  brand?: ReactNode
}
interface HeaderFrameProps extends AppHeaderProps {
  theme: 'student' | 'admin'
  items: readonly NavigationItem[]
}
export function HeaderFrame({ userLabel, onLogout, logoutDisabled = false, logoutLoading = false,
  items, selectedId, homeTo, theme, className = '', brand }: HeaderFrameProps) {
  const mobile = useMediaQuery('(max-width: 600px)')
  const [menuOpen, setMenuOpen] = useState(false)
  const shell = useRef<HTMLDivElement>(null), toggle = useRef<HTMLButtonElement>(null)
  const panelId = `header-menu-${useId()}`
  const closeMenu = () => { setMenuOpen(false); toggle.current?.focus() }
  useEffect(() => {
    const media = window.matchMedia('(max-width: 600px)')
    const reset = () => setMenuOpen(false)
    media.addEventListener('change', reset)
    return () => media.removeEventListener('change', reset)
  }, [])
  useEffect(() => {
    if (!mobile || !menuOpen) return
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); setMenuOpen(false); toggle.current?.focus() } }
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !shell.current?.contains(event.target)) setMenuOpen(false) }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', outside)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', outside) }
  }, [mobile, menuOpen])
  const navigation = <Navigation items={items} selectedId={selectedId} onItemSelect={mobile ? closeMenu : undefined} aria-label={`${theme === 'student' ? '学生' : '管理者'}メニュー`} />
  const account = <div className="lf-header__account"><span className="lf-header__user"><span className="lf-header__glyph">{userLabel}</span></span>
      <button type="button" className="lf-header__logout" disabled={logoutDisabled || logoutLoading} aria-busy={logoutLoading || undefined} onClick={onLogout}>
        <span className="lf-header__glyph">{logoutLoading ? 'ログアウト中…' : 'ログアウト'}</span>
      </button>
      {logoutLoading && <span className="visually-hidden" role="status">ログアウト操作を処理中です</span>}
    </div>
  return <div ref={shell} className="lf-header-shell"><header className={`lf-header ui-theme ${mobile ? 'lf-header--mobile' : ''} ${className}`.trim()} data-ui-theme={theme} aria-label={`${theme === 'student' ? '学生' : '管理者'}ヘッダー`}>
    <div className="lf-header__main"><div className="lf-header__brand">{homeTo ? <Link to={homeTo} onClick={mobile ? () => setMenuOpen(false) : undefined}>{brand ?? <span className="lf-header__brand-text">落とし物管理</span>}</Link> : <span>{brand ?? <span className="lf-header__brand-text">落とし物管理</span>}</span>}</div>
    {!mobile && navigation}</div>
    {!mobile && account}
    {mobile && <>
      <button ref={toggle} type="button" className="lf-header__menu-toggle" aria-label={menuOpen ? 'メニューを閉じる' : 'メニューを開く'} aria-expanded={menuOpen} aria-controls={panelId} onClick={() => setMenuOpen(open => !open)}>
        <span className="lf-header__menu-icon" aria-hidden="true"><span /></span>
      </button>
      <div id={panelId} className="lf-header__mobile-panel" hidden={!menuOpen}>{navigation}{account}</div>
    </>}
  </header></div>
}
