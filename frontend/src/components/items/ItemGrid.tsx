import { Children } from 'react'
import type { ComponentPropsWithoutRef } from 'react'
import { Loading } from '../ui/Loading'
import { ErrorMessage } from '../ui/ErrorMessage'
import './Items.css'

export interface ItemGridProps extends ComponentPropsWithoutRef<'div'> {
  loading?: boolean
  error?: string
  emptyMessage?: string
}
export function ItemGrid({ children, loading = false, error, emptyMessage = '条件に一致する落とし物はありません', className = '', ...props }: ItemGridProps) {
  return <div {...props} aria-busy={loading || undefined} className={`lf-item-grid-region ${className}`.trim()}>
    {loading ? <Loading /> : error ? <ErrorMessage message={error} />
      : Children.toArray(children).length === 0 ? <p role="status">{emptyMessage}</p>
        : <div className="lf-item-grid">{children}</div>}
  </div>
}
