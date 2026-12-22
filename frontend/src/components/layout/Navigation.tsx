import { Link, matchPath, useLocation } from 'react-router-dom'
import type { ComponentPropsWithoutRef } from 'react'
import './Layout.css'

export interface NavigationItem {
  id: string
  label: string
  to?: string
  matchPaths?: readonly string[]
  disabled?: boolean
  onSelect?: () => void
}
export interface NavigationProps extends Omit<ComponentPropsWithoutRef<'nav'>, 'children'> {
  items: readonly NavigationItem[]
  /** Optional controlled selection for non-route views, e.g. the development preview. */
  selectedId?: string
  /** Called after an enabled item is selected; e.g. close a mobile disclosure. */
  onItemSelect?: () => void
}
export function Navigation({ items, selectedId, onItemSelect, className = '', ...props }: NavigationProps) {
  const { pathname } = useLocation()
  return <nav aria-label="メインメニュー" {...props} className={`lf-navigation ${className}`.trim()}>
    <ul className="lf-navigation__list">
      {items.map(item => {
        const disabled = item.disabled || (!item.to && !item.onSelect)
        const selected = !disabled && (selectedId !== undefined ? item.id === selectedId
          : (item.matchPaths ?? (item.to ? [item.to] : [])).some(pattern => matchPath({ path: pattern, end: true }, pathname)))
        const classes = `lf-navigation__item${selected ? ' lf-navigation__item--selected' : ''}`
        const select = () => { item.onSelect?.(); onItemSelect?.() }
        return <li key={item.id}>
          {disabled ? <span className={classes} aria-disabled="true" title="この画面の遷移先は未接続です"><span className="lf-navigation__label"><span className="lf-header__glyph">{item.label}</span></span></span>
            : item.to ? <Link to={item.to} className={classes} aria-current={selected ? 'page' : undefined} onClick={select}><span className="lf-navigation__label"><span className="lf-header__glyph">{item.label}</span></span></Link>
              : <button type="button" className={classes} aria-current={selected ? 'page' : undefined} onClick={select}><span className="lf-navigation__label"><span className="lf-header__glyph">{item.label}</span></span></button>}
        </li>
      })}
    </ul>
  </nav>
}
