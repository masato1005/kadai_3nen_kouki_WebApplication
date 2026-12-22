import type { ComponentPropsWithoutRef } from 'react'
import './Layout.css'

export interface PageTitleProps extends ComponentPropsWithoutRef<'h1'> {
  level?: 1 | 2 | 3 | 4 | 5 | 6
}
export function PageTitle({ level = 1, className = '', ...props }: PageTitleProps) {
  const Tag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
  return <Tag {...props} className={`lf-page-title ${className}`.trim()} />
}
