import type { ComponentPropsWithoutRef } from 'react'
import { pageRange } from './pageRange'
import type { PageResult } from './pageRange'
import './ResultCount.css'

export interface ResultCountProps extends ComponentPropsWithoutRef<'p'> {
  result: PageResult<unknown>
}
export function ResultCount({ result, className = '', ...props }: ResultCountProps) {
  const range = pageRange(result)
  const label = !range ? '件数を確認できません' : range.total === 0 ? '全0件'
    : range.from === null ? `全${range.total}件（このページの表示はありません）`
      : `全${range.total}件中 ${range.from}〜${range.to}件を表示`
  return <p role="status" aria-live="polite" aria-atomic="true" {...props} className={`lf-result-count ${className}`.trim()}>{label}</p>
}
