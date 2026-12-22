import type { ComponentPropsWithoutRef } from 'react'
import { paginationState } from './paginationState'
import chevron from './assets/pagination-chevron.png'
import ellipsis from './assets/pagination-ellipsis.svg'
import './Pagination.css'

export interface PaginationProps extends Omit<ComponentPropsWithoutRef<'nav'>, 'children' | 'onChange'> {
  /** Zero-based index. Visible labels are one-based; adapt the API index at the caller boundary. */
  page: number
  totalPages: number
  onPageChange: (page: number) => void
  disabled?: boolean
  theme?: 'student' | 'admin'
  emptyMessage?: string
}
export function Pagination({ page, totalPages, onPageChange, disabled = false, theme, emptyMessage = '表示するページはありません', className = '', ...props }: PaginationProps) {
  const { total, current, pages } = paginationState(page, totalPages)
  const change = (next: number) => { if (!disabled && next >= 0 && next < total && next !== current) onPageChange(next) }
  const arrow = (label: string, next: number, unavailable: boolean, direction: 'left' | 'right', double = false) =>
    <button type="button" className={`lf-pagination__button ${double ? 'lf-pagination__button--double' : ''}`} aria-label={label}
      disabled={disabled || unavailable} onClick={() => change(next)}>
      <span className={`lf-pagination__arrow lf-pagination__arrow--${direction}${double ? ' lf-pagination__arrow--double' : ''}`} aria-hidden="true">
        <img src={chevron} alt="" />{double && <img src={chevron} alt="" />}
      </span>
    </button>
  return <nav aria-label="ページ切り替え" {...props} data-ui-theme={theme} className={`lf-pagination ${theme ? 'ui-theme' : ''} ${className}`.trim()}>
    {total === 0 ? <p className="lf-pagination__empty" role="status">{emptyMessage}</p> : <>
      <span className="visually-hidden" role="status" aria-atomic="true">全{total}ページ中 {current + 1}ページ</span>
      <div className="lf-pagination__controls">
        {arrow('最初のページ', 0, current === 0, 'left', true)}
        {arrow('前のページ', current - 1, current === 0, 'left')}
        {pages.map((item, index) => item === 'gap' ? <span key={`gap-${index}`} className="lf-pagination__gap" aria-hidden="true"><img src={ellipsis} alt="" /></span>
          : <button key={item} type="button" className="lf-pagination__button" aria-label={`${item + 1}ページへ`} aria-current={item === current ? 'page' : undefined}
            disabled={disabled} onClick={() => change(item)}>{item + 1}</button>)}
        {arrow('次のページ', current + 1, current === total - 1, 'right')}
        {arrow('最後のページ', total - 1, current === total - 1, 'right', true)}
      </div>
    </>}
  </nav>
}
